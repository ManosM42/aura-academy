#!/usr/bin/env python3
"""Applies the phase-4 edits to EXISTING repository files.

Why a patch script and not whole files: these six files already exist and contain code that is not ours (checkout modal,
fiscal-issue-sale, ...). Every edit below is an exact find-and-replace of a snippet read from `main`. If a snippet is not
found exactly once, that FILE is left completely untouched and the script says which edit failed. Safe to run twice
(an edit whose marker is already present is skipped).

    python3 scripts/apply-phase4-patches.py            # apply
    python3 scripts/apply-phase4-patches.py --check    # only report, change nothing
"""
import re
import sys
from pathlib import Path

CHECK = "--check" in sys.argv
ROOT = Path(__file__).resolve().parent.parent

# Each patch: (marker present once applied, old snippet, new snippet, expected occurrences)
PATCHES = {}

# ----------------------------------------------------------------------------------------------- admin page
PATCHES["src/routes/admin.fiscal.tsx"] = [
    ("ConnectionsSection }", 'import "@/styles/fiscal-admin.css";\n',
     'import "@/styles/fiscal-admin.css";\nimport { ConnectionsSection } from "@/components/aura/FiscalConnections";\n', 1),
    ("<ConnectionsSection onChanged", '      <OverviewSection state={overview} />\n\n      <DocumentsSection',
     '      <ConnectionsSection onChanged={reloadAll} />\n\n      <OverviewSection state={overview} />\n\n      <DocumentsSection', 1),
    # fiscal_documents.environment holds 'demo' | 'live' (that is what fiscal-issue-sale writes), never 'production'.
    ('{ value: "live", label: "Live" }', '  { value: "production", label: "Production" },\n', '  { value: "live", label: "Live" },\n', 1),
    ("Credentials are write-only", '            Read-only view of fiscal documents, email deliveries and queue health. Resend and recovery actions\n            are not on this page yet.\n',
     '            Fiscal documents, email deliveries, queue health and the AADE, Viva and Resend connections.\n            Credentials are write-only and are never shown again after saving.\n', 1),
]

# ----------------------------------------------------------------------------------------------- fiscal-issue-sale
BOOK_CUSTOMER_FN = '''/** Customer of a book order that asked for an INVOICE. Null for a retail receipt. Incomplete details block issuing. */
function bookInvoiceCustomer(data: Record<string, unknown>): FiscalCustomer | null {
  if (data.wants_invoice !== true) return null;
  const vat = textOrNull(data.invoice_vat_number);
  const street = textOrNull(data.invoice_address);
  const zip = textOrNull(data.invoice_postal_code);
  const city = textOrNull(data.invoice_city);
  const country = textOrNull(data.invoice_country);
  const name = textOrNull(data.invoice_company_name);
  if (!vat || !street || !zip || !city || !country || !name) {
    throw new HttpError(409, "customer_incomplete", "An invoice was requested but the invoice details are incomplete");
  }
  return {
    customerVATId: vat,
    customerName: name,
    customerStreet: street,
    customerZip: zip,
    customerCity: city,
    customerCountry: country,
  };
}

'''

RECEIPT_CASE_FN = '''/**
 * Receipt or invoice? A customer with invoice details gets the INVOICE case (Viva: 1.1 / 2.1 with cbCustomer);
 * everyone else gets the retail receipt case (11.1 / 11.2). Whether the line is goods or a service (1.1 vs 2.1,
 * 11.1 vs 11.2) comes from the charge item case of the product.
 */
function receiptCaseFor(config: FiscalConfig, source: SaleSource): bigint {
  return source.customer ? config.invoiceReceiptCase : config.saleReceiptCase;
}

'''

