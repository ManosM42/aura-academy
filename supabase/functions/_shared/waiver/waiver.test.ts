// node --experimental-strip-types --test supabase/functions/_shared/waiver/waiver.test.ts
// Pure logic with an in-memory store. Proves the rules; says nothing about whether the wording is legally sufficient.
import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { CURRENT_WAIVER_VERSION, WAIVER_WORDINGS, canonicalWaiverText, isKnownWaiverVersion, waiverSha256, waiverWording } from "./wording.ts";
import { mayGrantAccess, precheckWaiver, recordWaiver, renderWaiverConfirmation, requiresWaiver, sendWaiverConfirmation } from "./consent.ts";
import type { StoredWaiver, WaiverSource, WaiverStore } from "./consent.ts";

class MemoryStore implements WaiverStore {
  rows = new Map<string, StoredWaiver & { userId: string }>();
  records = 0;
  confirmations = 0;
  key(t: WaiverSource, id: string) { return `${t}:${id}`; }
  record(a: Parameters<WaiverStore["record"]>[0]) {
    this.records++;
    const k = this.key(a.sourceType, a.sourceId);
    const existing = this.rows.get(k);
    if (existing) {
      if (existing.userId !== a.userId || existing.textVersion !== a.version || existing.textSha256 !== a.sha256) return Promise.reject(new Error("different consent exists"));
      return Promise.resolve(existing);
    }
    const row = { id: `w${this.rows.size + 1}`, userId: a.userId, textVersion: a.version, textSha256: a.sha256, acceptedAt: new Date("2026-12-01T10:00:00Z"), confirmationSentAt: null };
    this.rows.set(k, row);
    return Promise.resolve(row);
  }
  markConfirmationSent(t: WaiverSource, id: string) {
    const row = this.rows.get(this.key(t, id));
    if (!row || row.confirmationSentAt) return Promise.resolve(false);
    row.confirmationSentAt = new Date("2026-12-01T10:05:00Z");
    this.confirmations++;
    return Promise.resolve(true);
  }
}
const CTX = { userId: "u1", sourceType: "billing_order" as const, sourceId: "o1" };
const GOOD = { version: CURRENT_WAIVER_VERSION, locale: "el", consent: true, acknowledgement: true };

describe("waiver wording", () => {
  test("every version has BOTH statements in both languages, and they differ", () => {
    for (const version of Object.keys(WAIVER_WORDINGS)) for (const locale of ["el", "en"] as const) {
      const w = waiverWording(version, locale);
      assert.ok(w.consent.length > 20 && w.acknowledgement.length > 20);
      assert.notEqual(w.consent, w.acknowledgement);
      assert.match(w.acknowledgement.toLowerCase(), locale === "el" ? /δικαίωμα υπαναχώρησης/ : /right of withdrawal/);
      assert.match(w.consent.toLowerCase(), locale === "el" ? /αμέσως/ : /immediately/);
    }
  });
  test("the hash is deterministic and changes with version, locale and wording", async () => {
    const a = await waiverSha256(CURRENT_WAIVER_VERSION, "el");
    assert.match(a, /^[0-9a-f]{64}$/);
    assert.equal(a, await waiverSha256(CURRENT_WAIVER_VERSION, "el"));
    assert.notEqual(a, await waiverSha256(CURRENT_WAIVER_VERSION, "en"));
    assert.ok(canonicalWaiverText(CURRENT_WAIVER_VERSION, "el").startsWith(CURRENT_WAIVER_VERSION));
  });
  test("the browser copy of the wording is identical to the server copy", () => {
    const grab = (path: string) => {
      const src = readFileSync(path, "utf8");
      const start = src.indexOf("export const CURRENT_WAIVER_VERSION");
      const end = src.indexOf("export function isKnownWaiverVersion");
      return src.slice(start, end);
    };
    assert.equal(grab(new URL("./wording.ts", import.meta.url).pathname), grab(new URL("../../../../src/lib/waiver-wording.ts", import.meta.url).pathname));
  });
  test("version lookup rejects anything unknown, including prototype keys", () => {
    assert.equal(isKnownWaiverVersion(CURRENT_WAIVER_VERSION), true);
    for (const v of ["", "x", "__proto__", "constructor", "toString", null, undefined, 1]) assert.equal(isKnownWaiverVersion(v), false, String(v));
  });
});

