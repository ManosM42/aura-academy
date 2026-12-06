// ADMIN ONLY. Central control for the direct AADE myDATA integration.
//
// Actions (POST { action, ... }):
//   status                 non-secret snapshot: config, per-environment settings, credential status, rules, counts
//   set_credentials        { environment, user_id, subscription_key }  stored in Supabase Vault, never echoed back
//   clear_credentials      { environment }
//   save_settings          { environment, issuer_vat_number, issuer_branch, series }
//   save_rule              { environment, scenario, invoice_type, vat_category, vat_exemption_category?, vat_rate_bp,
//                            income_classification_type?, income_classification_category, payment_method_type, notes? }
//   confirm_rule           { environment, scenario }   records that the accountant confirmed the rule
//   test_connection        { environment }             read-only call to AADE; creates and sends no document
//   set_issuance_channel   { channel }                 none | mydata | viva_fiscalisation (one authoritative channel)
//   enable_live            { confirm: "ENABLE LIVE" }  opens the LIVE gate when every prerequisite holds
//   disable_live           {}
//   set_environment        { environment, confirm? }   confirm must be "SWITCH TO LIVE" for live
//   save_issuer_details    { environment, legal_name, address, postal_code, city, tax_office, activity? }  printed on documents
//   set_issue_since        { environment, since }      ISO timestamp: first payment to fiscalise (no surprise back-fill)
//   list_invoices          { environment?, status?, limit? }   documents without the raw XML
//   reset_rejected         { invoice_id }              rejected -> pending (after the cause was fixed)
//   requeue_unknown        { invoice_id, checked: true }   unknown -> pending: ONLY after checking AADE that it is not there
//   list_emails            { environment?, status?, limit? }
//   resend_email           { delivery_id }             sent/failed -> pending with a new idempotency key
//   set_delivery_email     { delivery_id, email }      fix the customer address of a LIVE skipped/failed delivery
//   set_demo_email_redirect{ email }                   the ONLY address DEMO documents are mailed to ("" disables)
//   test_email             {}                          sends a clearly marked test message to the demo redirect address
//
// Authorization: requireFiscalAdmin() verifies the caller's JWT and public.fiscal_is_admin(). Every state change is one
// SQL RPC that re-checks the actor against public.fiscal_admins and writes mydata_audit_log in the same transaction.
// The service-role client never leaves this function. Secret values are never returned or logged.

