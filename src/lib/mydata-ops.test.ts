// node --experimental-strip-types --test src/lib/mydata-ops.test.ts
import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { canResend, emailState, euro, invoiceActions, invoiceTone, resendNeedsNewAddress, shortId } from "./mydata-ops.ts";

describe("invoice actions mirror the database state machine", () => {
  test("only rejected can be reset and only unknown can be requeued, never both, never transmitted", () => {
    for (const s of ["pending", "submitting", "transmitted", "rejected", "unknown", "cancelled", "garbage"]) {
      const a = invoiceActions(s);
      assert.equal(a.canReset, s === "rejected", s);
      assert.equal(a.canRequeue, s === "unknown", s);
      assert.ok(!(a.canReset && a.canRequeue));
      assert.ok(a.explanation.length > 10);
    }
  });
  test("the unknown explanation warns against resending", () => {
    assert.match(invoiceActions("unknown").explanation, /Do NOT resend/);
    assert.match(invoiceActions("unknown").explanation, /REPLACES/);
  });
  test("tones", () => {
    assert.equal(invoiceTone("transmitted"), "good");
    assert.equal(invoiceTone("rejected"), "bad");
    assert.equal(invoiceTone("unknown"), "uncertain");
    assert.equal(invoiceTone("pending"), "pending");
    assert.equal(invoiceTone("cancelled"), "neutral");
  });
});

describe("email state: accepted is not delivered", () => {
  test("'sent' without a webhook confirmation is NEVER shown as delivered", () => {
    const s = emailState({ status: "sent", delivery_status: null });
    assert.notEqual(s.tone, "good");
    assert.match(s.label, /not confirmed/);
    assert.equal(emailState({ status: "sent" }).tone, "uncertain");
  });
  test("delivered only when Resend's webhook said so", () => {
    assert.deepEqual(emailState({ status: "sent", delivery_status: "delivered" }).tone, "good");
    assert.match(emailState({ status: "sent", delivery_status: "delivered" }).note, /not proof that it was read/);
  });
  test("bounces, complaints, failures and suppressions need attention and override 'sent'", () => {
    for (const d of ["bounced", "complained", "failed", "suppressed"]) {
      const s = emailState({ status: "sent", delivery_status: d });
      assert.equal(s.tone, "bad", d);
      assert.equal(s.attention, true, d);
    }
    assert.equal(emailState({ status: "sent", delivery_status: "delayed" }).tone, "pending");
  });
  test("our own statuses", () => {
    assert.equal(emailState({ status: "pending" }).tone, "pending");
    assert.equal(emailState({ status: "sending" }).tone, "pending");
    const failed = emailState({ status: "failed", last_error: "HTTP 403" });
    assert.equal(failed.tone, "bad");
    assert.equal(failed.note, "HTTP 403");
    const skipped = emailState({ status: "skipped", last_error: "no valid customer email on the payment" });
    assert.equal(skipped.attention, true);
    assert.equal(emailState({ status: "skipped" }).attention, false);
  });
});

describe("resend rules", () => {
  test("only sent or failed emails with an address; the database enforces the same", () => {
    assert.equal(canResend({ status: "sent", to_email: "a@b.gr" }), true);
    assert.equal(canResend({ status: "failed", to_email: "a@b.gr" }), true);
    for (const status of ["pending", "sending", "skipped"]) assert.equal(canResend({ status, to_email: "a@b.gr" }), false, status);
    assert.equal(canResend({ status: "sent", to_email: null }), false);
    assert.equal(canResend({ status: "sent", to_email: "" }), false);
  });
  test("a bounced or suppressed address must be corrected before resending", () => {
    assert.equal(resendNeedsNewAddress({ status: "sent", delivery_status: "bounced" }), true);
    assert.equal(resendNeedsNewAddress({ status: "sent", delivery_status: "suppressed" }), true);
    assert.equal(resendNeedsNewAddress({ status: "sent", delivery_status: "delivered" }), false);
    assert.equal(resendNeedsNewAddress({ status: "sent" }), false);
  });
});

describe("formatting", () => {
  test("euro handles cents, thousands and bad input", () => {
    assert.equal(euro(10000), "100,00 €");
    assert.equal(euro("123456"), "1.234,56 €");
    assert.equal(euro(5), "0,05 €");
    assert.equal(euro(null), "—");
    assert.equal(euro(undefined), "—");
    assert.equal(euro(""), "—");
  });
  test("shortId", () => {
    assert.equal(shortId("12345678-aaaa-bbbb-cccc-1234567890ab"), "12345678…");
    assert.equal(shortId(null), "—");
  });
});
