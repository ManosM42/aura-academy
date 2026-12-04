import { useCallback, useEffect, useMemo, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import {
  ArrowLeft,
  CalendarDays,
  Check,
  ChevronRight,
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
  const [scores, setScores] = useState<Record<string, string>>({});
  const [search, setSearch] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [selectedImage, setSelectedImage] = useState<string | null>(null);

  const refresh = useCallback(async (showLoader = true) => {
    if (showLoader) setLoading(true);
    setError("");

    try {
      const submissions = await fetchPending(challengeId);
      setItems(submissions);
    } catch (e) {
      setError(
        e instanceof Error ? e.message : t("ch.loadError"),
      );
    } finally {
      setLoading(false);
    }
  }, [challengeId, t]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  useEffect(() => {
    if (!selectedImage) return;

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setSelectedImage(null);
    }

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [selectedImage]);

  const filteredItems = useMemo(() => {
    const query = search.trim().toLocaleLowerCase(locale);

    return [...items]
      .filter((item) =>
        item.display_name.toLocaleLowerCase(locale).includes(query),
      )
      .sort(
        (a, b) =>
          new Date(a.created_at).getTime() -
          new Date(b.created_at).getTime(),
      );
  }, [items, search, locale]);

  const formatDate = (value: string) => {
    const date = new Date(value);

    if (Number.isNaN(date.getTime())) return "—";

    return new Intl.DateTimeFormat(locale, {
      dateStyle: "long",
      timeStyle: "short",
    }).format(date);
  };

  async function submitScore(id: string) {
    const raw = scores[id] ?? "";
    const value = Number(raw);

    if (
      raw.trim() === "" ||
      !Number.isInteger(value) ||
      value < 1 ||
      value > 100
    ) {
      setError(t("ch.invalidScore"));
      setMessage("");
      return;
    }

    setBusy(id);
    setError("");
    setMessage("");

    try {
      await challengeAction({
        action: "score",
        submissionId: id,
        score: value,
      });

      setScores((previous) => {
        const next = { ...previous };
        delete next[id];
        return next;
      });

      setMessage(t("ch.scoreSuccess"));
      await refresh(false);
    } catch (e) {
      setError(
        e instanceof Error ? e.message : t("ch.scoreError"),
      );
    } finally {
      setBusy(null);
    }
  }

  return (
    <main className="min-h-screen bg-[#070708] px-4 pb-24 pt-28 text-white sm:px-8">
      <div className="mx-auto max-w-[1440px]">

        {/* TOP NAVIGATION */}
        <div className="mb-9 flex flex-wrap items-center justify-between gap-4">
          <Link
            to="/admin/challenges"
            className="group inline-flex items-center gap-2 text-xs tracking-wide text-white/45 transition hover:text-white"
          >
            <ArrowLeft className="size-4 transition-transform group-hover:-translate-x-1" />
            {t("ch.back")}
          </Link>

          <div className="flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.035] px-4 py-2">
            <ShieldCheck className="size-3.5 text-white/55" />
            <span className="text-[9px] tracking-[.25em] text-white/60">
              AURA ADMIN
            </span>
          </div>
        </div>

        {/* PAGE HEADER */}
        <header className="mb-9">
          <p className="text-[10px] tracking-[.4em] text-white/35">
            AURA / CHALLENGES / MODERATION
          </p>

          <div className="mt-3 flex flex-col justify-between gap-5 lg:flex-row lg:items-end">
            <div>
              <h1 className="font-serif text-3xl tracking-wide sm:text-4xl">
                {t("ch.reviewTitle")}
              </h1>
              <p className="mt-3 max-w-xl text-sm leading-6 text-white/40">
                {t("ch.photoPrivacy")}
              </p>
            </div>

            <button
              type="button"
              onClick={() => void refresh()}
              disabled={loading}
              className="inline-flex w-fit items-center gap-2 rounded-full border border-white/15 bg-white/[0.035] px-5 py-3 text-[10px] tracking-[.15em] text-white/70 transition hover:border-white/30 hover:bg-white/[.07] disabled:opacity-40"
            >
              <RefreshCw
                className={`size-3.5 ${loading ? "animate-spin" : ""}`}
              />
              {t("ch.open")}
            </button>
          </div>
        </header>

        {/* FEEDBACK */}
        {message && (
          <div
            role="status"
            className="mb-6 flex items-center gap-3 rounded-2xl border border-emerald-400/15 bg-emerald-400/[.06] px-5 py-4 text-sm text-emerald-200"
          >
            <Check className="size-4 shrink-0" />
            {message}
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="mb-6 flex flex-col justify-between gap-3 rounded-2xl border border-rose-400/15 bg-rose-400/[.05] px-5 py-4 sm:flex-row sm:items-center"
          >
            <p className="text-sm text-rose-200">{error}</p>
            <button
              type="button"
              onClick={() => void refresh()}
              className="inline-flex shrink-0 items-center gap-2 text-xs text-white/70 hover:text-white"
            >
              <RefreshCw className="size-3.5" />
              {t("ch.open")}
            </button>
          </div>
        )}

        {/* SUMMARY */}
        <section className="mb-8 grid gap-3 sm:grid-cols-2">
          <div className="rounded-2xl border border-white/10 bg-[#0d0d0f] p-5">
            <div className="flex items-center justify-between">
              <span className="text-[10px] tracking-[.2em] text-white/40">
                {t("ch.noPending")}
              </span>
              <ImageIcon className="size-4 text-white/35" />
            </div>
            <p className="mt-3 font-serif text-3xl tabular-nums">
              {loading ? "—" : items.length}
            </p>
          </div>

          <div className="rounded-2xl border border-white/10 bg-[#0d0d0f] p-5">
            <div className="flex items-center justify-between">
              <span className="text-[10px] tracking-[.2em] text-white/40">
                {t("ch.member")}
              </span>
              <UserRound className="size-4 text-white/35" />
            </div>
            <p className="mt-3 font-serif text-3xl tabular-nums">
              {loading ? "—" : filteredItems.length}
            </p>
          </div>
        </section>

        {/* SEARCH */}
        <div className="mb-7 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative w-full sm:max-w-md">
            <Search className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-white/30" />
            <input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder={t("ch.member")}
              aria-label={t("ch.member")}
              className="w-full rounded-xl border border-white/10 bg-[#0d0d0f] py-3.5 pl-11 pr-4 text-sm text-white outline-none transition placeholder:text-white/25 focus:border-white/30"
            />
          </div>

          <p className="text-[10px] tracking-[.15em] text-white/30">
            {loading ? t("ch.loading") : `${filteredItems.length} / ${items.length}`}
          </p>
        </div>

        {/* LOADING */}
        {loading && (
          <div className="flex min-h-[300px] flex-col items-center justify-center rounded-3xl border border-white/10 bg-white/[.02]">
            <Loader2 className="size-7 animate-spin text-white/50" />
            <p className="mt-4 text-xs text-white/40">
              {t("ch.loading")}
            </p>
          </div>
        )}

        {/* EMPTY */}
        {!loading && !error && items.length === 0 && (
          <div className="flex min-h-[340px] flex-col items-center justify-center rounded-3xl border border-white/10 bg-white/[.02] px-6 text-center">
            <div className="grid size-16 place-items-center rounded-2xl border border-white/10 bg-white/[.035]">
              <Check className="size-7 text-white/40" />
            </div>
            <h2 className="mt-6 font-serif text-xl">
              {t("ch.noPending")}
            </h2>
            <p className="mt-2 max-w-sm text-xs leading-6 text-white/35">
              {t("ch.scoreSuccess")}
            </p>
          </div>
        )}

        {/* NO SEARCH RESULTS */}
        {!loading && items.length > 0 && filteredItems.length === 0 && (
          <div className="rounded-3xl border border-white/10 bg-white/[.02] px-6 py-16 text-center">
            <Search className="mx-auto size-6 text-white/30" />
            <p className="mt-4 text-sm text-white/50">
              {t("ch.noPending")}
            </p>
          </div>
        )}

        {/* SUBMISSIONS */}
        {!loading && filteredItems.length > 0 && (
          <section className="grid gap-6 xl:grid-cols-2">
            {filteredItems.map((item, index) => {
              const isBusy = busy === item.id;
              const rawScore = scores[item.id] ?? "";
              const numericScore = Number(rawScore);
              const validScore =
                rawScore.trim() !== "" &&
                Number.isInteger(numericScore) &&
                numericScore >= 1 &&
                numericScore <= 100;

              return (
                <article
                  key={item.id}
                  className="overflow-hidden rounded-3xl border border-white/10 bg-[#0c0c0e] transition-colors hover:border-white/20"
                >
                  {/* CARD HEADER */}
                  <div className="flex items-center justify-between gap-4 border-b border-white/[.07] px-5 py-4 sm:px-6">
                    <div className="flex min-w-0 items-center gap-3">
                      <div className="grid size-10 shrink-0 place-items-center rounded-full border border-white/10 bg-white/[.04]">
                        <UserRound className="size-4 text-white/55" />
                      </div>

                      <div className="min-w-0">
                        <h2 className="truncate text-sm font-medium text-white">
                          {item.display_name}
                        </h2>
                        <p className="mt-1 text-[9px] tracking-[.18em] text-white/35">
                          {t("ch.member")}
                        </p>
                      </div>
                    </div>

                    <span className="shrink-0 rounded-full border border-amber-300/15 bg-amber-300/[.05] px-3 py-1.5 text-[9px] tracking-[.15em] text-amber-100/70">
                      #{index + 1}
                    </span>
                  </div>

                  {/* SUBMISSION IMAGE */}
                  <div className="group relative bg-black">
                    {item.imageUrl ? (
                      <>
                        <img
                          src={item.imageUrl}
                          alt={`${item.display_name} submission`}
                          loading="lazy"
                          className="aspect-[16/10] w-full object-contain"
                        />

                        <button
                          type="button"
                          onClick={() => setSelectedImage(item.imageUrl)}
                          aria-label="View submission image"
                          className="absolute bottom-4 right-4 inline-flex items-center gap-2 rounded-full border border-white/15 bg-black/75 px-4 py-2.5 text-[10px] tracking-wider text-white opacity-100 backdrop-blur transition hover:bg-black sm:opacity-0 sm:group-hover:opacity-100"
                        >
                          <Maximize2 className="size-3.5" />
                          <span>{t("ch.open")}</span>
                        </button>
                      </>
                    ) : (
                      <div className="grid aspect-[16/10] place-items-center bg-[#080809]">
                        <div className="text-center">
                          <ImageIcon className="mx-auto size-8 text-white/20" />
                          <p className="mt-3 text-xs text-white/35">
                            Image unavailable
                          </p>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* SUBMISSION DETAILS */}
                  <div className="px-5 py-5 sm:px-6">
                    <div className="flex flex-wrap items-center gap-x-5 gap-y-2 border-b border-white/[.07] pb-5">
                      <div className="flex items-center gap-2 text-[10px] text-white/40">
                        <CalendarDays className="size-3.5" />
                        <span>{t("ch.submittedAt")}</span>
                      </div>

                      <span className="text-xs text-white/70">
                        {formatDate(item.created_at)}
                      </span>
                    </div>

                    {/* SCORING */}
                    <div className="pt-5">
                      <div className="mb-3 flex items-center justify-between gap-3">
                        <label
                          htmlFor={`score-${item.id}`}
                          className="text-[10px] tracking-[.2em] text-white/55"
                        >
                          {t("ch.score")}
                        </label>

                        <span className="text-[10px] tabular-nums text-white/35">
                          {rawScore ? `${rawScore} / 100` : "1 — 100"}
                        </span>
                      </div>

                      <div className="flex flex-col gap-3 sm:flex-row">
                        <div className="relative min-w-0 flex-1">
                          <Star className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-white/30" />

                          <input
                            id={`score-${item.id}`}
                            type="number"
                            inputMode="numeric"
                            min={1}
                            max={100}
                            step={1}
                            value={rawScore}
                            disabled={isBusy}
                            onChange={(event) =>
                              setScores((previous) => ({
                                ...previous,
                                [item.id]: event.target.value,
                              }))
                            }
                            onKeyDown={(event) => {
                              if (event.key === "Enter") {
                                event.preventDefault();
                                void submitScore(item.id);
                              }
                            }}
                            placeholder={t("ch.scorePlaceholder")}
                            className="w-full rounded-xl border border-white/10 bg-black/40 py-3.5 pl-11 pr-4 text-sm text-white outline-none transition placeholder:text-white/25 focus:border-white/35 disabled:opacity-50"
                          />
                        </div>

                        <button
                          type="button"
                          disabled={isBusy || !item.imageUrl || !validScore}
                          onClick={() => void submitScore(item.id)}
                          className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-gradient-to-b from-white to-[#b9b9bd] px-6 py-3.5 text-[10px] font-bold tracking-[.16em] text-black transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-30"
                        >
                          {isBusy ? (
                            <Loader2 className="size-4 animate-spin" />
                          ) : (
                            <Check className="size-4" />
                          )}
                          {isBusy ? t("ch.scoring") : t("ch.saveScore")}
                          {!isBusy && (
                            <ChevronRight className="size-3.5" />
                          )}
                        </button>
                      </div>

                      <p className="mt-3 text-[10px] leading-5 text-white/30">
                        {t("ch.photoPrivacy")}
                      </p>
                    </div>
                  </div>
                </article>
              );
            })}
          </section>
        )}
      </div>

      {/* FULLSCREEN IMAGE VIEWER */}
      {selectedImage && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Submission image preview"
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
            aria-label="Close image preview"
            className="absolute right-5 top-5 z-10 grid size-11 place-items-center rounded-full border border-white/15 bg-white/[.06] text-white transition hover:bg-white/15"
          >
            <X className="size-5" />
          </button>

          <img
            src={selectedImage}
            alt="Full-size challenge submission"
            className="max-h-[90vh] max-w-full object-contain"
          />
        </div>
      )}
    </main>
  );
}
