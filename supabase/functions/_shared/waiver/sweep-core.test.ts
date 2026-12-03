// node --experimental-strip-types --test supabase/functions/_shared/waiver/sweep-core.test.ts
import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { CURRENT_WAIVER_VERSION, waiverSha256 } from "./wording.ts";
import { MAX_AGE_DAYS, confirmationDecision, localeOfConsent } from "./sweep-core.ts";
import type { PendingConsent } from "./sweep-core.ts";

const NOW = new Date("2026-12-10T12:00:00Z");
const consent = (over: Partial<PendingConsent> = {}): PendingConsent => ({
  id: "w1", userId: "u1", sourceType: "billing_order", sourceId: "o1", textVersion: CURRENT_WAIVER_VERSION,
  textSha256: "x", acceptedAt: new Date("2026-12-10T10:00:00Z"), ...over,
});

describe("when the confirmation may be sent", () => {
  test("a billing_order consent is confirmed only once that order is PAID and belongs to the same user", () => {
    assert.deepEqual(confirmationDecision(consent(), { order: { userId: "u1", status: "paid", planId: "mid" } }, NOW), { send: true, planId: "mid" });
    for (const status of ["pending", "failed", "expired"]) {
      assert.deepEqual(confirmationDecision(consent(), { order: { userId: "u1", status, planId: "mid" } }, NOW), { send: false, reason: "not_paid_yet" }, status);
    }
    assert.deepEqual(confirmationDecision(consent(), { order: null }, NOW), { send: false, reason: "not_paid_yet" });
    assert.deepEqual(confirmationDecision(consent(), { order: { userId: "someone-else", status: "paid", planId: "mid" } }, NOW), { send: false, reason: "order_mismatch" });
  });
  test("a plan_upgrade consent needs a paid upgrade by the same user within two hours AFTER the consent", () => {
    const c = consent({ sourceType: "plan_upgrade" });
    const at = (iso: string) => ({ planId: "high", paidAt: new Date(iso) });
    assert.deepEqual(confirmationDecision(c, { paidUpgrades: [at("2026-12-10T10:30:00Z")] }, NOW), { send: true, planId: "high" });
    assert.equal(confirmationDecision(c, { paidUpgrades: [at("2026-12-10T09:59:00Z")] }, NOW).send, false); // before the consent
    assert.equal(confirmationDecision(c, { paidUpgrades: [at("2026-12-10T12:30:00Z")] }, NOW).send, false); // too late
    assert.equal(confirmationDecision(c, { paidUpgrades: [] }, NOW).send, false);
    assert.equal(confirmationDecision(c, {}, NOW).send, false);
  });
  test("it takes the earliest matching payment", () => {
    const c = consent({ sourceType: "plan_upgrade" });
    const d = confirmationDecision(c, { paidUpgrades: [{ planId: "high", paidAt: new Date("2026-12-10T11:00:00Z") }, { planId: "mid", paidAt: new Date("2026-12-10T10:10:00Z") }] }, NOW);
    assert.deepEqual(d, { send: true, planId: "mid" });
  });
  test("a consent that never led to a payment stops being retried after the time limit", () => {
    const old = consent({ acceptedAt: new Date(NOW.getTime() - (MAX_AGE_DAYS * 86_400_000 + 1)) });
    assert.deepEqual(confirmationDecision(old, { order: { userId: "u1", status: "paid", planId: "mid" } }, NOW), { send: false, reason: "expired" });
  });
  test("other sources are not handled here", () => {
    assert.deepEqual(confirmationDecision(consent({ sourceType: "online_seminar_booking" }), {}, NOW), { send: false, reason: "unsupported_source" });
  });
});

describe("recovering the language of a stored consent", () => {
  test("by recomputing the hash", async () => {
    assert.equal(await localeOfConsent(CURRENT_WAIVER_VERSION, await waiverSha256(CURRENT_WAIVER_VERSION, "el")), "el");
    assert.equal(await localeOfConsent(CURRENT_WAIVER_VERSION, await waiverSha256(CURRENT_WAIVER_VERSION, "en")), "en");
  });
  test("an unknown version or a hash that matches neither language gives null", async () => {
    assert.equal(await localeOfConsent("waiver-1999", "a".repeat(64)), null);
    assert.equal(await localeOfConsent(CURRENT_WAIVER_VERSION, "a".repeat(64)), null);
    assert.equal(await localeOfConsent("__proto__", "a".repeat(64)), null);
  });
});
