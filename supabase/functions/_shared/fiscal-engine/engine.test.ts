// Unit tests for the document registry, the VAT decision engine and the correction planner.
// Pure logic, no network, no database. The rates and switches below are TEST VALUES, not tax advice: the real ones
// come from the configuration the accountant approves. A pass proves the engine follows its rules and refuses
// uncertain cases; it does not prove the rules themselves are legally right.
//
// node --experimental-strip-types --test supabase/functions/_shared/fiscal-engine/engine.test.ts

import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { DOCUMENT_TYPES, REGISTRY_VERSION, creditTypeFor, documentTypeByCode, documentTypeByKey, isUsable } from "./registry.ts";
import { RULES_VERSION, decideVat } from "./vat-engine.ts";
import type { VatConfig, VatInput } from "./vat-engine.ts";
import { planFiscalCorrection } from "./credit-plan.ts";
import { KNOWN_INVOICE_TYPES } from "../mydata/xml.ts";

const EU = ["AT","BE","BG","HR","CY","CZ","DK","EE","FI","FR","DE","HU","IE","IT","LV","LT","LU","MT","NL","PL","PT","RO","SK","SI","ES","SE"];

function config(over: Partial<VatConfig> = {}): VatConfig {
  return {
    version: "cfg-test-1", effectiveFrom: "2026-01-01", euCountries: EU,
    products: {
      SUBSCRIPTION: { nature: "SERVICES", electronicService: true, domestic: { kind: "RATE", rateBp: 2400 } },
      RENEWAL: { nature: "SERVICES", electronicService: true, domestic: { kind: "RATE", rateBp: 2400 } },
      UPGRADE: { nature: "SERVICES", electronicService: true, domestic: { kind: "RATE", rateBp: 2400 } },
      BOOK: { nature: "GOODS", domestic: { kind: "RATE", rateBp: 600 } },
      SEMINAR: { nature: "SERVICES", electronicService: false, domestic: { kind: "RATE", rateBp: 2400 } },
    },
    euB2cGoods: "UNSET", euB2cElectronicServices: "UNSET", thirdCountryB2cGoods: "UNSET", thirdCountryB2cServices: "UNSET",
    ...over,
  };
}

function input(over: Partial<VatInput> & { customer?: Partial<VatInput["customer"]> } = {}): VatInput {
  const { customer, ...rest } = over;
  return {
    product: "BOOK", transactionDate: "2026-11-27", today: "2026-11-28", goodsShipped: true,
    customer: { country: "GR", kind: "INDIVIDUAL", vatIdStatus: "NOT_PROVIDED", ...customer },
    ...rest,
  };
}

