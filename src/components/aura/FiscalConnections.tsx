// "Connections & APIs" panel for /admin/fiscal. Shows every integration, its environment and status, and lets a fiscal
// admin configure the direct AADE myDATA integration. Secrets are write-only: after saving, the form is cleared and the
// server never returns them. Every control calls the admin-only Edge Function `mydata-admin`, which re-checks the caller.
import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from "react";
import {
  SCENARIOS,
  confirmRule,
  disableLive,
  enableLive,
  getMyDataStatus,
  saveIssuerDetails,
  saveMyDataSettings,
  saveRule,
  setDemoEmailRedirect,
  setIssueSince,
  setIssuanceChannel,
  setMyDataCredentials,
  setMyDataEnvironment,
  testEmail,
  testMyDataConnection,
  type IssuanceChannel,
  type MyDataEnv,
  type MyDataStatus,
  type Scenario,
} from "@/lib/mydata-admin";

type Tone = "good" | "pending" | "bad" | "uncertain" | "neutral";

const CHANNEL_LABEL: Record<IssuanceChannel, string> = {
  none: "None (nothing is issued)",
  mydata: "Direct AADE myDATA",
  viva_fiscalisation: "Viva Fiscal (Viva transmits to AADE)",
};

function Badge({ tone, children }: { tone: Tone; children: ReactNode }) {
  return <span className={`fx-badge fx-badge--${tone}`}>{children}</span>;
}

function when(value: string | null | undefined): string {
  if (!value) return "—";
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? value : d.toLocaleString();
}

function Card({ title, subtitle, tone, children }: { title: string; subtitle?: string; tone?: Tone; children: ReactNode }) {
  return (
    <article className={`fx-card${tone ? ` fx-card--${tone}` : ""}`}>
      <header className="fx-card__head">
        <h3 className="fx-card__title">{title}</h3>
        {subtitle && <p className="fx-card__sub">{subtitle}</p>}
      </header>
      {children}
    </article>
  );
}

function Row({ k, children }: { k: string; children: ReactNode }) {
  return (
    <div className="fx-kv">
      <span className="fx-kv__k">{k}</span>
      <span className="fx-kv__v">{children}</span>
    </div>
  );
}

