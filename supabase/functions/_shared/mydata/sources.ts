// Loads a PAID payment row into a SaleSource, and verifies the payment again with Viva.
// Column names are the ones the existing fiscal-issue-sale function already reads (billing_orders, book_orders,
// online_seminar_bookings, online_seminars, billing_profiles). UNVERIFIED against the live schema: the diagnostic
// SQL lists the real columns. A mismatch surfaces as a clear "select failed" error, never as a wrong document.

// deno-lint-ignore no-explicit-any
type Db = any;

import type { PaymentVerification, SaleSource, Scenario, SourceType } from "./issue.ts";
import { MyDataConfigError } from "./endpoints.ts";

export class SourceError extends Error {
  readonly code: string;
  constructor(code: string, message: string) {
    super(message);
    this.name = "SourceError";
    this.code = code;
  }
}

// UNVERIFIED: billing_orders.kind values. 'initial' is what viva_order_kind() returns for a first payment.
const BILLING_SCENARIO: Readonly<Record<string, Scenario>> = {
  initial: "SUBSCRIPTION", subscription: "SUBSCRIPTION", renewal: "RENEWAL", upgrade: "UPGRADE",
};

const text = (v: unknown): string | null => (typeof v === "string" && v.trim() !== "" ? v.trim() : null);

function paidRow(status: unknown, provider: unknown, paidAt: unknown): Date {
  if (status !== "paid") throw new SourceError("not_paid", "only paid payments can be fiscalised");
  if (provider !== "viva") throw new SourceError("unsupported_provider", "only Viva payments are fiscalised");
  const t = text(paidAt);
  const d = t ? new Date(t) : null;
  if (!d || Number.isNaN(d.getTime())) throw new SourceError("not_paid", "the payment has no paid_at time");
  return d;
}

function eurAmount(raw: unknown, currency: unknown): bigint {
  if (currency !== "EUR") throw new SourceError("unsupported_currency", "only EUR payments are fiscalised");
  const s = typeof raw === "number" || typeof raw === "string" ? String(raw) : "";
  if (!/^[0-9]{1,18}$/.test(s) || BigInt(s) <= 0n) throw new SourceError("invalid_amount", "the payment amount must be a positive integer");
  return BigInt(s);
}

export async function loadSource(db: Db, sourceType: SourceType, id: string): Promise<SaleSource> {
  if (sourceType === "billing_order") {
    const { data, error } = await db.from("billing_orders")
      .select("user_id,kind,status,provider,environment,amount_cents,currency,paid_at,viva_order_code,viva_transaction_id,customer")
      .eq("id", id).maybeSingle();
    if (error) throw new Error(`billing_orders select failed: ${error.message}`);
    if (!data) throw new SourceError("not_found", "billing order not found");
    const scenario = typeof data.kind === "string" ? BILLING_SCENARIO[data.kind] : undefined;
    if (!scenario) throw new SourceError("unsupported_kind", "this billing order kind has no fiscal scenario");
    const paidAt = paidRow(data.status, data.provider, data.paid_at);
    const payer = data.customer !== null && typeof data.customer === "object" ? (data.customer as Record<string, unknown>) : null;
    let invoiceRequested = false;
    if (typeof data.user_id === "string") {
      const p = await db.from("billing_profiles").select("wants_invoice").eq("user_id", data.user_id).maybeSingle();
      if (p.error) throw new Error(`billing_profiles select failed: ${p.error.message}`);
      invoiceRequested = p.data?.wants_invoice === true;
    }
    return {
      sourceType, sourceId: id, scenario, paymentEnvironment: String(data.environment),
      amountCents: eurAmount(data.amount_cents, data.currency), paidAt,
      transactionId: text(data.viva_transaction_id), orderCode: text(data.viva_order_code),
      email: text(payer?.email), invoiceRequested,
    };
  }
  if (sourceType === "book_order") {
    const { data, error } = await db.from("book_orders")
      .select("status,payment_provider,payment_environment,total_cents,currency,paid_at,viva_order_code,viva_transaction_id,email")
      .eq("id", id).maybeSingle();
    if (error) throw new Error(`book_orders select failed: ${error.message}`);
    if (!data) throw new SourceError("not_found", "book order not found");
    return {
      sourceType, sourceId: id, scenario: "BOOK", paymentEnvironment: String(data.payment_environment),
      // total_cents includes shipping. UNVERIFIED: VAT treatment of shipping must be confirmed by the accountant.
      amountCents: eurAmount(data.total_cents, data.currency), paidAt: paidRow(data.status, data.payment_provider, data.paid_at),
      transactionId: text(data.viva_transaction_id), orderCode: text(data.viva_order_code), email: text(data.email), invoiceRequested: false,
    };
  }
  const { data, error } = await db.from("online_seminar_bookings")
    .select("seminar_id,status,payment_provider,payment_environment,amount_cents,paid_at,viva_order_code,viva_transaction_id,email")
    .eq("id", id).maybeSingle();
  if (error) throw new Error(`online_seminar_bookings select failed: ${error.message}`);
  if (!data) throw new SourceError("not_found", "seminar booking not found");
  const sem = await db.from("online_seminars").select("currency").eq("id", data.seminar_id).maybeSingle();
  if (sem.error) throw new Error(`online_seminars select failed: ${sem.error.message}`);
  if (!sem.data) throw new SourceError("seminar_missing", "the seminar of this booking does not exist");
  return {
    sourceType, sourceId: id, scenario: "SEMINAR", paymentEnvironment: String(data.payment_environment),
    amountCents: eurAmount(data.amount_cents, sem.data.currency), paidAt: paidRow(data.status, data.payment_provider, data.paid_at),
    transactionId: text(data.viva_transaction_id), orderCode: text(data.viva_order_code), email: text(data.email), invoiceRequested: false,
  };
}

