// Greek tax identification number (ΑΦΜ) check. Runtime-neutral. Identical copy for the browser: src/lib/greek-vat.ts (keep them in sync).
//
// Algorithm (public, used by AADE and all Greek invoicing software): 9 digits; the 9th is a check digit:
//   sum = d1*2^8 + d2*2^7 + ... + d8*2^1 ;  check = (sum mod 11) mod 10 ;  000000000 is invalid.
// This detects typos. It does NOT prove the number belongs to the named business: that is what the
// AADE VAT-lookup service (or the customer) is for.
export function isValidGreekVat(raw: string): boolean {
  const vat = raw.trim();
  if (!/^\d{9}$/.test(vat) || vat === "000000000") return false;
  let sum = 0;
  for (let i = 0; i < 8; i++) sum += Number(vat[i]) * 2 ** (8 - i);
  return (sum % 11) % 10 === Number(vat[8]);
}