export function ConnectionsSection({ onChanged }: { onChanged?: () => void }) {
  const [status, setStatus] = useState<MyDataStatus | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      setStatus(await getMyDataStatus());
      setError(null);
    } catch (e) {
      setError((e as Error).message);
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);

  /** Runs an action, shows the result, reloads. Never leaves the buttons stuck. */
  async function run(label: string, fn: () => Promise<unknown>) {
    if (busy) return;
    setBusy(true);
    setNotice(null);
    setError(null);
    try {
      await fn();
      setNotice(`${label}: done.`);
      await load();
      onChanged?.();
    } catch (e) {
      setError(`${label}: ${(e as Error).message}`);
    } finally {
      setBusy(false);
    }
  }

  if (error && !status) {
    return (
      <section className="fx-panel">
        <div className="fx-panel__head"><h2 className="fx-panel__title">Connections &amp; APIs</h2></div>
        <div role="alert" className="fx-alert">{error}</div>
        <p className="fx-muted">
          If this says the myDATA tables are missing, the migrations <code>20261128090000</code> to <code>20261128130000</code>{" "}
          have not been applied yet (docs/VIVA_FISCAL_AADE_SETUP.md, section 6).
        </p>
      </section>
    );
  }
  if (!status || !status.config) {
    return <section className="fx-panel"><div className="fx-panel__head"><h2 className="fx-panel__title">Connections &amp; APIs</h2></div><p className="fx-muted">Loading…</p></section>;
  }

  const cfg = status.config;
  const liveActive = cfg.active_environment === "live";
  const byEnv = (e: MyDataEnv) => ({
    settings: status.settings.find((s) => s.environment === e),
    cred: status.credentials.find((c) => c.environment === e),
    rules: status.rules.filter((r) => r.environment === e),
    counts: status.invoice_counts[e] ?? {},
  });

  return (
    <section className="fx-panel fx-connections">
      <div className="fx-panel__head">
        <h2 className="fx-panel__title">Connections &amp; APIs</h2>
        <div className="fx-actions">
          <Badge tone={liveActive ? "bad" : "pending"}>{liveActive ? "LIVE ACTIVE" : "DEMO / TEST"}</Badge>
          <button type="button" className="fx-btn fx-btn--ghost" disabled={busy} onClick={() => void load()}>Reload</button>
        </div>
      </div>

      {liveActive && (
        <div className="fx-livebar" role="status">
          LIVE MODE: real documents are transmitted to AADE through <strong>{CHANNEL_LABEL[cfg.issuance_channel]}</strong>.
        </div>
      )}
      {error && <div role="alert" className="fx-alert">{error}</div>}
      {notice && <div role="status" className="fx-notice">{notice}</div>}

      <div className="fx-grid">
        <Card title="Viva Payments" subtitle="Payment processing" tone="neutral">
          <Row k="Sandbox host">demo.vivapayments.com</Row>
          <Row k="Production host">www.vivapayments.com</Row>
          <Row k="Selected by">secret <code>VIVA_ENV</code> (sandbox | production)</Row>
          <p className="fx-muted fx-small">Change with <code>scripts/viva-setup.sh</code> (option 3). Not changeable from the browser, by design.</p>
        </Card>

        <Card title="Viva Fiscal" subtitle="Viva signs and sends the receipt to AADE" tone="neutral">
          <Row k="Token (demo)">demo-accounts.vivapayments.com</Row>
          <Row k="Token (live)">accounts.vivapayments.com</Row>
          <Row k="Selected by">secret <code>FISCAL_ENVIRONMENT</code> (demo | live)</Row>
          <Row k="Issuing channel">
            {cfg.issuance_channel === "viva_fiscalisation" ? <Badge tone="good">selected</Badge> : <Badge tone="neutral">not selected</Badge>}
          </Row>
        </Card>

        <Card title="AADE myDATA (direct)" subtitle="Official AADE REST API" tone={cfg.issuance_channel === "mydata" ? "good" : "neutral"}>
          <Row k="DEMO endpoint">{byEnv("demo").settings?.base_url ?? "—"}</Row>
          <Row k="LIVE endpoint">{byEnv("live").settings?.base_url ?? "—"}</Row>
          <Row k="Active environment"><Badge tone={liveActive ? "bad" : "pending"}>{cfg.active_environment.toUpperCase()}</Badge></Row>
          <Row k="LIVE gate">{cfg.live_enabled ? <Badge tone="bad">OPEN</Badge> : <Badge tone="good">closed</Badge>}</Row>
        </Card>

        <Card title="Resend" subtitle="Customer email" tone="neutral">
          <Row k="Secrets"><code>RESEND_API_KEY</code>, <code>RESEND_FROM_EMAIL</code></Row>
          <Row k="DEMO emails go to">{cfg.demo_email_redirect ?? <Badge tone="uncertain">not set (DEMO mails are skipped)</Badge>}</Row>
          <div className="fx-actions">
            <button type="button" className="fx-btn fx-btn--ghost" disabled={busy}
              onClick={() => void run("Email test", async () => {
                const r = await testEmail();
                if (!r.ok) throw new Error(r.message ?? r.kind);
              })}>Send test email</button>
          </div>
          <p className="fx-muted fx-small">Without a verified domain Resend only delivers to your own account address.</p>
        </Card>
      </div>

      <h3 className="fx-subhead">Issuance channel (exactly one issues fiscal documents)</h3>
      <div className="fx-filters">
        <select className="fx-select" aria-label="Issuance channel" value={cfg.issuance_channel} disabled={busy}
          onChange={(e) => {
            const channel = e.target.value as IssuanceChannel;
            if (!window.confirm(`Switch the issuing channel to "${CHANNEL_LABEL[channel]}"? Leaving myDATA also closes the LIVE gate.`)) return;
            void run("Channel", () => setIssuanceChannel(channel));
          }}>
          {(Object.keys(CHANNEL_LABEL) as IssuanceChannel[]).map((c) => <option key={c} value={c}>{CHANNEL_LABEL[c]}</option>)}
        </select>
        <button type="button" className="fx-btn fx-btn--ghost" disabled={busy || liveActive}
          onClick={() => void run("Environment", () => setMyDataEnvironment("demo"))}>Use DEMO</button>
        <button type="button" className="fx-btn fx-btn--danger" disabled={busy || liveActive || !cfg.live_enabled}
          onClick={() => {
            const phrase = window.prompt('LIVE sends REAL fiscal documents. Type SWITCH TO LIVE to continue:');
            if (phrase !== "SWITCH TO LIVE") return;
            void run("Environment", () => setMyDataEnvironment("live", phrase));
          }}>Switch to LIVE</button>
        {cfg.live_enabled ? (
          <button type="button" className="fx-btn fx-btn--ghost" disabled={busy}
            onClick={() => void run("Disable LIVE", () => disableLive())}>Disable LIVE</button>
        ) : (
          <button type="button" className="fx-btn fx-btn--danger" disabled={busy}
            onClick={() => {
              const phrase = window.prompt("Open the LIVE gate? Every LIVE prerequisite is checked. Type ENABLE LIVE:");
              if (phrase !== "ENABLE LIVE") return;
              void run("Enable LIVE", () => enableLive(phrase));
            }}>Enable LIVE…</button>
        )}
      </div>

      {(["demo", "live"] as const).map((env) => {
        const e = byEnv(env);
        return (
          <EnvironmentBlock key={env} env={env} settings={e.settings} cred={e.cred} rules={e.rules} counts={e.counts} busy={busy} run={run} />
        );
      })}

      <h3 className="fx-subhead">Email address for DEMO documents</h3>
      <RedirectForm current={cfg.demo_email_redirect} busy={busy} run={run} />
    </section>
  );
}

