// Sends the confirmation of the waiver of the right of withdrawal (digital content) once the purchase is paid.
// Called every minute by pg_cron with the x-fiscal-cron-secret header (the same secret as fiscal-sweep).
//
// For each consent without a confirmation: decide (sweep-core.ts) -> render in the customer's language -> send via Resend ->
// set confirmation_sent_at ONLY when Resend accepted it. A failure leaves it empty and it is retried on the next run, until the
// consent is older than MAX_AGE_DAYS. Idempotent: the email carries an idempotency key per purchase.
//
// Until confirmation_sent_at is set, the refund policy (refund-policy.ts) does NOT refuse a refund.

import { createClient } from "npm:@supabase/supabase-js@^2";
import { constantTimeEqual, logEvent } from "../_shared/fiscal/util.ts";
import { resendConfigFromEnv, sendFiscalEmail } from "../_shared/fiscal/email.ts";
import { renderWaiverConfirmation, sendWaiverConfirmation } from "../_shared/waiver/consent.ts";
import type { MailResult, WaiverSource } from "../_shared/waiver/consent.ts";
import { createWaiverStore } from "../_shared/waiver/store.ts";
import { confirmationDecision, localeOfConsent, MAX_AGE_DAYS, UPGRADE_WINDOW_MS } from "../_shared/waiver/sweep-core.ts";
import type { ConsentFacts, PendingConsent } from "../_shared/waiver/sweep-core.ts";

const PER_RUN = 20;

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
  if (!url || !serviceKey) return json(500, { error: "config" });

  let resend;
  try {
    resend = resendConfigFromEnv((n) => Deno.env.get(n));
  } catch (err) {
    return json(200, { skipped: "resend_not_configured", message: err instanceof Error ? err.message : "invalid" });
  }

  const db = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const store = createWaiverStore(db);
  const now = new Date();
  const since = new Date(now.getTime() - MAX_AGE_DAYS * 86_400_000).toISOString();

  const rows = await db.from("withdrawal_waiver_consents")
    .select("id,user_id,source_type,source_id,text_version,text_sha256,accepted_at")
    .is("confirmation_sent_at", null).gte("accepted_at", since).order("accepted_at", { ascending: true }).limit(PER_RUN);
  if (rows.error) {
    logEvent("waiver_sweep_select_failed", { message: rows.error.message.slice(0, 160) });
    return json(500, { error: "select_failed" });
  }

  const summary: Record<string, number> = {};
  const bump = (k: string) => { summary[k] = (summary[k] ?? 0) + 1; };

  for (const r of (rows.data ?? []) as Record<string, string>[]) {
    const consent: PendingConsent = {
      id: r.id, userId: r.user_id, sourceType: r.source_type as WaiverSource, sourceId: r.source_id,
      textVersion: r.text_version, textSha256: r.text_sha256, acceptedAt: new Date(r.accepted_at),
    };
    try {
      // Facts about the purchase the consent refers to.
      const facts: ConsentFacts = {};
      if (consent.sourceType === "billing_order") {
        const o = await db.from("billing_orders").select("user_id,status,plan_id").eq("id", consent.sourceId).maybeSingle();
        if (o.error) throw new Error("billing_orders select failed");
        facts.order = o.data ? { userId: String(o.data.user_id), status: String(o.data.status), planId: String(o.data.plan_id) } : null;
      } else if (consent.sourceType === "plan_upgrade") {
        const lo = consent.acceptedAt.toISOString();
        const hi = new Date(consent.acceptedAt.getTime() + UPGRADE_WINDOW_MS).toISOString();
        const u = await db.from("billing_orders").select("plan_id,paid_at").eq("user_id", consent.userId).eq("kind", "upgrade")
          .eq("status", "paid").gte("paid_at", lo).lte("paid_at", hi);
        if (u.error) throw new Error("billing_orders select failed");
        facts.paidUpgrades = (u.data ?? []).map((x: { plan_id: string; paid_at: string }) => ({ planId: String(x.plan_id), paidAt: new Date(x.paid_at) }));
      }

      const decision = confirmationDecision(consent, facts, now);
      if (!decision.send) { bump(decision.reason); continue; }

      const locale = await localeOfConsent(consent.textVersion, consent.textSha256);
      if (!locale) { bump("locale_unknown"); logEvent("waiver_locale_unknown", { id: consent.id }); continue; }

      const user = await db.auth.admin.getUserById(consent.userId);
      const to = user.data?.user?.email;
      if (!to) { bump("no_email"); continue; }

      const plan = await db.from("plans").select("name").eq("id", decision.planId).maybeSingle();
      const productLabel = plan.data?.name ? String(plan.data.name) : decision.planId;

      const stored = { id: consent.id, textVersion: consent.textVersion, textSha256: consent.textSha256, acceptedAt: consent.acceptedAt, confirmationSentAt: null };
      const email = renderWaiverConfirmation({ to, locale, waiver: stored, sourceType: consent.sourceType, sourceId: consent.sourceId, productLabel });
      const result = await sendWaiverConfirmation(
        { store, send: (e) => sendFiscalEmail(resend, e) as Promise<MailResult> },
        email,
        { sourceType: consent.sourceType, sourceId: consent.sourceId },
      );
      bump(result);
    } catch (err) {
      bump("error");
      logEvent("waiver_sweep_item_failed", { id: consent.id, message: String(err).slice(0, 160) });
    }
  }
  return json(200, { checked: (rows.data ?? []).length, results: summary });
});
