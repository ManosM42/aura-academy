// src/components/aura/SubscriptionCard.tsx
import { Link } from "@tanstack/react-router";
import { getPlan } from "@/lib/plans";
import { isActiveStatus, isCancellableStatus, useSubscription } from "@/lib/useSubscription";
import { useI18n, type TranslationKey } from "@/lib/i18n";

/** Stripe status -> ελληνική ετικέτα. */
const STATUS_LABELS: Record<string, TranslationKey> = {
  active: "ss.active",
  trialing: "ss.trialing",
  past_due: "ss.past_due",
  unpaid: "ss.unpaid",
  canceled: "ss.canceled",
  incomplete: "ss.incomplete",
  incomplete_expired: "ss.incomplete_expired",
  paused: "ss.paused",
};

function formatDate(iso: string | null, locale: string): string | null {
  if (!iso) return null;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  // Renders μόνο μετά το client-side fetch, άρα δεν υπάρχει SSR mismatch.
  return new Intl.DateTimeFormat(locale, {
    day: "2-digit",
    month: "long",
    year: "numeric",
  }).format(date);
}

interface SubscriptionCardProps {
  userId: string | undefined;
}

export default function SubscriptionCard({ userId }: SubscriptionCardProps) {
  const { t, locale } = useI18n();
  const { subscription, loading, error } = useSubscription(userId, {
    includeInactive: true,
  });

  const shell = "mt-8 rounded-2xl border border-white/10 bg-black/40 p-5 sm:p-6";
  const cta =
    "mt-4 inline-flex rounded-lg border border-white/15 px-4 py-2 text-sm text-white/80 transition hover:bg-white/10 focus:outline-none focus-visible:ring-2 focus-visible:ring-white/40";

  if (loading) {
    return (
      <section className={shell} aria-busy="true" aria-label={t("sc.1")}>
        <div className="animate-pulse space-y-3">
          <div className="h-3 w-24 rounded bg-white/10" />
          <div className="h-6 w-48 rounded bg-white/10" />
          <div className="h-3 w-32 rounded bg-white/5" />
        </div>
      </section>
    );
  }

  if (error) {
    return (
      <section className={shell} aria-label={t("sc.2")}>
        <p className="text-[11px] uppercase tracking-[0.4em] text-white/40">{t("sc.3")}</p>
        <p className="mt-3 text-sm text-white/70" role="alert">
          {t("fx.subErr", { error: error ?? "" })}
        </p>
      </section>
    );
  }

  if (!subscription) {
    return (
      <section className={shell} aria-label={t("sc.4")}>
        <p className="text-[11px] uppercase tracking-[0.4em] text-white/40">{t("sc.5")}</p>
        <h2 className="mt-3 text-lg font-medium text-white/90">{t("sc.6")}</h2>
        <p className="mt-2 text-sm text-white/60">
          {t("sc.7")}
        </p>
        <Link to="/pricing" className={cta}>
          {t("sc.8")}
        </Link>
      </section>
    );
  }

  const plan = getPlan(subscription.plan_id);
  const active = isActiveStatus(subscription.status);
  const statusLabel = STATUS_LABELS[subscription.status] ? t(STATUS_LABELS[subscription.status]!) : subscription.status.toUpperCase();
  const periodEnd = formatDate(subscription.current_period_end, locale);

  return (
    <section className={shell} aria-label={t("sc.9")}>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="text-[11px] uppercase tracking-[0.4em] text-white/40">{t("sc.10")}</p>
          <h2 className="mt-2 truncate text-xl font-semibold tracking-tight text-white">
            {plan?.name ?? subscription.plan_id}
          </h2>
          {plan && (
            <p className="mt-1 text-sm text-white/60">
              {t("fx.planLine", { price: plan.priceLabel, n: plan.haircuts })}
            </p>
          )}
        </div>

        <span
          className={
            active
              ? "shrink-0 rounded-full border border-white/25 bg-white/10 px-3 py-1 text-[11px] uppercase tracking-[0.2em] text-white"
              : "shrink-0 rounded-full border border-white/15 px-3 py-1 text-[11px] uppercase tracking-[0.2em] text-white/50"
          }
        >
          {statusLabel}
        </span>
      </div>

      <dl className="mt-5 grid gap-4 sm:grid-cols-2">
        {periodEnd && (
          <div>
            <dt className="text-xs uppercase tracking-[0.2em] text-white/40">
              {subscription.cancel_at_period_end ? t("ss.expires") : t("ss.renews")}
            </dt>
            <dd className="mt-1 text-sm text-white/80">{periodEnd}</dd>
          </div>
        )}
        <div>
          <dt className="text-xs uppercase tracking-[0.2em] text-white/40">{t("sc.11")}</dt>
          <dd className="mt-1 text-sm text-white/80">
            {formatDate(subscription.created_at, locale) ?? "—"}
          </dd>
        </div>
      </dl>

      {subscription.cancel_at_period_end && (
        <p className="mt-4 rounded-xl border border-white/10 bg-white/5 p-3 text-sm text-white/70">
          {t("sc.12")}
        </p>
      )}

      {plan && plan.features.length > 0 && (
        <ul className="mt-5 flex flex-wrap gap-2">
          {plan.features.map((feature) => (
            <li
              key={feature}
              className="rounded-full border border-white/10 px-3 py-1 text-[11px] uppercase tracking-[0.15em] text-white/55"
            >
              {feature}
            </li>
          ))}
        </ul>
      )}

      {!active && (
        <Link to="/pricing" className={cta}>
          {t("sc.13")}
        </Link>
      )}

      {isCancellableStatus(subscription.status) && !subscription.cancel_at_period_end && (
        <Link
          to="/stop-plan"
          className="mt-4 inline-flex rounded-lg border border-red-500/25 px-4 py-2 text-sm text-red-300/80 transition hover:border-red-500/50 hover:bg-red-500/10 hover:text-red-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-red-400/40"
        >
          {t("sc.14")}
        </Link>
      )}
    </section>
  );
}