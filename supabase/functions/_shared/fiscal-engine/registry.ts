// Versioned registry of fiscal document types (myDATA). The ONLY place that names document types.
// Runtime-neutral. Every other module refers to a type by `key`, never by a loose code string.
//
// VERIFICATION STATUS: the codes and Greek titles below were read from AADE's own material
// ("myDATA Αναλυτική Περιγραφή Λειτουργίας v0.5" on aade.gr, and AADE's "Είδη παραστατικών" table as mirrored in provider
// documentation), and the list of valid invoice types and the use of 9.3 / 10.1 / 10.2 was confirmed in the official
// "myDATA API Documentation v2.0.2 (ERP)" (section 5.3, invoiceHeader). The titles in the appendix table 8.1 of v2.0.2 were NOT
// read, so every entry carries `verification`. Run the DEMO and compare with the appendix before LIVE.
// Which type is legally right for a given sale is decided in vat-engine.ts and, in the end, by the accountant.

export const REGISTRY_VERSION = "2026-11-28.1";

export type Segment = "GR_B2C" | "GR_B2B" | "EU_B2C" | "EU_B2B" | "THIRD_B2C" | "THIRD_B2B";
export type DocCategory = "RETAIL" | "INVOICE" | "CREDIT" | "DISPATCH";
export type Nature = "GOODS" | "SERVICES" | "EITHER";

export type Verification =
  | "AADE_DOCUMENT_READ" // read in an AADE-hosted document
  | "UNVERIFIED"; // named in the request, not found in any source read

export interface DocumentTypeEntry {
  /** Stable internal identifier. Never reused. */
  key: string;
  /** Official myDATA invoice type code. */
  mydataCode: string;
  titleEl: string;
  titleEn: string;
  category: DocCategory;
  nature: Nature;
  /** Customer segments this document is meant for. Empty = decided case by case. */
  segments: readonly Segment[];
  /** Must the customer's identity (name, tax id, address) be on the document? */
  requiresCustomerIdentity: boolean;
  /** A credit document must reference the document it corrects. */
  requiresCorrelation: boolean;
  /** Key of the document type that credits this one, if any. */
  creditedByKey: string | null;
  /** Cancellation via CancelInvoice: never assumed. 'UNVERIFIED' means: confirm the AADE procedure before enabling. */
  cancellation: "UNVERIFIED";
  /**
   * May the engine pick this type automatically? False for types that need data this system does not produce
   * (dispatch and receiving notes need the separate digital delivery-note API) or that are only chosen by a human.
   */
  automatable: boolean;
  verification: Verification;
  note?: string;
}

const READ = "AADE_DOCUMENT_READ" as const;

