// Client for the admin-only Edge Function `mydata-admin`. The user's session JWT is attached automatically by
// supabase.functions.invoke, and the function re-checks it against public.fiscal_admins. Nothing here ever receives a
// secret: credentials are sent once and the function never echoes them back.
import { supabase } from "@/lib/supabase";

export type MyDataEnv = "demo" | "live";
export type IssuanceChannel = "none" | "mydata" | "viva_fiscalisation";
export type Scenario = "SUBSCRIPTION" | "RENEWAL" | "UPGRADE" | "BOOK" | "SEMINAR";
export const SCENARIOS: readonly Scenario[] = ["SUBSCRIPTION", "RENEWAL", "UPGRADE", "BOOK", "SEMINAR"];

export interface MyDataStatus {
  config: {
    active_environment: MyDataEnv;
    live_enabled: boolean;
    issuance_channel: IssuanceChannel;
    live_enabled_at: string | null;
    demo_email_redirect: string | null;
    updated_at: string;
  } | null;
  settings: {
    environment: MyDataEnv;
    base_url: string;
    issuer_vat_number: string | null;
    issuer_branch: number;
    series: string | null;
    issue_since: string | null;
    issuer_legal_name: string | null;
    issuer_address: string | null;
    issuer_postal_code: string | null;
    issuer_city: string | null;
    issuer_tax_office: string | null;
    issuer_activity: string | null;
  }[];
  rules: {
    environment: MyDataEnv;
    scenario: Scenario;
    invoice_type: string | null;
    vat_category: number | null;
    vat_exemption_category: number | null;
    vat_rate_bp: number | null;
    income_classification_type: string | null;
    income_classification_category: string | null;
    payment_method_type: number | null;
    is_confirmed: boolean;
  }[];
  credentials: {
    environment: MyDataEnv;
    configured: boolean;
    updated_at: string | null;
    last_test_at: string | null;
    last_test_ok: boolean | null;
    last_test_message: string | null;
  }[];
  invoice_counts: Record<MyDataEnv, Record<string, number>>;
  is_live_active: boolean;
}

async function call<T>(action: string, params: Record<string, unknown> = {}): Promise<T> {
  const { data, error } = await supabase.functions.invoke("mydata-admin", { body: { action, ...params } });
  if (error) {
    const res = (error as { context?: Response }).context;
    if (res && typeof res.json === "function") {
      try {
        const payload = (await res.json()) as { message?: string; error?: string };
        throw new Error(payload.message || payload.error || error.message);
      } catch (e) {
        if (e instanceof Error && e.message) throw e;
      }
    }
    throw new Error(error.message || "Request failed");
  }
  return data as T;
}

export const getMyDataStatus = () => call<MyDataStatus>("status");
export const setMyDataCredentials = (environment: MyDataEnv, userId: string, subscriptionKey: string) =>
  call("set_credentials", { environment, user_id: userId, subscription_key: subscriptionKey });
export const testMyDataConnection = (environment: MyDataEnv) =>
  call<{ ok: boolean; kind: string; message: string }>("test_connection", { environment });
export const setIssuanceChannel = (channel: IssuanceChannel) => call("set_issuance_channel", { channel });
export const setMyDataEnvironment = (environment: MyDataEnv, confirm?: string) => call("set_environment", { environment, confirm });
export const enableLive = (confirm: string) => call("enable_live", { confirm });
export const disableLive = () => call("disable_live");
export const saveMyDataSettings = (environment: MyDataEnv, vat: string, branch: number, series: string) =>
  call("save_settings", { environment, issuer_vat_number: vat, issuer_branch: branch, series });
export const saveIssuerDetails = (
  environment: MyDataEnv,
  d: { legal_name: string; address: string; postal_code: string; city: string; tax_office: string; activity?: string },
) => call("save_issuer_details", { environment, ...d });
export const setIssueSince = (environment: MyDataEnv, since: string) => call("set_issue_since", { environment, since });
export const saveRule = (environment: MyDataEnv, rule: Record<string, unknown>) => call("save_rule", { environment, ...rule });
export const confirmRule = (environment: MyDataEnv, scenario: Scenario) => call("confirm_rule", { environment, scenario });
export const setDemoEmailRedirect = (email: string) => call("set_demo_email_redirect", { email });
export const testEmail = () => call<{ ok: boolean; kind: string; message?: string; to?: string }>("test_email");

// ---- Operations (phase 15): documents and emails ---------------------------------------------------------------------------------
export interface ListParams {
  environment?: MyDataEnv;
  status?: string;
  limit?: number;
}
export const listInvoices = (p: ListParams = {}) => call<{ invoices: Record<string, unknown>[] }>("list_invoices", { ...p });
export const listEmails = (p: ListParams = {}) => call<{ deliveries: Record<string, unknown>[] }>("list_emails", { ...p });
export const resendEmail = (deliveryId: string) => call("resend_email", { delivery_id: deliveryId });
export const resetRejected = (invoiceId: string) => call("reset_rejected", { invoice_id: invoiceId });
/** Only after the administrator verified in the AADE myDATA portal that the document is NOT there. */
export const requeueUnknown = (invoiceId: string) => call("requeue_unknown", { invoice_id: invoiceId, checked: true });
export const setDeliveryEmail = (deliveryId: string, email: string) => call("set_delivery_email", { delivery_id: deliveryId, email });
