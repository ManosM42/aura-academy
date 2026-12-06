// Receives Resend webhook events and records the REAL delivery status of our emails.
// Deploy with --no-verify-jwt: Resend cannot send a Supabase JWT. The Svix signature IS the authentication.
//
// Setup (Resend dashboard > Webhooks): endpoint URL  https://<project>.supabase.co/functions/v1/resend-webhook ,
// events email.delivered, email.delivery_delayed, email.bounced, email.complained, email.failed, email.suppressed.
// Copy the signing secret (whsec_...) into the Supabase secret RESEND_WEBHOOK_SECRET.
//
// Behaviour: wrong or missing signature -> 401 and nothing is read from the body. A repeated delivery is acknowledged and ignored.
// Events that are not about our emails, or that we do not track, are acknowledged with 200 so Resend does not keep retrying them.

import { createClient } from "npm:@supabase/supabase-js@^2";
import { logEvent } from "../_shared/fiscal/util.ts";
import { verifySvix } from "../_shared/resend/svix.ts";

const MAX_BODY_BYTES = 100_000;

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

Deno.serve(async (req: Request): Promise<Response> => {
  if (req.method !== "POST") return json(405, { error: "method_not_allowed" });

  const secret = Deno.env.get("RESEND_WEBHOOK_SECRET");
  if (!secret) {
    // Fail closed: without a secret nothing can be trusted.
    logEvent("resend_webhook_no_secret", {});
    return json(401, { error: "unauthorized" });
  }

  const declared = Number(req.headers.get("content-length") ?? "0");
  if (declared > MAX_BODY_BYTES) return json(413, { error: "too_large" });
  const body = await req.text();
  if (body.length > MAX_BODY_BYTES) return json(413, { error: "too_large" });

  const verified = await verifySvix({
    secret,
    id: req.headers.get("svix-id"),
    timestamp: req.headers.get("svix-timestamp"),
    signature: req.headers.get("svix-signature"),
    body,
    nowMs: Date.now(),
  });
  if (!verified.ok) {
    logEvent("resend_webhook_rejected", { reason: verified.reason });
    return json(401, { error: "unauthorized" });
  }

  let event: { type?: unknown; created_at?: unknown; data?: { email_id?: unknown } };
  try {
    event = JSON.parse(body);
  } catch {
    return json(400, { error: "invalid_json" });
  }
  const type = typeof event.type === "string" ? event.type : "";
  const emailId = typeof event.data?.email_id === "string" ? event.data.email_id : null;
  const occurred = typeof event.created_at === "string" && !Number.isNaN(Date.parse(event.created_at)) ? new Date(event.created_at).toISOString() : null;
  if (!type) return json(400, { error: "missing_type" });

  const url = Deno.env.get("SUPABASE_URL");
  const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !key) return json(500, { error: "config" });
  const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });

  const { data, error } = await db.rpc("mydata_record_email_event", {
    p_svix_id: req.headers.get("svix-id"), p_type: type, p_email_id: emailId, p_occurred: occurred,
  });
  if (error) {
    // A 5xx makes Resend retry later, which is what we want for a temporary database problem.
    logEvent("resend_webhook_record_failed", { message: error.message.slice(0, 160) });
    return json(500, { error: "record_failed" });
  }
  return json(200, { result: data });
});
