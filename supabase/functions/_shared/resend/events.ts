// Maps Resend email events to a delivery status, and says whether an event may replace the status already stored.
// Events can arrive late, twice and out of order, so a status only ever moves "up" in this order.
//
// "sent" in our database means: Resend ACCEPTED the message. It does NOT mean delivered. Only email.delivered does.
//
// The authoritative copy of the ranking is the SQL function public.mydata_record_email_event (migration 20261129130000).
// This file mirrors it so it can be unit-tested and documented: keep the two in step.

export type DeliveryStatus = "delayed" | "delivered" | "complained" | "bounced" | "failed" | "suppressed";

const BY_EVENT: Readonly<Record<string, DeliveryStatus>> = Object.freeze({
  "email.delivery_delayed": "delayed",
  "email.delivered": "delivered",
  "email.complained": "complained",
  "email.bounced": "bounced",
  "email.failed": "failed",
  "email.suppressed": "suppressed",
});

/** Higher wins. delayed < delivered < complained < bounced = failed = suppressed. */
const RANK: Readonly<Record<DeliveryStatus, number>> = Object.freeze({
  delayed: 1, delivered: 2, complained: 3, bounced: 4, failed: 4, suppressed: 4,
});

export function statusForEvent(eventType: string): DeliveryStatus | null {
  return Object.prototype.hasOwnProperty.call(BY_EVENT, eventType) ? BY_EVENT[eventType] : null;
}

export function mayReplace(current: DeliveryStatus | null, next: DeliveryStatus): boolean {
  return current === null || RANK[next] >= RANK[current];
}

/** Problems an administrator should look at. */
export function needsAttention(status: DeliveryStatus | null): boolean {
  return status === "bounced" || status === "complained" || status === "failed" || status === "suppressed";
}
