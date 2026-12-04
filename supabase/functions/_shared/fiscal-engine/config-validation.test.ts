// node --experimental-strip-types --test supabase/functions/_shared/fiscal-engine/config-validation.test.ts
import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { validateVatConfig } from "./config-validation.ts";
import { decideVat } from "./vat-engine.ts";

const EU26 = ["AT","BE","BG","HR","CY","CZ","DK","EE","FI","FR","DE","HU","IE","IT","LV","LT","LU","MT","NL","PL","PT","RO","SK","SI","ES","SE"];
const base = (): Record<string, unknown> => ({
  version: "cfg-2026-12-a", effectiveFrom: "2026-12-01", euCountries: [...EU26],
  products: {
    SUBSCRIPTION: { nature: "SERVICES", electronicService: true, domestic: { kind: "RATE", rateBp: 2400 } },
    BOOK: { nature: "GOODS", domestic: { kind: "RATE", rateBp: 600 } },
    SEMINAR: { nature: "SERVICES", electronicService: false, domestic: { kind: "EXEMPT", exemptionKey: "ACCOUNTANT_DEFINED" } },
  },
  euB2cGoods: "UNSET", euB2cElectronicServices: "UNSET", thirdCountryB2cGoods: "UNSET", thirdCountryB2cServices: "UNSET",
});
const problemsOf = (c: unknown) => { const r = validateVatConfig(c); return r.ok ? [] : r.problems; };
const mut = (f: (c: Record<string, any>) => void) => { const c = base() as Record<string, any>; f(c); return c; };

