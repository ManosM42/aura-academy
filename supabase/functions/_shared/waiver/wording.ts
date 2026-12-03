// Versioned wording of the waiver of the right of withdrawal for digital content. Runtime-neutral.
// KEEP IN SYNC with src/lib/waiver-wording.ts: a test compares the two. The browser shows this text and the server stores its
// SHA-256, so the exact words the customer saw can be proven later.
//
// DRAFT: this wording is a proposal for a lawyer to review. It is not legal advice. A new wording is a NEW version:
// an old version is never edited, because consents already given refer to it.

export type Locale = "el" | "en";

export interface WaiverWording {
  /** Express request that performance (access to the digital content) starts immediately. */
  consent: string;
  /** Acknowledgement that, once access is granted, the right of withdrawal is lost. */
  acknowledgement: string;
}

export const CURRENT_WAIVER_VERSION = "waiver-2026-12-v1";

export const WAIVER_WORDINGS: Readonly<Record<string, Readonly<Record<Locale, WaiverWording>>>> = Object.freeze({
  "waiver-2026-12-v1": Object.freeze({
    el: Object.freeze({
      consent: "Ζητώ ρητά να ξεκινήσει αμέσως η παροχή του ψηφιακού περιεχομένου (βίντεο) μετά την πληρωμή μου.",
      acknowledgement: "Αναγνωρίζω ότι, από τη στιγμή που μου δοθεί πρόσβαση, χάνω το δικαίωμα υπαναχώρησης και δεν δικαιούμαι επιστροφή.",
    }),
    en: Object.freeze({
      consent: "I expressly request that the supply of the digital content (videos) begins immediately after my payment.",
      acknowledgement: "I acknowledge that, once I am given access, I lose my right of withdrawal and I am not entitled to a refund.",
    }),
  }),
});

export function isKnownWaiverVersion(version: unknown): version is string {
  return typeof version === "string" && Object.prototype.hasOwnProperty.call(WAIVER_WORDINGS, version);
}

export function isLocale(value: unknown): value is Locale {
  return value === "el" || value === "en";
}

export function waiverWording(version: string, locale: Locale): WaiverWording {
  const byLocale = WAIVER_WORDINGS[version];
  if (!byLocale) throw new Error(`unknown waiver version ${version}`);
  return byLocale[locale];
}

/** Canonical text that is hashed: version, locale and both statements, so neither can change without changing the hash. */
export function canonicalWaiverText(version: string, locale: Locale): string {
  const w = waiverWording(version, locale);
  return `${version}\n${locale}\nCONSENT: ${w.consent}\nACKNOWLEDGEMENT: ${w.acknowledgement}`;
}

export async function waiverSha256(version: string, locale: Locale): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(canonicalWaiverText(version, locale)));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}
