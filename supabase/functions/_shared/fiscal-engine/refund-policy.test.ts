// node --experimental-strip-types --test supabase/functions/_shared/fiscal-engine/refund-policy.test.ts
// Pure logic. A pass shows the policy follows its rules; it does not prove the rules satisfy Greek consumer law.
import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { recommendRefund } from "./refund-policy.ts";
import type { RefundContext, RefundPolicyConfig, WaiverConsent } from "./refund-policy.ts";

const CONFIG: RefundPolicyConfig = {
  version: "policy-test-1",
  products: {
    SUBSCRIPTION: { content: "DIGITAL_CONTENT", noRefundAfterAccess: true },
    RENEWAL: { content: "DIGITAL_CONTENT", noRefundAfterAccess: true },
    UPGRADE: { content: "DIGITAL_CONTENT", noRefundAfterAccess: true },
    BOOK: { content: "PHYSICAL_GOODS", noRefundAfterAccess: false },
    SEMINAR: { content: "LIVE_EVENT", noRefundAfterAccess: false },
  },
};
const T0 = new Date("2026-11-20T10:00:00Z");
const ACCESS = new Date("2026-11-20T10:05:00Z");
const consent = (over: Partial<WaiverConsent> = {}): WaiverConsent => ({
  acceptedAt: T0, textVersion: "waiver-v1", coversConsentAndAcknowledgement: true, confirmationSentAt: new Date("2026-11-20T10:06:00Z"), ...over,
});
const ctx = (over: Partial<RefundContext> = {}): RefundContext => ({
  product: "SUBSCRIPTION", reason: "CUSTOMER_WITHDRAWAL", accessGrantedAt: ACCESS, consent: consent(), validTextVersions: ["waiver-v1"], ...over,
});

describe("refund policy: digital content", () => {
  test("access granted + fully evidenced waiver: refund is refused, with the evidence stated", () => {
    const r = recommendRefund(ctx(), CONFIG);
    assert.equal(r.outcome, "DENIED_WITHDRAWAL_WAIVED");
    assert.match(r.reasons.join(" "), /waiver-v1/);
    assert.equal(r.policyVersion, "policy-test-1");
  });
  test("no access yet: the withdrawal right is intact, refund allowed", () => {
    assert.equal(recommendRefund(ctx({ accessGrantedAt: null, consent: null }), CONFIG).outcome, "ALLOWED");
  });
  test("access granted but NO consent record: never refused automatically", () => {
    const r = recommendRefund(ctx({ consent: null }), CONFIG);
    assert.equal(r.outcome, "REVIEW_REQUIRED");
    assert.match(r.reasons.join(" "), /NO record/);
  });
  test("each defect in the evidence turns the refusal into a review", () => {
    const defects: Partial<RefundContext>[] = [
      { consent: consent({ coversConsentAndAcknowledgement: false }) },
      { consent: consent({ textVersion: "waiver-v0" }) },
      { consent: consent({ acceptedAt: new Date("2026-11-20T10:30:00Z") }) }, // after access
      { consent: consent({ confirmationSentAt: null }) },
    ];
    for (const d of defects) {
      const r = recommendRefund(ctx(d), CONFIG);
      assert.equal(r.outcome, "REVIEW_REQUIRED", JSON.stringify(d));
      assert.match(r.reasons.join(" "), /waiver not evidenced/);
    }
  });
  test("renewals and upgrades follow the same rule", () => {
    for (const product of ["RENEWAL", "UPGRADE"] as const) assert.equal(recommendRefund(ctx({ product }), CONFIG).outcome, "DENIED_WITHDRAWAL_WAIVED");
  });
});

describe("refund policy: everything else", () => {
  test("a duplicate charge is always returned, even after access", () => {
    assert.equal(recommendRefund(ctx({ reason: "DUPLICATE_CHARGE" }), CONFIG).outcome, "ALLOWED");
    assert.equal(recommendRefund(ctx({ reason: "DUPLICATE_CHARGE", consent: consent() }), CONFIG).outcome, "ALLOWED");
  });
  test("a technical failure with no access is returned; with access it is reviewed", () => {
    assert.equal(recommendRefund(ctx({ reason: "TECHNICAL_FAILURE_NO_ACCESS", accessGrantedAt: null }), CONFIG).outcome, "ALLOWED");
    assert.equal(recommendRefund(ctx({ reason: "TECHNICAL_FAILURE_NO_ACCESS" }), CONFIG).outcome, "REVIEW_REQUIRED");
  });
  test("legal obligation and goodwill are always an administrator's decision", () => {
    assert.equal(recommendRefund(ctx({ reason: "LEGAL_OBLIGATION" }), CONFIG).outcome, "REVIEW_REQUIRED");
    assert.equal(recommendRefund(ctx({ reason: "GOODWILL" }), CONFIG).outcome, "REVIEW_REQUIRED");
  });
  test("physical books keep the withdrawal right: never refused automatically", () => {
    const r = recommendRefund(ctx({ product: "BOOK", accessGrantedAt: null, consent: null }), CONFIG);
    assert.equal(r.outcome, "REVIEW_REQUIRED");
    assert.match(r.reasons.join(" "), /physical goods/);
  });
  test("dated online events are reviewed, not assumed exempt", () => {
    assert.equal(recommendRefund(ctx({ product: "SEMINAR" }), CONFIG).outcome, "REVIEW_REQUIRED");
  });
  test("an unconfigured product, or one not marked non-refundable, is reviewed", () => {
    assert.equal(recommendRefund(ctx({ product: "DOWNGRADE_ADJUSTMENT" }), CONFIG).outcome, "REVIEW_REQUIRED");
    const cfg: RefundPolicyConfig = { ...CONFIG, products: { SUBSCRIPTION: { content: "DIGITAL_CONTENT", noRefundAfterAccess: false } } };
    assert.equal(recommendRefund(ctx(), cfg).outcome, "REVIEW_REQUIRED");
  });
  test("a DENIED result is only possible for digital content with complete evidence (exhaustive check)", () => {
    const products = ["SUBSCRIPTION", "RENEWAL", "UPGRADE", "DOWNGRADE_ADJUSTMENT", "BOOK", "SEMINAR"] as const;
    const reasons = ["CUSTOMER_WITHDRAWAL", "DUPLICATE_CHARGE", "TECHNICAL_FAILURE_NO_ACCESS", "LEGAL_OBLIGATION", "GOODWILL"] as const;
    for (const product of products) for (const reason of reasons) for (const access of [null, ACCESS]) for (const c of [null, consent(), consent({ confirmationSentAt: null })]) {
      const r = recommendRefund(ctx({ product, reason, accessGrantedAt: access, consent: c }), CONFIG);
      if (r.outcome === "DENIED_WITHDRAWAL_WAIVED") {
        assert.equal(reason, "CUSTOMER_WITHDRAWAL");
        assert.ok(["SUBSCRIPTION", "RENEWAL", "UPGRADE"].includes(product));
        assert.ok(access !== null && c !== null && c.confirmationSentAt !== null && c.coversConsentAndAcknowledgement);
      }
    }
  });
});