describe("document registry", () => {
  test("keys and codes are unique, codes are well formed, and every credit link resolves", () => {
    const keys = new Set(DOCUMENT_TYPES.map((d) => d.key));
    const codes = new Set(DOCUMENT_TYPES.map((d) => d.mydataCode));
    assert.equal(keys.size, DOCUMENT_TYPES.length);
    assert.equal(codes.size, DOCUMENT_TYPES.length);
    for (const d of DOCUMENT_TYPES) {
      assert.match(d.mydataCode, /^\d{1,2}\.\d{1,2}$/);
      if (d.creditedByKey) assert.equal(documentTypeByKey(d.creditedByKey).category, "CREDIT");
    }
  });
  test("the types named by the accountant exist: 11.1, 11.2, 11.4 and the Greek/EU/third-country invoices", () => {
    for (const code of ["11.1", "11.2", "11.4", "1.1", "1.2", "1.3", "2.1", "2.2", "2.3", "5.1", "5.2"]) {
      assert.ok(documentTypeByCode(code), code);
      assert.equal(documentTypeByCode(code)?.verification, "AADE_DOCUMENT_READ", code);
    }
  });
  test("credit documents that correct something require correlation", () => {
    assert.equal(documentTypeByKey("CREDIT_INVOICE_RELATED").requiresCorrelation, true);
    assert.equal(documentTypeByKey("CREDIT_RETAIL").requiresCorrelation, true);
    assert.equal(creditTypeFor("RETAIL_RECEIPT_SERVICES")?.mydataCode, "11.4");
    assert.equal(creditTypeFor("INVOICE_SERVICES_INTRA_EU")?.mydataCode, "5.1");
    assert.equal(creditTypeFor("CREDIT_RETAIL"), null);
  });
  test("dispatch (9.3) and receiving notes (10.1, 10.2) exist and are verified, but are never picked automatically", () => {
    for (const code of ["9.3", "10.1", "10.2"]) {
      const d = documentTypeByCode(code);
      assert.ok(d, code);
      assert.equal(d?.verification, "AADE_DOCUMENT_READ", code);
      assert.equal(d?.automatable, false, code);
      assert.equal(isUsable(d?.key as string), false, code);
    }
    assert.equal(isUsable("RETAIL_RECEIPT_GOODS"), true);
    assert.equal(isUsable("CREDIT_INVOICE_UNRELATED"), false); // only by explicit review
    assert.equal(isUsable("RETAIL_SIMPLIFIED_INVOICE"), false);
  });
  test("every automatable type is verified", () => {
    for (const d of DOCUMENT_TYPES) if (d.automatable) assert.equal(d.verification, "AADE_DOCUMENT_READ", d.key);
  });
  test("every verified registry code is accepted by the XML builder", () => {
    for (const d of DOCUMENT_TYPES) if (d.verification === "AADE_DOCUMENT_READ") assert.ok(KNOWN_INVOICE_TYPES.includes(d.mydataCode), d.mydataCode);
  });
  test("lookups of unknown keys fail loudly", () => {
    assert.throws(() => documentTypeByKey("NOPE"));
    assert.equal(documentTypeByCode("99.9"), null);
  });
});

describe("VAT engine: Greek customers", () => {
  test("Greek consumer: retail receipt, goods 11.1 / services 11.2, with the CONFIGURED rate", () => {
    const book = decideVat(input(), config());
    assert.equal(book.status, "DETERMINED");
    assert.equal(book.segment, "GR_B2C");
    assert.equal(documentTypeByKey(book.documentKey as string).mydataCode, "11.1");
    assert.deepEqual(book.vat, { kind: "RATE", rateBp: 600 });
    const sub = decideVat(input({ product: "SUBSCRIPTION", goodsShipped: undefined }), config());
    assert.equal(documentTypeByKey(sub.documentKey as string).mydataCode, "11.2");
    assert.deepEqual(sub.vat, { kind: "RATE", rateBp: 2400 });
  });
  test("Greek business with a verified VAT number: invoice, goods 1.1 / services 2.1", () => {
    const c = { country: "GR", kind: "BUSINESS" as const, vatId: "123456789", vatIdStatus: "VALID" as const };
    assert.equal(documentTypeByKey(decideVat(input({ customer: c }), config()).documentKey as string).mydataCode, "1.1");
    assert.equal(documentTypeByKey(decideVat(input({ product: "SEMINAR", customer: c }), config()).documentKey as string).mydataCode, "2.1");
  });
  test("a business with a missing, invalid or unverified VAT number is NOT treated as a consumer", () => {
    for (const status of ["NOT_PROVIDED", "INVALID", "UNVERIFIED"] as const) {
      const d = decideVat(input({ customer: { kind: "BUSINESS", vatIdStatus: status } }), config());
      assert.equal(d.status, "REVIEW_REQUIRED", status);
      assert.equal(d.documentKey, null);
      assert.match(d.reviewReasons.join(" "), /VAT number/);
    }
  });
  test("a product without a configured Greek treatment is never given a default rate", () => {
    const cfg = config({ products: { BOOK: { nature: "GOODS" } } });
    const d = decideVat(input(), cfg);
    assert.equal(d.status, "REVIEW_REQUIRED");
    assert.equal(d.vat, null);
  });
  test("a configured exemption is used as an exemption, not as zero percent", () => {
    const cfg = config({ products: { BOOK: { nature: "GOODS", domestic: { kind: "EXEMPT", exemptionKey: "ACCOUNTANT_DEFINED" } } } });
    assert.deepEqual(decideVat(input(), cfg).vat, { kind: "NONE", reason: "EXEMPT", exemptionKey: "ACCOUNTANT_DEFINED" });
  });
});

