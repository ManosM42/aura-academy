import type { ReactNode } from "react";
import { useI18n } from "@/lib/i18n";

export function LoadingSkeleton({ rows = 3 }: { rows?: number }) {
  const { t } = useI18n();
  return (
    <div className="space-y-4" aria-busy="true" aria-label={t("state.loading")}>
      {Array.from({ length: rows }).map((_, i) => (
        <div
          key={i}
          className="h-24 w-full animate-pulse rounded-xl bg-white/5"
        />
      ))}
    </div>
  );
}

export function ErrorState({
  message,
  onRetry,
}: {
  message: string;
  onRetry?: () => void;
}) {
  const { t } = useI18n();
  return (
    <div
      role="alert"
      className="rounded-xl border border-red-500/30 bg-red-500/5 p-6 text-center"
    >
      <p className="text-sm text-red-300">{t("state.error")}</p>
      <p className="mt-1 text-xs text-white/60">{message}</p>
      {onRetry && (
        <button
          onClick={onRetry}
          className="mt-4 rounded-lg border border-white/15 px-4 py-2 text-sm text-white/80 transition hover:bg-white/10 focus:outline-none focus-visible:ring-2 focus-visible:ring-white/40"
        >
          {t("state.retry")}
        </button>
      )}
    </div>
  );
}

export function EmptyState({
  title,
  hint,
  action,
}: {
  title: string;
  hint?: string;
  action?: ReactNode;
}) {
  return (
    <div className="rounded-xl border border-white/10 bg-white/[0.02] p-10 text-center">
      <p className="text-sm text-white/80">{title}</p>
      {hint && <p className="mt-1 text-xs text-white/50">{hint}</p>}
      {action && <div className="mt-4 flex justify-center">{action}</div>}
    </div>
  );
}

export function LockedState({ reason }: { reason: string }) {
  const { t } = useI18n();
  return (
    <div className="rounded-xl border border-white/10 bg-white/[0.02] p-10 text-center">
      <p className="text-sm text-white/70">{t("state.locked")}</p>
      <p className="mt-1 text-xs text-white/50">{reason}</p>
    </div>
  );
}