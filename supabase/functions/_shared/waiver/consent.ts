// Server-side recording of the waiver and the confirmation email. Pure: the database and the mailer are injected.
//
// RULES
//  * No waiver, no access: callers must not grant access to digital content without a stored consent (mayGrantAccess).
//  * The browser only sends WHICH wording version/locale it showed and the two ticks. The server recomputes the hash itself.
//  * Both statements must be ticked; one is not enough.
//  * The consent is recorded BEFORE the payment order is created, and the confirmation is sent after payment confirmation.

import { isKnownWaiverVersion, isLocale, waiverSha256, waiverWording } from "./wording.ts";
import type { Locale } from "./wording.ts";

export type WaiverSource = "billing_order" | "online_seminar_booking" | "plan_upgrade";
export type WaiverProduct = "SUBSCRIPTION" | "RENEWAL" | "UPGRADE" | "DOWNGRADE_ADJUSTMENT" | "BOOK" | "SEMINAR";

export interface StoredWaiver {
  id: string;
  textVersion: string;
  textSha256: string;
  acceptedAt: Date;
  confirmationSentAt: Date | null;
}

export interface WaiverStore {
  /** Idempotent: the same purchase twice returns the same row; a different version for the same purchase is an error. */
  record(a: { userId: string; sourceType: WaiverSource; sourceId: string; version: string; sha256: string }): Promise<StoredWaiver>;
  markConfirmationSent(sourceType: WaiverSource, sourceId: string): Promise<boolean>;
}

export type WaiverError = "waiver_required" | "waiver_incomplete" | "waiver_version_unknown" | "waiver_locale_invalid";

/**
 * Products that need the waiver for the owner's no-refund rule to be defensible. RENEWAL is deliberately NOT listed:
 * a renewal is charged without the customer present, so a fresh consent cannot be collected. Whether the original consent
 * covers renewals is a legal question for the lawyer (see docs/REFUND_POLICY_DIGITAL.md).
 */
const NEEDS_WAIVER: readonly WaiverProduct[] = ["SUBSCRIPTION", "UPGRADE"];

export function requiresWaiver(product: WaiverProduct): boolean {
  return NEEDS_WAIVER.includes(product);
}

export interface WaiverInput {
  version?: unknown;
  locale?: unknown;
  consent?: unknown;
  acknowledgement?: unknown;
}

/**
 * Pure check of what the browser sent, with no database: null means "acceptable", otherwise the error code.
 * Lets a checkout function reject BEFORE it creates an order.
 */
export function precheckWaiver(input: WaiverInput | null | undefined): WaiverError | null {
  if (!input || typeof input !== "object") return "waiver_required";
  if (input.consent !== true || input.acknowledgement !== true) return "waiver_incomplete";
  if (!isKnownWaiverVersion(input.version)) return "waiver_version_unknown";
  if (!isLocale(input.locale)) return "waiver_locale_invalid";
  return null;
}

export async function recordWaiver(
  store: WaiverStore,
  ctx: { userId: string; sourceType: WaiverSource; sourceId: string },
  input: WaiverInput | null | undefined,
): Promise<{ ok: true; waiver: StoredWaiver; locale: Locale } | { ok: false; error: WaiverError }> {
  const problem = precheckWaiver(input);
  if (problem) return { ok: false, error: problem };
  const checked = input as WaiverInput & { version: string; locale: Locale };
  const sha256 = await waiverSha256(checked.version, checked.locale);
  const waiver = await store.record({ userId: ctx.userId, sourceType: ctx.sourceType, sourceId: ctx.sourceId, version: checked.version, sha256 });
  return { ok: true, waiver, locale: checked.locale };
}

/** Access to digital content may start only when a consent exists for THIS purchase (and the product needs one). */
export function mayGrantAccess(product: WaiverProduct, waiver: StoredWaiver | null): boolean {
  if (!requiresWaiver(product)) return true;
  return waiver !== null;
}

// ------------------------------------------------------------------ confirmation email (durable medium)

export interface WaiverEmail {
  to: string;
  subject: string;
  html: string;
  text: string;
  idempotencyKey: string;
}

export type MailResult =
  | { kind: "sent"; providerMessageId: string }
  | { kind: "retry"; httpStatus: number | null; message: string }
  | { kind: "failed"; httpStatus: number; message: string };

const ESC: Readonly<Record<string, string>> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ESC[c] ?? c);

export function renderWaiverConfirmation(a: {
  to: string;
  locale: Locale;
  waiver: StoredWaiver;
  sourceType: WaiverSource;
  sourceId: string;
  productLabel: string;
}): WaiverEmail {
  const w = waiverWording(a.waiver.textVersion, a.locale);
  const el = a.locale === "el";
  const when = a.waiver.acceptedAt.toISOString();
  const subject = el ? "Επιβεβαίωση συναίνεσης για ψηφιακό περιεχόμενο — AURA Academy" : "Confirmation of your consent for digital content — AURA Academy";
  const intro = el
    ? `Επιβεβαιώνουμε ότι, πριν την πληρωμή σας για «${a.productLabel}», δηλώσατε τα εξής:`
    : `We confirm that, before your payment for "${a.productLabel}", you stated the following:`;
  const meta = el
    ? `Έκδοση κειμένου: ${a.waiver.textVersion} · Ημερομηνία: ${when} · Αποτύπωμα (SHA-256): ${a.waiver.textSha256}`
    : `Wording version: ${a.waiver.textVersion} · Date: ${when} · Fingerprint (SHA-256): ${a.waiver.textSha256}`;
  const text = [intro, "", `1. ${w.consent}`, `2. ${w.acknowledgement}`, "", meta].join("\n");
  const html =
    `<div style="font-family:Arial,Helvetica,sans-serif;max-width:560px;margin:0 auto;color:#111">` +
    `<p>${esc(intro)}</p><ol><li>${esc(w.consent)}</li><li>${esc(w.acknowledgement)}</li></ol>` +
    `<p style="font-size:12px;color:#555">${esc(meta)}</p></div>`;
  return { to: a.to, subject, html, text, idempotencyKey: `waiver-confirm:${a.sourceType}:${a.sourceId}` };
}

/** Sends the confirmation and records it ONLY when the mailer accepted it. A failure leaves the timestamp empty for a retry. */
export async function sendWaiverConfirmation(
  deps: { store: WaiverStore; send: (email: WaiverEmail) => Promise<MailResult> },
  email: WaiverEmail,
  ref: { sourceType: WaiverSource; sourceId: string },
): Promise<"sent" | "retry" | "failed"> {
  const r = await deps.send(email);
  if (r.kind !== "sent") return r.kind;
  await deps.store.markConfirmationSent(ref.sourceType, ref.sourceId);
  return "sent";
}