PATCHES["supabase/functions/fiscal-issue-sale/index.ts"] = [
    ("makeFiscalTokenProvider }",
     '// UNVERIFIED: the export name and signature come from the fiscal token module, which was not in the files sent.\nimport { getFiscalAccessToken } from "../_shared/fiscal/token.ts";\n',
     'import { fiscalClientCredentialsFromEnv, makeFiscalTokenProvider } from "../_shared/fiscal/token.ts";\n', 1),
    ("invoiceReceiptCase: bigint;", '  saleReceiptCase: bigint;\n  payItemCase: bigint;\n  acceptedFtStates: readonly string[];\n',
     '  saleReceiptCase: bigint;\n  /** ftReceiptCase used when the customer asked for an invoice (FISCAL_INVOICE_RECEIPT_CASE). */\n  invoiceReceiptCase: bigint;\n  payItemCase: bigint;\n  acceptedFtStates: readonly string[];\n', 1),
    ('caseFromEnv("FISCAL_INVOICE_RECEIPT_CASE")', '    saleReceiptCase: caseFromEnv("FISCAL_SALE_RECEIPT_CASE"),\n',
     '    saleReceiptCase: caseFromEnv("FISCAL_SALE_RECEIPT_CASE"),\n    invoiceReceiptCase: caseFromEnv("FISCAL_INVOICE_RECEIPT_CASE"),\n', 1),
    ("ftReceiptCase: receiptCaseFor(config, source),\n      receiptMoment", '      ftReceiptCase: config.saleReceiptCase,\n      receiptMoment: moment,',
     '      ftReceiptCase: receiptCaseFor(config, source),\n      receiptMoment: moment,', 1),
    ("ftReceiptCase: receiptCaseFor(config, source),\n    currencyCode", '    ftReceiptCase: config.saleReceiptCase,\n    currencyCode: EUR_CODE,\n    receiptAmount: source.amount,',
     '    ftReceiptCase: receiptCaseFor(config, source),\n    currencyCode: EUR_CODE,\n    receiptAmount: source.amount,', 1),
    ("function receiptCaseFor(", 'function buildRequest(config: FiscalConfig, source: SaleSource, doc: SaleDocRow): FiscalReceiptRequest {',
     RECEIPT_CASE_FN + 'function buildRequest(config: FiscalConfig, source: SaleSource, doc: SaleDocRow): FiscalReceiptRequest {', 1),
    # BUG FIX: postReceipt needs (signal) => Promise<string>. getFiscalAccessToken takes (environment, credentials, signal),
    # so passing it directly made the first argument the AbortSignal and could never authenticate.
    ("makeFiscalTokenProvider(config.environment,",
     '  const sent = await postReceipt(config.environment, request, getFiscalAccessToken);',
     '  const sent = await postReceipt(\n    config.environment,\n    request,\n    makeFiscalTokenProvider(config.environment, fiscalClientCredentialsFromEnv(config.environment, (name) => Deno.env.get(name))),\n  );', 1),
    ("invoice_company_name,invoice_vat_number",
     '    .select("status,payment_provider,payment_environment,quantity,total_cents,currency,paid_at,viva_order_code,viva_transaction_id,email")',
     '    .select("status,payment_provider,payment_environment,quantity,total_cents,currency,paid_at,viva_order_code,viva_transaction_id,email,wants_invoice,invoice_company_name,invoice_vat_number,invoice_address,invoice_postal_code,invoice_city,invoice_country")', 1),
    ("function bookInvoiceCustomer(", 'async function loadBookOrder(db: SupabaseClient, id: string): Promise<SaleSource> {',
     BOOK_CUSTOMER_FN + 'async function loadBookOrder(db: SupabaseClient, id: string): Promise<SaleSource> {', 1),
    ("customer: bookInvoiceCustomer(data", '    description: clip(`Book, ${quantity} pcs`),\n    transactionId: uuidOrNull(data.viva_transaction_id),\n    orderCode: textOrNull(data.viva_order_code),\n    email: textOrNull(data.email),\n    customer: null,\n  };',
     '    description: clip(`Book, ${quantity} pcs`),\n    transactionId: uuidOrNull(data.viva_transaction_id),\n    orderCode: textOrNull(data.viva_order_code),\n    email: textOrNull(data.email),\n    customer: bookInvoiceCustomer(data as Record<string, unknown>),\n  };', 1),
]

