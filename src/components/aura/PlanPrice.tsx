import { useEffect, useState } from "react";
import { useI18n } from "@/lib/i18n";
import { hasActiveDiscount, type AuraPlan } from "@/lib/plans";
import { reloadPlans } from "@/lib/usePlans";

/**
 * Small building blocks for showing an admin discount next to a plan price.
 * Each page keeps its own price styling; these only add the struck-through old price
 * and the "how long is it valid" line.
 */

/** Re-renders when the discount's end passes, and refreshes the plans from the database once. */
function useDiscountClock(plan: AuraPlan) {
  const endsMs = plan.discountEndsAt ? Date.parse(plan.discountEndsAt) : null;
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (endsMs === null) return;
    const left = endsMs - Date.now();
    if (left <= 0) return;
    // Tick every second in the last hour, every 30 s otherwise.
    const id = window.setInterval(() => setNow(Date.now()), left < 3_600_000 ? 1000 : 30_000);
    return () => window.clearInterval(id);
  }, [endsMs]);

  const expired = endsMs !== null && now >= endsMs;
  useEffect(() => {
    if (expired) void reloadPlans(); // the database reverts the price; every card updates from the shared store
  }, [expired]);

  return { now, endsMs, active: hasActiveDiscount(plan, now) };
}

/** The regular price, crossed out with red lines. Renders nothing when there is no active discount. */
export function OldPrice({ plan, className = "" }: { plan: AuraPlan; className?: string }) {
  const { t } = useI18n();
  const { active } = useDiscountClock(plan);
  if (!active || !plan.originalPriceLabel) return null;
  return (
    <s
      className={`font-semibold text-white/50 line-through decoration-red-500 decoration-2 ${className}`}
      aria-label={t("disc.oldPrice", { price: plan.originalPriceLabel })}
    >
      {plan.originalPriceLabel}
    </s>
  );
}

/** "-20%" chip. */
export function DiscountBadge({ plan, className = "" }: { plan: AuraPlan; className?: string }) {
  const { active } = useDiscountClock(plan);
  const { t } = useI18n();
  if (!active || !plan.discountPercent) return null;
  return (
    <span
      className={`rounded-full border border-red-400/40 bg-red-500/15 px-2 py-0.5 text-[11px] font-semibold tracking-wide text-red-200 ${className}`}
    >
      {t("disc.badge", { pct: plan.discountPercent })}
    </span>
  );
}

function formatRemaining(ms: number, unit: (k: "d" | "h" | "m" | "s") => string): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const d = Math.floor(total / 86400);
  const h = Math.floor((total % 86400) / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  if (d > 0) return `${d}${unit("d")} ${h}${unit("h")}`;
  if (h > 0) return `${h}${unit("h")} ${m}${unit("m")}`;
  return `${m}${unit("m")} ${String(s).padStart(2, "0")}${unit("s")}`;
}

/** How long the offer still runs, or that it runs until the admin changes it. */
export function DiscountTimer({ plan, className = "" }: { plan: AuraPlan; className?: string }) {
  const { t, locale } = useI18n();
  const { now, endsMs, active } = useDiscountClock(plan);
  if (!active) return null;
  if (endsMs === null) return <p className={className}>{t("disc.untilChanged")}</p>;
  const date = new Date(endsMs).toLocaleString(locale, {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
  const unit = (k: "d" | "h" | "m" | "s") => t(`disc.${k}`);
  return (
    <p className={className}>
      <span className="font-semibold">{t("disc.endsIn", { time: formatRemaining(endsMs - now, unit) })}</span>
      <span className="opacity-70"> · {t("disc.untilDate", { date })}</span>
    </p>
  );
}
