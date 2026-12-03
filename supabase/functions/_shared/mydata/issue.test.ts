// Tests for the issuance core with an in-memory store and a fake myDATA client.
// NO network, NO database: these prove the orchestration rules, not AADE acceptance and not the SQL.
//
// Node:  node --experimental-strip-types --test supabase/functions/_shared/mydata/issue.test.ts

import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { athensDate, issueSale, MyDataPersistError, reconcileUnknown } from "./issue.ts";
import type { FinishArgs, InvoiceRecord, InvoiceStore, IssueContext, ProductRule, SaleSource } from "./issue.ts";
import type { MyDataClient } from "./client.ts";
import type { MyDataSubmitOutcome, MyDataTransmittedInvoice } from "./types.ts";

const RULE: ProductRule = {
  invoice_type: "11.2", vat_category: 1, vat_exemption_category: null, vat_rate_bp: 2400,
  income_classification_type: "E3_561_003", income_classification_category: "category1_3",
  payment_method_type: 3, is_confirmed: true,
};

const SOURCE: SaleSource = {
  sourceType: "book_order", sourceId: "11111111-1111-4111-8111-111111111111", scenario: "BOOK",
  paymentEnvironment: "sandbox", amountCents: 10000n, paidAt: new Date("2026-11-27T10:00:00Z"),
  transactionId: "tx-1", orderCode: "1234567890", email: "a@example.com", invoiceRequested: false,
};

class MemoryStore implements InvoiceStore {
  rows = new Map<string, InvoiceRecord & { net: bigint; vat: bigint; xml?: string; error?: string }>();
  attempts: FinishArgs[] = [];
  invalid: string[] = [];
  nextAa = 1;
  finishFailures = 0;
  finishCalls = 0;
  private key(e: string, t: string, id: string) { return `${e}|${t}|${id}`; }
  private byId(id: string) { for (const r of this.rows.values()) if (r.id === id) return r; throw new Error("no row"); }
  find(e: string, t: never, id: string) { return Promise.resolve(this.rows.get(this.key(e, t, id)) ?? null); }
  begin(a: Parameters<InvoiceStore["begin"]>[0]) {
    const k = this.key(a.environment, a.sourceType, a.sourceId);
    let row = this.rows.get(k);
    if (!row) {
      row = { id: `inv-${this.rows.size + 1}`, status: "pending", series: a.series, aa: this.nextAa++, issue_date: a.issueDate,
        gross_cents: a.gross.toString(), uid: null, mark: null, issuer_vat_number: a.vat, net: a.net, vat: a.vatCents };
      this.rows.set(k, row);
    }
    return Promise.resolve(row);
  }
  claim(a: Parameters<InvoiceStore["claim"]>[0]) {
    const row = this.byId(a.id);
    if (row.status !== "pending") return Promise.resolve(false);
    row.status = "submitting"; row.xml = a.xml;
    return Promise.resolve(true);
  }
  finish(a: FinishArgs) {
    this.finishCalls++;
    if (this.finishFailures > 0) { this.finishFailures--; return Promise.reject(new Error("db down")); }
    const row = this.byId(a.invoiceId);
    if (row.status !== "submitting") return Promise.reject(new Error("not submitting"));
    this.attempts.push(a);
    const map: Record<string, InvoiceRecord["status"]> = {
      transmitted: "transmitted", rejected: "rejected", technical: "unknown", unknown: "unknown",
      unverified: "unknown", auth_failed: "pending", not_sent: "pending",
    };
    row.status = map[a.outcome];
    if (a.outcome === "transmitted") { row.uid = a.uid; row.mark = a.mark; }
    return Promise.resolve(row.status);
  }
  noteInvalid(id: string, summary: string) { this.invalid.push(`${id}:${summary}`); return Promise.resolve(); }
  reconcileFound(id: string, uid: string, mark: string) {
    const row = this.byId(id);
    if (row.status !== "unknown") return Promise.resolve(false);
    row.status = "transmitted"; row.uid = uid; row.mark = mark;
    return Promise.resolve(true);
  }
}

