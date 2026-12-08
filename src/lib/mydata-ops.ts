// Pure helpers for the myDATA operations panel: which buttons are allowed for which status, and how an email's two statuses are shown.
// No imports, so it is unit-tested with Node. The rules mirror the database (mydata_invoice_guard, mydata_request_resend,
// mydata_reset_rejected, mydata_requeue_unknown): the database is the real authority, this only decides what to OFFER.

export type Tone = "good" | "pending" | "bad" | "uncertain" | "neutral";

export type InvoiceStatus = "pending" | "submitting" | "transmitted" | "rejected" | "unknown" | "cancelled";

export function invoiceTone(status: string): Tone {
  switch (status) {
    case "transmitted": return "good";
    case "pending": case "submitting": return "pending";
    case "rejected": return "bad";
    case "unknown": return "uncertain";
    default: return "neutral";
  }
}

export interface InvoiceActions {
  /** rejected -> pending, after the cause was fixed. */
  canReset: boolean;
  /** unknown -> pending. ONLY after the admin checked AADE and the document is not there. */
  canRequeue: boolean;
  /** What the status means, in plain words. */
  explanation: string;
}

export function invoiceActions(status: string): InvoiceActions {
  switch (status) {
    case "transmitted": return { canReset: false, canRequeue: false, explanation: "Accepted by AADE: it has a MARK and a UID. It can never be edited or deleted." };
    case "pending": return { canReset: false, canRequeue: false, explanation: "Not sent yet, or AADE could not be reached. It is retried automatically with the SAME number." };
    case "submitting": return { canReset: false, canRequeue: false, explanation: "Being sent right now. If it stays here, the sweep marks it unknown after 15 minutes." };
    case "rejected": return { canReset: true, canRequeue: false, explanation: "AADE refused the content. Fix the cause (settings, rule, customer data), then reset it to pending. It is never resent automatically." };
    case "unknown": return { canReset: false, canRequeue: true, explanation: "The outcome at AADE is unknown. Do NOT resend: a resubmission with the same number REPLACES an earlier document. The sweep asks AADE; if it is still unknown, check the myDATA portal yourself." };
    case "cancelled": return { canReset: false, canRequeue: false, explanation: "Cancelled. It stays in the record." };
    default: return { canReset: false, canRequeue: false, explanation: "Unknown status." };
  }
}

export interface EmailRow {
  status: string;
  delivery_status?: string | null;
  to_email?: string | null;
  last_error?: string | null;
}

export interface EmailState {
  label: string;
  tone: Tone;
  /** An administrator should look at it. */
  attention: boolean;
  note: string;
}

/**
 * "sent" only means Resend ACCEPTED the message. The real outcome is delivery_status, reported later by Resend's webhook.
 * A message is shown as delivered ONLY when the webhook said so.
 */
export function emailState(row: EmailRow): EmailState {
  const d = row.delivery_status ?? null;
  if (d === "bounced") return { label: "bounced", tone: "bad", attention: true, note: "The recipient's server rejected it. Check the address." };
  if (d === "complained") return { label: "marked as spam", tone: "bad", attention: true, note: "The recipient reported it as spam." };
  if (d === "failed") return { label: "failed", tone: "bad", attention: true, note: "Resend could not send it." };
  if (d === "suppressed") return { label: "suppressed", tone: "bad", attention: true, note: "Resend did not send it: the address is on a suppression list." };
  if (d === "delayed") return { label: "delayed", tone: "pending", attention: false, note: "The recipient's server has not accepted it yet. Resend keeps trying." };
  if (d === "delivered") return { label: "delivered", tone: "good", attention: false, note: "Accepted by the recipient's mail server (not proof that it was read)." };

  switch (row.status) {
    case "sent": return { label: "accepted, delivery not confirmed", tone: "uncertain", attention: false, note: "Resend accepted it. No delivery confirmation yet (is the Resend webhook set up?)." };
    case "pending": return { label: "queued", tone: "pending", attention: false, note: "Waiting to be sent." };
    case "sending": return { label: "sending", tone: "pending", attention: false, note: "Being sent right now." };
    case "failed": return { label: "send failed", tone: "bad", attention: true, note: row.last_error ?? "Sending failed." };
    case "skipped": return { label: "not sent", tone: "neutral", attention: !!row.last_error, note: row.last_error ?? "Skipped." };
    default: return { label: row.status, tone: "neutral", attention: false, note: "" };
  }
}

/** Mirrors mydata_request_resend: only sent or failed emails with an address. A bounced one is resent only after the address is fixed. */
export function canResend(row: EmailRow): boolean {
  return (row.status === "sent" || row.status === "failed") && !!row.to_email;
}

/** An address must be fixed before resending when the delivery itself failed. */
export function resendNeedsNewAddress(row: EmailRow): boolean {
  return row.delivery_status === "bounced" || row.delivery_status === "suppressed";
}

export function shortId(id: string | null | undefined): string {
  return id ? `${id.slice(0, 8)}…` : "—";
}

export function euro(cents: number | string | null | undefined): string {
  if (cents === null || cents === undefined || cents === "") return "—";
  const n = BigInt(String(cents));
  const whole = (n / 100n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return `${whole},${(n % 100n).toString().padStart(2, "0")} €`;
}
