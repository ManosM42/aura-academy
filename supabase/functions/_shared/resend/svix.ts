// Verification of Svix-signed webhooks (Resend delivers its webhooks through Svix). Runtime-neutral, pure.
//
// Scheme (Resend / Svix documentation): headers svix-id, svix-timestamp, svix-signature; the signing secret starts with "whsec_" followed by
// base64; the signed content is  `${svix-id}.${svix-timestamp}.${raw body}`; the signature is base64(HMAC-SHA256(secret bytes, content));
// the header may hold several space-separated signatures of the form "v1,<base64>" and any one that matches is valid; a delivery whose
// timestamp is more than 5 minutes away from now is rejected (replay protection).
//
// The RAW body must be passed: re-serialising parsed JSON changes the bytes and the signature no longer matches.

export type SvixFailure = "missing_headers" | "bad_secret" | "bad_timestamp" | "stale" | "no_match";
export type SvixResult = { ok: true } | { ok: false; reason: SvixFailure };

export interface SvixInput {
  /** Signing secret as shown in the Resend dashboard, e.g. "whsec_...". */
  secret: string;
  id: string | null;
  timestamp: string | null;
  signature: string | null;
  /** The request body exactly as received. */
  body: string;
  nowMs: number;
  toleranceSeconds?: number;
}

export const DEFAULT_TOLERANCE_SECONDS = 300;

function base64ToBytes(b64: string): Uint8Array | null {
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(b64) || b64.length % 4 !== 0) return null;
  try {
    const bin = atob(b64);
    return Uint8Array.from(bin, (c) => c.charCodeAt(0));
  } catch {
    return null;
  }
}

function bytesToBase64(bytes: Uint8Array): string {
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s);
}

/** Constant-time comparison of two strings of any length. */
function safeEqual(a: string, b: string): boolean {
  const ea = new TextEncoder().encode(a);
  const eb = new TextEncoder().encode(b);
  let diff = ea.length ^ eb.length;
  const n = Math.max(ea.length, eb.length);
  for (let i = 0; i < n; i++) diff |= (ea[i] ?? 0) ^ (eb[i] ?? 0);
  return diff === 0;
}

export async function expectedSignature(secretBytes: Uint8Array, id: string, timestamp: string, body: string): Promise<string> {
  const key = await crypto.subtle.importKey("raw", secretBytes as unknown as ArrayBuffer, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const mac = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(`${id}.${timestamp}.${body}`));
  return bytesToBase64(new Uint8Array(mac));
}

export async function verifySvix(input: SvixInput): Promise<SvixResult> {
  const { secret, id, timestamp, signature, body } = input;
  if (!id || !timestamp || !signature) return { ok: false, reason: "missing_headers" };

  const raw = secret.startsWith("whsec_") ? secret.slice("whsec_".length) : secret;
  const secretBytes = base64ToBytes(raw);
  if (!secretBytes || secretBytes.length === 0) return { ok: false, reason: "bad_secret" };

  if (!/^\d{1,12}$/.test(timestamp)) return { ok: false, reason: "bad_timestamp" };
  const tolerance = input.toleranceSeconds ?? DEFAULT_TOLERANCE_SECONDS;
  if (Math.abs(input.nowMs / 1000 - Number(timestamp)) > tolerance) return { ok: false, reason: "stale" };

  const expected = await expectedSignature(secretBytes, id, timestamp, body);
  for (const part of signature.split(" ")) {
    const comma = part.indexOf(",");
    if (comma < 0) continue;
    if (part.slice(0, comma) !== "v1") continue; // other versions are ignored
    if (safeEqual(part.slice(comma + 1), expected)) return { ok: true };
  }
  return { ok: false, reason: "no_match" };
}