function fakeClient(outcome: MyDataSubmitOutcome | (() => MyDataSubmitOutcome), found: MyDataTransmittedInvoice | null = null) {
  const sent: string[] = [];
  const client: MyDataClient = {
    environment: "demo",
    sendInvoices(xml: string) {
      sent.push(xml);
      const o = typeof outcome === "function" ? outcome() : outcome;
      return Promise.resolve({ outcome: o, requestSha256: "x", startedAt: new Date(), finishedAt: new Date() });
    },
    cancelInvoice: () => Promise.reject(new Error("not used")),
    requestTransmittedDocs: () => Promise.reject(new Error("not used")),
    reconcile: () => Promise.resolve(found),
    testConnection: () => Promise.reject(new Error("not used")),
  };
  return { client, sent };
}

const OK: MyDataSubmitOutcome = { kind: "transmitted", uid: "UID1", mark: "400000000000001", authenticationCode: null, qrUrl: null, httpStatus: 200, raw: "<r/>" };

function ctxFor(over: Partial<IssueContext> & { store: MemoryStore; client: MyDataClient }): IssueContext {
  return {
    runtime: { environment: "demo", issuerVatNumber: "999999999", issuerBranch: 0, issuerCountry: "GR", series: "D" },
    issueSince: new Date("2026-01-01T00:00:00Z"),
    rule: RULE,
    verifyPayment: () => Promise.resolve({ ok: true }),
    today: () => "2026-11-28",
    sleep: () => Promise.resolve(),
    ...over,
  };
}