describe("VAT engine: EU customers", () => {
  const eb2b = { country: "DE", kind: "BUSINESS" as const, vatId: "DE123456789", vatIdStatus: "VALID" as const };
  test("EU business, services: reverse charge on a 2.2 invoice, VIES record required", () => {
    const d = decideVat(input({ product: "SUBSCRIPTION", customer: eb2b }), config());
    assert.equal(d.status, "DETERMINED");
    assert.equal(d.segment, "EU_B2B");
    assert.equal(documentTypeByKey(d.documentKey as string).mydataCode, "2.2");
    assert.deepEqual(d.vat, { kind: "NONE", reason: "REVERSE_CHARGE" });
    assert.ok(d.evidenceRequired.includes("VIES_VALIDATION_RECORD"));
  });
  test("EU business, goods shipped: intra-Community supply on a 1.2 invoice; not shipped: review", () => {
    const d = decideVat(input({ customer: eb2b }), config());
    assert.equal(documentTypeByKey(d.documentKey as string).mydataCode, "1.2");
    assert.deepEqual(d.vat, { kind: "NONE", reason: "INTRA_EU_SUPPLY" });
    assert.ok(d.evidenceRequired.includes("PROOF_OF_TRANSPORT_TO_OTHER_MEMBER_STATE"));
    assert.equal(decideVat(input({ customer: eb2b, goodsShipped: false }), config()).status, "REVIEW_REQUIRED");
  });
  test("an EU business without a VALID VIES result is never zero-rated", () => {
    for (const status of ["INVALID", "UNVERIFIED", "NOT_PROVIDED"] as const) {
      const d = decideVat(input({ customer: { ...eb2b, vatIdStatus: status } }), config());
      assert.equal(d.status, "REVIEW_REQUIRED", status);
      assert.equal(d.vat, null);
    }
  });
  test("EU consumer: every cross-border consumer case waits for the accountant's switch", () => {
    const c = { country: "FR", kind: "INDIVIDUAL" as const };
    assert.equal(decideVat(input({ customer: c }), config()).status, "REVIEW_REQUIRED"); // goods
    assert.equal(decideVat(input({ product: "SUBSCRIPTION", customer: c }), config()).status, "REVIEW_REQUIRED"); // electronic
  });
  test("EU consumer: Greek VAT below the threshold, when configured", () => {
    const d = decideVat(input({ customer: { country: "FR", kind: "INDIVIDUAL" } }), config({ euB2cGoods: "HOME_VAT" }));
    assert.equal(d.status, "DETERMINED");
    assert.equal(d.segment, "EU_B2C");
    assert.deepEqual(d.vat, { kind: "RATE", rateBp: 600 });
    assert.ok(d.evidenceRequired.includes("EU_THRESHOLD_MONITORING"));
  });
  test("EU consumer: destination VAT via OSS needs a configured rate for that country", () => {
    const cfg = config({ euB2cElectronicServices: "DESTINATION_VAT_OSS", destinationRatesBp: { FR: 2000 } });
    const ok = decideVat(input({ product: "SUBSCRIPTION", customer: { country: "FR", kind: "INDIVIDUAL" } }), cfg);
    assert.deepEqual(ok.vat, { kind: "RATE", rateBp: 2000, destinationCountry: "FR", oss: true });
    assert.ok(ok.evidenceRequired.includes("OSS_RETURN_RECORD"));
    assert.equal(decideVat(input({ product: "SUBSCRIPTION", customer: { country: "IT", kind: "INDIVIDUAL" } }), cfg).status, "REVIEW_REQUIRED");
  });
  test("a service whose electronic nature is not configured is reviewed for EU consumers", () => {
    const cfg = config({ products: { SUBSCRIPTION: { nature: "SERVICES", domestic: { kind: "RATE", rateBp: 2400 } } } });
    assert.equal(decideVat(input({ product: "SUBSCRIPTION", customer: { country: "FR", kind: "INDIVIDUAL" } }), cfg).status, "REVIEW_REQUIRED");
  });
});

