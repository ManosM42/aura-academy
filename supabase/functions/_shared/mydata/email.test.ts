// Tests for the document email: rendering and the delivery runner. Mocks only: no Resend call is made, so a pass
// proves the logic, not that Resend accepts or delivers anything.
//
// Node:  node --experimental-strip-types --test supabase/functions/_shared/mydata/email.test.ts

import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { documentTitle, formatEuro, formatRate, receiptProblems, renderReceiptEmail } from "./receipt-email.ts";
import type { ReceiptData } from "./receipt-email.ts";
import { emailRetryDelaySeconds, runEmailBatch } from "./email-runner.ts";
import type { ClaimedDelivery, EmailStore, MailResult } from "./email-runner.ts";

const RECEIPT: ReceiptData = {
  environment: "live", scenario: "BOOK", invoiceType: "11.1", series: "A", aa: "101", issueDate: "2026-11-27",
  netCents: 8065n, vatCents: 1935n, grossCents: 10000n, vatRateBp: 2400,
  mark: "400000000000001", uid: "UID123", qrUrl: null,
  issuer: { legalName: "ACME ΙΚΕ", vatNumber: "999999999", taxOffice: "ΔΟΥ Ηρακλείου", address: "Οδός 1", postalCode: "71201", city: "Ηράκλειο", activity: null },
};

describe("receipt email", () => {
  test("shows the transmitted document with MARK, UID, VAT breakdown and issuer details", () => {
    const m = renderReceiptEmail(RECEIPT, { to: "c@example.com", idempotencyKey: "k1" });
    assert.equal(m.to, "c@example.com");
    assert.equal(m.idempotencyKey, "k1");
    assert.match(m.subject, /Απόδειξη Λιανικής Πώλησης A 101/);
    for (const part of ["400000000000001", "UID123", "100,00 €", "80,65 €", "19,35 €", "ΦΠΑ 24%", "ΑΦΜ: 999999999", "ΔΟΥ Ηρακλείου", "ACME ΙΚΕ"]) {
      assert.ok(m.text.includes(part), `text lacks ${part}`);
      assert.ok(m.html.includes(part), `html lacks ${part}`);
    }
    assert.ok(!m.subject.includes("[DEMO]"));
    assert.ok(!m.html.includes("ΔΟΚΙΜΑΣΤΙΚΟ"));
  });
  test("DEMO documents are unmistakably marked", () => {
    const m = renderReceiptEmail({ ...RECEIPT, environment: "demo" }, { to: "admin@example.com", idempotencyKey: "k" });
    assert.ok(m.subject.startsWith("[DEMO]"));
    assert.ok(m.html.includes("ΔΕΝ ΕΙΝΑΙ ΕΓΚΥΡΟ ΦΟΡΟΛΟΓΙΚΟ ΠΑΡΑΣΤΑΤΙΚΟ"));
    assert.ok(m.text.includes("ΔΟΚΙΜΑΣΤΙΚΟ ΠΕΡΙΒΑΛΛΟΝ"));
  });
  test("refuses to render without MARK, UID or issuer details", () => {
    for (const bad of [
      { ...RECEIPT, mark: null }, { ...RECEIPT, uid: null }, { ...RECEIPT, mark: "abc" },
      { ...RECEIPT, issuer: { ...RECEIPT.issuer, legalName: null } },
      { ...RECEIPT, issuer: { ...RECEIPT.issuer, taxOffice: null } },
      { ...RECEIPT, issuer: { ...RECEIPT.issuer, address: null } },
      { ...RECEIPT, netCents: 1n },
    ]) {
      assert.ok(receiptProblems(bad).length > 0);
      assert.throws(() => renderReceiptEmail(bad, { to: "c@example.com", idempotencyKey: "k" }), /cannot render/);
    }
  });
  test("customer-controlled and configured text is HTML-escaped", () => {
    const m = renderReceiptEmail({ ...RECEIPT, issuer: { ...RECEIPT.issuer, legalName: `<script>alert(1)</script> & Co` } }, { to: "c@example.com", idempotencyKey: "k" });
    assert.ok(!m.html.includes("<script>"));
    assert.ok(m.html.includes("&lt;script&gt;"));
  });
  test("formatting helpers", () => {
    assert.equal(formatEuro(123456n), "1.234,56 €");
    assert.equal(formatEuro(5n), "0,05 €");
    assert.equal(formatRate(2400), "24");
    assert.equal(formatRate(650), "6,5");
    assert.equal(documentTitle("11.2"), "Απόδειξη Παροχής Υπηρεσιών");
    assert.match(documentTitle("2.1"), /τύπος 2\.1/);
  });
});

