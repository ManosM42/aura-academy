// Strict validation of a VAT configuration before it is stored. Pure and unit-tested.
// Unknown keys are REJECTED so a typo cannot silently be ignored. Nothing is defaulted: the accountant supplies every value.

import type { CrossBorderSwitch, Product, VatConfig } from "./vat-engine.ts";

export const PRODUCTS: readonly Product[] = ["SUBSCRIPTION", "RENEWAL", "UPGRADE", "DOWNGRADE_ADJUSTMENT", "BOOK", "SEMINAR"];
/** Physical books are goods; everything else AURA sells is a service. A config that says otherwise is a mistake, not a choice. */
const GOODS_PRODUCTS: readonly Product[] = ["BOOK"];

const SWITCHES = {
  euB2cGoods: ["UNSET", "HOME_VAT", "DESTINATION_VAT_OSS"],
  euB2cElectronicServices: ["UNSET", "HOME_VAT", "DESTINATION_VAT_OSS"],
  thirdCountryB2cGoods: ["UNSET", "EXPORT_EXEMPT_WITH_PROOF", "HOME_VAT"],
  thirdCountryB2cServices: ["UNSET", "OUTSIDE_SCOPE", "HOME_VAT"],
} as const satisfies Record<string, readonly CrossBorderSwitch[]>;

const TOP_KEYS = new Set([
  "version", "effectiveFrom", "effectiveTo", "products", "euCountries", "euB2cGoods", "euB2cElectronicServices",
  "thirdCountryB2cGoods", "thirdCountryB2cServices", "destinationRatesBp", "clearedCrossBorderProducts",
]);
const PRODUCT_KEYS = new Set(["nature", "electronicService", "domestic"]);

