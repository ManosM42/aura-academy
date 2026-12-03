// Core of the automatic fiscal issuance through direct AADE myDATA. Pure orchestration: the database,
// the myDATA client and the payment re-verification are injected, so every rule below is unit-tested
// without a network.
//
// Preconditions enforced here (in this order):
//   1. the payment's Viva environment corresponds to the active myDATA environment
//   2. the payment is not older than the environment's issue_since (no surprise back-fill)
//   3. the product rule is complete, and CONFIRMED by the accountant when issuing to LIVE
//   4. the customer did not ask for a B2B invoice (not automated: manual review)
//   5. the payment is verified again with Viva (status F, amount, currency): a return to the success URL
//      is never evidence of payment, and neither is a database flag alone
// Only then is a number allocated, the XML built and sent. One document per payment is guaranteed by the
// database (unique per environment + source); concurrent calls collapse into one submission.

import { assertPaymentMatchesEnvironment, type ActiveRuntime } from "./config.ts";
import { MyDataConfigError } from "./endpoints.ts";
import type { MyDataClient } from "./client.ts";
import { buildInvoicesDoc, splitGross } from "./xml.ts";
import { sha256Hex } from "./client.ts";
import { MyDataValidationError } from "./types.ts";
import type { MyDataSubmitOutcome } from "./types.ts";

export type Scenario = "SUBSCRIPTION" | "RENEWAL" | "UPGRADE" | "BOOK" | "SEMINAR";
export type SourceType = "billing_order" | "book_order" | "online_seminar_booking";

export interface SaleSource {
  sourceType: SourceType;
  sourceId: string;
  scenario: Scenario;
  /** Viva environment of the payment row: "sandbox" | "production". */
  paymentEnvironment: string;
  amountCents: bigint;
  paidAt: Date;
  transactionId: string | null;
  orderCode: string | null;
  email: string | null;
  /** True when the customer asked for an invoice with VAT number (not automated here). */
  invoiceRequested: boolean;
}

export interface ProductRule {
  invoice_type: string | null;
  vat_category: number | null;
  vat_exemption_category: number | null;
  vat_rate_bp: number | null;
  income_classification_type: string | null;
  income_classification_category: string | null;
  payment_method_type: number | null;
  is_confirmed: boolean;
}

export interface InvoiceRecord {
  id: string;
  status: "pending" | "submitting" | "transmitted" | "rejected" | "unknown" | "cancelled";
  series: string;
  aa: number | string;
  issue_date: string;
  gross_cents: number | string;
  uid: string | null;
  mark: number | string | null;
  issuer_vat_number: string;
}

export interface FinishArgs {
  invoiceId: string;
  outcome: string;
  httpStatus: number | null;
  statusCode: string | null;
  uid: string | null;
  mark: string | null;
  authenticationCode: string | null;
  qrUrl: string | null;
  raw: string | null;
  errorKind: string | null;
  errorMessage: string | null;
  startedAt: Date;
  finishedAt: Date;
}

export interface InvoiceStore {
  find(environment: string, sourceType: SourceType, sourceId: string): Promise<InvoiceRecord | null>;
  begin(a: {
    environment: string; scenario: Scenario; sourceType: SourceType; sourceId: string; vat: string; series: string;
    issueDate: string; invoiceType: string; net: bigint; vatCents: bigint; gross: bigint; email: string | null; transactionId: string | null;
  }): Promise<InvoiceRecord>;
  claim(a: { id: string; issueDate: string; invoiceType: string; net: bigint; vatCents: bigint; gross: bigint; xml: string; sha: string }): Promise<boolean>;
  finish(a: FinishArgs): Promise<string>;
  noteInvalid(id: string, summary: string): Promise<void>;
  reconcileFound(id: string, uid: string, mark: string): Promise<boolean>;
}

export type PaymentVerification = { ok: true } | { ok: false; reason: string };