# ----------------------------------------------------------------------------------------------- fiscal-email-worker
ISSUER_FNS = '''/** Who issued the document. Read from non-secret secrets so the email shows the legal issuer. */
function issuerLines(): string[] {
  const read = (name: string) => Deno.env.get(name)?.trim() || null;
  const vat = read("FISCAL_MERCHANT_VAT");
  return [
    read("FISCAL_ISSUER_LEGAL_NAME"),
    read("FISCAL_ISSUER_ADDRESS"),
    vat ? "ΑΦΜ: " + vat : null,
    read("FISCAL_ISSUER_TAX_OFFICE") ? "ΔΟΥ: " + read("FISCAL_ISSUER_TAX_OFFICE") : null,
  ].filter((line): line is string => line !== null);
}

function issuerHtml(): string {
  const lines = issuerLines();
  if (lines.length === 0) return "";
  return '<p style="margin:0 0 12px"><strong>' + escapeHtmlText(lines[0]) + "</strong>" +
    lines.slice(1).map((l) => "<br>" + escapeHtmlText(l)).join("") + "</p>";
}

'''

ESCAPE_FN = '''/* fx-escape-v2 */
/** HTML-escapes text for element content and quoted attributes. */
function escapeHtmlText(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}
'''

PATCHES["supabase/functions/fiscal-email-worker/index.ts"] = [
    # regex patch: replace the whole function (its body must really escape)
    ("fx-escape-v2", ("REGEX", r"/\*\* HTML-escapes text for element content and quoted attributes\. \*/\nfunction escapeHtmlText\(value: string\): string \{.*?\n\}\n"), ESCAPE_FN, 1),
    ("issuerHtml()}", '    <p>Thank you for your payment. Your fiscal receipt has been issued.</p>',
     '    ${issuerHtml()}\n    <p>Thank you for your payment. Your fiscal receipt has been issued.</p>', 1),
    ("...issuerLines(),", '    "Your receipt from AURA Academy",\n    "",\n    `Receipt reference: ${doc.receipt_reference}`,',
     '    "Your receipt from AURA Academy",\n    "",\n    ...issuerLines(),\n    ...(issuerLines().length > 0 ? [""] : []),\n    `Receipt reference: ${doc.receipt_reference}`,', 1),
    ("function issuerLines(", 'function renderHtml(doc: DocumentForEmail, amountMinor: bigint): string {',
     ISSUER_FNS + 'function renderHtml(doc: DocumentForEmail, amountMinor: bigint): string {', 1),
]

# ----------------------------------------------------------------------------------------------- create-book-checkout
PATCHES["supabase/functions/create-book-checkout/index.ts"] = [
    ("isValidGreekVat }", 'import { quoteForCaller } from "../_shared/discount.ts";\n',
     'import { quoteForCaller } from "../_shared/discount.ts";\nimport { isValidGreekVat } from "../_shared/greek-vat.ts";\n', 1),
    ("const wantsInvoice = body.wantsInvoice === true;", '    const notes = str(body.notes, 500);\n',
     '''    const notes = str(body.notes, 500);

    // Optional INVOICE (instead of a retail receipt). Validated again here: the browser is never trusted.
    const wantsInvoice = body.wantsInvoice === true;
    const invoiceCompanyName = str(body.invoiceCompanyName, 150);
    const invoiceVatNumber = str(body.invoiceVatNumber, 20);
    const invoiceTaxOffice = str(body.invoiceTaxOffice, 100);
    const invoiceActivity = str(body.invoiceActivity, 150);
    const invoiceAddress = str(body.invoiceAddress, 200);
    const invoiceCity = str(body.invoiceCity, 100);
    const invoicePostalCode = str(body.invoicePostalCode, 20);
''', 1),
    ('error: "invalid_invoice_details"', '      return reply({ error: "invalid_input" }, 400);\n    }\n\n    // 1. Read the authoritative book price from Supabase.',
     '''      return reply({ error: "invalid_input" }, 400);
    }

    if (
      wantsInvoice &&
      (!invoiceCompanyName ||
        !isValidGreekVat(invoiceVatNumber) ||
        !invoiceAddress ||
        !invoiceCity ||
        !invoicePostalCode)
    ) {
      return reply({ error: "invalid_invoice_details" }, 400);
    }

    // 1. Read the authoritative book price from Supabase.''', 1),
    ("wants_invoice: wantsInvoice,", '        notes: notes || null,\n        status: "pending",',
     '''        notes: notes || null,
        wants_invoice: wantsInvoice,
        invoice_company_name: wantsInvoice ? invoiceCompanyName : null,
        invoice_vat_number: wantsInvoice ? invoiceVatNumber.trim() : null,
        invoice_tax_office: wantsInvoice ? invoiceTaxOffice || null : null,
        invoice_activity: wantsInvoice ? invoiceActivity || null : null,
        invoice_address: wantsInvoice ? invoiceAddress : null,
        invoice_city: wantsInvoice ? invoiceCity : null,
        invoice_postal_code: wantsInvoice ? invoicePostalCode : null,
        invoice_country: "GR",
        status: "pending",''', 1),
]