type Runner = (label: string, fn: () => Promise<unknown>) => Promise<void>;

function EnvironmentBlock(props: {
  env: MyDataEnv;
  settings: MyDataStatus["settings"][number] | undefined;
  cred: MyDataStatus["credentials"][number] | undefined;
  rules: MyDataStatus["rules"];
  counts: Record<string, number>;
  busy: boolean;
  run: Runner;
}) {
  const { env, settings, cred, rules, counts, busy, run } = props;
  const label = env === "demo" ? "DEMO" : "LIVE";
  const tone: Tone = cred?.last_test_ok === true ? "good" : cred?.configured ? "uncertain" : "bad";
  const [userId, setUserId] = useState("");
  const [key, setKey] = useState("");
  const [vat, setVat] = useState(settings?.issuer_vat_number ?? "");
  const [series, setSeries] = useState(settings?.series ?? "");
  const [since, setSince] = useState(settings?.issue_since?.slice(0, 10) ?? "");

  function saveCreds(ev: FormEvent) {
    ev.preventDefault();
    if (env === "live" && !window.confirm("These are the PRODUCTION AADE credentials. Continue?")) return;
    const u = userId;
    const k = key;
    setUserId("");
    setKey(""); // never keep the secret in the page after submitting
    void run(`${label} credentials`, () => setMyDataCredentials(env, u, k));
  }

  return (
    <div className={`fx-env fx-env--${env}`}>
      <div className="fx-env__head">
        <h3 className="fx-subhead">AADE myDATA · {label}</h3>
        <Badge tone={tone}>
          {cred?.last_test_ok === true ? "connection OK" : cred?.configured ? "configured, not verified" : "no credentials"}
        </Badge>
      </div>

      <div className="fx-grid fx-grid--env">
        <form className="fx-form" onSubmit={saveCreds} autoComplete="off">
          <p className="fx-form__title">API credentials (write-only)</p>
          <label className="fx-label">aade-user-id
            <input className="fx-input" value={userId} onChange={(e) => setUserId(e.target.value)} autoComplete="off" spellCheck={false} required />
          </label>
          <label className="fx-label">ocp-apim-subscription-key
            <input className="fx-input" type="password" value={key} onChange={(e) => setKey(e.target.value)} autoComplete="new-password" required />
          </label>
          <div className="fx-actions">
            <button className="fx-btn" type="submit" disabled={busy}>{cred?.configured ? "Replace" : "Save"}</button>
            <button className="fx-btn fx-btn--ghost" type="button" disabled={busy || !cred?.configured}
              onClick={() => void run(`${label} connection test`, async () => {
                const r = await testMyDataConnection(env);
                if (!r.ok) throw new Error(r.message);
              })}>Test connection</button>
          </div>
          <p className="fx-muted fx-small">
            Last test: {when(cred?.last_test_at)} {cred?.last_test_message ? `· ${cred.last_test_message}` : ""}
          </p>
        </form>

        <form className="fx-form" onSubmit={(ev) => {
          ev.preventDefault();
          void run(`${label} settings`, async () => {
            await saveMyDataSettings(env, vat, settings?.issuer_branch ?? 0, series);
            if (since) await setIssueSince(env, `${since}T00:00:00Z`);
          });
        }}>
          <p className="fx-form__title">Issuer and numbering</p>
          <label className="fx-label">AFM (9 digits)
            <input className="fx-input" value={vat} onChange={(e) => setVat(e.target.value)} pattern="\d{9}" required />
          </label>
          <label className="fx-label">Document series
            <input className="fx-input" value={series} onChange={(e) => setSeries(e.target.value)} pattern="[A-Za-z0-9_\-./]{1,50}" required />
          </label>
          <label className="fx-label">Issue documents for payments from
            <input className="fx-input" type="date" value={since} onChange={(e) => setSince(e.target.value)} />
          </label>
          <button className="fx-btn" type="submit" disabled={busy}>Save</button>
          <p className="fx-muted fx-small">Documents: {Object.entries(counts).map(([s, n]) => `${s} ${n}`).join(" · ") || "none yet"}</p>
        </form>
      </div>

      <IssuerForm env={env} settings={settings} busy={busy} run={run} />
      <RulesTable env={env} rules={rules} busy={busy} run={run} />
    </div>
  );
}