describe("VAT engine: third countries", () => {
  const b2b = { country: "US", kind: "BUSINESS" as const, vatIdStatus: "UNVERIFIED" as const, businessEvidence: true };
  test("business outside the EU: services are outside Greek VAT (2.3), goods are exported (1.3) with proof", () => {
    const s = decideVat(input({ product: "SUBSCRIPTION", customer: b2b }), config());
    assert.equal(documentTypeByKey(s.documentKey as string).mydataCode, "2.3");
    assert.deepEqual(s.vat, { kind: "NONE", reason: "OUTSIDE_SCOPE" });
    const g = decideVat(input({ customer: b2b }), config());
    assert.equal(documentTypeByKey(g.documentKey as string).mydataCode, "1.3");
    assert.deepEqual(g.vat, { kind: "NONE", reason: "EXPORT" });
    assert.ok(g.evidenceRequired.includes("PROOF_OF_EXPORT_FROM_EU"));
  });
  test("a claimed business outside the EU without evidence is reviewed", () => {
    assert.equal(decideVat(input({ customer: { ...b2b, businessEvidence: false } }), config()).status, "REVIEW_REQUIRED");
  });
  test("consumer outside the EU: nothing is assumed until the accountant configures it", () => {
    const c = { country: "US", kind: "INDIVIDUAL" as const };
    assert.equal(decideVat(input({ customer: c }), config()).status, "REVIEW_REQUIRED");
    assert.equal(decideVat(input({ product: "SUBSCRIPTION", customer: c }), config()).status, "REVIEW_REQUIRED");
  });
  test("consumer outside the EU, once configured", () => {
    const c = { country: "US", kind: "INDIVIDUAL" as const };
    const g = decideVat(input({ customer: c }), config({ thirdCountryB2cGoods: "EXPORT_EXEMPT_WITH_PROOF" }));
    assert.equal(documentTypeByKey(g.documentKey as string).mydataCode, "11.1");
    assert.deepEqual(g.vat, { kind: "NONE", reason: "EXPORT" });
    const s = decideVat(input({ product: "SUBSCRIPTION", customer: c }), config({ thirdCountryB2cServices: "OUTSIDE_SCOPE" }));
    assert.equal(documentTypeByKey(s.documentKey as string).mydataCode, "11.2");
    assert.deepEqual(s.vat, { kind: "NONE", reason: "OUTSIDE_SCOPE" });
    // a goods switch cannot be used for services and vice versa
    assert.equal(decideVat(input({ product: "SUBSCRIPTION", customer: c }), config({ thirdCountryB2cGoods: "EXPORT_EXEMPT_WITH_PROOF" })).status, "REVIEW_REQUIRED");
  });
});

