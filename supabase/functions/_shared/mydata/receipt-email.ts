// Renders the customer email for a document that AADE myDATA accepted (it has a MARK and a UID).
//
// WHAT THIS IS, AND WHAT IT IS NOT. myDATA returns identifiers (UID, MARK, sometimes a QR URL); it does not return a
// printable receipt. This module renders the data that was transmitted, plus the issuer details the business
// configured, into an email. Whether that rendering satisfies the Greek rules for the customer-facing document
// (certified software / provider requirements, mandatory elements and layout) has NOT been confirmed by an
// accountant or against AADE rules. See docs/mydata/README.md, accountant question 5.
//
// It refuses to render without a MARK, a UID and the issuer's legal details, so it can never produce a "receipt"
// for something that was not transmitted.

export interface IssuerDetails {
  legalName: string | null;
  vatNumber: string;
  taxOffice: string | null;
  address: string | null;
  postalCode: string | null;
  city: string | null;
  activity: string | null;
}

export interface ReceiptData {
  environment: "demo" | "live";
  scenario: "SUBSCRIPTION" | "RENEWAL" | "UPGRADE" | "BOOK" | "SEMINAR";
  invoiceType: string;
  series: string;
  aa: string;
  /** YYYY-MM-DD */
  issueDate: string;
  netCents: bigint;
  vatCents: bigint;
  grossCents: bigint;
  /** Hundredths of a percent: 2400 = 24%. */
  vatRateBp: number;
  mark: string | null;
  uid: string | null;
  qrUrl: string | null;
  issuer: IssuerDetails;
}

export interface ReceiptEmail {
  to: string;
  subject: string;
  html: string;
  text: string;
  idempotencyKey: string;
}

const TITLES: Readonly<Record<string, string>> = {
  "11.1": "Απόδειξη Λιανικής Πώλησης",
  "11.2": "Απόδειξη Παροχής Υπηρεσιών",
};

const DESCRIPTIONS: Readonly<Record<ReceiptData["scenario"], string>> = {
  SUBSCRIPTION: "Συνδρομή AURA Academy",
  RENEWAL: "Ανανέωση συνδρομής AURA Academy",
  UPGRADE: "Αναβάθμιση συνδρομής AURA Academy",
  BOOK: "Βιβλίο AURA",
  SEMINAR: "Online σεμινάριο AURA",
};

const ESCAPES: Readonly<Record<string, string>> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
export function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (c) => ESCAPES[c] ?? c);
}

export function documentTitle(invoiceType: string): string {
  return TITLES[invoiceType] ?? `Παραστατικό (τύπος ${invoiceType})`;
}