import { createClient, type SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { requireFiscalAdmin, fiscalCors, FiscalAdminAuthError } from "../_shared/fiscal/auth.ts";
import { errorResponse, HttpError, jsonResponse, logEvent, readJsonObject } from "../_shared/fiscal/util.ts";
import { resendConfigFromEnv, sendFiscalEmail } from "../_shared/fiscal/email.ts";
import { createMyDataClient } from "../_shared/mydata/client.ts";
import { loadCredentials } from "../_shared/mydata/credentials.ts";
import { assertEnvironment, MyDataConfigError } from "../_shared/mydata/endpoints.ts";
import type { MyDataEnvironment } from "../_shared/mydata/endpoints.ts";

const ACTIONS = [
  "status", "set_credentials", "clear_credentials", "save_settings", "save_rule", "confirm_rule",
  "test_connection", "set_issuance_channel", "enable_live", "disable_live", "set_environment",
  "save_issuer_details", "set_issue_since", "list_invoices", "reset_rejected", "requeue_unknown",
  "list_emails", "resend_email", "set_delivery_email", "set_demo_email_redirect", "test_email",
] as const;
type Action = (typeof ACTIONS)[number];

const SCENARIOS = ["SUBSCRIPTION", "RENEWAL", "UPGRADE", "BOOK", "SEMINAR"] as const;
const CHANNELS = ["none", "mydata", "viva_fiscalisation"] as const;
const CONFIRM_ENABLE_LIVE = "ENABLE LIVE";
const CONFIRM_SWITCH_LIVE = "SWITCH TO LIVE";

function env(body: Record<string, unknown>): MyDataEnvironment {
  try {
    return assertEnvironment(body.environment);
  } catch {
    throw new HttpError(400, "validation", "environment must be demo or live");
  }
}

function secretText(body: Record<string, unknown>, key: string): string {
  const v = body[key];
  if (typeof v !== "string" || !/^[\x21-\x7E]{1,200}$/.test(v)) {
    throw new HttpError(400, "validation", `${key} must be 1-200 printable characters without spaces`);
  }
  return v;
}

function intField(body: Record<string, unknown>, key: string, min: number, max: number, optional = false): number | null {
  const v = body[key];
  if ((v === undefined || v === null) && optional) return null;
  if (typeof v !== "number" || !Number.isInteger(v) || v < min || v > max) {
    throw new HttpError(400, "validation", `${key} must be an integer between ${min} and ${max}`);
  }
  return v;
}

function textField(body: Record<string, unknown>, key: string, pattern: RegExp, optional = false): string | null {
  const v = body[key];
  if ((v === undefined || v === null || v === "") && optional) return null;
  if (typeof v !== "string" || !pattern.test(v)) throw new HttpError(400, "validation", `${key} is invalid`);
  return v;
}

function oneOf<T extends string>(value: unknown, allowed: readonly T[], key: string): T {
  if (typeof value !== "string" || !(allowed as readonly string[]).includes(value)) {
    throw new HttpError(400, "validation", `${key} must be one of: ${allowed.join(", ")}`);
  }
  return value as T;
}

function rpcFailure(fn: string, error: { code?: string; message: string }): never {
  switch (error.code) {
    case "42501": throw new HttpError(403, "forbidden", "Not permitted");
    case "23514": throw new HttpError(409, "precondition_failed", error.message);
    case "23505": throw new HttpError(409, "conflict", error.message);
    case "22023": throw new HttpError(400, "validation", error.message);
    case "P0002": throw new HttpError(404, "not_found", error.message);
    default: throw new Error(`${fn} failed`);
  }
}

async function rpc(db: SupabaseClient, fn: string, args: Record<string, unknown>): Promise<unknown> {
  const { data, error } = await db.rpc(fn, args);
  if (error) rpcFailure(fn, error);
  return data;
}


const INVOICE_STATUSES = ["pending", "submitting", "transmitted", "rejected", "unknown", "cancelled"] as const;
const EMAIL_STATUSES = ["pending", "sending", "sent", "failed", "skipped"] as const;

function optionalEnv(body: Record<string, unknown>): MyDataEnvironment | null {
  return body.environment === undefined ? null : env(body);
}

function uuid(body: Record<string, unknown>, key: string): string {
  const v = body[key];
  if (typeof v !== "string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v)) {
    throw new HttpError(400, "validation", `${key} must be a UUID`);
  }
  return v.toLowerCase();
}

function limitOf(body: Record<string, unknown>): number {
  return typeof body.limit === "number" && Number.isInteger(body.limit) ? Math.min(200, Math.max(1, body.limit)) : 50;
}

async function testEmail(db: SupabaseClient) {
  const cfg = await db.from("mydata_config").select("demo_email_redirect").eq("singleton", true).single();
  const to = cfg.data?.demo_email_redirect as string | null | undefined;
  if (!to) throw new HttpError(409, "precondition_failed", "Set the demo email redirect address first");
  let resend;
  try {
    resend = resendConfigFromEnv((n) => Deno.env.get(n));
  } catch (err) {
    return { ok: false, kind: "not_configured", message: err instanceof Error ? err.message : "Resend is not configured" };
  }
  const r = await sendFiscalEmail(resend, {
    to,
    subject: "[TEST] AURA myDATA email connection test",
    html: "<p>This is a test message from the AURA myDATA admin. It is NOT a fiscal document.</p>",
    text: "This is a test message from the AURA myDATA admin. It is NOT a fiscal document.",
    idempotencyKey: crypto.randomUUID(),
  });
  return r.kind === "sent" ? { ok: true, kind: "sent", to } : { ok: false, kind: r.kind, message: r.message };
}

async function listRows(db: SupabaseClient, table: string, columns: string, body: Record<string, unknown>, statuses: readonly string[]) {
  let q = db.from(table).select(columns).order("created_at", { ascending: false }).limit(limitOf(body));
  const environment = optionalEnv(body);
  if (environment) q = q.eq("environment", environment);
  if (body.status !== undefined) q = q.eq("status", oneOf(body.status, statuses, "status"));
  const { data, error } = await q;
  if (error) throw new Error(`${table} list failed`);
  return data;
}

async function status(db: SupabaseClient) {
  const [config, settings, rules, creds, invoices] = await Promise.all([
    db.from("mydata_config").select("active_environment,live_enabled,issuance_channel,live_enabled_at,demo_email_redirect,updated_at").eq("singleton", true).single(),
    db.from("mydata_environment_settings").select("environment,base_url,issuer_vat_number,issuer_branch,issuer_country,series,issue_since,issuer_legal_name,issuer_address,issuer_postal_code,issuer_city,issuer_tax_office,issuer_activity,updated_at"),
    db.from("mydata_product_rules").select("environment,scenario,invoice_type,vat_category,vat_exemption_category,vat_rate_bp,income_classification_type,income_classification_category,payment_method_type,notes,is_confirmed,confirmed_at,updated_at"),
    // Credential STATUS only. The secrets live in Vault and are not selectable here.
    db.from("mydata_credentials_meta").select("environment,configured,updated_at,last_test_at,last_test_ok,last_test_message"),
    db.from("mydata_invoices").select("environment,status").limit(5000),
  ]);
  for (const r of [config, settings, rules, creds, invoices]) {
    if (r.error) throw new Error("status query failed");
  }
  const counts: Record<string, Record<string, number>> = { demo: {}, live: {} };
  for (const row of invoices.data ?? []) {
    const bucket = counts[row.environment as string];
    if (bucket) bucket[row.status as string] = (bucket[row.status as string] ?? 0) + 1;
  }
  return {
    config: config.data,
    settings: settings.data,
    rules: rules.data,
    credentials: creds.data,
    invoice_counts: counts,
    is_live_active: config.data?.active_environment === "live",
  };
}

async function testConnection(db: SupabaseClient, environment: MyDataEnvironment, actorId: string) {
  let result: { ok: boolean; kind: string; httpStatus: number | null; message: string };
  try {
    const credentials = await loadCredentials(db, environment);
    result = await createMyDataClient({ environment, credentials }).testConnection();
  } catch (err) {
    const message = err instanceof MyDataConfigError ? err.message : "connection test failed";
    result = { ok: false, kind: "not_configured", httpStatus: null, message };
  }
  await rpc(db, "mydata_record_connection_test", {
    p_environment: environment, p_ok: result.ok, p_message: result.message, p_actor: actorId,
  });
  return { environment, ...result };
}

Deno.serve(async (req) => {
  const cors = fiscalCors(req.headers.get("origin"));
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
  if (req.method !== "POST") return jsonResponse(405, { error: "method_not_allowed" }, cors);

  let admin: { userId: string };
  try {
    admin = await requireFiscalAdmin(req);
  } catch (err) {
    return errorResponse(err, cors);
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !serviceKey) {
    return jsonResponse(500, { error: "config", message: "SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY missing" }, cors);
  }
  const db = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false } });

  try {
    const body = await readJsonObject(req);
    const action = oneOf<Action>(body.action, ACTIONS, "action");
    const actor = admin.userId;

    switch (action) {
      case "status":
        return jsonResponse(200, await status(db), cors);

      case "set_credentials": {
        const environment = env(body);
        await rpc(db, "mydata_set_credentials", {
          p_environment: environment, p_user_id: secretText(body, "user_id"),
          p_subscription_key: secretText(body, "subscription_key"), p_actor: actor,
        });
        // Deliberately no secret and no hint of it in the response.
        return jsonResponse(200, { ok: true, environment, configured: true, tested: false }, cors);
      }

      case "clear_credentials": {
        const environment = env(body);
        await rpc(db, "mydata_clear_credentials", { p_environment: environment, p_actor: actor });
        return jsonResponse(200, { ok: true, environment, configured: false }, cors);
      }

      case "save_settings": {
        const environment = env(body);
        await rpc(db, "mydata_save_environment_settings", {
          p_environment: environment,
          p_vat: textField(body, "issuer_vat_number", /^\d{9}$/),
          p_branch: intField(body, "issuer_branch", 0, 99999),
          p_series: textField(body, "series", /^[A-Za-z0-9_\-./]{1,50}$/),
          p_actor: actor,
        });
        return jsonResponse(200, { ok: true, environment }, cors);
      }

      case "save_rule": {
        const environment = env(body);
        await rpc(db, "mydata_save_product_rule", {
          p_environment: environment,
          p_scenario: oneOf(body.scenario, SCENARIOS, "scenario"),
          p_invoice_type: textField(body, "invoice_type", /^\d{1,2}\.\d{1,2}$/),
          p_vat_category: intField(body, "vat_category", 1, 20),
          p_vat_exemption_category: intField(body, "vat_exemption_category", 1, 50, true),
          p_vat_rate_bp: intField(body, "vat_rate_bp", 0, 10000),
          p_income_type: textField(body, "income_classification_type", /^[A-Za-z0-9_]{1,40}$/, true),
          p_income_category: textField(body, "income_classification_category", /^[A-Za-z0-9_]{1,40}$/),
          p_payment_method_type: intField(body, "payment_method_type", 1, 99),
          p_notes: textField(body, "notes", /^[\s\S]{1,1000}$/, true),
          p_actor: actor,
        });
        return jsonResponse(200, { ok: true, environment, confirmed: false }, cors);
      }

      case "confirm_rule": {
        const environment = env(body);
        await rpc(db, "mydata_confirm_product_rule", {
          p_environment: environment, p_scenario: oneOf(body.scenario, SCENARIOS, "scenario"), p_actor: actor,
        });
        return jsonResponse(200, { ok: true, environment, confirmed: true }, cors);
      }

      case "test_connection":
        return jsonResponse(200, await testConnection(db, env(body), actor), cors);

      case "set_issuance_channel": {
        const channel = oneOf(body.channel, CHANNELS, "channel");
        await rpc(db, "mydata_set_issuance_channel", { p_channel: channel, p_actor: actor });
        return jsonResponse(200, { ok: true, channel }, cors);
      }

      case "enable_live": {
        if (body.confirm !== CONFIRM_ENABLE_LIVE) {
          throw new HttpError(400, "confirmation_required", `Send confirm: "${CONFIRM_ENABLE_LIVE}"`);
        }
        await rpc(db, "mydata_enable_live", { p_actor: actor });
        return jsonResponse(200, { ok: true, live_enabled: true }, cors);
      }

      case "disable_live": {
        await rpc(db, "mydata_disable_live", { p_actor: actor });
        return jsonResponse(200, { ok: true, live_enabled: false, active_environment: "demo" }, cors);
      }

      case "save_issuer_details": {
        const environment = env(body);
        const required = /^[\s\S]{1,200}$/;
        await rpc(db, "mydata_save_issuer_details", {
          p_environment: environment,
          p_legal_name: textField(body, "legal_name", required),
          p_address: textField(body, "address", required),
          p_postal_code: textField(body, "postal_code", /^[0-9A-Za-z \-]{3,12}$/),
          p_city: textField(body, "city", required),
          p_tax_office: textField(body, "tax_office", required),
          p_activity: textField(body, "activity", required, true),
          p_actor: actor,
        });
        return jsonResponse(200, { ok: true, environment }, cors);
      }

      case "set_issue_since": {
        const environment = env(body);
        const since = typeof body.since === "string" ? new Date(body.since) : null;
        if (!since || Number.isNaN(since.getTime())) throw new HttpError(400, "validation", "since must be an ISO timestamp");
        await rpc(db, "mydata_set_issue_since", { p_environment: environment, p_since: since.toISOString(), p_actor: actor });
        return jsonResponse(200, { ok: true, environment, issue_since: since.toISOString() }, cors);
      }

      case "list_invoices":
        // The raw request XML and AADE response stay in the table; they are not returned in the list.
        return jsonResponse(200, {
          invoices: await listRows(db, "mydata_invoices",
            "id,environment,scenario,source_type,source_id,status,series,aa,issue_date,invoice_type,net_cents,vat_cents,gross_cents,customer_email,payment_transaction_id,uid,mark,authentication_code,qr_url,last_status_code,last_http_status,error_summary,transmitted_at,created_at",
            body, INVOICE_STATUSES),
        }, cors);

      case "reset_rejected":
        await rpc(db, "mydata_reset_rejected", { p_id: uuid(body, "invoice_id"), p_actor: actor });
        return jsonResponse(200, { ok: true, status: "pending" }, cors);

      case "requeue_unknown":
        if (body.checked !== true) {
          throw new HttpError(400, "confirmation_required", "Send checked: true after verifying in AADE that the document is not there");
        }
        await rpc(db, "mydata_requeue_unknown", { p_id: uuid(body, "invoice_id"), p_actor: actor, p_checked: true });
        return jsonResponse(200, { ok: true, status: "pending" }, cors);

      case "list_emails":
        return jsonResponse(200, {
          deliveries: await listRows(db, "mydata_email_deliveries",
            "id,invoice_id,environment,to_email,status,delivery_status,delivery_status_at,attempts,max_attempts,next_attempt_at,provider_message_id,last_error,sent_at,send_count,created_at",
            body, EMAIL_STATUSES),
        }, cors);

      case "resend_email":
        await rpc(db, "mydata_request_resend", { p_id: uuid(body, "delivery_id"), p_actor: actor });
        return jsonResponse(200, { ok: true, status: "pending" }, cors);

      case "set_delivery_email":
        await rpc(db, "mydata_set_delivery_email", {
          p_id: uuid(body, "delivery_id"),
          p_email: textField(body, "email", /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/),
          p_actor: actor,
        });
        return jsonResponse(200, { ok: true, status: "pending" }, cors);

      case "set_demo_email_redirect": {
        const email = typeof body.email === "string" ? body.email.trim() : "";
        if (email !== "" && !/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(email)) throw new HttpError(400, "validation", "email is invalid");
        await rpc(db, "mydata_set_demo_email_redirect", { p_email: email, p_actor: actor });
        return jsonResponse(200, { ok: true, demo_email_redirect: email || null }, cors);
      }

      case "test_email":
        return jsonResponse(200, await testEmail(db), cors);

      case "set_environment": {
        const environment = env(body);
        if (environment === "live" && body.confirm !== CONFIRM_SWITCH_LIVE) {
          throw new HttpError(400, "confirmation_required", `Send confirm: "${CONFIRM_SWITCH_LIVE}"`);
        }
        await rpc(db, "mydata_set_active_environment", { p_environment: environment, p_actor: actor });
        return jsonResponse(200, { ok: true, active_environment: environment }, cors);
      }
    }
  } catch (err) {
    if (!(err instanceof HttpError) && !(err instanceof FiscalAdminAuthError)) {
      logEvent("mydata_admin_error", { message: String(err).slice(0, 200) });
    }
    return errorResponse(err, cors);
  }
});
