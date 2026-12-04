import { useEffect, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { CalendarClock, Loader2, Plus, ShieldCheck } from "lucide-react";
import { challengeAction, fetchChallenges, type Challenge } from "@/lib/challenges-api";
import { useI18n } from "@/lib/i18n";

export const Route = createFileRoute("/admin/challenges")({ component: AdminChallengesPage });

export function AdminChallengesPage() {
  const { t, locale } = useI18n();
  const [rows, setRows] = useState<Challenge[]>([]);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [endsAt, setEndsAt] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function refresh() { try { setRows(await fetchChallenges()); } catch (e) { setError(e instanceof Error ? e.message : t("ch.loadError")); } }
  useEffect(() => { void refresh(); }, []);

  async function create() {
    setError(""); setMessage("");
    if (!name.trim() || !description.trim() || !endsAt) { setError(t("ch.required")); return; }
    setBusy(true);
    try {
      await challengeAction({ action: "create", name, description, endsAt: new Date(endsAt).toISOString() });
      setName(""); setDescription(""); setEndsAt(""); setMessage(t("ch.createSuccess")); await refresh();
    } catch (e) { setError(e instanceof Error ? e.message : t("ch.createError")); }
    finally { setBusy(false); }
  }

  async function close(row: Challenge) {
    if (!window.confirm(t("ch.confirmClose"))) return;
    try { await challengeAction({ action: "close", challengeId: row.id }); await refresh(); }
    catch (e) { setError(e instanceof Error ? e.message : t("ch.loadError")); }
  }
  async function remove(row: Challenge) {
    if (!window.confirm(t("ch.confirmDelete"))) return;
    try { await challengeAction({ action: "delete", challengeId: row.id }); await refresh(); }
    catch (e) { setError(e instanceof Error ? e.message : t("ch.loadError")); }
  }

  return (
    <main className="min-h-screen bg-[#070708] px-4 pb-24 pt-28 text-white sm:px-8">
      <div className="mx-auto max-w-5xl">
        <header className="mb-8 flex items-center gap-3"><ShieldCheck className="size-5 text-white/60" /><div><p className="text-[10px] tracking-[.35em] text-white/40">AURA / ADMIN</p><h1 className="mt-2 font-serif text-3xl tracking-wider">{t("ch.adminTitle")}</h1></div></header>
        <section className="rounded-3xl border border-white/10 bg-[#0d0d0f] p-6 sm:p-8">
          <h2 className="mb-5 text-[10px] tracking-[.3em] text-white/60">{t("ch.create")}</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="text-xs text-white/55">{t("ch.name")}<input value={name} onChange={(e) => setName(e.target.value)} maxLength={100} className="mt-2 w-full rounded-xl border border-white/15 bg-black/30 px-4 py-3 text-sm text-white outline-none focus:border-white/40" /></label>
            <label className="text-xs text-white/55">{t("ch.expiry")}<input type="datetime-local" value={endsAt} onChange={(e) => setEndsAt(e.target.value)} className="mt-2 w-full rounded-xl border border-white/15 bg-black/30 px-4 py-3 text-sm text-white outline-none focus:border-white/40" /></label>
            <label className="text-xs text-white/55 sm:col-span-2">{t("ch.description")}<textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={4} maxLength={2000} className="mt-2 w-full resize-y rounded-xl border border-white/15 bg-black/30 px-4 py-3 text-sm text-white outline-none focus:border-white/40" /></label>
          </div>
          <button type="button" onClick={() => void create()} disabled={busy} className="mt-5 inline-flex items-center gap-2 rounded-full bg-gradient-to-b from-white to-slate-400 px-6 py-3 text-xs font-bold tracking-wider text-black disabled:opacity-50">{busy ? <Loader2 className="size-4 animate-spin" /> : <Plus className="size-4" />}{t("ch.create")}</button>
          {message && <p role="status" className="mt-4 text-xs text-emerald-200">{message}</p>}
          {error && <p role="alert" className="mt-4 text-xs text-rose-300">{error}</p>}
        </section>

        <section className="mt-8 space-y-3">
          {rows.map((row) => {
            const closed = row.is_closed || new Date(row.ends_at).getTime() <= Date.now();
            return <article key={row.id} className="flex flex-col gap-4 rounded-2xl border border-white/10 bg-white/[.025] p-5 sm:flex-row sm:items-center">
              <div className="min-w-0 flex-1"><h3 className="truncate text-base font-medium">{row.name}</h3><p className="mt-1 flex items-center gap-2 text-xs text-white/40"><CalendarClock className="size-3.5" />{new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short" }).format(new Date(row.ends_at))}</p></div>
              <div className="flex flex-wrap gap-2">
                <Link to="/admin/challenges/$challengeId" params={{ challengeId: row.id }} className="rounded-full border border-white/20 px-4 py-2 text-[10px] tracking-wider text-white/80 hover:bg-white/10">{t("ch.review")}</Link>
                {!closed && <button onClick={() => void close(row)} className="rounded-full border border-white/15 px-4 py-2 text-[10px] text-white/65 hover:bg-white/10">{t("ch.close")}</button>}
                <button onClick={() => void remove(row)} className="rounded-full border border-rose-300/20 px-4 py-2 text-[10px] text-rose-200/75 hover:bg-rose-300/10">{t("ch.delete")}</button>
              </div>
            </article>;
          })}
        </section>
      </div>
    </main>
  );
}