describe("recording the waiver", () => {
  test("a complete waiver is stored with the SERVER's hash", async () => {
    const store = new MemoryStore();
    const r = await recordWaiver(store, CTX, GOOD);
    assert.equal(r.ok, true);
    if (r.ok) assert.equal(r.waiver.textSha256, await waiverSha256(CURRENT_WAIVER_VERSION, "el"));
  });
  test("the browser cannot supply its own hash or text", async () => {
    const store = new MemoryStore();
    const r = await recordWaiver(store, CTX, { ...GOOD, sha256: "0".repeat(64), text: "I agree to nothing" } as never);
    assert.equal(r.ok, true);
    if (r.ok) assert.equal(r.waiver.textSha256, await waiverSha256(CURRENT_WAIVER_VERSION, "el"));
  });
  test("missing, half-ticked, unknown or malformed input is refused and nothing is stored", async () => {
    const cases: [unknown, string][] = [
      [null, "waiver_required"], [undefined, "waiver_required"], ["yes", "waiver_required"],
      [{ ...GOOD, consent: false }, "waiver_incomplete"], [{ ...GOOD, acknowledgement: false }, "waiver_incomplete"],
      [{ ...GOOD, consent: "true" }, "waiver_incomplete"], [{ ...GOOD, acknowledgement: 1 }, "waiver_incomplete"],
      [{ ...GOOD, version: "waiver-1999" }, "waiver_version_unknown"], [{ ...GOOD, version: "__proto__" }, "waiver_version_unknown"],
      [{ ...GOOD, locale: "fr" }, "waiver_locale_invalid"], [{ ...GOOD, locale: undefined }, "waiver_locale_invalid"],
    ];
    for (const [input, error] of cases) {
      const store = new MemoryStore();
      const r = await recordWaiver(store, CTX, input as never);
      assert.deepEqual(r.ok ? null : r.error, error, JSON.stringify(input));
      assert.equal(store.records, 0);
    }
  });
  test("recording twice for the same purchase gives the same row", async () => {
    const store = new MemoryStore();
    const a = await recordWaiver(store, CTX, GOOD);
    const b = await recordWaiver(store, CTX, GOOD);
    assert.ok(a.ok && b.ok);
    if (a.ok && b.ok) assert.equal(a.waiver.id, b.waiver.id);
    assert.equal(store.rows.size, 1);
  });
});

describe("precheck (no database)", () => {
  test("returns null only for a complete, known waiver; the same codes as recordWaiver otherwise", () => {
    assert.equal(precheckWaiver(GOOD), null);
    assert.equal(precheckWaiver(null), "waiver_required");
    assert.equal(precheckWaiver({ ...GOOD, consent: false }), "waiver_incomplete");
    assert.equal(precheckWaiver({ ...GOOD, version: "nope" }), "waiver_version_unknown");
    assert.equal(precheckWaiver({ ...GOOD, locale: "de" }), "waiver_locale_invalid");
  });
  test("a plan_upgrade consent is recorded like any other purchase", async () => {
    const store = new MemoryStore();
    const r = await recordWaiver(store, { userId: "u1", sourceType: "plan_upgrade", sourceId: "up1" }, GOOD);
    assert.equal(r.ok, true);
    assert.equal(store.rows.size, 1);
  });
});

describe("access gate", () => {
  test("subscription and upgrade need a stored waiver; renewal, books and seminars are not gated by it", async () => {
    assert.equal(requiresWaiver("SUBSCRIPTION"), true);
    assert.equal(requiresWaiver("UPGRADE"), true);
    for (const p of ["RENEWAL", "BOOK", "SEMINAR", "DOWNGRADE_ADJUSTMENT"] as const) assert.equal(requiresWaiver(p), false, p);
    const store = new MemoryStore();
    const r = await recordWaiver(store, CTX, GOOD);
    assert.ok(r.ok);
    assert.equal(mayGrantAccess("SUBSCRIPTION", null), false);
    assert.equal(mayGrantAccess("UPGRADE", null), false);
    assert.equal(mayGrantAccess("SUBSCRIPTION", r.ok ? r.waiver : null), true);
    assert.equal(mayGrantAccess("BOOK", null), true);
  });
});

describe("confirmation email", () => {
  const waiver: StoredWaiver = { id: "w1", textVersion: CURRENT_WAIVER_VERSION, textSha256: "a".repeat(64), acceptedAt: new Date("2026-12-01T10:00:00Z"), confirmationSentAt: null };
  const render = (locale: "el" | "en", productLabel = "Pro") => renderWaiverConfirmation({ to: "c@example.com", locale, waiver, sourceType: "billing_order", sourceId: "o1", productLabel });
  test("states both statements verbatim, the version, the date and the fingerprint, in the customer's language", () => {
    for (const locale of ["el", "en"] as const) {
      const m = render(locale);
      const w = waiverWording(CURRENT_WAIVER_VERSION, locale);
      for (const part of [w.consent, w.acknowledgement, CURRENT_WAIVER_VERSION, "2026-12-01T10:00:00.000Z", "a".repeat(64)]) {
        assert.ok(m.text.includes(part), `${locale} text lacks ${part.slice(0, 20)}`);
      }
      assert.equal(m.idempotencyKey, "waiver-confirm:billing_order:o1");
    }
  });
  test("customer-supplied text is HTML-escaped", () => {
    assert.ok(!render("en", `<script>alert(1)</script>`).html.includes("<script>"));
  });
  test("the confirmation time is set only when the mailer accepted the email", async () => {
    const mk = (kind: "sent" | "retry" | "failed") => async () =>
      kind === "sent" ? { kind, providerMessageId: "re_1" } as const : kind === "retry" ? { kind, httpStatus: 503, message: "x" } as const : { kind, httpStatus: 422, message: "x" } as const;
    for (const kind of ["retry", "failed"] as const) {
      const store = new MemoryStore();
      await recordWaiver(store, CTX, GOOD);
      assert.equal(await sendWaiverConfirmation({ store, send: mk(kind) }, render("el"), CTX), kind);
      assert.equal(store.confirmations, 0);
    }
    const store = new MemoryStore();
    await recordWaiver(store, CTX, GOOD);
    assert.equal(await sendWaiverConfirmation({ store, send: mk("sent") }, render("el"), CTX), "sent");
    assert.equal(store.confirmations, 1);
    // a second send does not move the timestamp
    await sendWaiverConfirmation({ store, send: mk("sent") }, render("el"), CTX);
    assert.equal(store.confirmations, 1);
  });
});