describe("VAT engine: seminars, territories and invalid input", () => {
  test("cross-border seminars are always reviewed until the accountant clears them; Greek ones are not", () => {
    const eu = decideVat(input({ product: "SEMINAR", customer: { country: "DE", kind: "BUSINESS", vatId: "DE1", vatIdStatus: "VALID" } }), config());
    assert.equal(eu.status, "REVIEW_REQUIRED");
    assert.match(eu.reviewReasons.join(" "), /seminar/);
    const cleared = decideVat(input({ product: "SEMINAR", customer: { country: "DE", kind: "BUSINESS", vatId: "DE1", vatIdStatus: "VALID" } }), config({ clearedCrossBorderProducts: ["SEMINAR"] }));
    assert.equal(cleared.status, "DETERMINED");
    assert.equal(decideVat(input({ product: "SEMINAR" }), config()).status, "DETERMINED");
  });
  test("territories outside the EU VAT area are reviewed", () => {
    assert.equal(decideVat(input({ specialTerritory: true, customer: { country: "ES", kind: "INDIVIDUAL" } }), config({ euB2cGoods: "HOME_VAT" })).status, "REVIEW_REQUIRED");
  });
  test("bad dates, country codes and out-of-range configuration are reviewed", () => {
    assert.equal(decideVat(input({ transactionDate: "2026-02-30" }), config()).status, "REVIEW_REQUIRED");
    assert.equal(decideVat(input({ transactionDate: "2026-12-30" }), config()).status, "REVIEW_REQUIRED"); // future
    assert.equal(decideVat(input({ transactionDate: "2025-12-31" }), config()).status, "REVIEW_REQUIRED"); // before config
    assert.equal(decideVat(input({ transactionDate: "2026-11-27" }), config({ effectiveTo: "2026-06-30" })).status, "REVIEW_REQUIRED");
    for (const country of ["", "GRC", "g r", "12"]) assert.equal(decideVat(input({ customer: { country } }), config()).status, "REVIEW_REQUIRED", country);
    assert.equal(decideVat(input({ product: "DOWNGRADE_ADJUSTMENT" }), config()).status, "REVIEW_REQUIRED"); // no config
  });
  test("country matching is case-insensitive", () => {
    assert.equal(decideVat(input({ customer: { country: "gr" } }), config()).segment, "GR_B2C");
  });
});

describe("VAT engine: invariants over the whole input space", () => {
  const products = ["SUBSCRIPTION", "RENEWAL", "UPGRADE", "BOOK", "SEMINAR", "DOWNGRADE_ADJUSTMENT"] as const;
  const countries = ["GR", "DE", "FR", "US", "JP", "XX", ""];
  const kinds = ["INDIVIDUAL", "BUSINESS"] as const;
  const statuses = ["NOT_PROVIDED", "VALID", "INVALID", "UNVERIFIED"] as const;
  const switches = ["UNSET", "HOME_VAT", "DESTINATION_VAT_OSS", "OUTSIDE_SCOPE", "EXPORT_EXEMPT_WITH_PROOF"] as const;

  test("every decision is either complete and explained, or a review with reasons: never half-formed", () => {
    let n = 0;
    for (const product of products) for (const country of countries) for (const kind of kinds) for (const vatIdStatus of statuses)
      for (const shipped of [true, false]) for (const sw of switches) {
        const d = decideVat(
          input({ product, goodsShipped: shipped, customer: { country, kind, vatIdStatus, businessEvidence: shipped } }),
          config({ euB2cGoods: sw, euB2cElectronicServices: sw, thirdCountryB2cGoods: sw, thirdCountryB2cServices: sw, destinationRatesBp: { FR: 2000, DE: 1900 } }),
        );
        n++;
        assert.equal(d.rulesVersion, RULES_VERSION);
        assert.equal(d.registryVersion, REGISTRY_VERSION);
        assert.equal(d.configVersion, "cfg-test-1");
        if (d.status === "DETERMINED") {
          assert.ok(d.documentKey && isUsable(d.documentKey), "usable document");
          assert.ok(d.vat, "has a VAT treatment");
          assert.ok(d.segment, "has a segment");
          assert.equal(d.reviewReasons.length, 0);
          assert.ok(d.reasons.length >= 3, "explained");
          // a Greek consumer or business never gets a zero-VAT treatment unless an exemption was configured
          if (d.segment === "GR_B2C" || d.segment === "GR_B2B") assert.equal(d.vat?.kind, "RATE");
          // a business invoice document is only ever used for a business segment, retail only for consumers
          const cat = documentTypeByKey(d.documentKey).category;
          if (d.segment?.endsWith("B2B")) assert.equal(cat, "INVOICE");
          if (d.segment?.endsWith("B2C")) assert.equal(cat, "RETAIL");
        } else {
          assert.equal(d.documentKey, null);
          assert.equal(d.vat, null);
          assert.ok(d.reviewReasons.length > 0, "review has reasons");
        }
      }
    assert.equal(n, 6 * 7 * 2 * 4 * 2 * 5);
  });
  test("decisions are deterministic", () => {
    const i = input({ customer: { country: "FR", kind: "INDIVIDUAL" } });
    const c = config({ euB2cGoods: "HOME_VAT" });
    assert.deepEqual(decideVat(i, c), decideVat(i, c));
  });
});

