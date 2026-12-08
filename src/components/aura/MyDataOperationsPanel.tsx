// "Documents & emails" panel (direct AADE myDATA channel): the documents with MARK and UID, their transmission status, the email deliveries
// with their REAL delivery status, and the few actions an administrator may take. Every action calls the admin-only function `mydata-admin`;
// the database re-checks each one. Nothing here sends anything to AADE: "reset" and "requeue" only put a document back in the queue.
import { useCallback, useEffect, useState, type ReactNode } from "react";
import {
  listEmails, listInvoices, requeueUnknown, resendEmail, resetRejected, setDeliveryEmail, type MyDataEnv,
} from "@/lib/mydata-admin";
import { canResend, emailState, euro, invoiceActions, invoiceTone, resendNeedsNewAddress, shortId, type Tone } from "@/lib/mydata-ops";

type Row = Record<string, unknown>;
const INVOICE_STATUSES = ["", "pending", "submitting", "transmitted", "rejected", "unknown", "cancelled"];
const EMAIL_STATUSES = ["", "pending", "sending", "sent", "failed", "skipped"];

function Badge({ tone, children }: { tone: Tone; children: string }) {
  return <span className={`fx-badge fx-badge--${tone}`}>{children}</span>;
}
const s = (v: unknown): string => (v === null || v === undefined ? "" : String(v));
const when = (v: unknown): string => (v ? new Date(String(v)).toLocaleString() : "—");

