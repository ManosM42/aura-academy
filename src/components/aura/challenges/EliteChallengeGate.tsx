import { Link } from "@tanstack/react-router";
import { Crown, Lock } from "lucide-react";
import { useI18n } from "@/lib/i18n";

export default function EliteChallengeGate({ signedOut = false }: { signedOut?: boolean }) {
  const { t } = useI18n();
  return (
    <main className="relative grid min-h-[75vh] place-items-center overflow-hidden bg-[#070708] px-5 py-20 text-white">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_50%_0%,rgba(226,232,240,.12),transparent_55%)]" />
      <section className="relative w-full max-w-lg rounded-[2rem] border border-white/15 bg-white/[0.035] p-8 text-center shadow-[0_30px_100px_-45px_rgba(255,255,255,.25)] sm:p-12">
        <div className="mx-auto grid size-16 place-items-center rounded-full border border-white/25 bg-white/5 text-white shadow-[0_0_38px_-8px_rgba(255,255,255,.45)]">
          {signedOut ? <Lock className="size-7" /> : <Crown className="size-7" />}
        </div>
        <p className="mt-7 text-[10px] font-semibold tracking-[.45em] text-white/45">AURA ELITE</p>
        <h1 className="mt-3 font-serif text-3xl tracking-wide text-white sm:text-4xl">{t("ch.lockTitle")}</h1>
        <p className="mx-auto mt-4 max-w-sm text-sm leading-7 text-white/55">{t("ch.lockBody")}</p>
        <Link to={signedOut ? "/login" : "/pricing"} className="mt-8 inline-flex items-center gap-3 rounded-full bg-gradient-to-b from-white to-slate-400 px-7 py-3.5 text-xs font-bold tracking-[.18em] text-black shadow-lg transition hover:brightness-110">
          <Lock className="size-4" /> {signedOut ? t("ch.login") : t("ch.upgrade")}
        </Link>
      </section>
    </main>
  );
}
