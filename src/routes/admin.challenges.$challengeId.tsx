import { useCallback, useEffect, useMemo, useState, type CSSProperties } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowLeft, Download, ImageOff, Loader2, Maximize2, RefreshCw, Search, ShieldCheck, X } from "lucide-react";
import {
  challengeAction,
  fetchChallenges,
  fetchParticipants,
  fetchPending,
  withPlaces,
  type Challenge,
  type Participant,
  type PendingSubmission,
} from "@/lib/challenges-api";
import { useI18n } from "@/lib/i18n";
import ChallengesAdminGate from "@/components/aura/challenges/ChallengesAdminGate";
import { challengesCss } from "@/components/aura/challenges/challengesTheme";

export const Route = createFileRoute("/admin/challenges/$challengeId")({ component: ChallengeWorkspacePage });

type Tab = "queue" | "participants";
type StatusFilter = "all" | "reviewed" | "pending";
const QUICK_SCORES = [50, 60, 70, 80, 90, 100];
const rise = (i: number) => ({ "--i": i }) as CSSProperties;

function ChallengeWorkspacePage() {
  return (
    <ChallengesAdminGate>
      <ChallengeWorkspace />
    </ChallengesAdminGate>
  );
}

function ChallengeWorkspace() {
  const { t, locale } = useI18n();
  const { challengeId } = Route.useParams();

  const [challenge, setChallenge] = useState<Challenge | null>(null);
  const [queue, setQueue] = useState<PendingSubmission[] | null>(null);
  const [participants, setParticipants] = useState<Participant[] | null>(null);
  const [tab, setTab] = useState<Tab>("queue");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [scores, setScores] = useState<Record<string, string>>({});
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<StatusFilter>("all");
  const [busy, setBusy] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [justReviewedId, setJustReviewedId] = useState<string | null>(null);
  const [lightbox, setLightbox] = useState<string | null>(null);

  const fmt = (value: string | null) =>
    value ? new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short" }).format(new Date(value)) : "—";

  /** Reload everything this screen shows. Failures never leave the screen blank. */
  const load = useCallback(
    async (quiet = false) => {
      if (!quiet) setRefreshing(true);
      try {
        const [list, pending, people] = await Promise.all([fetchChallenges(), fetchPending(challengeId), fetchParticipants(challengeId)]);
        setChallenge(list.find((c) => c.id === challengeId) ?? null);
        setQueue(pending);
        setParticipants(people);
        setSelectedId((current) => (current && pending.some((p) => p.id === current) ? current : pending[0]?.id ?? null));
        setError("");
      } catch (e) {
        setQueue((q) => q ?? []);
        setParticipants((p) => p ?? []);
        setError(e instanceof Error ? e.message : t("ch.loadError"));
      } finally {
        setRefreshing(false);
      }
    },
    [challengeId, t],
  );

  useEffect(() => {
    void load(true);
  }, [load]);

  useEffect(() => {
    if (!lightbox) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setLightbox(null);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [lightbox]);

  // ---------- review queue ----------
  const filteredQueue = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (queue ?? []).filter((item) => !q || item.display_name.toLowerCase().includes(q));
  }, [queue, search]);

  const selected = (queue ?? []).find((item) => item.id === selectedId) ?? null;
  const rawScore = selected ? scores[selected.id] ?? "" : "";
  const numericScore = Number(rawScore);
  const validScore = rawScore.trim() !== "" && Number.isInteger(numericScore) && numericScore >= 1 && numericScore <= 100;

  async function saveScore() {
    if (!selected || !validScore || busy) return;
    const index = filteredQueue.findIndex((item) => item.id === selected.id);
    const nextId = filteredQueue[index + 1]?.id ?? filteredQueue[index - 1]?.id ?? null;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await challengeAction({ action: "score", submissionId: selected.id, score: numericScore });
      setScores((prev) => {
        const next = { ...prev };
        delete next[selected.id];
        return next;
      });
      setJustReviewedId(selected.id);
      setMessage(t("ch.scoreSuccess"));
      // The submission is now "reviewed": reload so the queue shrinks and the participants table gains its row.
      const [pending, people, list] = await Promise.all([fetchPending(challengeId), fetchParticipants(challengeId), fetchChallenges()]);
      setQueue(pending);
      setParticipants(people);
      setChallenge(list.find((c) => c.id === challengeId) ?? null);
      setSelectedId(pending.find((item) => item.id === nextId)?.id ?? pending[0]?.id ?? null);
    } catch (e) {
      setError(e instanceof Error ? e.message : t("ch.scoreError"));
    } finally {
      setBusy(false);
    }
  }

  // ---------- participants ----------
  const places = useMemo(() => {
    const reviewed = (participants ?? [])
      .filter((p) => p.status === "reviewed" && p.score !== null)
      .sort((a, b) => (b.score ?? 0) - (a.score ?? 0) || String(a.reviewed_at).localeCompare(String(b.reviewed_at)));
    return new Map(withPlaces(reviewed).map((p) => [p.id, p.place]));
  }, [participants]);

  const stats = useMemo(() => {
    const list = participants ?? [];
    const reviewed = list.filter((p) => p.status === "reviewed" && p.score !== null);
    const total = reviewed.reduce((sum, p) => sum + (p.score ?? 0), 0);
    return {
      participants: list.length,
      reviewed: reviewed.length,
      pending: list.length - reviewed.length,
      average: reviewed.length ? Math.round((total / reviewed.length) * 10) / 10 : null,
      top: reviewed.length ? Math.max(...reviewed.map((p) => p.score ?? 0)) : null,
    };
  }, [participants]);

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (participants ?? [])
      .filter((p) => (filter === "all" || p.status === filter) && (!q || p.display_name.toLowerCase().includes(q)))
      .sort((a, b) => {
        const pa = places.get(a.id);
        const pb = places.get(b.id);
        if (pa !== undefined && pb !== undefined) return pa - pb || String(a.reviewed_at).localeCompare(String(b.reviewed_at));
        if (pa !== undefined) return -1; // reviewed first, ranked
        if (pb !== undefined) return 1;
        return a.created_at.localeCompare(b.created_at); // pending: oldest first
      });
  }, [participants, places, filter, search]);

  function exportCsv() {
    const esc = (v: string | number | null) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const lines = [
      ["Place", "Participant", "Status", "Score", "Submitted", "Reviewed", "Reviewed by"].map(esc).join(","),
      ...rows.map((p) =>
        [places.get(p.id) ?? "", p.display_name, p.status, p.score ?? "", p.created_at, p.reviewed_at ?? "", p.reviewer_name ?? ""].map(esc).join(","),
      ),
    ];
    const blob = new Blob(["\ufeff" + lines.join("\n")], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `challenge-${(challenge?.name ?? challengeId).replace(/[^\p{L}\p{N}]+/gu, "-").slice(0, 40)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  const over = challenge ? challenge.is_closed || Date.parse(challenge.ends_at) <= Date.now() : false;
  const tiles = [
    { label: t("ch2.participants"), value: stats.participants },
    { label: t("ch2.reviewed"), value: stats.reviewed },
    { label: t("ch2.pending"), value: stats.pending },
    { label: t("ch2.average"), value: stats.average ?? "—" },
    { label: t("ch2.topScore"), value: stats.top ?? "—" },
  ];

  return (
    <main className="ch-root px-4 pb-24 pt-[calc(var(--aura-nav-h,5rem)+2rem)] sm:px-8">
      <style>{challengesCss}</style>
      <div className="is-ready mx-auto max-w-[1360px]">
        <div className="ch-rise flex flex-wrap items-center justify-between gap-4" style={rise(0)}>
          <Link to="/admin/challenges" className="ch-ghost">
            <ArrowLeft className="size-3.5" aria-hidden /> {t("ch.back")}
          </Link>
          <button type="button" className="ch-ghost" onClick={() => void load()} disabled={refreshing}>
            <RefreshCw className={`size-3.5 ${refreshing ? "animate-spin" : ""}`} aria-hidden /> {t("ch.refresh")}
          </button>
        </div>

        <header className="ch-rise mt-8" style={rise(1)}>
          <p className="ch-eyebrow flex items-center gap-3"><ShieldCheck className="size-4" aria-hidden /> ΛURΛ / CHALLENGES / {t("ch2.workspace")}</p>
          <div className="mt-4 flex flex-wrap items-end justify-between gap-4">
            <h1 className="ch-serif ch-sheen max-w-3xl break-words text-3xl font-light leading-tight tracking-[.03em] sm:text-5xl">
              {challenge?.name ?? t("ch.reviewTitle")}
            </h1>
            {challenge && (
              <div className="flex flex-wrap items-center gap-3">
                <span className={`ch-chip ${over ? "ch-done" : "ch-live"}`}><i className="ch-dot" /> {over ? t("ch.closedTag") : t("ch.active")}</span>
                <span className="text-xs text-white/45">{t("ch.ends")}: {fmt(challenge.ends_at)}</span>
              </div>
            )}
          </div>
        </header>

        <div className="ch-rise mt-8 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5" style={rise(2)}>
          {tiles.map((tile) => (
            <div key={tile.label} className="ch-card ch-card-quiet p-5">
              <p className="ch-label">{tile.label}</p>
              <p className="ch-serif ch-chrome ch-num mt-3 text-3xl font-light leading-none">{tile.value}</p>
            </div>
          ))}
        </div>

        <div className="ch-rise mt-8 flex flex-wrap items-center justify-between gap-4" style={rise(3)}>
          <div className="ch-tabs" role="tablist">
            <button type="button" role="tab" aria-selected={tab === "queue"} onClick={() => setTab("queue")}>
              {t("ch.reviewTitle")} · {stats.pending}
            </button>
            <button type="button" role="tab" aria-selected={tab === "participants"} onClick={() => setTab("participants")}>
              {t("ch2.participantsTab")} · {stats.participants}
            </button>
          </div>
          <label className="relative block w-full sm:w-72">
            <Search className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-white/35" aria-hidden />
            <input className="ch-field !pl-11" value={search} onChange={(e) => setSearch(e.target.value)} placeholder={t("ch.searchSubmissions")} aria-label={t("ch.searchSubmissions")} />
          </label>
        </div>

        {message && <p role="status" className="ch-rise mt-5 rounded-2xl border border-white/20 bg-white/[.05] p-4 text-sm text-white" style={rise(0)}>{message}</p>}
        {error && <p role="alert" className="mt-5 rounded-2xl border border-rose-300/25 bg-rose-500/[.06] p-4 text-sm text-rose-100">{error}</p>}

        {(queue === null || participants === null) && (
          <p className="ch-body mt-16 flex items-center justify-center gap-3 text-sm"><Loader2 className="size-4 animate-spin" aria-hidden /> {t("ch.loading")}</p>
        )}

        {/* =============== REVIEW QUEUE =============== */}
        {tab === "queue" && queue !== null && (
          <div className="mt-6 grid gap-5 lg:grid-cols-[360px_1fr]">
            <aside className="ch-card ch-card-quiet flex max-h-[72vh] flex-col p-4" aria-label={t("ch.pendingSubmissions")}>
              <p className="ch-label px-2 pb-3 pt-1">{t("ch.pendingSubmissions")} · {filteredQueue.length}</p>
              <div className="min-h-0 flex-1 space-y-1.5 overflow-y-auto pr-1">
                {queue.length === 0 && (
                  <div className="px-4 py-14 text-center">
                    <p className="ch-serif text-xl text-white">{t("ch.queueEmptyTitle")}</p>
                    <p className="ch-body mt-2 text-sm">{t("ch.queueEmptyBody")}</p>
                  </div>
                )}
                {queue.length > 0 && filteredQueue.length === 0 && <p className="ch-body px-3 py-8 text-center text-sm">{t("ch.noSearchResults")}</p>}
                {filteredQueue.map((item, i) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setSelectedId(item.id)}
                    className={`ch-row w-full text-left ${item.id === selectedId ? "ch-row-me" : ""}`}
                  >
                    <span className="ch-num w-6 text-center text-xs text-white/40">{i + 1}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium text-white">{item.display_name}</span>
                      <span className="mt-1 block text-[11px] text-white/40">{fmt(item.created_at)}</span>
                    </span>
                  </button>
                ))}
              </div>
            </aside>

            <section className="ch-card p-5 sm:p-7" aria-label={t("ch.selectedSubmission")}>
              {!selected ? (
                <div className="grid min-h-[22rem] place-items-center text-center">
                  <p className="ch-body max-w-xs text-sm">{queue.length === 0 ? t("ch.queueEmptyBody") : t("ch.reviewInstructions")}</p>
                </div>
              ) : (
                <div className="grid gap-7 xl:grid-cols-[1.25fr_.75fr]">
                  <div>
                    <p className="ch-label">{t("ch.submissionNumber")} · {selected.display_name}</p>
                    <div className="relative mt-4 overflow-hidden rounded-2xl border border-white/12 bg-black/50">
                      {selected.imageUrl ? (
                        <>
                          <img
                            src={selected.imageUrl}
                            alt={selected.display_name}
                            className="max-h-[62vh] w-full object-contain"
                            // Signed links expire; if one fails, reload the queue to get fresh links.
                            onError={() => void load(true)}
                          />
                          <button type="button" className="ch-ghost absolute right-3 top-3 backdrop-blur" onClick={() => setLightbox(selected.imageUrl)}>
                            <Maximize2 className="size-3.5" aria-hidden /> {t("ch.viewImage")}
                          </button>
                        </>
                      ) : (
                        <div className="grid min-h-[18rem] place-items-center text-center text-white/45">
                          <div>
                            <ImageOff className="mx-auto size-8" aria-hidden />
                            <p className="mt-3 text-sm">{t("ch.imageUnavailable")}</p>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-col">
                    <p className="ch-label">{t("ch.score")}</p>
                    <div className="mt-3 flex items-end gap-3">
                      <input
                        className="ch-field ch-serif ch-num !w-32 !py-4 text-center !text-4xl font-light"
                        inputMode="numeric"
                        value={rawScore}
                        placeholder="—"
                        maxLength={3}
                        aria-label={t("ch.scorePlaceholder")}
                        onChange={(e) => setScores((prev) => ({ ...prev, [selected.id]: e.target.value.replace(/\D/g, "") }))}
                        onKeyDown={(e) => e.key === "Enter" && void saveScore()}
                      />
                      <span className="pb-3 text-sm text-white/35">/ 100</span>
                    </div>
                    <div className="mt-4 flex flex-wrap gap-2">
                      {QUICK_SCORES.map((n) => (
                        <button key={n} type="button" className="ch-ghost ch-num !px-3.5" onClick={() => setScores((prev) => ({ ...prev, [selected.id]: String(n) }))}>
                          {n}
                        </button>
                      ))}
                    </div>
                    {rawScore.trim() !== "" && !validScore && <p className="mt-3 text-xs text-rose-300">{t("ch.invalidScore")}</p>}
                    <button type="button" className="ch-btn mt-6 w-full" disabled={!validScore || busy} onClick={() => void saveScore()}>
                      {busy && <Loader2 className="size-4 animate-spin" aria-hidden />}
                      {busy ? t("ch.scoring") : t("ch.saveScore")}
                    </button>
                    <p className="mt-4 text-[11px] leading-relaxed text-white/38">{t("ch.photoPrivacy")}</p>
                  </div>
                </div>
              )}
            </section>
          </div>
        )}

        {/* =============== PARTICIPANTS TABLE =============== */}
        {tab === "participants" && participants !== null && (
          <section className="mt-6" aria-label={t("ch2.participantsTab")}>
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <div className="ch-tabs" role="tablist" aria-label={t("ch2.filterStatus")}>
                {(["all", "reviewed", "pending"] as const).map((f) => (
                  <button key={f} type="button" role="tab" aria-selected={filter === f} onClick={() => setFilter(f)}>
                    {t(f === "all" ? "ch2.filterAll" : f === "reviewed" ? "ch2.reviewed" : "ch2.pending")}
                  </button>
                ))}
              </div>
              <button type="button" className="ch-ghost" onClick={exportCsv} disabled={rows.length === 0}>
                <Download className="size-3.5" aria-hidden /> {t("ch2.exportCsv")}
              </button>
            </div>

            <div className="ch-table-wrap">
              <table className="ch-table">
                <thead>
                  <tr>
                    <th scope="col">#</th>
                    <th scope="col">{t("ch.member")}</th>
                    <th scope="col">{t("ch2.status")}</th>
                    <th scope="col">{t("ch.score")}</th>
                    <th scope="col">{t("ch.submittedAt")}</th>
                    <th scope="col">{t("ch2.reviewedAt")}</th>
                    <th scope="col">{t("ch2.reviewedBy")}</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.length === 0 && (
                    <tr>
                      <td colSpan={7} className="!py-14 text-center text-white/45">{participants.length === 0 ? t("ch2.noParticipants") : t("ch.noSearchResults")}</td>
                    </tr>
                  )}
                  {rows.map((p) => {
                    const place = places.get(p.id);
                    return (
                      <tr key={p.id} className={p.id === justReviewedId ? "ch-just-added" : ""}>
                        <td className="ch-num w-14 font-semibold text-white/60">{place ?? "—"}</td>
                        <td className="min-w-[12rem] font-medium text-white">{p.display_name}</td>
                        <td>
                          <span className={`ch-chip ${p.status === "pending" ? "ch-live" : "ch-done"}`}>
                            <i className="ch-dot" /> {p.status === "pending" ? t("ch2.pending") : t("ch2.reviewed")}
                          </span>
                        </td>
                        <td className="min-w-[9rem]">
                          {p.score !== null ? (
                            <span className="flex items-center gap-3">
                              <span className="ch-num w-9 text-base font-semibold text-white">{p.score}</span>
                              <span className="ch-bar block w-24"><i style={{ width: `${p.score}%` }} /></span>
                            </span>
                          ) : (
                            <span className="text-white/30">—</span>
                          )}
                        </td>
                        <td className="whitespace-nowrap text-white/60">{fmt(p.created_at)}</td>
                        <td className="whitespace-nowrap text-white/60">{fmt(p.reviewed_at)}</td>
                        <td className="whitespace-nowrap text-white/60">{p.reviewer_name ?? "—"}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        )}
      </div>

      {lightbox && (
        <div className="fixed inset-0 z-[500] grid place-items-center bg-black/90 p-6 backdrop-blur-sm" role="dialog" aria-modal="true" aria-label={t("ch.viewImage")} onClick={() => setLightbox(null)}>
          <button type="button" className="ch-ghost absolute right-5 top-5" onClick={() => setLightbox(null)} aria-label={t("ch.closePreview")}>
            <X className="size-4" aria-hidden />
          </button>
          <img src={lightbox} alt="" className="max-h-full max-w-full rounded-2xl object-contain" onClick={(e) => e.stopPropagation()} />
        </div>
      )}
    </main>
  );
}