export const DOCUMENT_TYPES: readonly DocumentTypeEntry[] = Object.freeze([
  // ----- Invoices (sales of goods)
  { key: "INVOICE_GOODS", mydataCode: "1.1", titleEl: "Τιμολόγιο Πώλησης", titleEn: "Sales invoice", category: "INVOICE", nature: "GOODS", segments: ["GR_B2B"], requiresCustomerIdentity: true, requiresCorrelation: false, creditedByKey: "CREDIT_INVOICE_RELATED", cancellation: "UNVERIFIED", automatable: true, verification: READ },
  { key: "INVOICE_GOODS_INTRA_EU", mydataCode: "1.2", titleEl: "Τιμολόγιο Πώλησης / Ενδοκοινοτικές Παραδόσεις", titleEn: "Sales invoice / intra-Community supply of goods", category: "INVOICE", nature: "GOODS", segments: ["EU_B2B"], requiresCustomerIdentity: true, requiresCorrelation: false, creditedByKey: "CREDIT_INVOICE_RELATED", cancellation: "UNVERIFIED", automatable: true, verification: READ },
  { key: "INVOICE_GOODS_THIRD_COUNTRY", mydataCode: "1.3", titleEl: "Τιμολόγιο Πώλησης / Παραδόσεις Τρίτων Χωρών", titleEn: "Sales invoice / supply to third countries (export)", category: "INVOICE", nature: "GOODS", segments: ["THIRD_B2B"], requiresCustomerIdentity: true, requiresCorrelation: false, creditedByKey: "CREDIT_INVOICE_RELATED", cancellation: "UNVERIFIED", automatable: true, verification: READ },
  // ----- Invoices (services)
  { key: "INVOICE_SERVICES", mydataCode: "2.1", titleEl: "Τιμολόγιο Παροχής Υπηρεσιών", titleEn: "Service invoice", category: "INVOICE", nature: "SERVICES", segments: ["GR_B2B"], requiresCustomerIdentity: true, requiresCorrelation: false, creditedByKey: "CREDIT_INVOICE_RELATED", cancellation: "UNVERIFIED", automatable: true, verification: READ },
  { key: "INVOICE_SERVICES_INTRA_EU", mydataCode: "2.2", titleEl: "Τιμολόγιο Παροχής / Ενδοκοινοτική Παροχή Υπηρεσιών", titleEn: "Service invoice / intra-Community supply of services", category: "INVOICE", nature: "SERVICES", segments: ["EU_B2B"], requiresCustomerIdentity: true, requiresCorrelation: false, creditedByKey: "CREDIT_INVOICE_RELATED", cancellation: "UNVERIFIED", automatable: true, verification: READ },
  { key: "INVOICE_SERVICES_THIRD_COUNTRY", mydataCode: "2.3", titleEl: "Τιμολόγιο Παροχής / Παροχή Υπηρεσιών σε λήπτη Τρίτης Χώρας", titleEn: "Service invoice / services to a third-country recipient", category: "INVOICE", nature: "SERVICES", segments: ["THIRD_B2B"], requiresCustomerIdentity: true, requiresCorrelation: false, creditedByKey: "CREDIT_INVOICE_RELATED", cancellation: "UNVERIFIED", automatable: true, verification: READ },
  // ----- Credit invoices
  { key: "CREDIT_INVOICE_RELATED", mydataCode: "5.1", titleEl: "Πιστωτικό Τιμολόγιο / Συσχετιζόμενο", titleEn: "Credit invoice, correlated to the original", category: "CREDIT", nature: "EITHER", segments: [], requiresCustomerIdentity: true, requiresCorrelation: true, creditedByKey: null, cancellation: "UNVERIFIED", automatable: true, verification: READ },
  { key: "CREDIT_INVOICE_UNRELATED", mydataCode: "5.2", titleEl: "Πιστωτικό Τιμολόγιο / Μη Συσχετιζόμενο", titleEn: "Credit invoice, not correlated", category: "CREDIT", nature: "EITHER", segments: [], requiresCustomerIdentity: true, requiresCorrelation: false, creditedByKey: null, cancellation: "UNVERIFIED", automatable: false, verification: READ, note: "Only by explicit review: a correlated credit (5.1) is the default." },
  // ----- Retail
  { key: "RETAIL_RECEIPT_GOODS", mydataCode: "11.1", titleEl: "Απόδειξη Λιανικής Πώλησης (ΑΛΠ)", titleEn: "Retail sales receipt", category: "RETAIL", nature: "GOODS", segments: ["GR_B2C", "EU_B2C", "THIRD_B2C"], requiresCustomerIdentity: false, requiresCorrelation: false, creditedByKey: "CREDIT_RETAIL", cancellation: "UNVERIFIED", automatable: true, verification: READ },
  { key: "RETAIL_RECEIPT_SERVICES", mydataCode: "11.2", titleEl: "Απόδειξη Παροχής Υπηρεσιών (ΑΠΥ)", titleEn: "Service receipt", category: "RETAIL", nature: "SERVICES", segments: ["GR_B2C", "EU_B2C", "THIRD_B2C"], requiresCustomerIdentity: false, requiresCorrelation: false, creditedByKey: "CREDIT_RETAIL", cancellation: "UNVERIFIED", automatable: true, verification: READ },
  { key: "RETAIL_SIMPLIFIED_INVOICE", mydataCode: "11.3", titleEl: "Απλοποιημένο Τιμολόγιο", titleEn: "Simplified invoice", category: "RETAIL", nature: "EITHER", segments: [], requiresCustomerIdentity: false, requiresCorrelation: false, creditedByKey: "CREDIT_RETAIL", cancellation: "UNVERIFIED", automatable: false, verification: READ, note: "Not selected automatically." },
  { key: "CREDIT_RETAIL", mydataCode: "11.4", titleEl: "Πιστωτικό Στοιχείο Λιανικής", titleEn: "Retail credit document", category: "CREDIT", nature: "EITHER", segments: [], requiresCustomerIdentity: false, requiresCorrelation: true, creditedByKey: null, cancellation: "UNVERIFIED", automatable: true, verification: READ },
  // ----- Dispatch and receiving notes. Types confirmed in AADE v2.0.2 section 5.3 (9.3 "Δελτίο Αποστολής", 10.1 and 10.2 take a
  // receivingNotePurpose = "Αιτία Έκδοσης Δελτίου Ποσοτικής Παραλαβής"). They are NOT automatable here: they need the separate
  // "Ψηφιακό Δελτίο Αποστολής" API (loading/delivery addresses, move purpose, carrier steps), which is not implemented.
  { key: "DISPATCH_NOTE", mydataCode: "9.3", titleEl: "Δελτίο Αποστολής", titleEn: "Dispatch note", category: "DISPATCH", nature: "GOODS", segments: [], requiresCustomerIdentity: true, requiresCorrelation: false, creditedByKey: null, cancellation: "UNVERIFIED", automatable: false, verification: READ, note: "Needs the digital delivery-note API (separate AADE specification). Whether a dispatch note is legally required for AURA book shipments is an accountant decision." },
  { key: "RECEIVING_NOTE_10_1", mydataCode: "10.1", titleEl: "Δελτίο Ποσοτικής Παραλαβής (10.1)", titleEn: "Quantity receiving note (type 10.1)", category: "DISPATCH", nature: "GOODS", segments: [], requiresCustomerIdentity: true, requiresCorrelation: false, creditedByKey: null, cancellation: "UNVERIFIED", automatable: false, verification: READ, note: "Confirmed as a type that carries receivingNotePurpose. The exact title of 10.1 versus 10.2 is in appendix 8.1, which was not read." },
  { key: "RECEIVING_NOTE_10_2", mydataCode: "10.2", titleEl: "Δελτίο Ποσοτικής Παραλαβής (10.2)", titleEn: "Quantity receiving note (type 10.2)", category: "DISPATCH", nature: "GOODS", segments: [], requiresCustomerIdentity: true, requiresCorrelation: false, creditedByKey: null, cancellation: "UNVERIFIED", automatable: false, verification: READ, note: "See 10.1." },
] as const satisfies readonly DocumentTypeEntry[]);

const BY_KEY = new Map(DOCUMENT_TYPES.map((d) => [d.key, d]));
const BY_CODE = new Map(DOCUMENT_TYPES.map((d) => [d.mydataCode, d]));

export function documentTypeByKey(key: string): DocumentTypeEntry {
  const entry = BY_KEY.get(key);
  if (!entry) throw new Error(`unknown document type key: ${key}`);
  return entry;
}

export function documentTypeByCode(code: string): DocumentTypeEntry | null {
  return BY_CODE.get(code) ?? null;
}

/** Types the engine may pick automatically: verified AND supported by this system (see `automatable`). */
export function isUsable(key: string): boolean {
  const entry = documentTypeByKey(key);
  return entry.verification === "AADE_DOCUMENT_READ" && entry.automatable;
}

/**
 * The credit document for an original, by default. Retail originals are credited by 11.4, invoices by 5.1.
 * Returns null when the original has no automatic credit type (then a human decides).
 */
export function creditTypeFor(originalKey: string): DocumentTypeEntry | null {
  const original = documentTypeByKey(originalKey);
  return original.creditedByKey ? documentTypeByKey(original.creditedByKey) : null;
}
