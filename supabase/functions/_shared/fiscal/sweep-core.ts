// Pure helpers for fiscal-sweep (the scheduled trigger of the Viva Fiscal path). Runtime-neutral, unit-tested.
//
// The sweep never decides anything fiscal. It only finds payments that Viva already confirmed (status "paid", set by the
// verified Viva path) and that have no fiscal document yet, and hands each one to fiscal-issue-sale, which is idempotent.

export type SweepSource = "billing_order" | "book_order" | "online_seminar_booking";

export interface SweepCandidate {
  source: SweepSource;
  id: string;
}

export interface ExistingDocument {
  receipt_reference: string;
  status: string;
}

export const SWEEP_SOURCES: readonly SweepSource[] = ["billing_order", "book_order", "online_seminar_booking"];

/**
 * The scheduled Viva path may run only when the singleton configuration explicitly selects it.
 * Unknown, missing, or unreadable configuration must never silently enable issuance.
 */
export function vivaFiscalSweepDecision(channel: unknown): "run" | "skip" | "invalid" {
  if (channel === "viva_fiscalisation") return "run";
  if (channel === "none" || channel === "mydata") return "skip";
  return "invalid";
}

/** Same reference format fiscal-issue-sale stores in fiscal_documents.receipt_reference. */
export function referenceFor(source: SweepSource, id: string): string {
  return `${source}:${id}`;
}

/** Viva payment environment that corresponds to a fiscal environment. */
export function paymentEnvironmentFor(fiscalEnvironment: string): "sandbox" | "production" | null {
  if (fiscalEnvironment === "demo") return "sandbox";
  if (fiscalEnvironment === "live") return "production";
  return null;
}

/**
 * Candidates that still need a call to fiscal-issue-sale: no document yet, or a document still 'pending'
 * (an earlier attempt could not reach Viva). Documents that are signed, submitting, rejected, unknown or unverified are
 * never touched: the first two are done or in flight, the others need a human or reconciliation.
 */
export function pickTargets(
  candidates: readonly SweepCandidate[],
  documents: readonly ExistingDocument[],
  limit: number,
): SweepCandidate[] {
  const byRef = new Map(documents.map((d) => [d.receipt_reference, d.status]));
  const out: SweepCandidate[] = [];
  const seen = new Set<string>();
  for (const c of candidates) {
    const ref = referenceFor(c.source, c.id);
    if (seen.has(ref)) continue;
    seen.add(ref);
    const status = byRef.get(ref);
    if (status === undefined || status === "pending") out.push(c);
    if (out.length >= limit) break;
  }
  return out;
}

/** FISCAL_ISSUE_SINCE must be an explicit ISO timestamp. Missing or invalid means: issue nothing. */
export function parseIssueSince(raw: string | undefined | null): Date | null {
  if (!raw || !/^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}:\d{2}(\.\d+)?Z)?$/.test(raw.trim())) return null;
  const d = new Date(raw.trim().length === 10 ? `${raw.trim()}T00:00:00Z` : raw.trim());
  return Number.isNaN(d.getTime()) ? null : d;
}
