// Decides when the waiver confirmation email may be sent. Pure and unit-tested. The database and the mailer live in waiver-sweep.
//
// The confirmation (Directive 2011/83/EU art. 8(7)) must reach the customer on a durable medium. It is sent only after the purchase it
// refers to is PAID, so a customer whose payment failed never receives a "confirmation" of something that did not happen.

import { WAIVER_WORDINGS, waiverSha256 } from "./wording.ts";
import type { Locale } from "./wording.ts";
import type { WaiverSource } from "./consent.ts";

export interface PendingConsent {
  id: string;
  userId: string;
  sourceType: WaiverSource;
  sourceId: string;
  textVersion: string;
  textSha256: string;
  acceptedAt: Date;
}

export interface PaidUpgradeOrder {
  planId: string;
  paidAt: Date;
}

export interface ConsentFacts {
  /** The order a billing_order consent refers to. */
  order?: { userId: string; status: string; planId: string } | null;
  /** Paid upgrade orders of the same user (for plan_upgrade consents, which are not linked to an order id). */
  paidUpgrades?: readonly PaidUpgradeOrder[];
}

export type ConfirmationDecision =
  | { send: true; planId: string }
  | { send: false; reason: "expired" | "not_paid_yet" | "unsupported_source" | "order_mismatch" };

/** After this long without a paid purchase, stop trying (the purchase evidently did not happen). */
export const MAX_AGE_DAYS = 14;
/** An upgrade payment counts for a consent if it was paid within this window after the consent. */
export const UPGRADE_WINDOW_MS = 2 * 60 * 60 * 1000;

export function confirmationDecision(c: PendingConsent, facts: ConsentFacts, now: Date): ConfirmationDecision {
  if (now.getTime() - c.acceptedAt.getTime() > MAX_AGE_DAYS * 86_400_000) return { send: false, reason: "expired" };

  if (c.sourceType === "billing_order") {
    const o = facts.order;
    if (!o) return { send: false, reason: "not_paid_yet" };
    if (o.userId !== c.userId) return { send: false, reason: "order_mismatch" };
    return o.status === "paid" ? { send: true, planId: o.planId } : { send: false, reason: "not_paid_yet" };
  }

  if (c.sourceType === "plan_upgrade") {
    const hit = (facts.paidUpgrades ?? [])
      .filter((u) => u.paidAt.getTime() >= c.acceptedAt.getTime() && u.paidAt.getTime() <= c.acceptedAt.getTime() + UPGRADE_WINDOW_MS)
      .sort((a, b) => a.paidAt.getTime() - b.paidAt.getTime())[0];
    return hit ? { send: true, planId: hit.planId } : { send: false, reason: "not_paid_yet" };
  }

  return { send: false, reason: "unsupported_source" };
}

/** The wording is stored by version and hash only; the language is recovered by recomputing the hash for each language. */
export async function localeOfConsent(version: string, sha256: string): Promise<Locale | null> {
  if (!Object.prototype.hasOwnProperty.call(WAIVER_WORDINGS, version)) return null;
  for (const locale of ["el", "en"] as const) if ((await waiverSha256(version, locale)) === sha256) return locale;
  return null;
}