/** 12345n becomes "123,45 €". */
export function formatEuro(cents: bigint): string {
  const whole = (cents / 100n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return `${whole},${(cents % 100n).toString().padStart(2, "0")} €`;
}

/** 2400 becomes "24", 650 becomes "6,5". */
export function formatRate(bp: number): string {
  const whole = Math.trunc(bp / 100);
  const frac = bp % 100;
  return frac === 0 ? String(whole) : `${whole},${String(frac).padStart(2, "0").replace(/0$/, "")}`;
}

export function formatGreekDate(iso: string): string {
  const [y, m, d] = iso.split("-");
  return `${d}/${m}/${y}`;
}

/** Everything that must be present before a document may be emailed. Empty list means renderable. */
export function receiptProblems(d: ReceiptData): string[] {
  const p: string[] = [];
  if (!d.mark || !/^\d{1,19}$/.test(d.mark)) p.push("MARK is missing");
  if (!d.uid) p.push("UID is missing");
  if (d.netCents + d.vatCents !== d.grossCents) p.push("amounts do not add up");
  const i = d.issuer;
  if (!i.legalName) p.push("issuer legal name is not configured");
  if (!i.taxOffice) p.push("issuer tax office is not configured");
  if (!i.address || !i.postalCode || !i.city) p.push("issuer address is not configured");
  if (!/^\d{9}$/.test(i.vatNumber)) p.push("issuer VAT number is invalid");
  return p;
}

export interface RenderOptions {
  to: string;
  idempotencyKey: string;
}

export function renderReceiptEmail(d: ReceiptData, o: RenderOptions): ReceiptEmail {
  const problems = receiptProblems(d);
  if (problems.length > 0) throw new Error(`cannot render document email: ${problems.join("; ")}`);

  const demo = d.environment === "demo";
  const title = documentTitle(d.invoiceType);
  const number = `${d.series} ${d.aa}`;
  const description = DESCRIPTIONS[d.scenario];
  const issuer = d.issuer;
  const issuerLine = `${issuer.address}, ${issuer.postalCode} ${issuer.city}`;
  const banner = "ΔΟΚΙΜΑΣΤΙΚΟ ΠΕΡΙΒΑΛΛΟΝ (DEMO) — ΔΕΝ ΕΙΝΑΙ ΕΓΚΥΡΟ ΦΟΡΟΛΟΓΙΚΟ ΠΑΡΑΣΤΑΤΙΚΟ";
  const subject = `${demo ? "[DEMO] " : ""}${title} ${number} — AURA Academy`;

  const rows: [string, string][] = [
    ["Περιγραφή", description],
    ["Καθαρή αξία", formatEuro(d.netCents)],
    [`ΦΠΑ ${formatRate(d.vatRateBp)}%`, formatEuro(d.vatCents)],
    ["Σύνολο", formatEuro(d.grossCents)],
  ];

  const text = [
    demo ? banner : null,
    title.toUpperCase(),
    "",
    `${issuer.legalName}`,
    issuer.activity ? `${issuer.activity}` : null,
    issuerLine,
    `ΑΦΜ: ${issuer.vatNumber} — ΔΟΥ: ${issuer.taxOffice}`,
    "",
    `Αριθμός: ${number}`,
    `Ημερομηνία έκδοσης: ${formatGreekDate(d.issueDate)}`,
    "",
    ...rows.map(([k, v]) => `${k}: ${v}`),
    "",
    "Το παραστατικό διαβιβάστηκε στην ΑΑΔΕ (myDATA).",
    `ΜΑΡΚ: ${d.mark}`,
    `UID: ${d.uid}`,
    d.qrUrl ? `Επαλήθευση: ${d.qrUrl}` : null,
  ]
    .filter((l): l is string => l !== null)
    .join("\n");

  const e = escapeHtml;
  const tableRows = rows
    .map(([k, v], i) => `<tr><td style="padding:6px 0;${i === rows.length - 1 ? "font-weight:bold;border-top:1px solid #999;" : ""}">${e(k)}</td><td style="padding:6px 0;text-align:right;${i === rows.length - 1 ? "font-weight:bold;border-top:1px solid #999;" : ""}">${e(v)}</td></tr>`)
    .join("");
  const html =
    `<div style="font-family:Arial,Helvetica,sans-serif;max-width:560px;margin:0 auto;color:#111">` +
    (demo ? `<p style="background:#fde68a;border:2px solid #b45309;padding:10px;font-weight:bold">${e(banner)}</p>` : "") +
    `<h2 style="margin:0 0 12px">${e(title)}</h2>` +
    `<p style="margin:0 0 12px"><strong>${e(issuer.legalName as string)}</strong><br>` +
    (issuer.activity ? `${e(issuer.activity)}<br>` : "") +
    `${e(issuerLine)}<br>ΑΦΜ: ${e(issuer.vatNumber)} — ΔΟΥ: ${e(issuer.taxOffice as string)}</p>` +
    `<p style="margin:0 0 12px">Αριθμός: <strong>${e(number)}</strong><br>Ημερομηνία έκδοσης: ${e(formatGreekDate(d.issueDate))}</p>` +
    `<table style="width:100%;border-collapse:collapse">${tableRows}</table>` +
    `<p style="margin:16px 0 0;font-size:13px">Το παραστατικό διαβιβάστηκε στην ΑΑΔΕ (myDATA).<br>` +
    `ΜΑΡΚ: <strong>${e(d.mark as string)}</strong><br>UID: ${e(d.uid as string)}` +
    (d.qrUrl ? `<br>Επαλήθευση: <a href="${e(d.qrUrl)}">${e(d.qrUrl)}</a>` : "") +
    `</p></div>`;

  return { to: o.to, subject, html, text, idempotencyKey: o.idempotencyKey };
}
