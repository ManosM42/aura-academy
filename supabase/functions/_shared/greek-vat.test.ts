// node --experimental-strip-types --test supabase/functions/_shared/greek-vat.test.ts
import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { isValidGreekVat } from "./greek-vat.ts";

/** Builds a valid number from 8 digits using the published algorithm (independent of the code under test). */
function withCheckDigit(first8: string): string {
  let sum = 0;
  for (let i = 0; i < 8; i++) sum += Number(first8[i]) * Math.pow(2, 8 - i);
  return first8 + String((sum % 11) % 10);
}

describe("Greek VAT number check", () => {
  test("accepts numbers with the right check digit", () => {
    for (const first8 of ["12345678", "09925921", "99999999", "04567890", "80123456"]) {
      assert.equal(isValidGreekVat(withCheckDigit(first8)), true, first8);
    }
  });
  test("rejects a wrong check digit, wrong length, letters, spaces inside and all zeros", () => {
    const good = withCheckDigit("12345678");
    const wrong = good.slice(0, 8) + String((Number(good[8]) + 1) % 10);
    assert.equal(isValidGreekVat(wrong), false);
    for (const bad of ["", "12345678", "1234567890", "ABCDEFGHI", "123 45678", "000000000", "12345678\n9"]) {
      assert.equal(isValidGreekVat(bad), false, JSON.stringify(bad));
    }
  });
  test("surrounding whitespace is tolerated", () => {
    assert.equal(isValidGreekVat(`  ${withCheckDigit("12345678")} `), true);
  });
});