# ----------------------------------------------------------------------------------------------- src/lib/book.ts
PATCHES["src/lib/book.ts"] = [
    ("wantsInvoice?: boolean;", '  notes: string;\n}\n\nexport function formatMoney',
     '''  notes: string;
  /** Ask for an invoice (with VAT number) instead of a retail receipt. */
  wantsInvoice?: boolean;
  invoiceCompanyName?: string;
  invoiceVatNumber?: string;
  invoiceTaxOffice?: string;
  invoiceActivity?: string;
  invoiceAddress?: string;
  invoiceCity?: string;
  invoicePostalCode?: string;
}

export function formatMoney''', 1),
    ("invalid_invoice_details:", '  not_found: "We could not find this order.",',
     '  not_found: "We could not find this order.",\n  invalid_invoice_details: "Ελέγξτε τα στοιχεία τιμολογίου: επωνυμία, έγκυρο ΑΦΜ (9 ψηφία), διεύθυνση, πόλη και ΤΚ.",', 1),
    ("wants_invoice?: boolean;", '  paid_at: string | null;\n  shipped_at: string | null;\n}',
     '  paid_at: string | null;\n  shipped_at: string | null;\n  wants_invoice?: boolean;\n  invoice_company_name?: string | null;\n  invoice_vat_number?: string | null;\n}', 1),
]

