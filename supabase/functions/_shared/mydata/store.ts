// Supabase-backed implementations of InvoiceStore and EmailStore, plus the loaders for the runtime
// configuration. Not unit-tested here (needs a database): covered by scripts/sql/tests and by DEMO runs.

// deno-lint-ignore no-explicit-any
type Db = any;

import type { FinishArgs, InvoiceRecord, InvoiceStore, ProductRule, Scenario, SourceType } from "./issue.ts";
import type { ClaimedDelivery, EmailStore } from "./email-runner.ts";
import type { MyDataConfigRow, EnvironmentSettingsRow } from "./config.ts";
import type { ReceiptData } from "./receipt-email.ts";
import type { MyDataEnvironment } from "./endpoints.ts";

function must<T>(res: { data: T | null; error: { message: string } | null }, what: string): T {
  if (res.error) throw new Error(`${what} failed: ${res.error.message}`);
  return res.data as T;
}

export function createInvoiceStore(db: Db): InvoiceStore {
  return {
    async find(environment, sourceType, sourceId) {
      const res = await db.from("mydata_invoices")
        .select("id,status,series,aa,issue_date,gross_cents,uid,mark,issuer_vat_number")
        .eq("environment", environment).eq("source_type", sourceType).eq("source_id", sourceId).maybeSingle();
      return must<InvoiceRecord | null>(res, "mydata_invoices select");
    },
    async begin(a) {
      const res = await db.rpc("mydata_begin_invoice", {
        p_environment: a.environment, p_scenario: a.scenario, p_source_type: a.sourceType, p_source_id: a.sourceId,
        p_vat: a.vat, p_series: a.series, p_issue_date: a.issueDate, p_invoice_type: a.invoiceType,
        p_net: a.net.toString(), p_vat_cents: a.vatCents.toString(), p_gross: a.gross.toString(),
        p_email: a.email, p_transaction: a.transactionId,
      });
      return must<InvoiceRecord>(res, "mydata_begin_invoice");
    },
    async claim(a) {
      const res = await db.rpc("mydata_claim_invoice", {
        p_id: a.id, p_issue_date: a.issueDate, p_invoice_type: a.invoiceType, p_net: a.net.toString(),
        p_vat_cents: a.vatCents.toString(), p_gross: a.gross.toString(), p_xml: a.xml, p_sha: a.sha,
      });
      return must<boolean>(res, "mydata_claim_invoice") === true;
    },
    async finish(a: FinishArgs) {
      const res = await db.rpc("mydata_finish_invoice", {
        p_id: a.invoiceId, p_outcome: a.outcome, p_http_status: a.httpStatus, p_status_code: a.statusCode,
        p_uid: a.uid, p_mark: a.mark, p_auth: a.authenticationCode, p_qr: a.qrUrl, p_raw: a.raw,
        p_error_kind: a.errorKind, p_error_message: a.errorMessage,
        p_started: a.startedAt.toISOString(), p_finished: a.finishedAt.toISOString(),
      });
      return must<string>(res, "mydata_finish_invoice");
    },
    async noteInvalid(id, summary) {
      must(await db.rpc("mydata_note_invalid", { p_id: id, p_summary: summary }), "mydata_note_invalid");
    },
    async reconcileFound(id, uid, mark) {
      const res = await db.rpc("mydata_reconcile_found", { p_id: id, p_uid: uid, p_mark: mark });
      return must<boolean>(res, "mydata_reconcile_found") === true;
    },
  };
}

export interface LoadedConfig {
  config: MyDataConfigRow;
  settings: EnvironmentSettingsRow[];
  issueSince: Record<MyDataEnvironment, Date | null>;
}

