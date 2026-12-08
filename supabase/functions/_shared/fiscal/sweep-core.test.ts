// node --experimental-strip-types --test supabase/functions/_shared/fiscal/sweep-core.test.ts
import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { paymentEnvironmentFor, parseIssueSince, pickTargets, referenceFor, vivaFiscalSweepDecision } from "./sweep-core.ts";

const c = (id: string, source: "billing_order" | "book_order" | "online_seminar_booking" = "book_order") => ({ source, id });

describe("fiscal-sweep selection", () => {
  test("only payments without a document, or with a pending one, are handed over", () => {
    const docs = [
      { receipt_reference: referenceFor("book_order", "a"), status: "signed" },
      { receipt_reference: referenceFor("book_order", "b"), status: "pending" },
      { receipt_reference: referenceFor("book_order", "d"), status: "rejected" },
      { receipt_reference: referenceFor("book_order", "e"), status: "unknown" },
      { receipt_reference: referenceFor("book_order", "f"), status: "unverified" },
      { receipt_reference: referenceFor("book_order", "g"), status: "submitting" },
    ];
    const got = pickTargets(["a", "b", "c", "d", "e", "f", "g"].map((id) => c(id)), docs, 10).map((x) => x.id);
    assert.deepEqual(got, ["b", "c"]);
  });
  test("the same id in different tables is different, duplicates collapse, the limit holds", () => {
    const docs = [{ receipt_reference: referenceFor("book_order", "x"), status: "signed" }];
    const got = pickTargets([c("x", "book_order"), c("x", "billing_order"), c("x", "billing_order"), c("y"), c("z")], docs, 2);
    assert.deepEqual(got, [c("x", "billing_order"), c("y")]);
  });
  test("Viva sweep runs only when explicitly selected as the issuance channel", () => {
    assert.equal(vivaFiscalSweepDecision("viva_fiscalisation"), "run");
    assert.equal(vivaFiscalSweepDecision("mydata"), "skip");
    assert.equal(vivaFiscalSweepDecision("none"), "skip");
    assert.equal(vivaFiscalSweepDecision(null), "invalid");
    assert.equal(vivaFiscalSweepDecision(undefined), "invalid");
    assert.equal(vivaFiscalSweepDecision("unexpected"), "invalid");
  });
  test("environments map one to one", () => {
    assert.equal(paymentEnvironmentFor("demo"), "sandbox");
    assert.equal(paymentEnvironmentFor("live"), "production");
    assert.equal(paymentEnvironmentFor("staging"), null);
  });
  test("FISCAL_ISSUE_SINCE must be explicit and valid", () => {
    assert.equal(parseIssueSince(undefined), null);
    assert.equal(parseIssueSince(""), null);
    assert.equal(parseIssueSince("yesterday"), null);
    assert.equal(parseIssueSince("2026-13-45"), null);
    assert.equal(parseIssueSince("2026-12-01")?.toISOString(), "2026-12-01T00:00:00.000Z");
    assert.equal(parseIssueSince("2026-12-01T10:00:00Z")?.toISOString(), "2026-12-01T10:00:00.000Z");
  });
});
