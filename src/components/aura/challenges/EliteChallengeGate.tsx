import { Link } from "@tanstack/react-router";
import { Gem, Lock } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { challengesCss } from "./challengesTheme";

/** Shown to visitors who are signed out or are not Elite members. Same look as the rest of Challenges. */
export default function EliteChallengeGate({ signedOut = false }: { signedOut?: boolean }) {
  const { t } = useI18n();
  return (
    <main className="ch-root grid min-h-screen place-items-center px-5 pb-16 pt-28">
      <style>{challengesCss}</style>
      <section className="ch-card ch-card-quiet w-full max-w-lg p-9 text-center sm:p-12">
        <span className="mx-auto grid size-16 place-items-center rounded-full border border-white/20 bg-white/[.04] shadow-[0_0_46px_-10px_rgba(225,233,246,.55)]">
          <Lock className="size-6 text-white/80" aria-hidden />
        </span>
        <p className="ch-eyebrow mt-7 flex items-center justify-center gap-2">
          <Gem className="size-3.5" aria-hidden /> {t("ch2.eliteTag")}
        </p>
        <h1 className="ch-serif ch-sheen mt-4 text-3xl font-light tracking-[.04em] sm:text-4xl">{t("ch.lockTitle")}</h1>
        <p className="ch-body mx-auto mt-4 max-w-sm text-sm">{t("ch.lockBody")}</p>
        <div className="mt-8 flex justify-center">
          {signedOut ? (
            <Link to="/login" className="ch-btn">
              {t("ch.login")}
            </Link>
          ) : (
            <Link to="/pricing" className="ch-btn">
              {t("ch.upgrade")}
            </Link>
          )}
        </div>
      </section>
    </main>
  );
}