export interface IssueContext {
  runtime: ActiveRuntime;
  issueSince: Date | null;
  rule: ProductRule | null;
  store: InvoiceStore;
  client: MyDataClient;
  verifyPayment: (source: SaleSource) => Promise<PaymentVerification>;
  /** YYYY-MM-DD in Greece. Injected for tests. */
  today: () => string;
  sleep?: (ms: number) => Promise<void>;
}

export type IssueResult =
  | { status: "transmitted"; invoiceId: string; mark: string; uid: string }
  | { status: "already_transmitted"; invoiceId: string; mark: string | null; uid: string | null }
  | { status: "in_progress"; invoiceId: string }
  | { status: "reconciliation_required"; invoiceId: string; reason: string }
  | { status: "rejected"; invoiceId: string; errors: { code: string; message: string }[]; statusCode: string }
  | { status: "pending_retry"; invoiceId: string; reason: string }
  | { status: "invalid"; invoiceId: string; problems: readonly string[] }
  | { status: "skipped"; reason: string }
  | { status: "manual_review"; reason: string };

/** Thrown when AADE accepted the document but the database could not store the result. The MARK is in the message. */
export class MyDataPersistError extends Error {
  readonly invoiceId: string;
  readonly mark: string | null;
  constructor(invoiceId: string, mark: string | null, cause: string) {
    super(`CRITICAL: invoice ${invoiceId} outcome could not be stored (mark ${mark ?? "none"}): ${cause}`);
    this.name = "MyDataPersistError";
    this.invoiceId = invoiceId;
    this.mark = mark;
  }
}

/** Calendar date in Europe/Athens (the date AADE compares issueDate with). */
export function athensDate(at: Date): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Athens", year: "numeric", month: "2-digit", day: "2-digit" }).format(at);
}

function missingRuleFields(rule: ProductRule): string[] {
  const missing: string[] = [];
  if (!rule.invoice_type) missing.push("invoice_type");
  if (rule.vat_category === null) missing.push("vat_category");
  if (rule.vat_rate_bp === null) missing.push("vat_rate_bp");
  if (!rule.income_classification_category) missing.push("income_classification_category");
  if (rule.payment_method_type === null) missing.push("payment_method_type");
  return missing;
}

function describeErrors(errors: { code: string; message: string }[]): string {
  return errors.map((e) => `${e.code}: ${e.message}`).join(" | ").slice(0, 1800);
}

export function toFinishArgs(invoiceId: string, outcome: MyDataSubmitOutcome, startedAt: Date, finishedAt: Date): FinishArgs {
  const base = { invoiceId, startedAt, finishedAt, uid: null, mark: null, authenticationCode: null, qrUrl: null, raw: null, errorKind: null, errorMessage: null, statusCode: null, httpStatus: null } as FinishArgs;
  switch (outcome.kind) {
    case "transmitted":
      return { ...base, outcome: "transmitted", httpStatus: outcome.httpStatus, statusCode: "Success", uid: outcome.uid, mark: outcome.mark, authenticationCode: outcome.authenticationCode, qrUrl: outcome.qrUrl, raw: outcome.raw };
    case "rejected":
      return { ...base, outcome: "rejected", httpStatus: outcome.httpStatus, statusCode: outcome.statusCode, raw: outcome.raw, errorMessage: describeErrors(outcome.errors) };
    case "technical":
      return { ...base, outcome: "technical", httpStatus: outcome.httpStatus, statusCode: "TechnicalError", raw: outcome.raw, errorMessage: describeErrors(outcome.errors) };
    case "auth_failed":
      return { ...base, outcome: "auth_failed", httpStatus: outcome.httpStatus, raw: outcome.raw, errorKind: "auth", errorMessage: "AADE rejected the credentials" };
    case "not_sent":
      return { ...base, outcome: "not_sent", httpStatus: outcome.httpStatus, errorKind: outcome.errorKind, errorMessage: outcome.message };
    case "unknown":
      return { ...base, outcome: "unknown", httpStatus: outcome.httpStatus, errorKind: outcome.errorKind, errorMessage: outcome.message };
    case "unverified":
      return { ...base, outcome: "unverified", httpStatus: outcome.httpStatus, raw: outcome.raw, errorMessage: outcome.reason };
  }
}

