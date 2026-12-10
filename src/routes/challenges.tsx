import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { CalendarClock, Check, ImagePlus, Loader2, Lock, ShieldCheck, Sparkles, Users } from "lucide-react";
import { db } from "@/lib/db";
import { useI18n } from "@/lib/i18n";
import { fetchChallenges, uploadChallengePhoto, withPlaces, type Challenge } from "@/lib/challenges-api";
import EliteChallengeGate from "@/components/aura/challenges/EliteChallengeGate";
import ChallengeLeaderboard from "@/components/aura/challenges/ChallengeLeaderboard";
import TrophyIntro from "@/components/aura/challenges/TrophyIntro";
import { challengesCss } from "@/components/aura/challenges/challengesTheme";

export const Route = createFileRoute("/challenges")({
  head: () => ({ meta: [{ title: "ΛURΛ — Challenges" }, { name: "robots", content: "noindex, nofollow" }] }),
  component: ChallengesPage,
});

type Gate = "loading" | "signed-out" | "locked" | "elite";

const ACCEPTED = "image/jpeg,image/png,image/webp";
const MAX_BYTES = 8 * 1024 * 1024;
const rise = (i: number) => ({ "--i": i }) as CSSProperties;

/** Time left until `endsAt`, ticking live (every second in the last hour, otherwise every 30 s). */
function useCountdown(endsAt: string) {
  const end = Date.parse(endsAt);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const left = end - Date.now();
    if (left <= 0) return;
    const id = window.setInterval(() => setNow(Date.now()), left < 3_600_000 ? 1000 : 30_000);
    return () => window.clearInterval(id);
  }, [end]);
  return Math.max(0, end - now);
}

