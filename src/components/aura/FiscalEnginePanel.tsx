// "Fiscal engine" panel for /admin/fiscal: document registry, the accountant's VAT configuration, a decision simulator and the records.
// Everything here is read-only except SAVING a new VAT configuration version, which needs a typed confirmation and is audited.
// Nothing on this panel issues a fiscal document or moves money.
import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from "react";
import "@/styles/fiscal-engine.css";
import {
  PRODUCTS, getEngineOverview, getRegistry, getVatConfig, listConsents, listCorrections, listDecisions, listRefunds, saveVatConfig, simulate,
  type EngineOverview, type RegistryEntry, type SimulationInput, type VatDecisionView,
} from "@/lib/fiscal-engine-admin";

type Tab = "registry" | "config" | "simulator" | "decisions" | "corrections" | "consents";
const TABS: { id: Tab; label: string }[] = [
  { id: "registry", label: "Document registry" }, { id: "config", label: "VAT configuration" }, { id: "simulator", label: "Decision simulator" },
  { id: "decisions", label: "Tax decisions" }, { id: "corrections", label: "Corrections & refunds" }, { id: "consents", label: "Consents" },
];

const CONFIRM_PHRASE = "CONFIRMED BY ACCOUNTANT";

// NOTE: no rates and no exemptions: the accountant must fill them in. A product without "domestic" is sent to REVIEW_REQUIRED by the engine.
const TEMPLATE = {
  version: "cfg-YYYY-MM-a",
  effectiveFrom: "2026-12-01",
  euCountries: ["AT","BE","BG","HR","CY","CZ","DK","EE","FI","FR","DE","HU","IE","IT","LV","LT","LU","MT","NL","PL","PT","RO","SK","SI","ES","SE"],
  products: {
    SUBSCRIPTION: { nature: "SERVICES", electronicService: true },
    RENEWAL: { nature: "SERVICES", electronicService: true },
    UPGRADE: { nature: "SERVICES", electronicService: true },
    BOOK: { nature: "GOODS" },
    SEMINAR: { nature: "SERVICES", electronicService: false },
  },
  euB2cGoods: "UNSET",
  euB2cElectronicServices: "UNSET",
  thirdCountryB2cGoods: "UNSET",
  thirdCountryB2cServices: "UNSET",
};

function Badge({ tone, children }: { tone: "good" | "pending" | "bad" | "uncertain" | "neutral"; children: ReactNode }) {
  return <span className={`fx-badge fx-badge--${tone}`}>{children}</span>;
}

function cell(v: unknown): string {
  if (v === null || v === undefined) return "—";
  if (typeof v === "object") return JSON.stringify(v);
  return String(v);
}

