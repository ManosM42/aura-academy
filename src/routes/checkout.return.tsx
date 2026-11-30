// src/routes/checkout.return.tsx
import { useCallback, useEffect, useRef, useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import ChromeButton from "@/components/aura/ChromeButton";
import { useAuth } from "@/lib/useAuth";
import { useSubscription } from "@/lib/useSubscription";
import { clearCheckoutIntent } from "@/lib/checkout-intent";
import { verifyCheckoutSession } from "@/lib/verify-checkout";
import { getPlan } from "@/lib/plans";
import {
  failureMessage,
  readVivaReturnParams,
  verifyVivaPayment,
  type VivaReturnParams,
  type VivaVerifyResult,
} from "@/lib/viva-return";
import { useI18n } from "@/lib/i18n";

const MAX_ATTEMPTS = 12; // ~18 δευτ. με 1.5s βήμα στον άμεσο έλεγχο
const VERIFY_DELAY_MS = 1500;
const POLL_DELAY_MS = 2000; // fallback χωρίς session_id

interface CheckoutReturnSearch {
  session_id?: string;
}

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => {
    window.setTimeout(resolve, ms);
  });
}

export const Route = createFileRoute("/checkout/return")({
  validateSearch: (search: Record<string, unknown>): CheckoutReturnSearch => ({
    session_id:
      typeof search["session_id"] === "string" && search["session_id"].length > 0
        ? search["session_id"]
        : undefined,
  }),
  head: () => ({ meta: [{ title: "ΛURΛ — Payment confirmation" }] }),
  component: CheckoutReturnPage,
});

/**
 * One return address for every payment. Viva sends customers back with its own
 * parameters (t / s / eventId): those are confirmed with Viva by the server.
 * Anything else is the original Stripe flow.
 */
function CheckoutReturnPage() {
  const { t } = useI18n();
  // The URL is only readable in the browser. Render the same neutral page on the server and on
  // the first browser render (no hydration mismatch), then pick the right view.
  const [mode, setMode] = useState<{ viva: VivaReturnParams | null } | null>(null);
  useEffect(() => {
    setMode({ viva: readVivaReturnParams(window.location.search) });
  }, []);

  if (mode === null) {
    return (
      <main className="mx-auto max-w-lg px-5 pb-24 pt-32 text-center sm:pt-40" aria-busy="true">
        <p className="text-[11px] uppercase tracking-[0.5em] text-neutral-600">{t("cr.1")}</p>
      </main>
    );
  }
  return mode.viva ? <VivaReturnView params={mode.viva} /> : <StripeReturnView />;
}

