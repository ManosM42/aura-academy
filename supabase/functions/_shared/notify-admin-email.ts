// Shared, non-blocking dispatch to the Resend-backed admin notification function.
type AdminEmailPayload = {
  table: string;
  type: "INSERT" | "UPDATE";
  record: Record<string, unknown>;
  old_record?: Record<string, unknown> | null;
};

export async function notifyAdminEmailEvent(payload: AdminEmailPayload, context: string): Promise<void> {
  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const webhookSecret = Deno.env.get("EMAIL_WEBHOOK_SECRET");
  if (!supabaseUrl || !serviceKey || !webhookSecret) {
    console.error(`${context}: admin email skipped; missing Supabase URL, service role key or EMAIL_WEBHOOK_SECRET`);
    return;
  }

  try {
    let baseUrl = supabaseUrl;
    while (baseUrl.endsWith("/")) baseUrl = baseUrl.slice(0, -1);
    const response = await fetch(`${baseUrl}/functions/v1/notify-admin-email`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${serviceKey}`,
        apikey: serviceKey,
        "Content-Type": "application/json",
        "x-webhook-secret": webhookSecret,
      },
      body: JSON.stringify(payload),
    });
    const details = await response.text();
    if (!response.ok) {
      console.error(`${context}: admin email failed (HTTP ${response.status}): ${details.slice(0, 500)}`);
      return;
    }
    console.log(`${context}: admin email notification accepted`);
  } catch (error) {
    // Email is non-critical: never roll back a verified payment because of notification failure.
    console.error(`${context}: admin email request failed:`, error instanceof Error ? error.message : "unknown");
  }
}