function isObject(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function isIsoDate(v: unknown): v is string {
  if (typeof v !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const d = new Date(`${v}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v;
}

function isRateBp(v: unknown): v is number {
  return typeof v === "number" && Number.isInteger(v) && v >= 0 && v <= 10000;
}

/** A non-zero rate below 1% (under 100 basis points) is almost certainly "24" typed instead of "2400". */
function looksLikePercent(v: number): boolean {
  return v > 0 && v < 100;
}

export function validateVatConfig(raw: unknown): { ok: true; config: VatConfig } | { ok: false; problems: string[] } {
  const problems: string[] = [];
  if (!isObject(raw)) return { ok: false, problems: ["the configuration must be an object"] };

  for (const k of Object.keys(raw)) if (!TOP_KEYS.has(k)) problems.push(`unknown key "${k}"`);

  if (typeof raw.version !== "string" || !/^[A-Za-z0-9._-]{1,60}$/.test(raw.version)) problems.push("version must be 1-60 characters: letters, digits, . _ -");
  if (!isIsoDate(raw.effectiveFrom)) problems.push("effectiveFrom must be a real date YYYY-MM-DD");
  if (raw.effectiveTo !== undefined) {
    if (!isIsoDate(raw.effectiveTo)) problems.push("effectiveTo must be a real date YYYY-MM-DD");
    else if (isIsoDate(raw.effectiveFrom) && raw.effectiveTo < raw.effectiveFrom) problems.push("effectiveTo must not be before effectiveFrom");
  }

  // products
  if (!isObject(raw.products) || Object.keys(raw.products).length === 0) {
    problems.push("products must list at least one product");
  } else {
    for (const [name, value] of Object.entries(raw.products)) {
      const where = `products.${name}`;
      if (!PRODUCTS.includes(name as Product)) { problems.push(`${where}: unknown product`); continue; }
      if (!isObject(value)) { problems.push(`${where} must be an object`); continue; }
      for (const k of Object.keys(value)) if (!PRODUCT_KEYS.has(k)) problems.push(`${where}: unknown key "${k}"`);
      if (value.nature !== "GOODS" && value.nature !== "SERVICES") problems.push(`${where}.nature must be GOODS or SERVICES`);
      else if (GOODS_PRODUCTS.includes(name as Product) !== (value.nature === "GOODS")) {
        problems.push(`${where}.nature is ${value.nature}, but ${name} is ${GOODS_PRODUCTS.includes(name as Product) ? "a physical good" : "a service"}`);
      }
      if (value.electronicService !== undefined && typeof value.electronicService !== "boolean") problems.push(`${where}.electronicService must be true or false`);
      if (value.domestic !== undefined) {
        const d = value.domestic;
        if (!isObject(d)) problems.push(`${where}.domestic must be an object`);
        else if (d.kind === "RATE") {
          if (!isRateBp(d.rateBp)) problems.push(`${where}.domestic.rateBp must be a whole number 0-10000 (2400 = 24%)`);
          else if (looksLikePercent(d.rateBp)) problems.push(`${where}.domestic.rateBp is ${d.rateBp} = ${d.rateBp / 100}%: rates are in hundredths of a percent, 24% is 2400`);
          for (const k of Object.keys(d)) if (k !== "kind" && k !== "rateBp") problems.push(`${where}.domestic: unknown key "${k}"`);
        } else if (d.kind === "EXEMPT") {
          if (typeof d.exemptionKey !== "string" || !/^[A-Za-z0-9_.-]{1,60}$/.test(d.exemptionKey)) problems.push(`${where}.domestic.exemptionKey must be 1-60 characters`);
          for (const k of Object.keys(d)) if (k !== "kind" && k !== "exemptionKey") problems.push(`${where}.domestic: unknown key "${k}"`);
        } else problems.push(`${where}.domestic.kind must be RATE or EXEMPT`);
      }
    }
  }

  // EU countries
  if (!Array.isArray(raw.euCountries)) problems.push("euCountries must be a list of ISO country codes");
  else {
    const seen = new Set<string>();
    for (const c of raw.euCountries) {
      if (typeof c !== "string" || !/^[A-Z]{2}$/.test(c)) problems.push(`euCountries: "${String(c)}" is not an uppercase ISO 3166-1 alpha-2 code`);
      else if (c === "GR") problems.push("euCountries must not contain GR (Greece is the home country)");
      else if (seen.has(c)) problems.push(`euCountries: duplicate ${c}`);
      else seen.add(c);
    }
    if (raw.euCountries.length < 20 || raw.euCountries.length > 30) problems.push("euCountries should list the other EU member states (about 26)");
  }

  // switches
  for (const [key, allowed] of Object.entries(SWITCHES)) {
    const v = raw[key];
    if (typeof v !== "string" || !(allowed as readonly string[]).includes(v)) problems.push(`${key} must be one of: ${allowed.join(", ")}`);
  }

  // destination rates
  if (raw.destinationRatesBp !== undefined) {
    if (!isObject(raw.destinationRatesBp)) problems.push("destinationRatesBp must be an object");
    else for (const [c, r] of Object.entries(raw.destinationRatesBp)) {
      if (!/^[A-Z]{2}$/.test(c) || c === "GR") problems.push(`destinationRatesBp: "${c}" is not a valid foreign country code`);
      if (!isRateBp(r)) problems.push(`destinationRatesBp.${c} must be a whole number 0-10000`);
      else if (looksLikePercent(r)) problems.push(`destinationRatesBp.${c} is ${r} = ${r / 100}%: rates are in hundredths of a percent, 20% is 2000`);
    }
  }

  // cleared products
  if (raw.clearedCrossBorderProducts !== undefined) {
    if (!Array.isArray(raw.clearedCrossBorderProducts)) problems.push("clearedCrossBorderProducts must be a list");
    else for (const p of raw.clearedCrossBorderProducts) if (!PRODUCTS.includes(p as Product)) problems.push(`clearedCrossBorderProducts: unknown product "${String(p)}"`);
  }

  // OSS needs rates for the countries it will be used for: at least one rate must exist
  if ((raw.euB2cGoods === "DESTINATION_VAT_OSS" || raw.euB2cElectronicServices === "DESTINATION_VAT_OSS")
      && (!isObject(raw.destinationRatesBp) || Object.keys(raw.destinationRatesBp).length === 0)) {
    problems.push("a destination-VAT (OSS) switch is chosen but destinationRatesBp is empty");
  }

  if (problems.length > 0) return { ok: false, problems };
  return { ok: true, config: raw as unknown as VatConfig };
}
