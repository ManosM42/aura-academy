import { useEffect, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowLeft, Loader2, Star } from "lucide-react";
import { challengeAction, fetchPending, type PendingSubmission } from "@/lib/challenges-api";
import { useI18n } from "@/lib/i18n";

export const Route = createFileRoute("/admin/challenges/$challengeId")({ component: ReviewChallengePage });

function ReviewChallengePage() {
  const { challengeId } = Route.useParams();
  const { t, locale } = useI18n();
  const [items, setItems] = useState<PendingSubmission[]>([]);
  const [scores, setScores] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  async function refresh() {
    try { setItems(await fetchPending(challengeId)); }
    catch (e) { setError(e instanceof Error ? e.message : t("ch.loadError")); }
  }
  useEffect(() => { void refresh(); }, [challengeId]);

  async function score(id: string) {
    const value = Number(scores[id]);
    if (!Number.isInteger(value) || value < 1 || value > 100) { setError(t("ch.invalidScore")); return; }
    setBusy(id); setError(""); setMessage("");
    try {
      await challengeAction({ action: "score", submissionId: id, score: value });
      setMessage(t("ch.scoreSuccess"));
      await refresh();
    } catch (e) { setError(e instanceof Error ? e.message : t("ch.scoreError")); }
    finally { setBusy(null); }
  }

  return (
    <main className="min-h-screen bg-[#070708] px-4 pb-24 pt-28 text-white sm:px-8">
      <div className="mx-auto max-w-6xl">
        <Link to="/admin/challenges" className="inline-flex items-center gap-2 text-xs text-white/45 hover:text-white"><ArrowLeft className="size-4" />{t("ch.back")}</Link>
        <header className="mb-8 mt-6"><p className="text-[10px] tracking-[.35em] text-white/40">AURA / ADMIN</p><h1 className="mt-2 font-serif text-3xl tracking-wider">{t("ch.reviewTitle")}</h1></header>
        {message && <p role="status" className="mb-5 text-xs text-emerald-200">{message}</p>}
        {error && <p role="alert" className="mb-5 text-xs text-rose-300">{error}</p>}
        {items.length === 0 ? <div className="rounded-3xl border border-white/10 bg-white/[.025] px-6 py-16 text-center text-sm text-white/40">{t("ch.noPending")}</div> : (
          <div className="grid gap-5 md:grid-cols-2">
            {items.map((item) => <article key={item.id} className="overflow-hidden rounded-3xl border border-white/10 bg-[#0c0c0e]">
              {item.imageUrl ? <img src={item.imageUrl} alt={`Submission by ${item.display_name}`} className="aspect-[4/3] w-full bg-black object-contain" /> : <div className="grid aspect-[4/3] place-items-center bg-black text-white/30">Image unavailable</div>}
              <div className="p-5">
                <h2 className="font-medium">{item.display_name}</h2>
                <p className="mt-1 text-[10px] text-white/35">{t("ch.submittedAt")}: {new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short" }).format(new Date(item.created_at))}</p>
                <div className="mt-5 flex gap-2">
                  <label className="min-w-0 flex-1"><span className="sr-only">{t("ch.scorePlaceholder")}</span><input type="number" min="1" max="100" step="1" value={scores[item.id] ?? ""} onChange={(e) => setScores((s) => ({ ...s, [item.id]: e.target.value }))} placeholder={t("ch.scorePlaceholder")} className="w-full rounded-xl border border-white/15 bg-black/30 px-4 py-3 text-sm text-white outline-none focus:border-white/40" /></label>
                  <button disabled={busy === item.id} onClick={() => void score(item.id)} className="inline-flex shrink-0 items-center gap-2 rounded-xl bg-gradient-to-b from-white to-slate-400 px-4 py-3 text-xs font-bold text-black disabled:opacity-50">{busy === item.id ? <Loader2 className="size-4 animate-spin" /> : <Star className="size-4" />}{t("ch.saveScore")}</button>
                </div>
              </div>
            </article>)}
          </div>
        )}
      </div>
    </main>
  );
}