describe("issuance", () => {
  test("a verified payment produces exactly one transmitted document with MARK and UID stored", async () => {
    const store = new MemoryStore();
    const { client, sent } = fakeClient(OK);
    const r = await issueSale(ctxFor({ store, client }), SOURCE);
    assert.equal(r.status, "transmitted");
    assert.equal(sent.length, 1);
    const row = [...store.rows.values()][0];
    assert.equal(row.status, "transmitted");
    assert.equal(row.mark, "400000000000001");
    assert.equal(row.uid, "UID1");
    assert.ok(sent[0].includes("<invoiceType>11.2</invoiceType>"));
    assert.ok(sent[0].includes("<totalGrossValue>100.00</totalGrossValue>"));
    assert.ok(sent[0].includes("<series>D</series><aa>1</aa>"));
    assert.ok(!sent[0].includes("tx-1"), "the Viva transaction id is not sent to AADE");
  });

  test("repeating the request never sends a second document", async () => {
    const store = new MemoryStore();
    const { client, sent } = fakeClient(OK);
    const ctx = ctxFor({ store, client });
    await issueSale(ctx, SOURCE);
    const again = await issueSale(ctx, SOURCE);
    assert.equal(again.status, "already_transmitted");
    assert.equal(sent.length, 1);
    assert.equal(store.rows.size, 1);
  });

  test("five concurrent requests (webhook retries) collapse into one submission", async () => {
    const store = new MemoryStore();
    const { client, sent } = fakeClient(OK);
    const ctx = ctxFor({ store, client });
    const results = await Promise.all([1, 2, 3, 4, 5].map(() => issueSale(ctx, SOURCE)));
    assert.equal(sent.length, 1);
    assert.equal(store.rows.size, 1);
    assert.equal(results.filter((r) => r.status === "transmitted").length, 1);
    assert.ok(results.every((r) => ["transmitted", "in_progress", "already_transmitted"].includes(r.status)));
  });

  test("a sandbox payment is never issued while LIVE is active, and a production payment never to DEMO", async () => {
    const store = new MemoryStore();
    const { client, sent } = fakeClient(OK);
    const live = ctxFor({ store, client, runtime: { environment: "live", issuerVatNumber: "999999999", issuerBranch: 0, issuerCountry: "GR", series: "L" } });
    await assert.rejects(issueSale(live, SOURCE), { code: "environment_mismatch" });
    await assert.rejects(issueSale(ctxFor({ store, client }), { ...SOURCE, paymentEnvironment: "production" }), { code: "environment_mismatch" });
    assert.equal(sent.length, 0);
    assert.equal(store.rows.size, 0);
  });

  test("nothing is issued before issue_since is set, or for older payments", async () => {
    const store = new MemoryStore();
    const { client, sent } = fakeClient(OK);
    const none = await issueSale(ctxFor({ store, client, issueSince: null }), SOURCE);
    assert.equal(none.status, "skipped");
    const old = await issueSale(ctxFor({ store, client, issueSince: new Date("2026-12-01T00:00:00Z") }), SOURCE);
    assert.equal(old.status, "skipped");
    assert.equal(sent.length, 0);
    assert.equal(store.rows.size, 0);
  });

  test("an incomplete rule blocks issuance; an unconfirmed rule blocks LIVE only", async () => {
    const store = new MemoryStore();
    const { client, sent } = fakeClient(OK);
    const incomplete = await issueSale(ctxFor({ store, client, rule: { ...RULE, vat_category: null } }), SOURCE);
    assert.equal(incomplete.status, "skipped");
    const noRule = await issueSale(ctxFor({ store, client, rule: null }), SOURCE);
    assert.equal(noRule.status, "skipped");
    const liveCtx = ctxFor({ store, client, rule: { ...RULE, is_confirmed: false }, runtime: { environment: "live", issuerVatNumber: "999999999", issuerBranch: 0, issuerCountry: "GR", series: "L" } });
    const live = await issueSale(liveCtx, { ...SOURCE, paymentEnvironment: "production" });
    assert.equal(live.status, "skipped");
    assert.equal(sent.length, 0);
    const demo = await issueSale(ctxFor({ store, client, rule: { ...RULE, is_confirmed: false } }), SOURCE);
    assert.equal(demo.status, "transmitted");
  });

  test("payment type 7 (POS/e-POS) is never sent from this channel: it needs a payment signature we cannot create", async () => {
    const store = new MemoryStore();
    const { client, sent } = fakeClient(OK);
    const r = await issueSale(ctxFor({ store, client, rule: { ...RULE, payment_method_type: 7 } }), SOURCE);
    assert.equal(r.status, "skipped");
    assert.match((r as { reason: string }).reason, /signature/);
    assert.equal(sent.length, 0);
    assert.equal(store.rows.size, 0);
  });

  test("a payment that Viva does not confirm is not issued and consumes no number", async () => {
    const store = new MemoryStore();
    const { client, sent } = fakeClient(OK);
    const r = await issueSale(ctxFor({ store, client, verifyPayment: () => Promise.resolve({ ok: false, reason: "status E" }) }), SOURCE);
    assert.equal(r.status, "skipped");
    assert.equal(sent.length, 0);
    assert.equal(store.nextAa, 1);
  });

  test("a customer who asked for an invoice goes to manual review, not an automatic receipt", async () => {
    const store = new MemoryStore();
    const { client, sent } = fakeClient(OK);
    const r = await issueSale(ctxFor({ store, client }), { ...SOURCE, invoiceRequested: true });
    assert.equal(r.status, "manual_review");
    assert.equal(sent.length, 0);
  });

  test("a rejected document is not resent automatically", async () => {
    const store = new MemoryStore();
    const { client, sent } = fakeClient({ kind: "rejected", statusCode: "ValidationError", errors: [{ code: "205", message: "bad" }], httpStatus: 200, raw: "<r/>" });
    const ctx = ctxFor({ store, client });
    const first = await issueSale(ctx, SOURCE);
    assert.equal(first.status, "rejected");
    const second = await issueSale(ctx, SOURCE);
    assert.equal(second.status, "rejected");
    assert.equal(sent.length, 1);
    assert.match(store.attempts[0].errorMessage ?? "", /205: bad/);
  });

  test("technical errors, timeouts and untrusted bodies need reconciliation and are never resent", async () => {
    const outcomes: MyDataSubmitOutcome[] = [
      { kind: "technical", errors: [], httpStatus: 200, raw: "" },
      { kind: "unknown", errorKind: "timeout", message: "no response", httpStatus: null },
      { kind: "unverified", reason: "no MARK", httpStatus: 200, raw: "" },
    ];
    for (const o of outcomes) {
      const store = new MemoryStore();
      const { client, sent } = fakeClient(o);
      const ctx = ctxFor({ store, client });
      const first = await issueSale(ctx, SOURCE);
      assert.equal(first.status, "reconciliation_required", o.kind);
      const second = await issueSale(ctx, SOURCE);
      assert.equal(second.status, "reconciliation_required", o.kind);
      assert.equal(sent.length, 1, o.kind);
    }
  });

  test("rejected credentials or throttling leave the document pending and retryable with the SAME number", async () => {
    for (const o of [
      { kind: "auth_failed", httpStatus: 401, raw: "" } as MyDataSubmitOutcome,
      { kind: "not_sent", errorKind: "rate_limited", message: "429", httpStatus: 429 } as MyDataSubmitOutcome,
    ]) {
      const store = new MemoryStore();
      let call = 0;
      const { client, sent } = fakeClient(() => (call++ === 0 ? o : OK));
      const ctx = ctxFor({ store, client });
      const first = await issueSale(ctx, SOURCE);
      assert.equal(first.status, "pending_retry", o.kind);
      const second = await issueSale(ctx, SOURCE);
      assert.equal(second.status, "transmitted", o.kind);
      assert.equal(sent.length, 2);
      assert.equal(store.nextAa, 2, "no number was wasted");
      assert.ok(sent[0].includes("<aa>1</aa>") && sent[1].includes("<aa>1</aa>"));
    }
  });

  test("an invalid document is recorded and never claimed or sent", async () => {
    const store = new MemoryStore();
    const { client, sent } = fakeClient(OK);
    // vatCategory 7 requires an exemption category, which this rule lacks.
    const r = await issueSale(ctxFor({ store, client, rule: { ...RULE, vat_category: 7, vat_rate_bp: 0 } }), SOURCE);
    assert.equal(r.status, "invalid");
    assert.equal(sent.length, 0);
    assert.equal(store.invalid.length, 1);
    assert.equal([...store.rows.values()][0].status, "pending");
  });

  test("a failure to store AADE's answer is retried, and surfaced loudly if it persists", async () => {
    const flaky = new MemoryStore();
    flaky.finishFailures = 2;
    const a = fakeClient(OK);
    const ok = await issueSale(ctxFor({ store: flaky, client: a.client }), SOURCE);
    assert.equal(ok.status, "transmitted");
    assert.equal(flaky.finishCalls, 3);

    const broken = new MemoryStore();
    broken.finishFailures = 99;
    const b = fakeClient(OK);
    await assert.rejects(issueSale(ctxFor({ store: broken, client: b.client }), SOURCE), (e: Error) => {
      return e instanceof MyDataPersistError && e.mark === "400000000000001" && e.message.includes("CRITICAL");
    });
    // The row stays 'submitting' so the sweeper turns it into 'unknown' and reconciles; it is never resent blindly.
    assert.equal([...broken.rows.values()][0].status, "submitting");
    assert.equal(b.sent.length, 1);
  });

  test("an existing document with a different amount is refused", async () => {
    const store = new MemoryStore();
    const { client } = fakeClient(OK);
    const ctx = ctxFor({ store, client });
    await issueSale(ctx, SOURCE);
    await assert.rejects(issueSale(ctx, { ...SOURCE, amountCents: 9999n }), { code: "document_mismatch" });
  });

  test("the issue date is the Greek calendar date of the payment", () => {
    assert.equal(athensDate(new Date("2026-11-27T22:30:00Z")), "2026-11-28"); // UTC+2
    assert.equal(athensDate(new Date("2026-07-27T21:30:00Z")), "2026-07-28"); // UTC+3
    assert.equal(athensDate(new Date("2026-11-27T21:30:00Z")), "2026-11-27");
  });
});