function StripeReturnView() {
  const { t } = useI18n();
  const navigate = useNavigate();
  const { session_id: sessionId } = Route.useSearch();
  const { session, loading: authLoading } = useAuth();
  const { subscription, hasAccess, loading, refresh } = useSubscription(session?.user.id);

  const [attempts, setAttempts] = useState(0);
  const [verified, setVerified] = useState(false);
  const [verifiedPlan, setVerifiedPlan] = useState<string | null>(null);
  const [verifyError, setVerifyError] = useState<string | null>(null);
  const [exhausted, setExhausted] = useState(false);
  const [retryToken, setRetryToken] = useState(0);

  // Το refresh μπορεί να μην είναι memoized στο useSubscription. Το κρατάμε
  // σε ref ώστε μια νέα ταυτότητα συνάρτησης να μην ξεκινά ξανά τον βρόχο.
  const refreshRef = useRef(refresh);
  useEffect(() => {
    refreshRef.current = refresh;
  }, [refresh]);

  // Εγγύηση ότι ο άμεσος έλεγχος τρέχει μία φορά ανά session_id + retry.
  const startedRef = useRef<string | null>(null);

  useEffect(() => {
    clearCheckoutIntent();
  }, []);

  // ── 1. Άμεση επιβεβαίωση από το Stripe (η κύρια διαδρομή) ────────────
  useEffect(() => {
    if (authLoading || !session?.user.id || !sessionId || verified) return;

    const runKey = `${sessionId}:${retryToken}`;
    if (startedRef.current === runKey) return;
    startedRef.current = runKey;

    let cancelled = false;

    const run = async (): Promise<void> => {
      for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt += 1) {
        if (cancelled) return;
        setAttempts(attempt);

        try {
          const result = await verifyCheckoutSession(sessionId);
          if (cancelled) return;

          if (result.hasAccess) {
            setVerifiedPlan(result.subscription?.planId ?? null);
            setVerifyError(null);
            setVerified(true);
            // Συγχρονίζουμε και το hook, ώστε dashboard/profile
            // να δουν αμέσως την ενεργή συνδρομή.
            void refreshRef.current();
            return;
          }

          // state === "pending": η πληρωμή δεν έχει κλείσει ακόμη
          // στο Stripe. Δεν είναι σφάλμα, ξαναδοκιμάζουμε.
          setVerifyError(null);
        } catch (err) {
          if (cancelled) return;
          setVerifyError(
            err instanceof Error && err.message
              ? err.message
              : t("crl.5"),
          );
        }

        if (attempt < MAX_ATTEMPTS) await wait(VERIFY_DELAY_MS);
      }

      if (!cancelled) setExhausted(true);
    };

    void run();

    return () => {
      cancelled = true;
    };
  }, [authLoading, session?.user.id, sessionId, verified, retryToken]);

  // ── 2. Fallback polling όταν λείπει το session_id από το URL ──────────
  useEffect(() => {
    if (sessionId) return;
    if (authLoading || loading || hasAccess || attempts >= MAX_ATTEMPTS) return;

    const timer = window.setTimeout(() => {
      setAttempts((n) => n + 1);
      void refreshRef.current();
    }, POLL_DELAY_MS);

    return () => window.clearTimeout(timer);
  }, [sessionId, authLoading, loading, hasAccess, attempts]);

  const activated = hasAccess || verified;

  // ── 3. Επιτυχία → dashboard ───────────────────────────────────────────
  useEffect(() => {
    if (!activated) return;
    const timer = window.setTimeout(
      () => navigate({ to: "/dashboard", replace: true }),
      1600,
    );
    return () => window.clearTimeout(timer);
  }, [activated, navigate]);

  const handleRetry = useCallback(() => {
    setAttempts(0);
    setExhausted(false);
    setVerifyError(null);
    setRetryToken((t) => t + 1); // ξεκινά νέο κύκλο επιβεβαίωσης
    void refreshRef.current();
  }, []);

  const planLabel = getPlan(subscription?.plan_id ?? verifiedPlan)?.name ?? null;
  const noSession = !authLoading && !session?.user.id;
  const timedOut =
    !activated &&
    (noSession || exhausted || (!sessionId && attempts >= MAX_ATTEMPTS));

  return (
    <main className="mx-auto max-w-lg px-5 pb-24 pt-32 text-center sm:pt-40">
      {activated ? (
        <>
          <p className="text-[11px] uppercase tracking-[0.5em] text-neutral-500">{t("cr.2")}</p>
          <h1 className="mt-5 text-3xl font-semibold tracking-tight text-neutral-100">
            {t("cr.3")}
          </h1>
          <p className="mt-4 text-sm leading-relaxed text-neutral-400">
            {t("rx.subActive", { plan: planLabel ? ` (${planLabel})` : "" })}
          </p>
        </>
      ) : timedOut ? (
        <>
          <p className="text-[11px] uppercase tracking-[0.5em] text-neutral-600">{t("cr.5")}</p>
          <h1 className="mt-5 text-3xl font-semibold tracking-tight text-neutral-100">
            {noSession ? t("crl.1") : t("crl.2")}
          </h1>
          <p className="mt-4 text-sm leading-relaxed text-neutral-400">
            {noSession
              ? t("crl.3")
              : t("crl.4")}
          </p>
          {verifyError ? (
            <p className="mt-4 text-sm leading-relaxed text-red-400" role="alert">
              {verifyError}
            </p>
          ) : null}
          <div className="mt-8 flex flex-col items-center gap-3 sm:flex-row sm:justify-center">
            {noSession ? (
              <Link to="/login">
                <ChromeButton type="button">{t("cr.6")}</ChromeButton>
              </Link>
            ) : (
              <ChromeButton type="button" onClick={handleRetry}>
                {t("cr.7")}
              </ChromeButton>
            )}
            <Link to="/contact">
              <ChromeButton type="button" variant="secondary">
                {t("cr.8")}
              </ChromeButton>
            </Link>
          </div>
        </>
      ) : (
        <>
          <p className="text-[11px] uppercase tracking-[0.5em] text-neutral-600">{t("cr.9")}</p>
          <h1 className="mt-5 text-3xl font-semibold tracking-tight text-neutral-100">
            {t("cr.10")}
          </h1>
          <div
            className="mx-auto mt-10 h-px w-56 overflow-hidden bg-white/10"
            role="progressbar"
            aria-label={t("cr.11")}
            aria-valuemin={0}
            aria-valuemax={MAX_ATTEMPTS}
            aria-valuenow={attempts}
          >
            <span
              className="block h-full bg-white/70 transition-all duration-500"
              style={{ width: `${Math.min(100, (attempts / MAX_ATTEMPTS) * 100)}%` }}
            />
          </div>
        </>
      )}
    </main>
  );
}

