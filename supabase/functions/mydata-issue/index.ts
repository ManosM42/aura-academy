// Issues fiscal documents through direct AADE myDATA for payments that Viva confirmed, and emails them.
// SERVER TO SERVER ONLY: Authorization: Bearer <service role key>.
//
// Requests (POST):
//   { "source": "billing_order" | "book_order" | "online_seminar_booking", "id": "<uuid>" }   issue one payment
//   { "sweep": true, "limit": 10 }   issue new paid payments since issue_since, retry pending documents, reconcile
//                                    unknown ones, mark interrupted submissions unknown, send queued emails
//   { "emails": true }               only send queued emails
//
// Run the sweep on a schedule (pg_cron + pg_net every 2-5 minutes). It is the retry mechanism and also the safety net
// if an immediate call is missed. Everything it does is idempotent.
//
// Nothing is sent to AADE unless: myDATA is the issuance channel; the selected environment passes its checks; the rule
// is complete (and accountant-confirmed for LIVE); the payment is confirmed AGAIN by Viva; issue_since allows it.

import { createClient } from "npm:@supabase/supabase-js@^2";
import { loadVivaConfig, retrieveTransaction } from "../_shared/viva.ts";
import { resendConfigFromEnv, sendFiscalEmail } from "../_shared/fiscal/email.ts";
import { constantTimeEqual, errorResponse, HttpError, jsonResponse, logEvent, readJsonObject, UUID_RE } from "../_shared/fiscal/util.ts";
import { createMyDataClient } from "../_shared/mydata/client.ts";
import { resolveRuntime } from "../_shared/mydata/config.ts";
import { loadCredentials } from "../_shared/mydata/credentials.ts";
import { MyDataConfigError } from "../_shared/mydata/endpoints.ts";
import { runEmailBatch } from "../_shared/mydata/email-runner.ts";
import type { MailResult } from "../_shared/mydata/email-runner.ts";
import { athensDate, issueSale, MyDataPersistError, reconcileUnknown } from "../_shared/mydata/issue.ts";
import type { InvoiceRecord, IssueContext, IssueResult, SourceType } from "../_shared/mydata/issue.ts";
import { createPaymentVerifier, listUnissued, loadSource, SourceError } from "../_shared/mydata/sources.ts";
import { createEmailStore, createInvoiceStore, loadConfig, loadRule } from "../_shared/mydata/store.ts";

const SOURCE_TYPES: readonly SourceType[] = ["billing_order", "book_order", "online_seminar_booking"];
const MAX_SWEEP = 25;

function env(name: string): string {
  const v = Deno.env.get(name)?.trim();
  if (!v) throw new HttpError(503, "config", `${name} is not set`);
  return v;
}

type Db = ReturnType<typeof createClient>;

async function buildBase(db: Db) {
  const loaded = await loadConfig(db);
  const runtime = resolveRuntime(loaded.config, loaded.settings); // throws MyDataConfigError unless issuing is allowed
  const credentials = await loadCredentials(db, runtime.environment);
  const client = createMyDataClient({ environment: runtime.environment, credentials });
  let viva;
  try {
    viva = loadVivaConfig((n) => Deno.env.get(n));
  } catch {
    throw new HttpError(503, "viva_config", "Viva is not configured; payments cannot be verified");
  }
  const verifyPayment = createPaymentVerifier({
    env: viva.env,
    retrieve: (id) => retrieveTransaction(viva, id),
  });
  return { runtime, client, verifyPayment, issueSince: loaded.issueSince[runtime.environment], store: createInvoiceStore(db) };
}

type Base = Awaited<ReturnType<typeof buildBase>>;

async function issueOne(db: Db, base: Base, sourceType: SourceType, id: string): Promise<IssueResult> {
  const sale = await loadSource(db, sourceType, id);
  const rule = await loadRule(db, base.runtime.environment, sale.scenario);
  const ctx: IssueContext = {
    runtime: base.runtime, issueSince: base.issueSince, rule, store: base.store, client: base.client,
    verifyPayment: base.verifyPayment, today: () => athensDate(new Date()),
  };
  return await issueSale(ctx, sale);
}

function statusFor(r: IssueResult): number {
  switch (r.status) {
    case "transmitted": case "already_transmitted": return 200;
    case "in_progress": case "reconciliation_required": case "skipped": case "manual_review": return 202;
    case "rejected": case "invalid": return 422;
    case "pending_retry": return 503;
  }
}

/** Sends queued emails. Skipped entirely when Resend is not configured, so no delivery is locked for nothing. */
async function sendEmails(db: Db, limit: number): Promise<Record<string, unknown>> {
  let config;
  try {
    config = resendConfigFromEnv((n) => Deno.env.get(n));
  } catch (err) {
    return { skipped: "resend_not_configured", message: err instanceof Error ? err.message : "invalid" };
  }
  const summary = await runEmailBatch({
    store: createEmailStore(db),
    send: (email) => sendFiscalEmail(config, email) as Promise<MailResult>,
    log: logEvent,
  }, limit);
  return { ...summary };
}

