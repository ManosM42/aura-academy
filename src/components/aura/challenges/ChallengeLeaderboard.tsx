import { Trophy } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { withPlaces, type ChallengeEntry } from "@/lib/challenges-api";

/**
 * Leaderboard: the top three on a chrome podium, everyone else in a ranked list.
 * Entries must already be sorted by score, best first (the Edge Function does that).
 * Equal scores share a place.
 */
export default function ChallengeLeaderboard({
  entries,
  meSubmissionId,
}: {
  entries: ChallengeEntry[];
  /** The signed-in member's own submission id, to highlight their row. */
  meSubmissionId?: string | undefined;
}) {
  const { t } = useI18n();
  const ranked = withPlaces(entries);
  // The first three entries stand on the podium (ties keep their shared place number); everyone else is listed below.
  const podium = ranked.slice(0, 3);
  const rest = ranked.slice(3);
  // Visual order of the podium: 2nd, 1st, 3rd.
  const order = [podium[1], podium[0], podium[2]];
  const stepClass = ["ch-step-2", "ch-step-1", "ch-step-3"];

  return (
    <section className="ch-card p-6 sm:p-8" aria-labelledby="ch-board-title">
      <div className="flex items-center justify-between gap-3">
        <h2 id="ch-board-title" className="ch-label flex items-center gap-2.5">
          <Trophy className="size-4 text-white/70" aria-hidden /> {t("ch.leaderboard")}
        </h2>
        <span className="ch-chip ch-num">
          {ranked.length} {t("ch2.ranked")}
        </span>
      </div>

      {ranked.length === 0 ? (
        <div className="mt-8 rounded-2xl border border-dashed border-white/12 px-6 py-14 text-center">
          <Trophy className="mx-auto size-8 text-white/25" aria-hidden />
          <p className="ch-body mt-4 text-sm">{t("ch.noEntries")}</p>
        </div>
      ) : (
        <>
          <div className="ch-podium mt-8">
            {order.map((entry, i) =>
              entry ? (
                <div key={entry.id} className={`ch-step ${stepClass[i]}`}>
                  <div className="ch-medal">{entry.place}</div>
                  <p className="truncate px-1 text-[13px] font-semibold text-white" title={entry.display_name}>
                    {entry.display_name}
                    {entry.id === meSubmissionId && <span className="ml-1 text-[10px] text-white/50">· {t("ch2.you")}</span>}
                  </p>
                  <p className="ch-serif ch-chrome ch-num mt-2 text-3xl font-light leading-none sm:text-4xl">{entry.score}</p>
                  <p className="mt-1 text-[10px] tracking-[.2em] text-white/35">/ 100</p>
                </div>
              ) : (
                <div key={`gap-${i}`} aria-hidden />
              ),
            )}
          </div>

          {rest.length > 0 && (
            <ol className="mt-7 space-y-1.5">
              {rest.map((entry) => (
                <li key={entry.id} className={`ch-row ${entry.id === meSubmissionId ? "ch-row-me" : ""}`}>
                  <span className="ch-num w-8 text-center text-sm font-semibold text-white/45">{entry.place}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium text-white/90">
                      {entry.display_name}
                      {entry.id === meSubmissionId && <span className="ml-2 text-[10px] tracking-[.16em] text-white/50">{t("ch2.you")}</span>}
                    </span>
                    <span className="ch-bar mt-2 block">
                      <i style={{ width: `${Math.min(100, Math.max(2, entry.score))}%` }} />
                    </span>
                  </span>
                  <span className="ch-num text-base font-semibold text-white">{entry.score}</span>
                </li>
              ))}
            </ol>
          )}
        </>
      )}
    </section>
  );
}