# ----------------------------------------------------------------------------------------------- BookCheckoutModal
INVOICE_UI = '''
                        <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
                          <p className="mb-3 text-[11px] font-semibold uppercase tracking-[0.2em] text-white/45">Παραστατικό</p>
                          <div role="radiogroup" aria-label="Τύπος παραστατικού" className="grid grid-cols-2 gap-2">
                            {(["receipt", "invoice"] as const).map((t) => (
                              <button
                                key={t}
                                type="button"
                                role="radio"
                                aria-checked={docType === t}
                                onClick={() => setDocType(t)}
                                className={`rounded-xl border px-3 py-2.5 text-sm font-semibold outline-none transition-all focus-visible:ring-2 focus-visible:ring-white/60 ${
                                  docType === t ? "border-white/70 bg-white/15 text-white" : "border-white/15 bg-black/40 text-white/60 hover:border-white/40"
                                }`}
                              >
                                {t === "receipt" ? "Απόδειξη" : "Τιμολόγιο"}
                              </button>
                            ))}
                          </div>

                          {docType === "receipt" ? (
                            <p className="mt-3 text-xs leading-relaxed text-white/45">
                              Θα εκδοθεί απόδειξη λιανικής πώλησης και θα σταλεί στο email σου.
                            </p>
                          ) : (
                            <div className="mt-4 space-y-4">
                              <Field label="Επωνυμία / Ονοματεπώνυμο" required>
                                <input required className={fieldClass} value={invoice.companyName} onChange={(e) => setInv("companyName", e.target.value)} />
                              </Field>
                              <div className="grid gap-4 sm:grid-cols-2">
                                <Field label="ΑΦΜ" required>
                                  <input required inputMode="numeric" maxLength={9} className={fieldClass} value={invoice.vatNumber} onChange={(e) => setInv("vatNumber", e.target.value.replace(/\\D/g, ""))} placeholder="9 ψηφία" />
                                </Field>
                                <Field label="ΔΟΥ">
                                  <input className={fieldClass} value={invoice.taxOffice} onChange={(e) => setInv("taxOffice", e.target.value)} placeholder="Προαιρετικό" />
                                </Field>
                              </div>
                              {invoice.vatNumber.length === 9 && !isValidGreekVat(invoice.vatNumber) && (
                                <p role="alert" className="text-xs text-white/80">Το ΑΦΜ δεν φαίνεται έγκυρο. Έλεγξέ το.</p>
                              )}
                              <Field label="Δραστηριότητα / Επάγγελμα">
                                <input className={fieldClass} value={invoice.activity} onChange={(e) => setInv("activity", e.target.value)} placeholder="Προαιρετικό" />
                              </Field>
                              <Field label="Διεύθυνση έδρας" required>
                                <input required className={fieldClass} value={invoice.address} onChange={(e) => setInv("address", e.target.value)} placeholder="Οδός και αριθμός" />
                              </Field>
                              <div className="grid gap-4 sm:grid-cols-2">
                                <Field label="Πόλη" required>
                                  <input required className={fieldClass} value={invoice.city} onChange={(e) => setInv("city", e.target.value)} />
                                </Field>
                                <Field label="ΤΚ" required>
                                  <input required className={fieldClass} value={invoice.postalCode} onChange={(e) => setInv("postalCode", e.target.value)} />
                                </Field>
                              </div>
                              <p className="text-xs leading-relaxed text-white/45">
                                Το τιμολόγιο εκδίδεται ηλεκτρονικά και διαβιβάζεται στην ΑΑΔΕ. Τα στοιχεία δεν μπορούν να αλλάξουν μετά την πληρωμή, γι' αυτό έλεγξέ τα προσεκτικά.
                              </p>
                            </div>
                          )}
                        </div>'''

INVOICE_HELPERS = '''  function setInv<K extends keyof typeof EMPTY_INVOICE>(key: K, value: string) {
    setInvoice((f) => ({ ...f, [key]: value }));
  }

  /** Message to show when the invoice details are not acceptable, otherwise null. */
  function invoiceProblem(): string | null {
    if (docType !== "invoice") return null;
    if (!invoice.companyName.trim() || !invoice.address.trim() || !invoice.city.trim() || !invoice.postalCode.trim()) {
      return "Συμπλήρωσε επωνυμία, διεύθυνση, πόλη και ΤΚ για το τιμολόγιο.";
    }
    if (!isValidGreekVat(invoice.vatNumber)) return "Το ΑΦΜ δεν είναι έγκυρο (9 ψηφία).";
    return null;
  }

  function invoicePayload() {
    if (docType !== "invoice") return { wantsInvoice: false };
    return {
      wantsInvoice: true,
      invoiceCompanyName: invoice.companyName.trim(),
      invoiceVatNumber: invoice.vatNumber.trim(),
      invoiceTaxOffice: invoice.taxOffice.trim(),
      invoiceActivity: invoice.activity.trim(),
      invoiceAddress: invoice.address.trim(),
      invoiceCity: invoice.city.trim(),
      invoicePostalCode: invoice.postalCode.trim(),
    };
  }

'''

