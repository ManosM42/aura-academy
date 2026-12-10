import type { ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { Loader2, ShieldAlert } from "lucide-react";
import { useAuth } from "@/lib/useAuth";
import { isAdminRole } from "@/lib/roles";
import { useI18n } from "@/lib/i18n";
import { challengesCss } from "./challengesTheme";

/**
 * Wraps the admin Challenges screens. The server (Edge Function) is what really enforces admin access;
 * this only keeps non-admins from seeing forms and tables that would not work for them anyway.
 */
export default function ChallengesAdminGate({ children }: { children: ReactNode }) {
  const { t } = useI18n();
  const { profile, loading, session } = useAuth();
  const role = (profile as { role?: string | null } | null)?.role;

  if (loading) {
    return (
      <main className="ch-root grid min-h-screen place-items-center">
        <style>{challengesCss}</style>
        <Loader2 className="size-6 animate-spin text-white/60" aria-label={t("ch.loading")} />
      </main>
    );
  }

  if (!session || !isAdminRole(role)) {
    return (
      <main className="ch-root grid min-h-screen place-items-center px-5 pb-16 pt-28">
        <style>{challengesCss}</style>
        <section className="ch-card ch-card-quiet w-full max-w-md p-10 text-center">
          <ShieldAlert className="mx-auto size-8 text-white/60" aria-hidden />
          <h1 className="ch-serif mt-5 text-2xl text-white">{t("ch2.adminOnly")}</h1>
          <p className="ch-body mt-3 text-sm">{t("ch2.adminOnlyBody")}</p>
          <Link to="/" className="ch-ghost mt-7">
            {t("ch2.home")}
          </Link>
        </section>
      </main>
    );
  }

  return <>{children}</>;
}