export function MyDataOperationsPanel() {
  const [tab, setTab] = useState<"documents" | "emails">("documents");
  const [env, setEnv] = useState<"" | MyDataEnv>("");
  const [status, setStatus] = useState("");
  const [rows, setRows] = useState<Row[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState<string | null>(null);

  const load = useCallback(async () => {
    setRows(null);
    setError(null);
    try {
      const params = { environment: env || undefined, status: status || undefined, limit: 100 };
      setRows(tab === "documents" ? (await listInvoices(params)).invoices : (await listEmails(params)).deliveries);
    } catch (e) {
      setError((e as Error).message);
    }
  }, [tab, env, status]);
  useEffect(() => { void load(); }, [load]);

  async function act(label: string, fn: () => Promise<unknown>) {
    if (busy) return;
    setBusy(true);
    setNotice(null);
    setError(null);
    try {
      await fn();
      setNotice(`${label}: done.`);
      await load();
    } catch (e) {
      setError(`${label}: ${(e as Error).message}`);
    } finally {
      setBusy(false);
    }
  }

  const attention = tab === "emails" && rows ? rows.filter((r) => emailState({ status: s(r.status), delivery_status: s(r.delivery_status) || null, last_error: s(r.last_error) || null }).attention).length : 0;

  return (
    <section className="fx-panel">
      <div className="fx-panel__head">
        <h2 className="fx-panel__title">myDATA documents &amp; emails</h2>
        <div className="fx-actions">
          {attention > 0 && <Badge tone="bad">{`${attention} need attention`}</Badge>}
          <button type="button" className="fx-btn fx-btn--ghost" disabled={busy} onClick={() => void load()}>Reload</button>
        </div>
      </div>

      <div className="fx-tabs" role="tablist" aria-label="myDATA operations">
        {(["documents", "emails"] as const).map((t) => (
          <button key={t} type="button" role="tab" aria-selected={tab === t} className="fx-tab" onClick={() => { setTab(t); setStatus(""); setOpen(null); }}>
            {t === "documents" ? "Documents" : "Emails"}
          </button>
        ))}
      </div>

      <div className="fx-filters">
        <select className="fx-select" aria-label="Environment" value={env} onChange={(e) => setEnv(e.target.value as "" | MyDataEnv)}>
          <option value="">All environments</option><option value="demo">DEMO</option><option value="live">LIVE</option>
        </select>
        <select className="fx-select" aria-label="Status" value={status} onChange={(e) => setStatus(e.target.value)}>
          {(tab === "documents" ? INVOICE_STATUSES : EMAIL_STATUSES).map((x) => <option key={x} value={x}>{x || "All statuses"}</option>)}
        </select>
      </div>

      {error && <div role="alert" className="fx-alert">{error}</div>}
      {notice && <div role="status" className="fx-notice">{notice}</div>}
      {rows === null && !error && <p className="fx-muted">Loading…</p>}
      {rows !== null && rows.length === 0 && <p className="fx-muted">{tab === "documents" ? "No documents yet." : "No email deliveries yet."}</p>}

      {rows !== null && rows.length > 0 && tab === "documents" && (
        <div className="fx-table-wrap">
          <table className="fx-table">
            <thead><tr><th>Env</th><th>Created</th><th>Product</th><th>Number</th><th>Type</th><th>Total</th><th>Status</th><th>MARK</th><th>UID</th><th>Actions</th></tr></thead>
            <tbody>
              {rows.map((r) => {
                const id = s(r.id);
                const a = invoiceActions(s(r.status));
                return (
                  <FragmentRow key={id} open={open === id} onToggle={() => setOpen(open === id ? null : id)} cols={10}
                    cells={[
                      <Badge key="e" tone={r.environment === "live" ? "bad" : "pending"}>{s(r.environment).toUpperCase()}</Badge>,
                      when(r.created_at), s(r.scenario), `${s(r.series)} ${s(r.aa)}`, s(r.invoice_type), euro(r.gross_cents as string | number | null),
                      <Badge key="s" tone={invoiceTone(s(r.status))}>{s(r.status)}</Badge>,
                      <code key="m" className="fx-code">{s(r.mark) || "—"}</code>, <code key="u" className="fx-code">{s(r.uid) || "—"}</code>,
                      <span key="a" className="fx-actions">
                        {a.canReset && <button type="button" className="fx-btn fx-btn--ghost" disabled={busy}
                          onClick={(ev) => { ev.stopPropagation(); if (window.confirm("Put this rejected document back in the queue? Only do it after the cause was fixed.")) void act("Reset", () => resetRejected(id)); }}>Reset</button>}
                        {a.canRequeue && <button type="button" className="fx-btn fx-btn--danger" disabled={busy}
                          onClick={(ev) => {
                            ev.stopPropagation();
                            if (window.confirm("Have you checked in the AADE myDATA portal that this document is NOT there?\n\nRequeueing resends it with the SAME number and REPLACES any earlier document.")) void act("Requeue", () => requeueUnknown(id));
                          }}>I checked AADE: requeue</button>}
                      </span>,
                    ]}
                    detail={
                      <dl className="fx-dl">
                        <div><dt>What this status means</dt><dd>{a.explanation}</dd></div>
                        <div><dt>Error</dt><dd>{s(r.error_summary) || "—"}</dd></div>
                        <div><dt>AADE answer</dt><dd>HTTP {s(r.last_http_status) || "—"} · {s(r.last_status_code) || "—"}</dd></div>
                        <div><dt>Transmitted at</dt><dd>{when(r.transmitted_at)}</dd></div>
                        <div><dt>Payment</dt><dd>{s(r.source_type)} · {shortId(s(r.source_id))} · {s(r.payment_transaction_id) || "—"}</dd></div>
                        <div><dt>Verification link (QR)</dt><dd>{s(r.qr_url) ? <a className="fx-link" href={s(r.qr_url)} target="_blank" rel="noreferrer noopener">open</a> : "—"}</dd></div>
                      </dl>
                    } />
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {rows !== null && rows.length > 0 && tab === "emails" && (
        <div className="fx-table-wrap">
          <table className="fx-table">
            <thead><tr><th>Env</th><th>Created</th><th>To</th><th>Sent</th><th>State</th><th>Attempts</th><th>Actions</th></tr></thead>
            <tbody>
              {rows.map((r) => {
                const id = s(r.id);
                const row = { status: s(r.status), delivery_status: s(r.delivery_status) || null, to_email: s(r.to_email) || null, last_error: s(r.last_error) || null };
                const st = emailState(row);
                const fix = resendNeedsNewAddress(row);
                return (
                  <FragmentRow key={id} open={open === id} onToggle={() => setOpen(open === id ? null : id)} cols={7}
                    cells={[
                      <Badge key="e" tone={r.environment === "live" ? "bad" : "pending"}>{s(r.environment).toUpperCase()}</Badge>,
                      when(r.created_at), s(r.to_email) || "—", when(r.sent_at),
                      <Badge key="s" tone={st.tone}>{st.label}</Badge>, `${s(r.attempts)}/${s(r.max_attempts)}`,
                      <span key="a" className="fx-actions">
                        {fix && r.environment === "live" && <button type="button" className="fx-btn fx-btn--ghost" disabled={busy}
                          onClick={(ev) => {
                            ev.stopPropagation();
                            const email = window.prompt("The address did not accept the email. Enter the CORRECT customer address (it will be sent again):");
                            if (email) void act("Correct address", () => setDeliveryEmail(id, email.trim()));
                          }}>Correct address &amp; resend</button>}
                        {!fix && canResend(row) && <button type="button" className="fx-btn fx-btn--ghost" disabled={busy}
                          onClick={(ev) => { ev.stopPropagation(); if (window.confirm("Send this email again? The customer receives a second copy.")) void act("Resend", () => resendEmail(id)); }}>Resend</button>}
                      </span>,
                    ]}
                    detail={
                      <dl className="fx-dl">
                        <div><dt>What this means</dt><dd>{st.note || "—"}</dd></div>
                        <div><dt>Resend message id</dt><dd><code className="fx-code">{s(r.provider_message_id) || "—"}</code></dd></div>
                        <div><dt>Delivery confirmed at</dt><dd>{when(r.delivery_status_at)}</dd></div>
                        <div><dt>Last error</dt><dd>{s(r.last_error) || "—"}</dd></div>
                        <div><dt>Times sent</dt><dd>{s(r.send_count) || "0"}</dd></div>
                      </dl>
                    } />
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

function FragmentRow(props: { cells: ReactNode[]; detail: ReactNode; open: boolean; onToggle: () => void; cols: number }) {
  return (
    <>
      <tr onClick={props.onToggle} style={{ cursor: "pointer" }} aria-expanded={props.open}>
        {props.cells.map((c, i) => <td key={i}>{c}</td>)}
      </tr>
      {props.open && <tr><td colSpan={props.cols} style={{ background: "rgba(255,255,255,.02)" }}>{props.detail}</td></tr>}
    </>
  );
}