describe("reconciliation", () => {
  async function unknownRow() {
    const store = new MemoryStore();
    const { client } = fakeClient({ kind: "unknown", errorKind: "timeout", message: "t", httpStatus: null });
    await issueSale(ctxFor({ store, client }), SOURCE);
    return { store, row: [...store.rows.values()][0] };
  }
  const found = (over: Partial<MyDataTransmittedInvoice> = {}): MyDataTransmittedInvoice => ({
    uid: "U9", mark: "400000000000009", cancelledByMark: null, issuerVatNumber: "999999999", series: "D", aa: "1",
    issueDate: "2026-11-27", invoiceType: "11.2", totalGrossValue: "100.00", ...over,
  });

  test("a document that AADE lists is promoted to transmitted", async () => {
    const { store, row } = await unknownRow();
    const { client } = fakeClient(OK, found());
    assert.equal(await reconcileUnknown({ client, store }, row), "reconciled");
    assert.equal(row.status, "transmitted");
    assert.equal(row.mark, "400000000000009");
  });

  test("not found changes nothing", async () => {
    const { store, row } = await unknownRow();
    const { client } = fakeClient(OK, null);
    assert.equal(await reconcileUnknown({ client, store }, row), "not_found");
    assert.equal(row.status, "unknown");
  });

  test("a match without UID or MARK is not trusted", async () => {
    const { store, row } = await unknownRow();
    const { client } = fakeClient(OK, found({ uid: null }));
    assert.equal(await reconcileUnknown({ client, store }, row), "incomplete_match");
    assert.equal(row.status, "unknown");
  });
});
