// Scheduled trigger of the Viva Fiscal path. Called every minute by pg_cron with the x-fiscal-cron-secret header.
//
// Why it exists: nothing else calls fiscal-issue-sale. The Viva webhook only marks the order paid. Without this
// function (or an equivalent trigger) a payment never gets a fiscal receipt and no receipt email is ever queued.
//
// What it does (and does not do):
//   * lists payments that are already 'paid' (set only by the verified Viva path), Viva-provided, of the payment
//     environment matching FISCAL_ENVIRONMENT, paid on or after FISCAL_ISSUE_SINCE (no surprise back-fill)
//   * skips payments that already have a fiscal document (signed, in flight, rejected, unknown, unverified)
//   * hands each remaining payment to fiscal-issue-sale, which re-checks everything and is idempotent
//   * does nothing when direct myDATA is the chosen issuance channel (public.mydata_config.issuance_channel = 'mydata'),
//     so one payment can never get two fiscal documents
//   * never marks anything as successful itself; it only reports the HTTP status each call returned

import { createClient } from "npm:@supabase/supabase-js@^2";
import { constantTimeEqual, logEvent } from "../_shared/fiscal/util.ts";
import {
  paymentEnvironmentFor, parseIssueSince, pickTargets, referenceFor, vivaFiscalSweepDecision, SWEEP_SOURCES,
  type SweepCandidate, type SweepSource,
} from "../_shared/fiscal/sweep-core.ts";

const MAX_PER_RUN = 10;
const CALL_TIMEOUT_MS = 25_000;

const TABLES: Readonly<Record<SweepSource, { table: string; provider: string; env: string; kinds?: readonly string[] }>> = {
  // UNVERIFIED column values: they are the ones fiscal-issue-sale already reads.
  billing_order: { table: "billing_orders", provider: "provider", env: "environment", kinds: ["subscription", "renewal", "upgrade"] },
  book_order: { table: "book_orders", provider: "payment_provider", env: "payment_environment" },
  online_seminar_booking: { table: "online_seminar_bookings", provider: "payment_provider", env: "payment_environment" },
};

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

Deno.serve(async (req: Request): Promise<Response> => {
  if (req.method !== "POST") return json(405, { error: "method_not_allowed" });

  const expected = Deno.env.get("FISCAL_CRON_SECRET");
  const provided = req.headers.get("x-fiscal-cron-secret") ?? "";
  if (!expected || provided === "" || !constantTimeEqual(provided, expected)) return json(401, { error: "unauthorized" });

  const url = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !serviceKey) return json(500, { error: "config", message: "SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY missing" });

  const environment = Deno.env.get("FISCAL_ENVIRONMENT")?.trim() ?? "";
  const merchantVat = Deno.env.get("FISCAL_MERCHANT_VAT")?.trim() ?? "";
  const paymentEnv = paymentEnvironmentFor(environment);
  if (!paymentEnv || !/^\d{9}$/.test(merchantVat)) {
    return json(200, { skipped: "config", message: "FISCAL_ENVIRONMENT (demo|live) and FISCAL_MERCHANT_VAT (9 digits) are required" });
  }
  const since = parseIssueSince(Deno.env.get("FISCAL_ISSUE_SINCE"));
  if (!since) return json(200, { skipped: "no_issue_since", message: "Set FISCAL_ISSUE_SINCE (e.g. 2026-12-01) to start issuing" });

  const db = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });

  // One authoritative channel. If the myDATA tables exist and the channel is mydata, this path stays silent.
  const channel = await db.from("mydata_config").select("issuance_channel").eq("singleton", true).maybeSingle();
  if (channel.error) {
    logEvent("fiscal_sweep_channel_config_error", { message: channel.error.message.slice(0, 160) });
    return json(503, { error: "issuance_channel_unavailable", message: "Fiscal issuance channel could not be verified; no documents were issued." });
  }

  const channelDecision = vivaFiscalSweepDecision(channel.data?.issuance_channel);
  if (channelDecision === "skip") {
    return json(200, { skipped: "viva_fiscalisation_not_selected", issuance_channel: channel.data?.issuance_channel ?? null });
  }
  if (channelDecision === "invalid") {
    logEvent("fiscal_sweep_channel_invalid", { configured: channel.data?.issuance_channel ?? null });
    return json(503, { error: "issuance_channel_not_configured", message: "The issuance channel is missing or invalid; no documents were issued." });
  }

  const candidates: SweepCandidate[] = [];
  try {
    for (const source of SWEEP_SOURCES) {
      const t = TABLES[source];
      let q = db.from(t.table).select("id").eq("status", "paid").eq(t.provider, "viva").eq(t.env, paymentEnv)
        .gte("paid_at", since.toISOString()).order("paid_at", { ascending: true }).limit(MAX_PER_RUN * 3);
      if (t.kinds) q = q.in("kind", [...t.kinds]);
      const rows = await q;
      if (rows.error) throw new Error(`${t.table} select failed: ${rows.error.message}`);
      for (const r of (rows.data ?? []) as { id: string }[]) candidates.push({ source, id: r.id });
    }
    const refs = candidates.map((c) => referenceFor(c.source, c.id));
    const docs = refs.length === 0 ? { data: [], error: null } : await db.from("fiscal_documents")
      .select("receipt_reference,status").eq("environment", environment).eq("merchant_id", merchantVat).in("receipt_reference", refs);
    if (docs.error) throw new Error(`fiscal_documents select failed: ${docs.error.message}`);

    const targets = pickTargets(candidates, (docs.data ?? []) as { receipt_reference: string; status: string }[], MAX_PER_RUN);
    const results: Record<string, number> = {};
    for (const t of targets) {
      let status = 0;
      try {
        const res = await fetch(`${url}/functions/v1/fiscal-issue-sale`, {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${serviceKey}` },
          body: JSON.stringify({ source: t.source, id: t.id }),
          signal: AbortSignal.timeout(CALL_TIMEOUT_MS),
        });
        status = res.status;
        await res.body?.cancel();
      } catch (err) {
        logEvent("fiscal_sweep_call_failed", { source: t.source, id: t.id, message: String(err).slice(0, 160) });
      }
      const key = String(status);
      results[key] = (results[key] ?? 0) + 1;
      if (status >= 400) logEvent("fiscal_sweep_issue_status", { source: t.source, id: t.id, status });
    }
    return json(200, { environment, since: since.toISOString(), candidates: candidates.length, handed_over: targets.length, http_status_counts: results });
  } catch (err) {
    logEvent("fiscal_sweep_error", { message: String(err).slice(0, 200) });
    return json(500, { error: "sweep_failed", message: String(err).slice(0, 200) });
  }
});