/* ------------------------------------------------------------------ */
/* Return from Viva                                                    */
/* ------------------------------------------------------------------ */

const VIVA_MAX_ATTEMPTS = 30; // ~60 s while the payment is still being confirmed
const VIVA_POLL_MS = 2000;

type VivaView =
  | { phase: "verifying" }
  | { phase: "done"; result: VivaVerifyResult }
  | { phase: "unknown" }
  | { phase: "timeout"; error: string | null };

function kindLabel(kind: string): "subscription" | "upgrade" | "seminar" | "book" | "other" {
  if (kind === "subscription_initial" || kind === "subscription_renewal") return "subscription";
  if (kind === "subscription_upgrade") return "upgrade";
  if (kind === "seminar") return "seminar";
  if (kind === "book") return "book";
  return "other";
}

function VivaReturnView({ params }: { params: VivaReturnParams }) {
  const { t } = useI18n();
  const navigate = useNavigate();
  const { session } = useAuth();
  const { refresh } = useSubscription(session?.user.id);
  const refreshRef = useRef(refresh);
  useEffect(() => {
    refreshRef.current = refresh;
  }, [refresh]);

  const [view, setView] = useState<VivaView>({ phase: "verifying" });
  const [attempt, setAttempt] = useState(0);
  const [retryToken, setRetryToken] = useState(0);

  useEffect(() => {
    clearCheckoutIntent();
  }, []);

  // Ask the server (which asks Viva) until the payment is paid, failed or unknown.
  useEffect(() => {
    let cancelled = false;
    setView({ phase: "verifying" });
    setAttempt(0);

    const run = async (): Promise<void> => {
      let lastError: string | null = null;
      for (let i = 1; i <= VIVA_MAX_ATTEMPTS; i += 1) {
        if (cancelled) return;
        setAttempt(i);
        try {
          const result = await verifyVivaPayment(params);
          if (cancelled) return;
          lastError = null;
          if (result.status === "paid" || result.status === "failed") {
            if (result.status === "paid") void refreshRef.current();
            setView({ phase: "done", result });
            return;
          }
          if (result.status === "unknown") {
            setView({ phase: "unknown" });
            return;
          }
          // "pending": the payment is not final yet. Not an error: ask again.
        } catch (err) {
          if (cancelled) return;
          lastError = err instanceof Error && err.message ? err.message : t("crl.5");
        }
        await wait(VIVA_POLL_MS);
      }
      if (!cancelled) setView({ phase: "timeout", error: lastError });
    };

    void run();
    return () => {
      cancelled = true;
    };
  }, [params, retryToken]);

  const done = view.phase === "done" ? view.result : null;
  const paid = done?.status === "paid";
  const kind = done ? kindLabel(done.kind) : "other";

  // A paid subscription or upgrade: on to the dashboard.
  useEffect(() => {
    if (!paid || (kind !== "subscription" && kind !== "upgrade") || !session?.user.id) return;
    const timer = window.setTimeout(() => navigate({ to: "/dashboard", replace: true }), 2200);
    return () => window.clearTimeout(timer);
  }, [paid, kind, session?.user.id, navigate]);

  const planName = done && (kind === "subscription" || kind === "upgrade") ? getPlan(done.label)?.name ?? null : null;

  return (
    <main className="mx-auto max-w-lg px-5 pb-24 pt-32 text-center sm:pt-40">
      {paid && done ? (
        <>
          <p className="text-[11px] uppercase tracking-[0.5em] text-neutral-500">
            {kind === "subscription" ? t("crl.6") : kind === "upgrade" ? t("crl.7") : t("crl.8")}
          </p>
          <h1 className="mt-5 text-3xl font-semibold tracking-tight text-neutral-100">
            {kind === "subscription"
              ? t("crl.9")
              : kind === "upgrade"
                ? t("crl.10")
                : kind === "seminar"
                  ? t("crl.11")
                  : kind === "book"
                    ? t("crl.12")
                    : t("crl.13")}
          </h1>
          <p className="mt-4 text-sm leading-relaxed text-neutral-400">
            {kind === "subscription" || kind === "upgrade"
              ? `${t("co.subActive")}${planName ? ` (${planName})` : ""}. ${session?.user.id ? t("co.toDash") : t("co.signInAcademy")}`
              : kind === "seminar"
                ? t("co.semPaid", { label: done.label ?? t("co.theSeminar") })
                : kind === "book"
                  ? t("crl.14")
                  : t("crl.15")}
          </p>
          <div className="mt-8 flex flex-col items-center gap-3 sm:flex-row sm:justify-center">
            {kind === "subscription" || kind === "upgrade" ? (
              <Link to={session?.user.id ? "/dashboard" : "/login"}>
                <ChromeButton type="button">{session?.user.id ? t("crl.16") : t("crl.17")}</ChromeButton>
              </Link>
            ) : (
              <Link to={kind === "book" ? "/book" : "/online-seminars"}>
                <ChromeButton type="button">{t("cr.12")}</ChromeButton>
              </Link>
            )}
          </div>
        </>
      ) : done ? (
        <>
          <p className="text-[11px] uppercase tracking-[0.5em] text-neutral-600">{t("cr.14")}</p>
          <h1 className="mt-5 text-3xl font-semibold tracking-tight text-neutral-100">{t("cr.15")}</h1>
          <p className="mt-4 text-sm leading-relaxed text-neutral-400" role="alert">
            {failureMessage(done.eventId)}
          </p>
          <div className="mt-8 flex flex-col items-center gap-3 sm:flex-row sm:justify-center">
            <Link to={kind === "book" ? "/book" : kind === "seminar" ? "/online-seminars" : "/pricing"}>
              <ChromeButton type="button">{t("cr.16")}</ChromeButton>
            </Link>
            <Link to="/contact">
              <ChromeButton type="button" variant="secondary">
                {t("cr.17")}
              </ChromeButton>
            </Link>
          </div>
        </>
      ) : view.phase === "unknown" ? (
        <>
          <p className="text-[11px] uppercase tracking-[0.5em] text-neutral-600">{t("cr.18")}</p>
          <h1 className="mt-5 text-3xl font-semibold tracking-tight text-neutral-100">{t("cr.19")}</h1>
          <p className="mt-4 text-sm leading-relaxed text-neutral-400">
            {t("cr.20")}
          </p>
          <div className="mt-8 flex flex-col items-center gap-3 sm:flex-row sm:justify-center">
            <Link to="/contact">
              <ChromeButton type="button">{t("cr.21")}</ChromeButton>
            </Link>
          </div>
        </>
      ) : view.phase === "timeout" ? (
        <>
          <p className="text-[11px] uppercase tracking-[0.5em] text-neutral-600">{t("cr.22")}</p>
          <h1 className="mt-5 text-3xl font-semibold tracking-tight text-neutral-100">{t("cr.23")}</h1>
          <p className="mt-4 text-sm leading-relaxed text-neutral-400">
            {t("cr.24")}
          </p>
          {view.error ? (
            <p className="mt-4 text-sm leading-relaxed text-red-400" role="alert">
              {view.error}
            </p>
          ) : null}
          <div className="mt-8 flex flex-col items-center gap-3 sm:flex-row sm:justify-center">
            <ChromeButton type="button" onClick={() => setRetryToken((n) => n + 1)}>
              {t("cr.25")}
            </ChromeButton>
            <Link to="/contact">
              <ChromeButton type="button" variant="secondary">
                {t("cr.26")}
              </ChromeButton>
            </Link>
          </div>
        </>
      ) : (
        <>
          <p className="text-[11px] uppercase tracking-[0.5em] text-neutral-600">{t("cr.27")}</p>
          <h1 className="mt-5 text-3xl font-semibold tracking-tight text-neutral-100">{t("cr.28")}</h1>
          <div
            className="mx-auto mt-10 h-px w-56 overflow-hidden bg-white/10"
            role="progressbar"
            aria-label={t("cr.29")}
            aria-valuemin={0}
            aria-valuemax={VIVA_MAX_ATTEMPTS}
            aria-valuenow={attempt}
          >
            <span
              className="block h-full bg-white/70 transition-all duration-500"
              style={{ width: `${Math.min(100, (attempt / VIVA_MAX_ATTEMPTS) * 100)}%` }}
            />
          </div>
        </>
      )}
    </main>
  );
}
