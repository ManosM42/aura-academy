import { Flame, Trophy } from "lucide-react";
import type { ChallengeEntry } from "@/lib/challenges-api";
import { useI18n } from "@/lib/i18n";

function Rank({ place }: { place: number }) {
  if (place > 3) return <span className="grid size-9 place-items-center font-mono text-sm text-white/45">{place}</span>;
  const styles = [
    "rank-fire rank-gold",
    "rank-fire rank-silver",
    "rank-fire rank-copper",
  ];
  return (
    <span className={`relative grid size-10 place-items-center ${styles[place - 1]}`} aria-label={`Rank ${place}`}>
      <Flame className="absolute -top-1 size-9 opacity-70" strokeWidth={1.2} />
      <span className="relative z-10 font-serif text-2xl font-black">{place}</span>
    </span>
  );
}

export default function ChallengeLeaderboard({ entries }: { entries: ChallengeEntry[] }) {
  const { t } = useI18n();
  let previousScore: number | null = null;
  let previousPlace = 0;
  const ranked = entries.map((entry, index) => {
    const place = index > 0 && entry.score === previousScore ? previousPlace : index + 1;
    previousScore = entry.score;
    previousPlace = place;
    return { ...entry, place };
  });
  return (
    <section className="overflow-hidden rounded-3xl border border-white/10 bg-[#0b0b0d]">
      <header className="flex items-center justify-between border-b border-white/10 px-5 py-4">
        <h2 className="text-[11px] font-semibold tracking-[.32em] text-white/70">{t("ch.leaderboard")}</h2>
        <Trophy className="size-4 text-white/45" />
      </header>
      {ranked.length === 0 ? (
        <p className="px-5 py-10 text-center text-sm text-white/40">{t("ch.noEntries")}</p>
      ) : (
        <ol className="divide-y divide-white/[.06]">
          {ranked.map((entry) => (
            <li key={entry.id} className="flex items-center gap-3 px-4 py-3.5 sm:px-5">
              <Rank place={entry.place} />
              <span className="min-w-0 flex-1 truncate text-sm font-medium text-white/85">{entry.display_name}</span>
              <span className="shrink-0 text-right">
                <strong className="font-mono text-sm text-white">{entry.score}</strong>
                <small className="ml-1 text-[10px] text-white/40">{t("ch.points")}</small>
              </span>
            </li>
          ))}
        </ol>
      )}
      <style>{`
        .rank-fire { filter: drop-shadow(0 0 7px currentColor); }
        .rank-gold { color:#f6c65b; text-shadow:0 0 4px #fff1b5,0 0 12px #ff8a00,0 0 22px #ff4d00; }
        .rank-silver { color:#e7edf5; text-shadow:0 0 4px #fff,0 0 12px #9ca3af,0 0 22px #64748b; }
        .rank-copper { color:#d98a55; text-shadow:0 0 4px #ffe0c2,0 0 12px #c46b35,0 0 22px #8a3d20; }
        @media (prefers-reduced-motion:no-preference) {
          .rank-gold { animation:goldPulse 2.8s ease-in-out infinite alternate; }
          .rank-silver { animation:silverPulse 3.2s ease-in-out infinite alternate; }
          .rank-copper { animation:copperPulse 3.5s ease-in-out infinite alternate; }
        }
        @keyframes goldPulse { from{filter:drop-shadow(0 0 4px #ff9a24)} to{filter:drop-shadow(0 0 12px #ff4d00)} }
        @keyframes silverPulse { from{filter:drop-shadow(0 0 4px #cbd5e1)} to{filter:drop-shadow(0 0 12px #fff)} }
        @keyframes copperPulse { from{filter:drop-shadow(0 0 4px #b45309)} to{filter:drop-shadow(0 0 12px #fb923c)} }
      `}</style>
    </section>
  );
}
