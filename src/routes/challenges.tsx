import { useEffect, useMemo, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { CalendarClock, CheckCircle2, Clock3, Gem, ImagePlus, Loader2, UploadCloud } from "lucide-react";
import { db } from "@/lib/db";
import { useI18n } from "@/lib/i18n";
import { fetchChallenges, uploadChallengePhoto, type Challenge } from "@/lib/challenges-api";
import EliteChallengeGate from "@/components/aura/challenges/EliteChallengeGate";
import ChallengeLeaderboard from "@/components/aura/challenges/ChallengeLeaderboard";

export const Route = createFileRoute("/challenges")({ component: ChallengesPage });

function ChallengesPage() {
  const { t, locale } = useI18n();
  const [gate, setGate] = useState<"loading" | "signed-out" | "locked" | "elite">("loading");
  const [challenges, setChallenges] = useState<Challenge[]>([]);
  const [selectedId, setSelectedId] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    let live = true;
    const run = async () => {
      const { data } = await db.auth.getSession();
      if (!live) return;
      if (!data.session) { setGate("signed-out"); return; }
      const { data: elite, error: eliteError } = await db.rpc("is_elite_member");
      if (!live) return;
      if (eliteError || elite !== true) { setGate("locked"); return; }
      try {
        const rows = await fetchChallenges();
        if (!live) return;
        setChallenges(rows);
        setSelectedId(rows[0]?.id ?? "");
        setGate("elite");
      } catch (e) {
        if (!live) return;
        const message = e instanceof Error ? e.message : "";
        setGate("elite");
        setError(message);
      }
    };
    void run();
    const { data: listener } = db.auth.onAuthStateChange(() => { void run(); });
    return () => { live = false; listener.subscription.unsubscribe(); };
  }, []);

  const selected = useMemo(() => challenges.find((c) => c.id === selectedId) ?? challenges[0], [challenges, selectedId]);
  const closed = !!selected && (selected.is_closed || new Date(selected.ends_at).getTime() <= Date.now());
  const date = (value: string) => new Intl.DateTimeFormat(locale, { dateStyle: "long", timeStyle: "short" }).format(new Date(value));

  async function submit() {
    if (!selected || !file) return;
    setBusy(true); setError(""); setNotice("");
    try {
      await uploadChallengePhoto(selected.id, file);
      setNotice(t("ch.uploadSuccess")); setFile(null);
      setChallenges(await fetchChallenges());
    } catch (e) { setError(e instanceof Error ? e.message : t("ch.uploadError")); }
    finally { setBusy(false); }
  }

  if (gate === "loading") return <div className="grid min-h-[70vh] place-items-center bg-[#070708] text-white/50"><Loader2 className="size-7 animate-spin" /></div>;
  if (gate === "signed-out") return <EliteChallengeGate signedOut />;
  if (gate === "locked") return <EliteChallengeGate />;

  return (
    <main className="min-h-screen bg-[#070708] px-4 pb-24 pt-28 text-white sm:px-8">
      <div className="mx-auto max-w-7xl">
        <header className="mb-9 flex flex-wrap items-end justify-between gap-5">
          <div>
            <p className="flex items-center gap-2 text-[10px] font-semibold tracking-[.42em] text-white/40"><Gem className="size-3.5" /> AURA ELITE</p>
            <h1 className="mt-3 font-serif text-4xl tracking-[.08em] sm:text-5xl">{t("ch.title")}</h1>
            <p className="mt-3 text-sm text-white/50">{t("ch.subtitle")}</p>
          </div>
          <span className="rounded-full border border-white/15 px-4 py-2 text-[10px] tracking-[.2em] text-white/50">ELITE ACCESS</span>
        </header>

        {challenges.length === 0 ? <div className="rounded-3xl border border-white/10 bg-white/[.025] px-6 py-16 text-center text-sm text-white/45">{t("ch.noChallenges")}</div> : (
          <>
            <div className="mb-6 flex flex-wrap items-center gap-3">
              <label htmlFor="challenge-select" className="text-[10px] tracking-[.25em] text-white/40">{t("ch.select")}</label>
              <select id="challenge-select" value={selected?.id ?? ""} onChange={(e) => setSelectedId(e.target.value)} className="min-w-64 rounded-xl border border-white/15 bg-[#111113] px-4 py-3 text-sm text-white outline-none focus:border-white/40">
                {challenges.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </div>

            {selected && <div className="grid gap-5 lg:grid-cols-[1.05fr_.95fr]">
              <div className="space-y-5">
                <section className="rounded-3xl border border-white/10 bg-[radial-gradient(ellipse_at_80%_0%,rgba(255,255,255,.08),transparent_55%),#0b0b0d] p-6 sm:p-8">
                  <div className="flex items-center justify-between gap-3">
                    <p className="text-[10px] font-semibold tracking-[.32em] text-white/45">{t("ch.details")}</p>
                    <span className={`rounded-full border px-3 py-1 text-[9px] tracking-[.18em] ${closed ? "border-white/10 text-white/40" : "border-emerald-300/20 text-emerald-200/80"}`}>{closed ? t("ch.closedTag") : t("ch.active")}</span>
                  </div>
                  <h2 className="mt-5 font-serif text-3xl text-white">{selected.name}</h2>
                  <p className="mt-4 whitespace-pre-wrap text-sm leading-7 text-white/55">{selected.description}</p>
                  <div className="mt-7 flex items-center gap-2 border-t border-white/10 pt-5 text-xs text-white/45"><CalendarClock className="size-4" /> {t("ch.ends")}: {date(selected.ends_at)}</div>
                </section>

                <section className="rounded-3xl border border-white/10 bg-[#0b0b0d] p-6 sm:p-8">
                  <h2 className="text-[10px] font-semibold tracking-[.32em] text-white/65">{t("ch.uploadTitle")}</h2>
                  {closed ? <p className="mt-5 text-sm leading-6 text-white/45">{t("ch.closedNotice")}</p> : selected.mySubmission ? (
                    <div className="mt-5 rounded-2xl border border-white/10 bg-white/[.03] p-4">
                      <div className="flex items-center gap-2 text-sm text-white/70"><CheckCircle2 className="size-4" /> {selected.mySubmission.status === "reviewed" ? t("ch.reviewed") : t("ch.pending")}</div>
                      {selected.mySubmission.score !== null && <p className="mt-3 text-sm text-white/50">{t("ch.yourScore")}: <strong className="text-white">{selected.mySubmission.score}/100</strong></p>}
                    </div>
                  ) : (
                    <>
                      <p className="mt-3 text-xs leading-6 text-white/40">{t("ch.uploadHint")}</p>
                      <p className="mt-1 text-[10px] text-white/30">{t("ch.photoPrivacy")}</p>
                      <label className="mt-5 flex cursor-pointer flex-col items-center justify-center rounded-2xl border border-dashed border-white/20 bg-white/[.025] px-5 py-8 text-center transition hover:border-white/40 hover:bg-white/[.045]">
                        <ImagePlus className="size-7 text-white/50" />
                        <span className="mt-3 text-xs text-white/75">{file?.name ?? t("ch.choosePhoto")}</span>
                        <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
                      </label>
                      <button type="button" disabled={!file || busy} onClick={() => void submit()} className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-full bg-gradient-to-b from-white to-slate-400 px-5 py-3.5 text-xs font-bold tracking-[.16em] text-black disabled:cursor-not-allowed disabled:opacity-40">
                        {busy ? <Loader2 className="size-4 animate-spin" /> : <UploadCloud className="size-4" />} {busy ? t("ch.uploading") : t("ch.submit")}
                      </button>
                    </>
                  )}
                  {notice && <p role="status" className="mt-4 text-xs text-emerald-200">{notice}</p>}
                  {error && <p role="alert" className="mt-4 text-xs text-rose-300">{error}</p>}
                </section>
              </div>
              <ChallengeLeaderboard entries={selected.leaderboard} />
            </div>}
          </>
        )}
      </div>
    </main>
  );
}