function IssuerForm({ env, settings, busy, run }: { env: MyDataEnv; settings: MyDataStatus["settings"][number] | undefined; busy: boolean; run: Runner }) {
  const [f, setF] = useState({
    legal_name: settings?.issuer_legal_name ?? "", address: settings?.issuer_address ?? "", postal_code: settings?.issuer_postal_code ?? "",
    city: settings?.issuer_city ?? "", tax_office: settings?.issuer_tax_office ?? "", activity: settings?.issuer_activity ?? "",
  });
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF((p) => ({ ...p, [k]: e.target.value }));
  return (
    <form className="fx-form fx-form--wide" onSubmit={(ev) => { ev.preventDefault(); void run(`${env} issuer details`, () => saveIssuerDetails(env, f)); }}>
      <p className="fx-form__title">Issuer details printed on the customer's document</p>
      <div className="fx-fields">
        <label className="fx-label">Legal name<input className="fx-input" value={f.legal_name} onChange={set("legal_name")} required /></label>
        <label className="fx-label">Tax office (ΔΟΥ)<input className="fx-input" value={f.tax_office} onChange={set("tax_office")} required /></label>
        <label className="fx-label">Address<input className="fx-input" value={f.address} onChange={set("address")} required /></label>
        <label className="fx-label">Postal code<input className="fx-input" value={f.postal_code} onChange={set("postal_code")} required /></label>
        <label className="fx-label">City<input className="fx-input" value={f.city} onChange={set("city")} required /></label>
        <label className="fx-label">Activity (optional)<input className="fx-input" value={f.activity} onChange={set("activity")} /></label>
      </div>
      <button className="fx-btn" type="submit" disabled={busy}>Save issuer details</button>
    </form>
  );
}