describe("VAT configuration validation", () => {
  test("a complete configuration is accepted and works with the engine", () => {
    const r = validateVatConfig(base());
    assert.equal(r.ok, true);
    if (r.ok) {
      const d = decideVat({ product: "BOOK", transactionDate: "2026-12-02", today: "2026-12-03", goodsShipped: true, customer: { country: "GR", kind: "INDIVIDUAL", vatIdStatus: "NOT_PROVIDED" } }, r.config);
      assert.equal(d.status, "DETERMINED");
      assert.equal(d.configVersion, "cfg-2026-12-a");
    }
  });
  test("non-objects are refused", () => {
    for (const bad of [null, undefined, "x", 1, [], true]) assert.ok(problemsOf(bad).length > 0);
  });
  test("unknown keys are refused at every level (typos are not silently ignored)", () => {
    assert.match(problemsOf(mut((c) => { c.euB2CGoods = "HOME_VAT"; })).join("|"), /unknown key "euB2CGoods"/);
    assert.match(problemsOf(mut((c) => { c.products.BOOK.rate = 6; })).join("|"), /unknown key "rate"/);
    assert.match(problemsOf(mut((c) => { c.products.BOOK.domestic.percent = 6; })).join("|"), /unknown key "percent"/);
    assert.match(problemsOf(mut((c) => { c.products.COURSE = { nature: "SERVICES" }; })).join("|"), /unknown product/);
  });
  test("version, dates", () => {
    assert.ok(problemsOf(mut((c) => { c.version = ""; })).length > 0);
    assert.ok(problemsOf(mut((c) => { c.version = "has space"; })).length > 0);
    assert.ok(problemsOf(mut((c) => { c.effectiveFrom = "2026-02-30"; })).length > 0);
    assert.ok(problemsOf(mut((c) => { c.effectiveTo = "2026-11-30"; })).length > 0);
    assert.deepEqual(problemsOf(mut((c) => { c.effectiveTo = "2027-12-31"; })), []);
  });
  test("rates must be whole basis points 0-10000; exemptions need a key; kind must be known", () => {
    for (const bad of [-1, 10001, 24, 24.5, "2400", null]) assert.ok(problemsOf(mut((c) => { c.products.BOOK.domestic.rateBp = bad; })).length > 0, String(bad));
    assert.deepEqual(problemsOf(mut((c) => { c.products.BOOK.domestic = { kind: "RATE", rateBp: 0 }; })), []);
    assert.match(problemsOf(mut((c) => { c.products.BOOK.domestic.rateBp = 24; })).join("|"), /24% is 2400/); // unit mistake
    assert.match(problemsOf(mut((c) => { c.destinationRatesBp = { FR: 20 }; })).join("|"), /20% is 2000/);
    assert.deepEqual(problemsOf(mut((c) => { c.products.BOOK.domestic.rateBp = 100; })), []); // 1% is plausible
    assert.ok(problemsOf(mut((c) => { c.products.BOOK.domestic = { kind: "EXEMPT" }; })).length > 0);
    assert.ok(problemsOf(mut((c) => { c.products.BOOK.domestic = { kind: "ZERO" }; })).length > 0);
  });
  test("a book is goods and a subscription is a service: the opposite is a mistake", () => {
    assert.match(problemsOf(mut((c) => { c.products.BOOK.nature = "SERVICES"; })).join("|"), /BOOK is a physical good/);
    assert.match(problemsOf(mut((c) => { c.products.SUBSCRIPTION.nature = "GOODS"; })).join("|"), /SUBSCRIPTION is a service/);
    assert.ok(problemsOf(mut((c) => { c.products.BOOK.nature = "PHYSICAL"; })).length > 0);
  });
  test("EU country list: ISO codes, no Greece, no duplicates, plausible size", () => {
    assert.ok(problemsOf(mut((c) => { c.euCountries.push("GR"); })).join("|").includes("must not contain GR"));
    assert.ok(problemsOf(mut((c) => { c.euCountries.push("de"); })).length > 0);
    assert.ok(problemsOf(mut((c) => { c.euCountries.push("DE"); })).join("|").includes("duplicate"));
    assert.ok(problemsOf(mut((c) => { c.euCountries = ["DE"]; })).length > 0);
    assert.ok(problemsOf(mut((c) => { c.euCountries = "DE,FR"; })).length > 0);
  });
  test("switches must be valid for their field; UNSET is valid", () => {
    assert.deepEqual(problemsOf(mut((c) => { c.euB2cGoods = "HOME_VAT"; c.thirdCountryB2cServices = "OUTSIDE_SCOPE"; c.thirdCountryB2cGoods = "EXPORT_EXEMPT_WITH_PROOF"; })), []);
    assert.ok(problemsOf(mut((c) => { c.euB2cGoods = "OUTSIDE_SCOPE"; })).length > 0);
    assert.ok(problemsOf(mut((c) => { c.thirdCountryB2cServices = "EXPORT_EXEMPT_WITH_PROOF"; })).length > 0);
    assert.ok(problemsOf(mut((c) => { delete c.euB2cGoods; })).length > 0);
  });
  test("OSS needs destination rates, and the rates must be valid foreign countries", () => {
    assert.match(problemsOf(mut((c) => { c.euB2cElectronicServices = "DESTINATION_VAT_OSS"; })).join("|"), /destinationRatesBp is empty/);
    assert.deepEqual(problemsOf(mut((c) => { c.euB2cElectronicServices = "DESTINATION_VAT_OSS"; c.destinationRatesBp = { FR: 2000 }; })), []);
    assert.ok(problemsOf(mut((c) => { c.destinationRatesBp = { GR: 2400 }; })).length > 0);
    assert.ok(problemsOf(mut((c) => { c.destinationRatesBp = { FR: 20 / 100 }; })).length > 0);
  });
  test("cleared products must be real products", () => {
    assert.deepEqual(problemsOf(mut((c) => { c.clearedCrossBorderProducts = ["SEMINAR"]; })), []);
    assert.ok(problemsOf(mut((c) => { c.clearedCrossBorderProducts = ["COURSE"]; })).length > 0);
  });
  test("all problems are reported at once", () => {
    const r = validateVatConfig({ version: "", effectiveFrom: "x", products: {}, euCountries: [], euB2cGoods: "?", foo: 1 });
    assert.equal(r.ok, false);
    if (!r.ok) assert.ok(r.problems.length >= 6);
  });
});