PATCHES["src/components/aura/BookCheckoutModal.tsx"] = [
    ("greek-vat", 'import { getPlan, type PlanId } from "@/lib/plans";\n',
     'import { getPlan, type PlanId } from "@/lib/plans";\nimport { isValidGreekVat } from "@/lib/greek-vat";\n', 1),
    ("const EMPTY_INVOICE", 'const STEPS: { key: Step; label: string }[] = [',
     'const EMPTY_INVOICE = {\n  companyName: "",\n  vatNumber: "",\n  taxOffice: "",\n  activity: "",\n  address: "",\n  city: "",\n  postalCode: "",\n};\n\nconst STEPS: { key: Step; label: string }[] = [', 1),
    ("const [docType, setDocType]", '  const [confirmed, setConfirmed] = useState(false);\n  // What the server will really charge',
     '  const [confirmed, setConfirmed] = useState(false);\n  // Receipt (default) or invoice with VAT number.\n  const [docType, setDocType] = useState<"receipt" | "invoice">("receipt");\n  const [invoice, setInvoice] = useState(EMPTY_INVOICE);\n  // What the server will really charge', 1),
    ("setDocType(\"receipt\");\n    setInvoice(EMPTY_INVOICE);", '    setServerQuote(null);\n    setConfirmed(false);\n  }, [open]);',
     '    setServerQuote(null);\n    setConfirmed(false);\n    setDocType("receipt");\n    setInvoice(EMPTY_INVOICE);\n  }, [open]);', 1),
    ("function invoicePayload()", '  async function handleDetails(e: FormEvent) {', INVOICE_HELPERS + '  async function handleDetails(e: FormEvent) {', 1),
    ("...invoicePayload() })", 'createBookCheckout({ quantity, ...form })', 'createBookCheckout({ quantity, ...form, ...invoicePayload() })', 2),
    ("const problem = invoiceProblem();", '    if (busy) return;\n    setError(null);\n    setBusy(true);\n    let redirecting = false;',
     '    if (busy) return;\n    const problem = invoiceProblem();\n    if (problem) {\n      setError(problem);\n      return;\n    }\n    setError(null);\n    setBusy(true);\n    let redirecting = false;', 1),
    ("Τύπος παραστατικού", '''                        <Field label="Delivery notes">
                          <textarea rows={2} className={fieldClass} value={form.notes} onChange={(e) => set("notes", e.target.value)} placeholder="Optional: doorbell, preferred time..." />
                        </Field>''',
     '''                        <Field label="Delivery notes">
                          <textarea rows={2} className={fieldClass} value={form.notes} onChange={(e) => set("notes", e.target.value)} placeholder="Optional: doorbell, preferred time..." />
                        </Field>
''' + INVOICE_UI, 1),
]


def convert_eol(s: str, crlf: bool) -> str:
    return s.replace("\n", "\r\n") if crlf else s


def apply_file(rel: str, patches) -> bool:
    path = ROOT / rel
    if not path.exists():
        print(f"  MISSING FILE {rel}")
        return False
    raw = path.read_bytes().decode("utf-8")
    crlf = "\r\n" in raw
    text = raw
    ok = True
    changed = 0
    for marker, old, new, count in patches:
        marker_c = convert_eol(marker, crlf)
        if marker_c in text:
            print(f"  already applied: {marker[:48]!r}")
            continue
        new_c = convert_eol(new, crlf)
        if isinstance(old, tuple):  # regex patch
            matches = list(re.finditer(old[1], text, flags=re.S))
            if len(matches) != 1:
                print(f"  NOT FOUND (regex matched {len(matches)}x): {marker[:60]!r}")
                ok = False
                continue
            m = matches[0]
            text = text[: m.start()] + new_c + text[m.end():]
            changed += 1
            continue
        old_c = convert_eol(old, crlf)
        found = text.count(old_c)
        if found != count:
            print(f"  NOT FOUND (expected {count}x, found {found}x): {old.strip().splitlines()[0][:80]!r}")
            ok = False
            continue
        text = text.replace(old_c, new_c)
        changed += 1
    if not ok:
        print(f"  -> {rel}: left UNTOUCHED (an anchor did not match)")
        return False
    if changed and not CHECK:
        path.write_bytes(text.encode("utf-8"))
    print(f"  -> {rel}: {'would change' if CHECK else 'changed'} {changed} edit(s)" if changed else f"  -> {rel}: nothing to do")
    return True


def main() -> int:
    failed = []
    for rel, patches in PATCHES.items():
        print(rel)
        if not apply_file(rel, patches):
            failed.append(rel)
    if failed:
        print("\nFAILED files (not modified):", ", ".join(failed))
        print("The repository file differs from the version the patch was written against. Send me that file.")
        return 1
    print("\nAll edits " + ("verified." if CHECK else "applied."))
    return 0


if __name__ == "__main__":
    sys.exit(main())