describe("correction planning (refund / return / cancellation)", () => {
  const original = (over = {}) => ({ documentTypeKey: "RETAIL_RECEIPT_GOODS", mark: "400000000000001", status: "transmitted" as const, grossCents: 10000n, alreadyCreditedCents: 0n, ...over });
  const req = (o = original(), over = {}) => ({ original: o, reason: "REFUND" as const, amountCents: 10000n, paymentRefundReference: "refund-1", ...over });

  test("a refund of a retail receipt is planned as a correlated 11.4 credit, never issued automatically", () => {
    const p = planFiscalCorrection(req());
    assert.equal(p.action, "CREDIT_NOTE");
    if (p.action === "CREDIT_NOTE") {
      assert.equal(documentTypeByKey(p.creditDocumentTypeKey).mydataCode, "11.4");
      assert.equal(p.correlatedToMark, "400000000000001");
      assert.equal(p.isPartial, false);
      assert.equal(p.requiresAdminApproval, true);
      assert.equal(p.automaticallyIssued, false);
    }
  });
  test("an invoice is credited by a correlated 5.1; a partial credit is recognised", () => {
    const p = planFiscalCorrection(req(original({ documentTypeKey: "INVOICE_SERVICES" }), { amountCents: 2500n }));
    assert.equal(p.action, "CREDIT_NOTE");
    if (p.action === "CREDIT_NOTE") {
      assert.equal(documentTypeByKey(p.creditDocumentTypeKey).mydataCode, "5.1");
      assert.equal(p.isPartial, true);
    }
  });
  test("the refund money is a separate fact: a credit plan exists even without a linked refund, and says so", () => {
    const p = planFiscalCorrection(req(original(), { paymentRefundReference: null }));
    assert.equal(p.action, "CREDIT_NOTE");
    if (p.action === "CREDIT_NOTE") assert.ok(p.reasons.some((r) => /recorded separately/.test(r)));
  });
  test("anything unusual is REVIEW_REQUIRED", () => {
    const cases = [
      req(original({ status: "pending" })),
      req(original({ status: "rejected" })),
      req(original({ status: "unknown" })),
      req(original({ status: "cancelled" })),
      req(original({ mark: null })),
      req(original(), { amountCents: 0n }),
      req(original(), { amountCents: 10001n }),
      req(original({ alreadyCreditedCents: 9000n }), { amountCents: 2000n }),
      req(original({ documentTypeKey: "CREDIT_RETAIL" })),
      req(original({ documentTypeKey: "DISPATCH_NOTE" })),
      req(original({ documentTypeKey: "RECEIVING_NOTE_10_1" })),
      req(original({ documentTypeKey: "NOT_A_TYPE" })),
      req(original(), { reason: "ISSUED_IN_ERROR" as const }),
    ];
    for (const c of cases) {
      const p = planFiscalCorrection(c);
      assert.equal(p.action, "REVIEW_REQUIRED", JSON.stringify({ ...c, original: c.original }, (_k, v) => (typeof v === "bigint" ? v.toString() : v)));
      assert.ok(p.reasons.length > 0);
      assert.equal(p.automaticallyIssued, false);
    }
  });
  test("two partial credits cannot exceed the original", () => {
    const first = planFiscalCorrection(req(original(), { amountCents: 6000n }));
    assert.equal(first.action, "CREDIT_NOTE");
    assert.equal(planFiscalCorrection(req(original({ alreadyCreditedCents: 6000n }), { amountCents: 4000n })).action, "CREDIT_NOTE");
    assert.equal(planFiscalCorrection(req(original({ alreadyCreditedCents: 6000n }), { amountCents: 4001n })).action, "REVIEW_REQUIRED");
  });
});
