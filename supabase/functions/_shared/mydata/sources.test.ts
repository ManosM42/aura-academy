// Tests for the payment re-verification against Viva (mocked). Node:
//   node --experimental-strip-types --test supabase/functions/_shared/mydata/sources.test.ts
import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { createPaymentVerifier } from "./sources.ts";
import type { SaleSource } from "./issue.ts";

const SOURCE: SaleSource = {
  sourceType: "book_order", sourceId: "s1", scenario: "BOOK", paymentEnvironment: "production", amountCents: 4999n,
  paidAt: new Date("2026-11-27T10:00:00Z"), transactionId: "tx-1", orderCode: "123456789", email: "a@b.gr", invoiceRequested: false,
};
const okTx = { statusId: "F", amountCents: 4999, currencyCode: "978", orderCode: "123456789" };
const verifier = (tx: Partial<typeof okTx> | Error, env = "production") =>
  createPaymentVerifier({ env, retrieve: () => (tx instanceof Error ? Promise.reject(tx) : Promise.resolve({ ...okTx, ...tx })) });

describe("payment re-verification with Viva", () => {
  test("a finished payment with matching amount, currency and order code is verified", async () => {
    assert.deepEqual(await verifier({})(SOURCE), { ok: true });
  });
  test("every disagreement with Viva blocks issuance", async () => {
    for (const bad of [{ statusId: "E" }, { statusId: "A" }, { amountCents: 5000 }, { currencyCode: "840" }, { orderCode: "999999999" }]) {
      assert.equal((await verifier(bad)(SOURCE)).ok, false, JSON.stringify(bad));
    }
  });
  test("a payment of another Viva environment, or without a transaction id, is not verified", async () => {
    assert.equal((await verifier({}, "sandbox")(SOURCE)).ok, false);
    assert.equal((await verifier({})({ ...SOURCE, transactionId: null })).ok, false);
  });
  test("Viva being unreachable means 'not verified now', never 'verified'", async () => {
    const r = await verifier(new Error("timeout"))(SOURCE);
    assert.equal(r.ok, false);
  });
});