function Countdown({ endsAt }: { endsAt: string }) {
  const { t } = useI18n();
  const left = useCountdown(endsAt);
  if (left <= 0) return <span>{t("ch.expired")}</span>;
  const total = Math.floor(left / 1000);
  const d = Math.floor(total / 86400);
  const h = Math.floor((total % 86400) / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  return (
    <span className="ch-num">
      {d > 0 && `${d}${t("ch2.unitD")} `}
      {(d > 0 || h > 0) && `${pad(h)}${t("ch2.unitH")} `}
      {`${pad(m)}${t("ch2.unitM")}`}
      {d === 0 && h === 0 && ` ${pad(s)}${t("ch2.unitS")}`}
    </span>
  );
}

function ChallengesPage() {
  const { t, locale } = useI18n();
  const [gate, setGate] = useState<Gate>("loading");
  const [challenges, setChallenges] = useState<Challenge[]>([]);
  const [selectedId, setSelectedId] = useState("");
  const [loadError, setLoadError] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [introOn, setIntroOn] = useState(true);
  const [revealed, setRevealed] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const run = useCallback(async () => {
    setLoadError("");
    try {
      const { data: session } = await db.auth.getSession();
      if (!session.session) return setGate("signed-out");
      const { data: elite, error: eliteError } = await db.rpc("is_elite_member");
      if (eliteError || elite !== true) return setGate("locked");
      const rows = await fetchChallenges();
      setChallenges(rows);
      // Keep the member's current selection when the list reloads (token refresh, language switch …).
      setSelectedId((current) => (rows.some((r) => r.id === current) ? current : rows[0]?.id ?? ""));
      setGate("elite");
    } catch (e) {
      console.error("Challenges load error:", e);
      setLoadError(e instanceof Error ? e.message : t("ch.loadError"));
      setGate("elite");
    }
  }, [t]);

  useEffect(() => {
    void run();
    const { data } = db.auth.onAuthStateChange((event) => {
      if (event === "SIGNED_IN" || event === "SIGNED_OUT") void run();
    });
    return () => data.subscription.unsubscribe();
  }, [run]);

  // Visitors who cannot enter do not need the intro.
  useEffect(() => {
    if (gate === "signed-out" || gate === "locked") setIntroOn(false);
  }, [gate]);

  useEffect(() => {
    if (!file) return setPreview(null);
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  const selected = useMemo(() => challenges.find((c) => c.id === selectedId) ?? challenges[0], [challenges, selectedId]);
  const ended = selected ? selected.is_closed || Date.parse(selected.ends_at) <= Date.now() : false;
  const mine = selected?.mySubmission ?? null;

  const myRank = useMemo(() => {
    if (!selected || !mine) return null;
    return withPlaces(selected.leaderboard).find((e) => e.id === mine.id)?.place ?? null;
  }, [selected, mine]);

  const fmt = (value: string) =>
    new Intl.DateTimeFormat(locale, { dateStyle: "long", timeStyle: "short" }).format(new Date(value));

  function pick(next: File | null) {
    setError("");
    setMessage("");
    if (!next) return setFile(null);
    if (!ACCEPTED.split(",").includes(next.type)) return setError(t("ch.uploadError"));
    if (next.size > MAX_BYTES) return setError(t("ch.uploadHint"));
    setFile(next);
  }

  async function submit() {
    if (!selected || !file || busy) return;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await uploadChallengePhoto(selected.id, file);
      setFile(null);
      setMessage(t("ch.uploadSuccess"));
      await run();
    } catch (e) {
      setError(e instanceof Error ? e.message : t("ch.uploadError"));
    } finally {
      setBusy(false);
    }
  }

  if (gate === "signed-out") return <EliteChallengeGate signedOut />;
  if (gate === "locked") return <EliteChallengeGate />;

  return (
    <main className="ch-root px-4 pb-24 pt-[calc(var(--aura-nav-h,5rem)+2rem)] sm:px-6">
      <style>{challengesCss}</style>
      {introOn && <TrophyIntro onReveal={() => setRevealed(true)} onDone={() => setIntroOn(false)} />}

      <div className={`ch-stage mx-auto max-w-6xl ${revealed || !introOn ? "is-ready" : ""}`}>
        {/* ---------- hero ---------- */}
        <header className="ch-rise text-center" style={rise(0)}>
          <p className="ch-eyebrow flex items-center justify-center gap-3">
            <span className="ch-divider w-10" /> {t("ch2.eliteTag")} <span className="ch-divider w-10" />
          </p>
          <h1 className="ch-serif ch-sheen mt-5 text-[clamp(2.6rem,9vw,5.6rem)] font-light leading-[1.05] tracking-[.05em]">
            {t("ch.title")}
          </h1>
          <p className="ch-body mx-auto mt-5 max-w-xl text-[15px]">{t("ch.subtitle")}</p>
        </header>

        {gate === "loading" && (
          <p className="ch-body mt-20 flex items-center justify-center gap-3 text-sm">
            <Loader2 className="size-4 animate-spin" aria-hidden /> {t("ch.loading")}
          </p>
        )}

        {loadError && (
          <p role="alert" className="mx-auto mt-10 max-w-xl rounded-2xl border border-rose-300/25 bg-rose-500/[.06] p-4 text-center text-sm text-rose-100">
            {loadError}
          </p>
        )}

        {gate === "elite" && !loadError && challenges.length === 0 && (
          <div className="ch-card ch-rise mx-auto mt-14 max-w-xl p-12 text-center" style={rise(2)}>
            <Sparkles className="mx-auto size-7 text-white/40" aria-hidden />
            <p className="ch-body mt-4 text-sm">{t("ch.noChallenges")}</p>
          </div>
        )}

        {selected && (
          <>
            {/* ---------- challenge rail ---------- */}
            <nav className="ch-rise mt-14" style={rise(1)} aria-label={t("ch.select")}>
              <div className="ch-rail" role="tablist">
                {challenges.map((c) => {
                  const over = c.is_closed || Date.parse(c.ends_at) <= Date.now();
                  return (
                    <button
                      key={c.id}
                      type="button"
                      role="tab"
                      aria-selected={c.id === selected.id}
                      className="ch-tab"
                      onClick={() => {
                        setSelectedId(c.id);
                        setFile(null);
                        setError("");
                        setMessage("");
                      }}
                    >
                      <span className={`ch-chip ${over ? "ch-done" : "ch-live"}`}>
                        <i className="ch-dot" /> {over ? t("ch.closedTag") : t("ch.active")}
                      </span>
                      <span className="ch-serif mt-3 block truncate text-lg text-white" title={c.name}>
                        {c.name}
                      </span>
                      <span className="mt-1 block text-[11px] text-white/45">{fmt(c.ends_at)}</span>
                    </button>
                  );
                })}
              </div>
            </nav>

            <div className="mt-6 grid gap-6 lg:grid-cols-[1.12fr_.88fr]">
              {/* ---------- the challenge ---------- */}
              <section className="ch-card ch-rise p-7 sm:p-10" style={rise(2)} aria-labelledby="ch-name">
                <div className="flex flex-wrap items-center gap-3">
                  <span className={`ch-chip ${ended ? "ch-done" : "ch-live"}`}>
                    <i className="ch-dot" /> {ended ? t("ch.closed") : t("ch.active")}
                  </span>
                  <span className="ch-label">{t("ch.details")}</span>
                </div>
                <h2 id="ch-name" className="ch-serif mt-5 break-words text-3xl font-light leading-tight text-white sm:text-5xl">
                  {selected.name}
                </h2>
                <p className="ch-body mt-5 whitespace-pre-line text-[15px]">{selected.description}</p>

                <div className="ch-divider mt-8" />
                <dl className="mt-6 grid gap-5 sm:grid-cols-3">
                  <div>
                    <dt className="ch-label flex items-center gap-2"><CalendarClock className="size-3.5" aria-hidden /> {t("ch.ends")}</dt>
                    <dd className="mt-2 text-sm text-white/90">{fmt(selected.ends_at)}</dd>
                  </div>
                  <div>
                    <dt className="ch-label">{t("ch.daysLeft")}</dt>
                    <dd className="ch-serif mt-2 text-xl text-white">
                      {ended ? t("ch.expired") : <Countdown endsAt={selected.ends_at} />}
                    </dd>
                  </div>
                  <div>
                    <dt className="ch-label flex items-center gap-2"><Users className="size-3.5" aria-hidden /> {t("ch2.participants")}</dt>
                    <dd className="ch-serif ch-num mt-2 text-xl text-white">{selected.stats?.participants ?? selected.leaderboard.length}</dd>
                  </div>
                </dl>
              </section>

              {/* ---------- my entry ---------- */}
              <section className="ch-card ch-rise p-7 sm:p-9" style={rise(3)} aria-labelledby="ch-entry">
                <h3 id="ch-entry" className="ch-label flex items-center gap-2.5">
                  <ShieldCheck className="size-4 text-white/70" aria-hidden /> {t("ch.uploadTitle")}
                </h3>

                {mine?.status === "reviewed" ? (
                  <div className="mt-7 flex flex-col items-center text-center">
                    <div className="ch-ring" style={{ "--p": mine.score ?? 0 } as CSSProperties}>
                      <div>
                        <p className="ch-serif ch-chrome ch-num text-5xl font-light leading-none">{mine.score}</p>
                        <p className="mt-1 text-[10px] tracking-[.22em] text-white/40">/ 100</p>
                      </div>
                    </div>
                    <p className="ch-label mt-6">{t("ch.reviewed")}</p>
                    {myRank && (
                      <p className="ch-serif mt-2 text-2xl text-white">
                        {t("ch.rank")} <span className="ch-chrome ch-num">#{myRank}</span>
                      </p>
                    )}
                  </div>
                ) : mine ? (
                  <div className="ch-scan mt-7 rounded-2xl border border-white/12 bg-white/[.025] p-7 text-center">
                    <Loader2 className="mx-auto size-7 animate-spin text-white/70" aria-hidden />
                    <p className="ch-serif mt-4 text-xl text-white">{t("ch.pending")}</p>
                    <p className="mt-2 text-[11px] text-white/40">{t("ch.submittedAt")}: {fmt(mine.created_at)}</p>
                  </div>
                ) : ended ? (
                  <p className="ch-body mt-7 flex items-start gap-3 rounded-2xl border border-white/10 bg-white/[.02] p-5 text-sm">
                    <Lock className="mt-0.5 size-4 shrink-0" aria-hidden /> {t("ch.closedNotice")}
                  </p>
                ) : (
                  <div className="mt-6">
                    <input ref={inputRef} type="file" accept={ACCEPTED} className="sr-only" onChange={(e) => pick(e.target.files?.[0] ?? null)} />
                    {preview ? (
                      <div className="overflow-hidden rounded-2xl border border-white/15">
                        <img src={preview} alt={file?.name ?? ""} className="max-h-72 w-full object-cover" />
                      </div>
                    ) : (
                      <button type="button" className="ch-drop w-full" onClick={() => inputRef.current?.click()}>
                        <span className="mb-4 grid size-14 place-items-center rounded-full border border-white/20 bg-white/[.04]">
                          <ImagePlus className="size-6 text-white/80" aria-hidden />
                        </span>
                        <span className="text-sm font-semibold text-white">{t("ch.choosePhoto")}</span>
                        <span className="mt-2 max-w-[18rem] text-[12px] leading-relaxed text-white/45">{t("ch.uploadHint")}</span>
                      </button>
                    )}

                    {file && (
                      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                        <p className="min-w-0 truncate text-xs text-white/55">{file.name}</p>
                        <button type="button" className="ch-ghost" onClick={() => inputRef.current?.click()}>
                          {t("ch.choosePhoto")}
                        </button>
                      </div>
                    )}

                    <button type="button" className="ch-btn mt-5 w-full" disabled={!file || busy} onClick={submit}>
                      {busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Check className="size-4" aria-hidden />}
                      {busy ? t("ch.uploading") : t("ch.submit")}
                    </button>
                    <p className="mt-4 text-center text-[11px] leading-relaxed text-white/38">{t("ch.photoPrivacy")}</p>
                  </div>
                )}

                {message && <p role="status" className="mt-5 rounded-xl border border-white/20 bg-white/[.05] p-3 text-center text-sm text-white">{message}</p>}
                {error && <p role="alert" className="mt-5 rounded-xl border border-rose-300/25 bg-rose-500/[.06] p-3 text-center text-sm text-rose-100">{error}</p>}
              </section>
            </div>

            {/* ---------- leaderboard ---------- */}
            <div className="ch-rise mt-6" style={rise(4)}>
              <ChallengeLeaderboard entries={selected.leaderboard} meSubmissionId={mine?.id} />
            </div>
          </>
        )}
      </div>
    </main>
  );
}