const SOURCE_TABLES: Readonly<Record<SourceType, { table: string; env: string; provider: string }>> = {
  billing_order: { table: "billing_orders", env: "environment", provider: "provider" },
  book_order: { table: "book_orders", env: "payment_environment", provider: "payment_provider" },
  online_seminar_booking: { table: "online_seminar_bookings", env: "payment_environment", provider: "payment_provider" },
};

/** Paid Viva payments of one environment since `since`, oldest first, that have no myDATA document yet. */
export async function listUnissued(
  db: Db, environment: "demo" | "live", since: Date, limit: number,
): Promise<{ sourceType: SourceType; id: string }[]> {
  const vivaEnv = environment === "demo" ? "sandbox" : "production";
  const out: { sourceType: SourceType; id: string }[] = [];
  for (const sourceType of Object.keys(SOURCE_TABLES) as SourceType[]) {
    const t = SOURCE_TABLES[sourceType];
    const rows = await db.from(t.table).select("id").eq("status", "paid").eq(t.provider, "viva").eq(t.env, vivaEnv)
      .gte("paid_at", since.toISOString()).order("paid_at", { ascending: true }).limit(limit * 3);
    if (rows.error) throw new Error(`${t.table} select failed: ${rows.error.message}`);
    const ids: string[] = (rows.data ?? []).map((r: { id: string }) => r.id);
    if (ids.length === 0) continue;
    const have = await db.from("mydata_invoices").select("source_id").eq("environment", environment)
      .eq("source_type", sourceType).in("source_id", ids);
    if (have.error) throw new Error(`mydata_invoices select failed: ${have.error.message}`);
    const done = new Set<string>((have.data ?? []).map((r: { source_id: string }) => r.source_id));
    for (const id of ids) if (!done.has(id)) out.push({ sourceType, id });
  }
  return out.slice(0, limit);
}

export interface VivaLike {
  env: string;
  retrieve(transactionId: string): Promise<{ statusId: string; amountCents: number; currencyCode: string | null; orderCode: string | null }>;
}

/** Asks Viva again, server to server, before any fiscal document exists. */
export function createPaymentVerifier(viva: VivaLike) {
  return async (source: SaleSource): Promise<PaymentVerification> => {
    if (source.paymentEnvironment !== viva.env) {
      return { ok: false, reason: `payment is ${source.paymentEnvironment} but VIVA_ENV is ${viva.env}` };
    }
    if (!source.transactionId) return { ok: false, reason: "no Viva transaction id on the payment" };
    try {
      const tx = await viva.retrieve(source.transactionId);
      if (tx.statusId !== "F") return { ok: false, reason: `Viva status is ${tx.statusId}, not F` };
      if (BigInt(tx.amountCents) !== source.amountCents) return { ok: false, reason: "Viva amount differs from the payment" };
      if (tx.currencyCode !== null && tx.currencyCode !== "978") return { ok: false, reason: "Viva currency is not EUR" };
      if (tx.orderCode !== null && source.orderCode !== null && tx.orderCode !== source.orderCode) {
        return { ok: false, reason: "Viva order code differs from the payment" };
      }
      return { ok: true };
    } catch (err) {
      // Viva unreachable or unknown transaction: not verified now. The sweeper tries again later.
      return { ok: false, reason: `Viva lookup failed: ${err instanceof Error ? err.message.slice(0, 120) : "unknown"}` };
    }
  };
}

export { MyDataConfigError };