async function persistWithRetry(ctx: IssueContext, args: FinishArgs): Promise<string> {
  const sleep = ctx.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  let lastError = "";
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      return await ctx.store.finish(args);
    } catch (err) {
      lastError = err instanceof Error ? err.message : String(err);
      if (attempt < 3) await sleep(250 * attempt);
    }
  }
  throw new MyDataPersistError(args.invoiceId, args.mark, lastError);
}

function existingResult(inv: InvoiceRecord): IssueResult | null {
  switch (inv.status) {
    case "transmitted":
    case "cancelled":
      return { status: "already_transmitted", invoiceId: inv.id, mark: inv.mark === null ? null : String(inv.mark), uid: inv.uid };
    case "submitting":
      return { status: "in_progress", invoiceId: inv.id };
    case "unknown":
      return { status: "reconciliation_required", invoiceId: inv.id, reason: "an earlier submission has an unknown outcome" };
    case "rejected":
      return { status: "rejected", invoiceId: inv.id, errors: [], statusCode: "previously_rejected" };
    case "pending":
      return null;
  }
}

export async function issueSale(ctx: IssueContext, source: SaleSource): Promise<IssueResult> {
  const env = ctx.runtime.environment;

  // 1. Environment correspondence (throws MyDataConfigError; the caller leaves the payment un-issued).
  assertPaymentMatchesEnvironment(source.paymentEnvironment, env);

  // Already handled? Answer without touching Viva or AADE again.
  const existing = await ctx.store.find(env, source.sourceType, source.sourceId);
  if (existing) {
    if (BigInt(existing.gross_cents) !== source.amountCents) {
      throw new MyDataConfigError("document_mismatch", "an existing document for this payment has a different amount");
    }
    const done = existingResult(existing);
    if (done) return done;
  }

  // 2. No surprise back-fill.
  if (ctx.issueSince === null) return { status: "skipped", reason: "issue_since is not set for this environment" };
  if (source.paidAt < ctx.issueSince) return { status: "skipped", reason: "payment is older than issue_since" };

  // 3. Fiscal rule.
  const rule = ctx.rule;
  if (!rule) return { status: "skipped", reason: `no fiscal rule for ${source.scenario}` };
  const missing = missingRuleFields(rule);
  if (missing.length > 0) return { status: "skipped", reason: `fiscal rule for ${source.scenario} is incomplete: ${missing.join(", ")}` };
  // AADE v2.0.2 section 5.2: payments with type 7 (POS / e-POS) carry a payment signature (ProvidersSignature from the provider
  // channel, or ECRToken from an ERP with a fiscal mechanism, per decision A.1155/2023). This channel cannot create either,
  // so it refuses to send such a payment instead of sending a document that AADE or an auditor would reject.
  if (rule.payment_method_type === 7) {
    return { status: "skipped", reason: "payment method type 7 (POS/e-POS) needs a provider or ECR payment signature that this channel cannot create: use Viva Fiscal for card payments" };
  }
  if (env === "live" && !rule.is_confirmed) {
    return { status: "skipped", reason: `LIVE rule for ${source.scenario} is not confirmed by the accountant` };
  }

  // 4. B2B invoices need their own document type and counterpart handling: not automated.
  if (source.invoiceRequested) {
    return { status: "manual_review", reason: "the customer asked for an invoice with VAT number; issue it manually" };
  }

  // 5. Independent verification of the payment with Viva.
  const verified = await ctx.verifyPayment(source);
  if (!verified.ok) return { status: "skipped", reason: `payment not verified: ${verified.reason}` };

  // Amounts and document fields.
  const { net, vat } = splitGross(source.amountCents, rule.vat_rate_bp as number);
  const issueDate = athensDate(source.paidAt);
  const invoiceType = rule.invoice_type as string;

  const inv =
    existing ??
    (await ctx.store.begin({
      environment: env, scenario: source.scenario, sourceType: source.sourceType, sourceId: source.sourceId,
      vat: ctx.runtime.issuerVatNumber, series: ctx.runtime.series, issueDate, invoiceType,
      net, vatCents: vat, gross: source.amountCents, email: source.email, transactionId: source.transactionId,
    }));

  if (BigInt(inv.gross_cents) !== source.amountCents) {
    throw new MyDataConfigError("document_mismatch", "an existing document for this payment has a different amount");
  }
  const early = existingResult(inv);
  if (early) return early;

  // Build and validate BEFORE claiming, so an invalid document never enters "submitting".
  let xml: string;
  try {
    xml = buildInvoicesDoc(
      {
        issuer: { vatNumber: ctx.runtime.issuerVatNumber, country: ctx.runtime.issuerCountry, branch: ctx.runtime.issuerBranch },
        series: inv.series,
        aa: String(inv.aa),
        issueDate,
        invoiceType,
        lines: [
          {
            lineNumber: 1,
            netValue: net,
            vatCategory: rule.vat_category as number,
            vatAmount: vat,
            ...(rule.vat_exemption_category !== null ? { vatExemptionCategory: rule.vat_exemption_category } : {}),
            incomeClassifications: [
              {
                ...(rule.income_classification_type ? { classificationType: rule.income_classification_type } : {}),
                classificationCategory: rule.income_classification_category as string,
                amount: net,
              },
            ],
          },
        ],
        // transactionId is deliberately NOT sent: the spec ties it to specific payment types and the
        // accountant has not confirmed that it applies. The Viva transaction id is stored in our database.
        payments: [{ type: rule.payment_method_type as number, amount: source.amountCents }],
      },
      { today: ctx.today() },
    );
  } catch (err) {
    if (err instanceof MyDataValidationError) {
      await ctx.store.noteInvalid(inv.id, err.problems.join("; "));
      return { status: "invalid", invoiceId: inv.id, problems: err.problems };
    }
    throw err;
  }

  const sha = await sha256Hex(xml);
  const claimed = await ctx.store.claim({ id: inv.id, issueDate, invoiceType, net, vatCents: vat, gross: source.amountCents, xml, sha });
  if (!claimed) return { status: "in_progress", invoiceId: inv.id };

  // From here on AADE may or may not store the document, so the result MUST be persisted.
  const sent = await ctx.client.sendInvoices(xml);
  const finishArgs = toFinishArgs(inv.id, sent.outcome, sent.startedAt, sent.finishedAt);
  await persistWithRetry(ctx, finishArgs);

  const o = sent.outcome;
  switch (o.kind) {
    case "transmitted":
      return { status: "transmitted", invoiceId: inv.id, mark: o.mark, uid: o.uid };
    case "rejected":
      return { status: "rejected", invoiceId: inv.id, errors: o.errors, statusCode: o.statusCode };
    case "auth_failed":
      return { status: "pending_retry", invoiceId: inv.id, reason: "AADE rejected the credentials" };
    case "not_sent":
      return { status: "pending_retry", invoiceId: inv.id, reason: o.message };
    default:
      return { status: "reconciliation_required", invoiceId: inv.id, reason: "the outcome at AADE is unknown" };
  }
}

/**
 * Looks an 'unknown' invoice up at AADE. Only a document that AADE itself lists is promoted to transmitted.
 * "Not found" proves nothing (AADE may not list it yet) and changes nothing: only an admin may requeue it.
 */
export async function reconcileUnknown(
  ctx: Pick<IssueContext, "client" | "store">,
  inv: InvoiceRecord,
): Promise<"reconciled" | "not_found" | "incomplete_match"> {
  const found = await ctx.client.reconcile({
    issuerVatNumber: inv.issuer_vat_number, series: inv.series, aa: String(inv.aa), issueDate: inv.issue_date,
  });
  if (!found) return "not_found";
  if (!found.uid || !found.mark) return "incomplete_match";
  const ok = await ctx.store.reconcileFound(inv.id, found.uid, found.mark);
  return ok ? "reconciled" : "not_found";
}