class MemoryEmailStore implements EmailStore {
  completed: [string, string][] = [];
  failed: { id: string; message: string; retry: boolean; delay: number }[] = [];
  queue: ClaimedDelivery[];
  receipts: Map<string, ReceiptData | null>;
  constructor(queue: ClaimedDelivery[], receipts: Map<string, ReceiptData | null>) { this.queue = queue; this.receipts = receipts; }
  claim() { const q = this.queue; this.queue = []; return Promise.resolve(q); }
  loadReceipt(id: string) { return Promise.resolve(this.receipts.get(id) ?? null); }
  complete(id: string, pid: string) { this.completed.push([id, pid]); return Promise.resolve(); }
  fail(id: string, message: string, retry: boolean, delay: number) { this.failed.push({ id, message, retry, delay }); return Promise.resolve(); }
}
const delivery = (over: Partial<ClaimedDelivery> = {}): ClaimedDelivery => ({
  deliveryId: "d1", invoiceId: "i1", environment: "live", toEmail: "c@example.com", idempotencyKey: "key-1", attempts: 1, maxAttempts: 8, ...over,
});

describe("email runner", () => {
  test("sends to the delivery's recipient and records the provider id", async () => {
    const sent: { to: string; key: string }[] = [];
    const store = new MemoryEmailStore([delivery()], new Map([["i1", RECEIPT]]));
    const s = await runEmailBatch({ store, send: (m) => { sent.push({ to: m.to, key: m.idempotencyKey }); return Promise.resolve({ kind: "sent", providerMessageId: "re_1" } as MailResult); } });
    assert.deepEqual(sent, [{ to: "c@example.com", key: "key-1" }]);
    assert.deepEqual(store.completed, [["d1", "re_1"]]);
    assert.deepEqual(s, { claimed: 1, sent: 1, retried: 0, failed: 0 });
  });
  test("temporary Resend failures are retried with backoff; permanent ones are not", async () => {
    const retry = new MemoryEmailStore([delivery({ attempts: 3 })], new Map([["i1", RECEIPT]]));
    const a = await runEmailBatch({ store: retry, send: () => Promise.resolve({ kind: "retry", httpStatus: 503, message: "Resend HTTP 503" }) });
    assert.deepEqual(retry.failed, [{ id: "d1", message: "Resend HTTP 503", retry: true, delay: 480 }]);
    assert.equal(a.retried, 1);
    const perm = new MemoryEmailStore([delivery()], new Map([["i1", RECEIPT]]));
    const b = await runEmailBatch({ store: perm, send: () => Promise.resolve({ kind: "failed", httpStatus: 422, message: "invalid" }) });
    assert.equal(perm.failed[0].retry, false);
    assert.equal(b.failed, 1);
    assert.equal(perm.completed.length, 0);
  });
  test("a document that cannot be rendered is never sent and is reported as failed", async () => {
    let called = false;
    const store = new MemoryEmailStore([delivery()], new Map([["i1", { ...RECEIPT, mark: null }]]));
    await runEmailBatch({ store, send: () => { called = true; return Promise.resolve({ kind: "sent", providerMessageId: "x" } as MailResult); } });
    assert.equal(called, false);
    assert.equal(store.failed[0].retry, false);
    assert.match(store.failed[0].message, /MARK is missing/);
  });
  test("a missing document or an environment mismatch is never sent", async () => {
    let called = 0;
    const send = () => { called++; return Promise.resolve({ kind: "sent", providerMessageId: "x" } as MailResult); };
    const gone = new MemoryEmailStore([delivery()], new Map());
    await runEmailBatch({ store: gone, send });
    const mismatch = new MemoryEmailStore([delivery({ environment: "demo" })], new Map([["i1", RECEIPT]]));
    await runEmailBatch({ store: mismatch, send });
    assert.equal(called, 0);
    assert.equal(gone.failed.length + mismatch.failed.length, 2);
  });
  test("an unexpected error hands the delivery back for a retry and does not stop the batch", async () => {
    const store = new MemoryEmailStore([delivery({ deliveryId: "d1", invoiceId: "i1" }), delivery({ deliveryId: "d2", invoiceId: "i2" })], new Map([["i1", RECEIPT], ["i2", RECEIPT]]));
    let n = 0;
    const s = await runEmailBatch({ store, send: () => { if (n++ === 0) throw new Error("boom"); return Promise.resolve({ kind: "sent", providerMessageId: "re_2" } as MailResult); } });
    assert.equal(s.retried, 1);
    assert.equal(s.sent, 1);
    assert.equal(store.failed[0].retry, true);
    assert.deepEqual(store.completed, [["d2", "re_2"]]);
  });
  test("retry schedule", () => {
    assert.equal(emailRetryDelaySeconds(1), 120);
    assert.equal(emailRetryDelaySeconds(3), 480);
    assert.equal(emailRetryDelaySeconds(20), 21600);
  });
});