async function sweep(db: Db, limit: number): Promise<Record<string, unknown>> {
  const result: Record<string, unknown> = {};
  let base: Base;
  try {
    base = await buildBase(db);
  } catch (err) {
    if (err instanceof MyDataConfigError) {
      // Not issuing (wrong channel, LIVE not enabled, missing credentials...). Emails of earlier documents still go out.
      result.issuing = { skipped: err.code, message: err.message };
      result.emails = await sendEmails(db, limit);
      return result;
    }
    throw err;
  }

  const stale = await db.rpc("mydata_mark_stale_submitting", { p_minutes: 15 });
  result.stale_marked_unknown = stale.error ? `error: ${stale.error.message}` : stale.data;

  // 1. Reconcile unknown outcomes (can only promote a document that AADE itself lists).
  const reconciled: Record<string, number> = { reconciled: 0, not_found: 0, incomplete_match: 0, errors: 0 };
  const unknown = await db.from("mydata_invoices")
    .select("id,status,series,aa,issue_date,gross_cents,uid,mark,issuer_vat_number")
    .eq("environment", base.runtime.environment).eq("status", "unknown").limit(limit);
  for (const inv of (unknown.data ?? []) as InvoiceRecord[]) {
    try {
      reconciled[await reconcileUnknown({ client: base.client, store: base.store }, inv)]++;
    } catch (err) {
      reconciled.errors++;
      logEvent("mydata_reconcile_error", { invoiceId: inv.id, message: String(err).slice(0, 200) });
    }
  }
  result.reconcile = reconciled;

  // 2. Retry documents that went back to pending (credentials rejected, throttled), then new payments.
  const tally: Record<string, number> = {};
  const bump = (k: string) => { tally[k] = (tally[k] ?? 0) + 1; };
  const targets: { sourceType: SourceType; id: string }[] = [];
  const pending = await db.from("mydata_invoices").select("source_type,source_id")
    .eq("environment", base.runtime.environment).eq("status", "pending").limit(limit);
  for (const p of (pending.data ?? []) as { source_type: SourceType; source_id: string }[]) {
    targets.push({ sourceType: p.source_type, id: p.source_id });
  }
  if (base.issueSince) {
    targets.push(...(await listUnissued(db, base.runtime.environment, base.issueSince, limit)));
  }
  for (const t of targets.slice(0, limit)) {
    try {
      bump((await issueOne(db, base, t.sourceType, t.id)).status);
    } catch (err) {
      if (err instanceof MyDataPersistError) logEvent("mydata_persist_critical", { message: err.message });
      bump(err instanceof SourceError || err instanceof MyDataConfigError ? err.code : "error");
      logEvent("mydata_sweep_item_error", { sourceType: t.sourceType, id: t.id, message: String(err).slice(0, 200) });
    }
  }
  result.issued = tally;
  result.emails = await sendEmails(db, limit);
  return result;
}

Deno.serve(async (req: Request): Promise<Response> => {
  if (req.method !== "POST") return jsonResponse(405, { error: "method_not_allowed" }, { Allow: "POST" });
  try {
    const serviceKey = env("SUPABASE_SERVICE_ROLE_KEY");
    const header = req.headers.get("authorization") ?? "";
    const token = header.startsWith("Bearer ") ? header.slice(7) : "";
    if (token === "" || !constantTimeEqual(token, serviceKey)) {
      throw new HttpError(401, "unauthorized", "Service role credentials are required");
    }
    const body = await readJsonObject(req);
    const db = createClient(env("SUPABASE_URL"), serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
    const limit = Math.min(MAX_SWEEP, Math.max(1, Number.isInteger(body.limit) ? (body.limit as number) : 10));

    if (body.emails === true) return jsonResponse(200, await sendEmails(db, limit));
    if (body.sweep === true) return jsonResponse(200, await sweep(db, limit));

    const source = body.source;
    const id = body.id;
    if (typeof source !== "string" || !(SOURCE_TYPES as readonly string[]).includes(source)) {
      throw new HttpError(400, "validation", "source must be billing_order, book_order or online_seminar_booking");
    }
    if (typeof id !== "string" || !UUID_RE.test(id)) throw new HttpError(400, "validation", "id must be a UUID");

    const base = await buildBase(db);
    const result = await issueOne(db, base, source as SourceType, id.toLowerCase());
    if (result.status === "transmitted") {
      try { await sendEmails(db, 5); } catch (err) { logEvent("mydata_email_after_issue_failed", { message: String(err).slice(0, 200) }); }
    }
    return jsonResponse(statusFor(result), result);
  } catch (err) {
    if (err instanceof MyDataConfigError) return jsonResponse(409, { status: "not_issued", error: err.code, message: err.message });
    if (err instanceof SourceError) return jsonResponse(err.code === "not_found" ? 404 : 409, { status: "not_issued", error: err.code, message: err.message });
    if (err instanceof MyDataPersistError) {
      logEvent("mydata_persist_critical", { message: err.message });
      return jsonResponse(500, { status: "critical", error: "persist_failed", invoiceId: err.invoiceId, mark: err.mark });
    }
    return errorResponse(err);
  }
});