function DataTable({ rows, columns, empty }: { rows: Record<string, unknown>[] | null; columns: string[]; empty: string }) {
  if (rows === null) return <p className="fx-muted">Loading…</p>;
  if (rows.length === 0) return <p className="fx-muted">{empty}</p>;
  return (
    <div className="fx-table-wrap">
      <table className="fx-table">
        <thead><tr>{columns.map((c) => <th key={c}>{c.replace(/_/g, " ")}</th>)}</tr></thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={String(r.id ?? i)}>
              {columns.map((c) => {
                const text = cell(r[c]);
                return <td key={c} className={typeof r[c] === "object" && r[c] !== null ? "fx-cell-json" : undefined} title={text}>{text}</td>;
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function FiscalEnginePanel() {
  const [tab, setTab] = useState<Tab>("registry");
  const [overview, setOverview] = useState<EngineOverview | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    getEngineOverview().then(setOverview).catch((e: Error) => setError(e.message));
  }, []);

  return (
    <section className="fx-panel">
      <div className="fx-panel__head">
        <h2 className="fx-panel__title">Fiscal engine</h2>
        {overview && (
          <div className="fx-actions">
            <Badge tone={overview.active_config_version ? "good" : "uncertain"}>
              {overview.active_config_version ? `VAT config ${overview.active_config_version}` : "no approved VAT configuration"}
            </Badge>
            <Badge tone="neutral">registry {overview.registry_version}</Badge>
            <Badge tone="neutral">rules {overview.rules_version}</Badge>
          </div>
        )}
      </div>
      {error && <div role="alert" className="fx-alert">{error} (are the migrations 20261129090000 and fiscal-engine-admin deployed?)</div>}
      <p className="fx-note">
        The engine decides which document and which VAT treatment applies, and says <strong>REVIEW_REQUIRED</strong> whenever it is not certain.
        It is not connected to issuance yet: no decision is recorded and no document is created from this panel.
      </p>

      <div className="fx-tabs" role="tablist" aria-label="Fiscal engine">
        {TABS.map((t) => (
          <button key={t.id} type="button" role="tab" id={`fx-tab-${t.id}`} aria-selected={tab === t.id} aria-controls={`fx-pane-${t.id}`} className="fx-tab" onClick={() => setTab(t.id)}>
            {t.label}
          </button>
        ))}
      </div>

      <div role="tabpanel" id={`fx-pane-${tab}`} aria-labelledby={`fx-tab-${tab}`}>
        {tab === "registry" && <RegistryPane />}
        {tab === "config" && <ConfigPane onSaved={() => getEngineOverview().then(setOverview).catch(() => undefined)} />}
        {tab === "simulator" && <SimulatorPane hasConfig={!!overview?.active_config_version} />}
        {tab === "decisions" && <ListPane load={() => listDecisions().then((r) => r.decisions)} empty="No decisions recorded yet (the engine is not connected to issuance)."
          columns={["decided_at", "source_type", "status", "segment", "document_type_key", "vat", "review_reasons", "config_version"]} />}
        {tab === "corrections" && <CorrectionsPane />}
        {tab === "consents" && <ListPane load={() => listConsents().then((r) => r.consents)} empty="No consents recorded yet."
          columns={["accepted_at", "source_type", "user_id", "text_version", "confirmation_sent_at"]} />}
      </div>
    </section>
  );
}

function useLoad<T>(fn: () => Promise<T>): { data: T | null; error: string | null; reload: () => void } {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [n, setN] = useState(0);
  useEffect(() => {
    let live = true;
    setData(null);
    fn().then((d) => live && setData(d)).catch((e: Error) => live && setError(e.message));
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [n]);
  return { data, error, reload: () => { setError(null); setN((x) => x + 1); } };
}

function ListPane({ load, columns, empty }: { load: () => Promise<Record<string, unknown>[]>; columns: string[]; empty: string }) {
  const { data, error } = useLoad(load);
  return <>{error && <div role="alert" className="fx-alert">{error}</div>}<DataTable rows={data} columns={columns} empty={empty} /></>;
}

function CorrectionsPane() {
  const c = useLoad(() => listCorrections().then((r) => r.corrections));
  const r = useLoad(() => listRefunds().then((x) => x.refunds));
  return (
    <>
      <p className="fx-note">A refund (money back via Viva) and a fiscal correction (credit document) are separate records. A correction is only a plan until an administrator approves it.</p>
      {(c.error || r.error) && <div role="alert" className="fx-alert">{c.error ?? r.error}</div>}
      <h3 className="fx-subhead">Planned and issued corrections</h3>
      <DataTable rows={c.data} columns={["created_at", "action", "credit_document_type_key", "amount_cents", "is_partial", "status", "reasons"]} empty="No corrections." />
      <h3 className="fx-subhead">Payment refunds</h3>
      <DataTable rows={r.data} columns={["recorded_at", "environment", "source_type", "refund_reference", "amount_cents", "reason"]} empty="No refunds recorded." />
    </>
  );
}

function RegistryPane() {
  const { data, error } = useLoad(getRegistry);
  if (error) return <div role="alert" className="fx-alert">{error}</div>;
  if (!data) return <p className="fx-muted">Loading…</p>;
  const rows: RegistryEntry[] = data.documents;
  return (
    <div className="fx-table-wrap">
      <table className="fx-table">
        <thead><tr><th>Code</th><th>Document</th><th>Category</th><th>For</th><th>Correlated</th><th>Automatic</th><th>Verified</th></tr></thead>
        <tbody>
          {rows.map((d) => (
            <tr key={d.key} title={d.note ?? ""}>
              <td><code className="fx-code">{d.mydataCode}</code></td>
              <td>{d.titleEl}<br /><span className="fx-muted">{d.titleEn}</span></td>
              <td>{d.category}</td>
              <td>{d.segments.length ? d.segments.join(", ") : "decided by a person"}</td>
              <td>{d.requiresCorrelation ? "needs original MARK" : "—"}</td>
              <td>{d.automatable ? <Badge tone="good">yes</Badge> : <Badge tone="neutral">no</Badge>}</td>
              <td>{d.verification === "AADE_DOCUMENT_READ" ? <Badge tone="good">read in AADE doc</Badge> : <Badge tone="uncertain">unverified</Badge>}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function ConfigPane({ onSaved }: { onSaved: () => void }) {
  const active = useLoad(getVatConfig);
  const [text, setText] = useState(JSON.stringify(TEMPLATE, null, 2));
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  async function save(ev: FormEvent) {
    ev.preventDefault();
    if (busy) return;
    let parsed: unknown;
    try {
      parsed = JSON.parse(text);
    } catch {
      setMsg({ ok: false, text: "This is not valid JSON." });
      return;
    }
    const phrase = window.prompt(`Only after your accountant approved this configuration. A saved version can never be edited, only replaced by a new one.\n\nType ${CONFIRM_PHRASE} to save:`);
    if (phrase !== CONFIRM_PHRASE) return;
    setBusy(true);
    setMsg(null);
    try {
      const r = await saveVatConfig(parsed, phrase);
      setMsg({ ok: true, text: `Saved as version ${r.version}.` });
      active.reload();
      onSaved();
    } catch (e) {
      setMsg({ ok: false, text: (e as Error).message });
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={save} className="fx-form fx-form--wide">
      <p className="fx-note">
        Rates are in <strong>hundredths of a percent</strong> (24% = 2400). Leave a product without <code>domestic</code> to make the engine ask for review.
        The template contains no rates on purpose: they come from your accountant. Cross-border switches stay <code>UNSET</code> (= review) until the accountant decides.
        {active.data?.active ? ` Active version: ${active.data.active.version}.` : " No approved configuration yet."}
      </p>
      {msg && <div role={msg.ok ? "status" : "alert"} className={msg.ok ? "fx-notice" : "fx-alert"}>{msg.text}</div>}
      <label className="fx-label">Configuration (JSON)
        <textarea className="fx-textarea" value={text} onChange={(e) => setText(e.target.value)} spellCheck={false} aria-label="VAT configuration JSON" />
      </label>
      <div className="fx-actions">
        <button className="fx-btn" type="submit" disabled={busy}>Validate and save as a new version…</button>
        <button className="fx-btn fx-btn--ghost" type="button" disabled={!active.data?.active}
          onClick={() => active.data?.active && setText(JSON.stringify(active.data.active.config, null, 2))}>Load active version</button>
        <button className="fx-btn fx-btn--ghost" type="button" onClick={() => setText(JSON.stringify(TEMPLATE, null, 2))}>Reset to template</button>
      </div>
    </form>
  );
}

function SimulatorPane({ hasConfig }: { hasConfig: boolean }) {
  const registry = useLoad(getRegistry);
  const [f, setF] = useState({ product: "BOOK", country: "GR", kind: "INDIVIDUAL", vatIdStatus: "NOT_PROVIDED", date: "", shipped: true, evidence: false, territory: false });
  const [result, setResult] = useState<VatDecisionView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function run(ev: FormEvent) {
    ev.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const input: SimulationInput = {
        product: f.product as SimulationInput["product"],
        transactionDate: f.date || undefined,
        goodsShipped: f.shipped,
        specialTerritory: f.territory,
        customer: { country: f.country.trim().toUpperCase(), kind: f.kind as "INDIVIDUAL" | "BUSINESS", vatIdStatus: f.vatIdStatus as SimulationInput["customer"]["vatIdStatus"], businessEvidence: f.evidence },
      };
      setResult((await simulate(input)).decision);
    } catch (e) {
      setResult(null);
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const doc = result?.documentKey ? registry.data?.documents.find((d) => d.key === result.documentKey) : null;
  return (
    <>
      {!hasConfig && <div className="fx-note">Save an approved VAT configuration first: the simulator uses it.</div>}
      <form onSubmit={run} className="fx-form fx-form--wide">
        <div className="fx-fields">
          <label className="fx-label">Product
            <select className="fx-select" value={f.product} onChange={(e) => setF({ ...f, product: e.target.value })}>{PRODUCTS.map((p) => <option key={p}>{p}</option>)}</select>
          </label>
          <label className="fx-label">Customer country (ISO, e.g. GR)
            <input className="fx-input" value={f.country} maxLength={2} onChange={(e) => setF({ ...f, country: e.target.value })} required />
          </label>
          <label className="fx-label">Customer
            <select className="fx-select" value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value })}><option>INDIVIDUAL</option><option>BUSINESS</option></select>
          </label>
          <label className="fx-label">VAT number check
            <select className="fx-select" value={f.vatIdStatus} onChange={(e) => setF({ ...f, vatIdStatus: e.target.value })}>
              <option>NOT_PROVIDED</option><option>VALID</option><option>INVALID</option><option>UNVERIFIED</option>
            </select>
          </label>
          <label className="fx-label">Date of supply (empty = today)
            <input className="fx-input" type="date" value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} />
          </label>
        </div>
        <div className="fx-actions">
          <label className="fx-check"><input type="checkbox" checked={f.shipped} onChange={(e) => setF({ ...f, shipped: e.target.checked })} />Goods are shipped out of Greece</label>
          <label className="fx-check"><input type="checkbox" checked={f.evidence} onChange={(e) => setF({ ...f, evidence: e.target.checked })} />Business evidence collected (non-EU)</label>
          <label className="fx-check"><input type="checkbox" checked={f.territory} onChange={(e) => setF({ ...f, territory: e.target.checked })} />Special territory outside the EU VAT area</label>
        </div>
        <div><button className="fx-btn" type="submit" disabled={busy || !hasConfig}>Run simulation</button></div>
      </form>
      {error && <div role="alert" className="fx-alert">{error}</div>}
      {result && (
        <div className={`fx-result ${result.status === "DETERMINED" ? "fx-result--ok" : "fx-result--review"}`} aria-live="polite">
          <div className="fx-actions">
            <Badge tone={result.status === "DETERMINED" ? "good" : "uncertain"}>{result.status}</Badge>
            {result.segment && <Badge tone="neutral">{result.segment}</Badge>}
          </div>
          {result.status === "DETERMINED" && (
            <dl className="fx-dl" style={{ marginTop: 14 }}>
              <div><dt>Document</dt><dd>{doc ? `${doc.mydataCode} · ${doc.titleEl}` : result.documentKey}</dd></div>
              <div><dt>VAT</dt><dd>{result.vat?.kind === "RATE" ? `${(result.vat.rateBp ?? 0) / 100}%${result.vat.destinationCountry ? ` (${result.vat.destinationCountry}, OSS)` : ""}` : `none: ${result.vat?.reason}${result.vat?.exemptionKey ? ` (${result.vat.exemptionKey})` : ""}`}</dd></div>
              <div><dt>Evidence to keep</dt><dd>{result.evidenceRequired.length ? result.evidenceRequired.join(", ") : "—"}</dd></div>
              <div><dt>Versions</dt><dd>rules {result.rulesVersion} · config {result.configVersion} · registry {result.registryVersion}</dd></div>
            </dl>
          )}
          {result.reviewReasons.length > 0 && (<><h4 className="fx-subhead">Why a person must decide</h4><ul className="fx-list fx-list--review">{result.reviewReasons.map((r) => <li key={r}>{r}</li>)}</ul></>)}
          <h4 className="fx-subhead">How it was decided</h4>
          <ul className="fx-list">{result.reasons.map((r) => <li key={r}>{r}</li>)}</ul>
        </div>
      )}
    </>
  );
}