export async function loadConfig(db: Db): Promise<LoadedConfig> {
  const cfg = must<MyDataConfigRow>(
    await db.from("mydata_config").select("active_environment,live_enabled,issuance_channel").eq("singleton", true).single(),
    "mydata_config select");
  const settings = must<(EnvironmentSettingsRow & { issue_since: string | null })[]>(
    await db.from("mydata_environment_settings").select("environment,base_url,issuer_vat_number,issuer_branch,issuer_country,series,issue_since"),
    "mydata_environment_settings select");
  const issueSince: Record<MyDataEnvironment, Date | null> = { demo: null, live: null };
  for (const s of settings) {
    if (s.environment === "demo" || s.environment === "live") issueSince[s.environment] = s.issue_since ? new Date(s.issue_since) : null;
  }
  return { config: cfg, settings, issueSince };
}

export async function loadRule(db: Db, environment: MyDataEnvironment, scenario: Scenario): Promise<ProductRule | null> {
  const res = await db.from("mydata_product_rules")
    .select("invoice_type,vat_category,vat_exemption_category,vat_rate_bp,income_classification_type,income_classification_category,payment_method_type,is_confirmed")
    .eq("environment", environment).eq("scenario", scenario).maybeSingle();
  return must<ProductRule | null>(res, "mydata_product_rules select");
}

export function createEmailStore(db: Db): EmailStore {
  return {
    async claim(limit) {
      const res = await db.rpc("mydata_claim_emails", { p_limit: limit, p_lock_seconds: 300 });
      const rows = must<Record<string, unknown>[]>(res, "mydata_claim_emails") ?? [];
      return rows.map((r): ClaimedDelivery => ({
        deliveryId: String(r.o_delivery_id), invoiceId: String(r.o_invoice_id),
        environment: r.o_environment === "live" ? "live" : "demo", toEmail: String(r.o_to_email),
        idempotencyKey: String(r.o_idempotency_key), attempts: Number(r.o_attempts), maxAttempts: Number(r.o_max_attempts),
      }));
    },
    async loadReceipt(invoiceId): Promise<ReceiptData | null> {
      const inv = must<Record<string, unknown> | null>(
        await db.from("mydata_invoices")
          .select("environment,scenario,invoice_type,series,aa,issue_date,net_cents,vat_cents,gross_cents,mark,uid,qr_url,status,issuer_vat_number")
          .eq("id", invoiceId).maybeSingle(), "mydata_invoices select");
      if (!inv || (inv.status !== "transmitted" && inv.status !== "cancelled")) return null;
      const set = must<Record<string, unknown> | null>(
        await db.from("mydata_environment_settings")
          .select("issuer_legal_name,issuer_tax_office,issuer_address,issuer_postal_code,issuer_city,issuer_activity")
          .eq("environment", inv.environment).maybeSingle(), "mydata_environment_settings select");
      const rule = await loadRule(db, inv.environment as MyDataEnvironment, inv.scenario as Scenario);
      if (!set || !rule || rule.vat_rate_bp === null) return null;
      const t = (v: unknown) => (typeof v === "string" && v.trim() !== "" ? v : null);
      return {
        environment: inv.environment as "demo" | "live", scenario: inv.scenario as ReceiptData["scenario"],
        invoiceType: String(inv.invoice_type), series: String(inv.series), aa: String(inv.aa), issueDate: String(inv.issue_date),
        netCents: BigInt(String(inv.net_cents)), vatCents: BigInt(String(inv.vat_cents)), grossCents: BigInt(String(inv.gross_cents)),
        vatRateBp: rule.vat_rate_bp, mark: inv.mark === null ? null : String(inv.mark), uid: t(inv.uid), qrUrl: t(inv.qr_url),
        issuer: {
          legalName: t(set.issuer_legal_name), vatNumber: String(inv.issuer_vat_number), taxOffice: t(set.issuer_tax_office),
          address: t(set.issuer_address), postalCode: t(set.issuer_postal_code), city: t(set.issuer_city), activity: t(set.issuer_activity),
        },
      };
    },
    async complete(id, providerId) {
      must(await db.rpc("mydata_complete_email", { p_id: id, p_provider_id: providerId }), "mydata_complete_email");
    },
    async fail(id, message, retry, delay) {
      must(await db.rpc("mydata_fail_email", { p_id: id, p_message: message, p_retry: retry, p_delay_seconds: delay }), "mydata_fail_email");
    },
  };
}

export type { SourceType };