function RulesTable({ env, rules, busy, run }: { env: MyDataEnv; rules: MyDataStatus["rules"]; busy: boolean; run: Runner }) {
  const [scenario, setScenario] = useState<Scenario>("SUBSCRIPTION");
  const [f, setF] = useState({ invoice_type: "", vat_category: "", vat_exemption_category: "", vat_rate_bp: "", income_classification_type: "", income_classification_category: "", payment_method_type: "" });
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF((p) => ({ ...p, [k]: e.target.value }));
  const num = (v: string) => (v.trim() === "" ? undefined : Number(v));
  return (
    <div>
      <p className="fx-form__title">Fiscal rules per product (VAT, type, classification: confirm with your accountant)</p>
      <div className="fx-table-wrap">
        <table className="fx-table">
          <thead><tr><th>Product</th><th>Type</th><th>VAT cat.</th><th>Rate</th><th>Classification</th><th>Payment</th><th>Accountant</th></tr></thead>
          <tbody>
            {SCENARIOS.map((s) => {
              const r = rules.find((x) => x.scenario === s);
              return (
                <tr key={s}>
                  <td>{s}</td>
                  <td>{r?.invoice_type ?? "—"}</td>
                  <td>{r?.vat_category ?? "—"}{r?.vat_exemption_category ? ` / ex ${r.vat_exemption_category}` : ""}</td>
                  <td>{r?.vat_rate_bp != null ? `${r.vat_rate_bp / 100}%` : "—"}</td>
                  <td>{[r?.income_classification_type, r?.income_classification_category].filter(Boolean).join(" / ") || "—"}</td>
                  <td>{r?.payment_method_type ?? "—"}</td>
                  <td>
                    {r?.is_confirmed ? <Badge tone="good">confirmed</Badge> : r ? (
                      <button type="button" className="fx-btn fx-btn--ghost" disabled={busy}
                        onClick={() => void run(`Confirm ${s}`, () => confirmRule(env, s))}>Confirm</button>
                    ) : <Badge tone="uncertain">missing</Badge>}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <form className="fx-form fx-form--wide" onSubmit={(ev) => {
        ev.preventDefault();
        void run(`${scenario} rule`, () => saveRule(env, {
          scenario, invoice_type: f.invoice_type, vat_category: num(f.vat_category), vat_exemption_category: num(f.vat_exemption_category),
          vat_rate_bp: num(f.vat_rate_bp), income_classification_type: f.income_classification_type || undefined,
          income_classification_category: f.income_classification_category, payment_method_type: num(f.payment_method_type),
        }));
      }}>
        <div className="fx-fields">
          <label className="fx-label">Product
            <select className="fx-select" value={scenario} onChange={(e) => setScenario(e.target.value as Scenario)}>
              {SCENARIOS.map((s) => <option key={s}>{s}</option>)}
            </select>
          </label>
          <label className="fx-label">Invoice type (e.g. 11.2)<input className="fx-input" value={f.invoice_type} onChange={set("invoice_type")} required /></label>
          <label className="fx-label">VAT category<input className="fx-input" inputMode="numeric" value={f.vat_category} onChange={set("vat_category")} required /></label>
          <label className="fx-label">Exemption category (only if VAT cat. 7)<input className="fx-input" inputMode="numeric" value={f.vat_exemption_category} onChange={set("vat_exemption_category")} /></label>
          <label className="fx-label">VAT rate, hundredths % (2400 = 24%)<input className="fx-input" inputMode="numeric" value={f.vat_rate_bp} onChange={set("vat_rate_bp")} required /></label>
          <label className="fx-label">Classification type (e.g. E3_561_003)<input className="fx-input" value={f.income_classification_type} onChange={set("income_classification_type")} /></label>
          <label className="fx-label">Classification category (e.g. category1_3)<input className="fx-input" value={f.income_classification_category} onChange={set("income_classification_category")} required /></label>
          <label className="fx-label">Payment method type<input className="fx-input" inputMode="numeric" value={f.payment_method_type} onChange={set("payment_method_type")} required /></label>
        </div>
        <button className="fx-btn" type="submit" disabled={busy}>Save rule (clears its confirmation)</button>
      </form>
    </div>
  );
}

function RedirectForm({ current, busy, run }: { current: string | null; busy: boolean; run: Runner }) {
  const [email, setEmail] = useState(current ?? "");
  return (
    <form className="fx-filters" onSubmit={(ev) => { ev.preventDefault(); void run("DEMO email redirect", () => setDemoEmailRedirect(email)); }}>
      <input className="fx-input" type="email" placeholder="admin@yourdomain.gr (empty = DEMO mails are skipped)" value={email} onChange={(e) => setEmail(e.target.value)} />
      <button className="fx-btn" type="submit" disabled={busy}>Save</button>
    </form>
  );
}
