import { useCallback, useEffect, useMemo, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight, CalendarClock, ClipboardCheck, Loader2, Plus, ShieldCheck, Trash2, Users } from "lucide-react";
import { challengeAction, fetchChallenges, type Challenge } from "@/lib/challenges-api";
import { useI18n } from "@/lib/i18n";
import ChallengesAdminGate from "@/components/aura/challenges/ChallengesAdminGate";
import { challengesCss } from "@/components/aura/challenges/challengesTheme";

// NOTE: this is the INDEX of /admin/challenges. It used to be `admin.challenges.tsx`, which TanStack Router treats
// as a layout parent of `admin.challenges.$challengeId.tsx`; with no <Outlet /> the review page could never render.
export const Route = createFileRoute("/admin/challenges/")({ component: AdminChallengesPage });

export function AdminChallengesPage() {
  return (
    <ChallengesAdminGate>
      <ChallengesAdminList />
    </ChallengesAdminGate>
  );
}

function ChallengesAdminList() {
  const { t, locale } = useI18n();
  const [rows, setRows] = useState<Challenge[] | null>(null);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [endsAt, setEndsAt] = useState("");
  const [busy, setBusy] = useState(false);
  const [workingId, setWorkingId] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const refresh = useCallback(async () => {
    try {
      setRows(await fetchChallenges());
    } catch (e) {
      setRows((current) => current ?? []);
      setError(e instanceof Error ? e.message : t("ch.loadError"));
    }
  }, [t]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const fmt = (value: string) => new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short" }).format(new Date(value));
  const isOver = (c: Challenge) => c.is_closed || Date.parse(c.ends_at) <= Date.now();

  const totals = useMemo(() => {
    const list = rows ?? [];
    return {
      challenges: list.length,
      active: list.filter((c) => !isOver(c)).length,
      participants: list.reduce((sum, c) => sum + (c.stats?.participants ?? 0), 0),
      pending: list.reduce((sum, c) => sum + (c.stats?.pending ?? 0), 0),
    };
  }, [rows]);

  async function create() {
    setError("");
    setMessage("");
    if (!name.trim() || !description.trim() || !endsAt) return setError(t("ch.required"));
    setBusy(true);
    try {
      await challengeAction({ action: "create", name, description, endsAt: new Date(endsAt).toISOString() });
      setName("");
      setDescription("");
      setEndsAt("");
      setMessage(t("ch.createSuccess"));
      await refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : t("ch.createError"));
    } finally {
      setBusy(false);
    }
  }

  async function act(row: Challenge, action: "close" | "delete") {
    if (!window.confirm(t(action === "close" ? "ch.confirmClose" : "ch.confirmDelete"))) return;
    setError("");
    setMessage("");
    setWorkingId(row.id);
    try {
      await challengeAction({ action, challengeId: row.id });
      await refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : t("ch.loadError"));
    } finally {
      setWorkingId(null);
    }
  }

  const tiles = [
    { label: t("ch2.statChallenges"), value: totals.challenges },
    { label: t("ch2.statActive"), value: totals.active },
    { label: t("ch2.participants"), value: totals.participants },
    { label: t("ch2.statPending"), value: totals.pending },
  ];

  return (
    <main className="ch-root px-4 pb-24 pt-[calc(var(--aura-nav-h,5rem)+2rem)] sm:px-8">
      <style>{challengesCss}</style>
      <div className="is-ready mx-auto max-w-6xl">
        <header className="ch-rise" style={{ "--i": 0 } as React.CSSProperties}>
          <p className="ch-eyebrow flex items-center gap-3">
            <ShieldCheck className="size-4" aria-hidden /> ΛURΛ / ADMIN
          </p>
          <h1 className="ch-serif ch-sheen mt-4 text-4xl font-light tracking-[.05em] sm:text-5xl">{t("ch.adminTitle")}</h1>
        </header>

        <div className="ch-rise mt-9 grid grid-cols-2 gap-3 lg:grid-cols-4" style={{ "--i": 1 } as React.CSSProperties}>
          {tiles.map((tile) => (
            <div key={tile.label} className="ch-card ch-card-quiet p-5">
              <p className="ch-label">{tile.label}</p>
              <p className="ch-serif ch-chrome ch-num mt-3 text-4xl font-light leading-none">{tile.value}</p>
            </div>
          ))}
        </div>

        {/* ---------- create ---------- */}
        <section className="ch-card ch-rise mt-6 p-6 sm:p-9" style={{ "--i": 2 } as React.CSSProperties}>
          <h2 className="ch-label flex items-center gap-2.5">
            <Plus className="size-4" aria-hidden /> {t("ch.create")}
          </h2>
          <div className="mt-6 grid gap-5 sm:grid-cols-2">
            <label className="block">
              <span className="ch-label">{t("ch.name")}</span>
              <input className="ch-field mt-2" value={name} onChange={(e) => setName(e.target.value)} maxLength={100} />
            </label>
            <label className="block">
              <span className="ch-label">{t("ch.expiry")}</span>
              <input type="datetime-local" className="ch-field mt-2" value={endsAt} onChange={(e) => setEndsAt(e.target.value)} />
            </label>
            <label className="block sm:col-span-2">
              <span className="ch-label">{t("ch.description")}</span>
              <textarea className="ch-field mt-2 resize-y" rows={4} maxLength={2000} value={description} onChange={(e) => setDescription(e.target.value)} />
            </label>
          </div>
          <div className="mt-6 flex flex-wrap items-center gap-4">
            <button type="button" className="ch-btn" onClick={() => void create()} disabled={busy}>
              {busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Plus className="size-4" aria-hidden />}
              {t("ch.create")}
            </button>
            {message && <p role="status" className="text-sm text-white/85">{message}</p>}
            {error && <p role="alert" className="text-sm text-rose-300">{error}</p>}
          </div>
        </section>

        {/* ---------- list ---------- */}
        <section className="mt-8 space-y-4" aria-label={t("ch.adminTitle")}>
          {rows === null && (
            <p className="ch-body flex items-center justify-center gap-3 py-12 text-sm">
              <Loader2 className="size-4 animate-spin" aria-hidden /> {t("ch.loading")}
            </p>
          )}
          {rows !== null && rows.length === 0 && (
            <div className="ch-card ch-card-quiet px-6 py-14 text-center">
              <p className="ch-body text-sm">{t("ch.adminNoChallenges")}</p>
            </div>
          )}
          {(rows ?? []).map((row, i) => {
            const over = isOver(row);
            const pending = row.stats?.pending ?? 0;
            return (
              <article key={row.id} className="ch-card ch-card-quiet ch-rise p-6 sm:p-7" style={{ "--i": i + 3 } as React.CSSProperties}>
                <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-3">
                      <span className={`ch-chip ${over ? "ch-done" : "ch-live"}`}>
                        <i className="ch-dot" /> {over ? t("ch.closedTag") : t("ch.active")}
                      </span>
                      <span className="flex items-center gap-2 text-xs text-white/45">
                        <CalendarClock className="size-3.5" aria-hidden /> {fmt(row.ends_at)}
                      </span>
                    </div>
                    <h3 className="ch-serif mt-3 truncate text-2xl text-white" title={row.name}>{row.name}</h3>
                    <p className="ch-body mt-2 line-clamp-2 max-w-2xl text-sm">{row.description}</p>

                    <div className="mt-5 flex flex-wrap gap-2.5">
                      <span className="ch-chip ch-num"><Users className="size-3.5" aria-hidden /> {row.stats?.participants ?? 0} {t("ch2.participants")}</span>
                      <span className="ch-chip ch-num"><ClipboardCheck className="size-3.5" aria-hidden /> {row.stats?.reviewed ?? 0} {t("ch2.reviewed")}</span>
                      <span className={`ch-chip ch-num ${pending > 0 ? "ch-live" : ""}`}><i className="ch-dot" /> {pending} {t("ch2.pending")}</span>
                    </div>
                  </div>

                  <div className="flex shrink-0 flex-wrap items-center gap-2.5">
                    <Link to="/admin/challenges/$challengeId" params={{ challengeId: row.id }} className="ch-btn !px-5">
                      {t("ch2.openWorkspace")} <ArrowRight className="size-4" aria-hidden />
                    </Link>
                    {!row.is_closed && (
                      <button type="button" className="ch-ghost" disabled={workingId === row.id} onClick={() => void act(row, "close")}>
                        {t("ch.close")}
                      </button>
                    )}
                    <button type="button" className="ch-ghost ch-ghost-danger" disabled={workingId === row.id} onClick={() => void act(row, "delete")} aria-label={t("ch.delete")}>
                      <Trash2 className="size-3.5" aria-hidden /> {t("ch.delete")}
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </section>
      </div>
    </main>
  );
}
