import { useCallback, useEffect, useMemo, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import {
  ArrowLeft,
  CalendarDays,
  Check,
  Image as ImageIcon,
  Loader2,
  Maximize2,
  RefreshCw,
  Search,
  ShieldCheck,
  Star,
  UserRound,
  X,
} from "lucide-react";
import {
  challengeAction,
  fetchPending,
  type PendingSubmission,
} from "@/lib/challenges-api";
import { useI18n } from "@/lib/i18n";

export const Route = createFileRoute("/admin/challenges/$challengeId")({
  component: ReviewChallengePage,
});

function ReviewChallengePage() {
  const { challengeId } = Route.useParams();
  const { t, locale } = useI18n();

  const [items, setItems] = useState<PendingSubmission[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [scores, setScores] = useState<Record<string, string>>({});
  const [search, setSearch] = useState("");
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [selectedImage, setSelectedImage] = useState<string | null>(null);

  
const refresh = useCallback(async () => {
  setLoading(true);
  setError("");
  setMessage("");

  try {
    const submissions = await fetchPending(challengeId);

    setItems(submissions);
    setSelectedId((current) => {
      if (current && submissions.some((item) => item.id === current)) {
        return current;
      }

      return submissions[0]?.id ?? null;
    });
  } catch (e) {
    console.error("Challenge review queue error:", e);
    setItems([]);
    setSelectedId(null);
    setError(e instanceof Error ? e.message : t("ch.loadError"));
  } finally {
    setLoading(false);
  }
}, [challengeId, t]);


  useEffect(() => {
    void refresh();
  }, [refresh]);

  useEffect(() => {
    if (!selectedImage) return;

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setSelectedImage(null);
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [selectedImage]);

  const filteredItems = useMemo(() => {
    const query = search.trim().toLocaleLowerCase(locale);
    return items.filter((item) =>
      item.display_name.toLocaleLowerCase(locale).includes(query),
    );
  }, [items, search, locale]);

  const selected = filteredItems.find((item) => item.id === selectedId)
    ?? filteredItems[0]
    ?? null;

  const formatDate = (value: string) => {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "—";

    return new Intl.DateTimeFormat(locale, {
      dateStyle: "medium",
      timeStyle: "short",
    }).format(date);
  };

  async function submitScore() {
    if (!selected) return;

    const raw = scores[selected.id] ?? "";
    const score = Number(raw);

    if (
      raw.trim() === "" ||
      !Number.isInteger(score) ||
      score < 1 ||
      score > 100
    ) {
      setError(t("ch.invalidScore"));
      setMessage("");
      return;
    }

    const currentIndex = filteredItems.findIndex(
      (item) => item.id === selected.id,
    );
    const preferredNextId =
      filteredItems[currentIndex + 1]?.id
      ?? filteredItems[currentIndex - 1]?.id
      ?? null;

    setBusy(true);
    setError("");
    setMessage("");

    try {
      await challengeAction({
        action: "score",
        submissionId: selected.id,
        score,
      });

      // The backend changes this entry to "reviewed", so it must disappear
      // from the pending queue. Fetch again to keep the queue authoritative.
      const remaining = await fetchPending(challengeId);
      setItems(remaining);
      setSelectedId(
        remaining.find((item) => item.id === preferredNextId)?.id
        ?? remaining[0]?.id
        ?? null,
      );
      setScores((previous) => {
        const next = { ...previous };
        delete next[selected.id];
        return next;
      });
      setSelectedImage(null);
      setMessage(t("ch.scoreSuccess"));
    } catch (e) {
      setError(e instanceof Error ? e.message : t("ch.scoreError"));
    } finally {
      setBusy(false);
    }
  }

  const rawScore = selected ? scores[selected.id] ?? "" : "";
  const numericScore = Number(rawScore);
  const validScore =
    rawScore.trim() !== "" &&
    Number.isInteger(numericScore) &&
    numericScore >= 1 &&
    numericScore <= 100;

  return (
    <main className="min-h-screen bg-[#070708] px-4 pb-24 pt-28 text-white sm:px-8">
      <div className="mx-auto max-w-[1440px]">
        <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
          <Link
            to="/admin/challenges"
            className="group inline-flex items-center gap-2 text-xs tracking-wide text-white/45 transition hover:text-white"
          >
            <ArrowLeft className="size-4 transition-transform group-hover:-translate-x-1" />
            {t("ch.back")}
          </Link>

          <div className="flex items-center gap-2 rounded-full border border-white/10 bg-white/[.035] px-4 py-2">
            <ShieldCheck className="size-3.5 text-white/55" />
            <span className="text-[9px] tracking-[.25em] text-white/60">
              AURA / ADMIN
            </span>
          </div>
        </div>

        <header className="mb-8">
          <p className="text-[10px] tracking-[.4em] text-white/35">
            AURA / CHALLENGES / REVIEW
          </p>
          <div className="mt-3 flex flex-col justify-between gap-5 lg:flex-row lg:items-end">
            <div>
              <h1 className="font-serif text-3xl tracking-wide sm:text-4xl">
                {t("ch.reviewTitle")}
              </h1>
              <p className="mt-3 max-w-2xl text-sm leading-6 text-white/40">
                {t("ch.reviewQueueSubtitle")}
              </p>
            </div>

            <button
              type="button"
              onClick={() => void refresh()}
              disabled={loading || busy}
              className="inline-flex w-fit items-center gap-2 rounded-full border border-white/15 bg-white/[.035] px-5 py-3 text-[10px] tracking-[.15em] text-white/70 transition hover:border-white/30 hover:bg-white/[.07] disabled:opacity-40"
            >
              <RefreshCw className={`size-3.5 ${loading ? "animate-spin" : ""}`} />
              {t("ch.refresh")}
            </button>
          </div>
        </header>

        {message && (
          <div
            role="status"
            className="mb-5 flex items-center gap-3 rounded-2xl border border-emerald-400/15 bg-emerald-400/[.06] px-5 py-4 text-sm text-emerald-200"
          >
            <Check className="size-4 shrink-0" />
            {message}
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="mb-5 flex flex-col justify-between gap-3 rounded-2xl border border-rose-400/15 bg-rose-400/[.05] px-5 py-4 sm:flex-row sm:items-center"
          >
            <p className="text-sm text-rose-200">{error}</p>
            <button
              type="button"
              onClick={() => void refresh()}
              className="inline-flex shrink-0 items-center gap-2 text-xs text-white/70 hover:text-white"
            >
              <RefreshCw className="size-3.5" />
              {t("ch.refresh")}
            </button>
          </div>
        )}

        <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-[10px] tracking-[.25em] text-white/40">
              {t("ch.pendingSubmissions")}
            </p>
            <p className="mt-2 font-serif text-3xl tabular-nums">
              {loading ? "—" : items.length}
            </p>
          </div>
          <p className="text-xs text-white/35">
            {loading ? t("ch.loading") : `${filteredItems.length} / ${items.length}`}
          </p>
        </div>

        {loading ? (
          <div className="flex min-h-[360px] flex-col items-center justify-center rounded-3xl border border-white/10 bg-white/[.02]">
            <Loader2 className="size-7 animate-spin text-white/50" />
            <p className="mt-4 text-xs text-white/40">{t("ch.loading")}</p>
          </div>
        ) : items.length === 0 ? (
          <div className="flex min-h-[360px] flex-col items-center justify-center rounded-3xl border border-white/10 bg-white/[.02] px-6 text-center">
            <div className="grid size-16 place-items-center rounded-2xl border border-white/10 bg-white/[.035]">
              <Check className="size-7 text-white/40" />
            </div>
            <h2 className="mt-6 font-serif text-xl">{t("ch.queueEmptyTitle")}</h2>
            <p className="mt-2 max-w-md text-xs leading-6 text-white/35">
              {t("ch.queueEmptyBody")}
            </p>
          </div>
        ) : (
          <div className="grid items-start gap-5 xl:grid-cols-[380px_minmax(0,1fr)]">
            <aside className="overflow-hidden rounded-3xl border border-white/10 bg-[#0c0c0e]">
              <div className="border-b border-white/[.07] p-4">
                <label className="relative block">
                  <Search className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-white/30" />
                  <input
                    type="search"
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                    placeholder={t("ch.searchSubmissions")}
                    aria-label={t("ch.searchSubmissions")}
                    className="w-full rounded-xl border border-white/10 bg-black/35 py-3 pl-11 pr-4 text-sm text-white outline-none transition placeholder:text-white/25 focus:border-white/30"
                  />
                </label>
              </div>

              <div className="max-h-[720px] space-y-1 overflow-y-auto p-2">
                {filteredItems.map((item, index) => {
                  const active = selected?.id === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setSelectedId(item.id)}
                      aria-pressed={active}
                      className={`flex w-full items-center gap-3 rounded-2xl border p-3 text-left transition ${active
                        ? "border-white/25 bg-white/[.09]"
                        : "border-transparent hover:border-white/10 hover:bg-white/[.04]"}`}
                    >
                      <div className="size-[68px] shrink-0 overflow-hidden rounded-xl border border-white/10 bg-black">
                        {item.imageUrl ? (
                          <img
                            src={item.imageUrl}
                            alt=""
                            loading="lazy"
                            className="size-full object-cover"
                          />
                        ) : (
                          <div className="grid size-full place-items-center">
                            <ImageIcon className="size-5 text-white/25" />
                          </div>
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium text-white/90">
                          {item.display_name}
                        </p>
                        <p className="mt-1 text-[10px] text-white/40">
                          {formatDate(item.created_at)}
                        </p>
                        <p className="mt-2 text-[9px] tracking-[.18em] text-white/30">
                          {t("ch.submissionNumber")} #{index + 1}
                        </p>
                      </div>
                      <span className={`size-2 shrink-0 rounded-full ${active ? "bg-white" : "bg-white/20"}`} />
                    </button>
                  );
                })}

                {filteredItems.length === 0 && (
                  <div className="px-4 py-12 text-center">
                    <Search className="mx-auto size-5 text-white/25" />
                    <p className="mt-3 text-xs text-white/45">
                      {t("ch.noSearchResults")}
                    </p>
                  </div>
                )}
              </div>
            </aside>

            <section className="min-w-0 overflow-hidden rounded-3xl border border-white/10 bg-[#0c0c0e]">
              {selected ? (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[.07] px-5 py-4 sm:px-7">
                    <div className="flex min-w-0 items-center gap-3">
                      <div className="grid size-10 shrink-0 place-items-center rounded-full border border-white/10 bg-white/[.04]">
                        <UserRound className="size-4 text-white/55" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-[9px] tracking-[.22em] text-white/35">
                          {t("ch.selectedSubmission")}
                        </p>
                        <h2 className="mt-1 truncate text-base font-medium">
                          {selected.display_name}
                        </h2>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 text-[10px] text-white/40">
                      <CalendarDays className="size-3.5" />
                      {formatDate(selected.created_at)}
                    </div>
                  </div>

                  <div className="relative flex min-h-[280px] items-center justify-center bg-black sm:min-h-[480px]">
                    {selected.imageUrl ? (
                      <>
                        <img
                          src={selected.imageUrl}
                          alt={`${selected.display_name} submission`}
                          className="max-h-[72vh] w-full object-contain"
                        />
                        <button
                          type="button"
                          onClick={() => setSelectedImage(selected.imageUrl)}
                          aria-label={t("ch.viewImage")}
                          className="absolute bottom-4 right-4 inline-flex items-center gap-2 rounded-full border border-white/15 bg-black/80 px-4 py-2.5 text-[10px] tracking-wider text-white backdrop-blur transition hover:bg-black"
                        >
                          <Maximize2 className="size-3.5" />
                          {t("ch.viewImage")}
                        </button>
                      </>
                    ) : (
                      <div className="py-16 text-center">
                        <ImageIcon className="mx-auto size-9 text-white/20" />
                        <p className="mt-3 text-xs text-white/40">
                          {t("ch.imageUnavailable")}
                        </p>
                      </div>
                    )}
                  </div>

                  <div className="p-5 sm:p-7">
                    <div className="mb-5">
                      <label
                        htmlFor="challenge-score"
                        className="text-[10px] tracking-[.22em] text-white/55"
                      >
                        {t("ch.score")}
                      </label>
                      <p className="mt-2 text-xs text-white/35">
                        {t("ch.scoreRange")}
                      </p>
                    </div>

                    <div className="flex flex-col gap-3 sm:flex-row">
                      <div className="relative min-w-0 flex-1">
                        <Star className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-white/30" />
                        <input
                          id="challenge-score"
                          type="number"
                          inputMode="numeric"
                          min={1}
                          max={100}
                          step={1}
                          value={rawScore}
                          disabled={busy || !selected.imageUrl}
                          onChange={(event) =>
                            setScores((previous) => ({
                              ...previous,
                              [selected.id]: event.target.value,
                            }))
                          }
                          onKeyDown={(event) => {
                            if (event.key === "Enter") {
                              event.preventDefault();
                              void submitScore();
                            }
                          }}
                          placeholder={t("ch.scorePlaceholder")}
                          className="w-full rounded-xl border border-white/10 bg-black/40 py-3.5 pl-11 pr-4 text-sm text-white outline-none transition placeholder:text-white/25 focus:border-white/35 disabled:opacity-50"
                        />
                      </div>

                      <button
                        type="button"
                        disabled={busy || !selected.imageUrl || !validScore}
                        onClick={() => void submitScore()}
                        className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-gradient-to-b from-white to-[#b9b9bd] px-6 py-3.5 text-[10px] font-bold tracking-[.16em] text-black transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-30"
                      >
                        {busy ? (
                          <Loader2 className="size-4 animate-spin" />
                        ) : (
                          <Check className="size-4" />
                        )}
                        {busy ? t("ch.scoring") : t("ch.saveScore")}
                      </button>
                    </div>

                    <p className="mt-4 text-[10px] leading-5 text-white/30">
                      {t("ch.photoPrivacy")}
                    </p>
                  </div>
                </>
              ) : (
                <div className="flex min-h-[360px] flex-col items-center justify-center px-6 text-center">
                  <UserRound className="size-8 text-white/25" />
                  <h2 className="mt-4 font-serif text-xl">
                    {t("ch.selectSubmission")}
                  </h2>
                  <p className="mt-2 max-w-sm text-xs leading-6 text-white/35">
                    {t("ch.reviewInstructions")}
                  </p>
                </div>
              )}
            </section>
          </div>
        )}
      </div>

      {selectedImage && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={t("ch.viewImage")}
          className="fixed inset-0 z-[100] flex items-center justify-center bg-black/95 p-4 backdrop-blur-xl"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) {
              setSelectedImage(null);
            }
          }}
        >
          <button
            type="button"
            onClick={() => setSelectedImage(null)}
            aria-label={t("ch.closePreview")}
            className="absolute right-5 top-5 z-10 grid size-11 place-items-center rounded-full border border-white/15 bg-white/[.06] text-white transition hover:bg-white/15"
          >
            <X className="size-5" />
          </button>
          <img
            src={selectedImage}
            alt={t("ch.viewImage")}
            className="max-h-[90vh] max-w-full object-contain"
          />
        </div>
      )}
    </main>
  );
}
