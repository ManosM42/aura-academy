import { createFileRoute, Link } from "@tanstack/react-router";
import MethodSteps from "@/components/aura/MethodSteps";
import ChromeButton from "@/components/aura/ChromeButton";
import Footer from "@/components/aura/Footer";
import { useI18n } from "@/lib/i18n";

export const Route = createFileRoute("/method")({
  head: () => ({
    meta: [
      { title: "ΛURΛ — The Method" },
      {
        name: "description",
        content: "OBSERVE → ANALYZE → DESIGN → EXECUTE → EVALUATE → EVOLVE.",
      },
    ],
  }),
  component: MethodPage,
});

function MethodPage() {
  const { t } = useI18n();
  return (
    <>
      <main className="mx-auto max-w-6xl px-5 pb-24 pt-32 sm:px-8 sm:pt-40">
        <header className="max-w-3xl">
          <p className="text-[11px] uppercase tracking-[0.5em] text-neutral-600">{t("method.kicker")}</p>
          <h1 className="mt-5 text-4xl font-semibold leading-[1.05] tracking-tight text-neutral-100 sm:text-6xl">
            {t("method.h1a")}
            <br />
            {t("method.h1b")}
          </h1>
          <p className="mt-7 text-base leading-relaxed text-neutral-400">
            {t("method.intro")}
          </p>
          <p className="mt-4 font-mono text-xs uppercase tracking-[0.2em] text-neutral-500">
            {t("method.cycle")}
          </p>
        </header>

        <section className="mt-24">
          <MethodSteps />
        </section>

        <section className="mt-24 rounded-2xl border border-white/10 bg-[#0A0A0A] p-8 text-center sm:p-12">
          <h2 className="text-2xl font-semibold tracking-tight text-neutral-100 sm:text-3xl">
            {t("method.ctaTitle")}
          </h2>
          <p className="mx-auto mt-4 max-w-xl text-sm leading-relaxed text-neutral-400">
            {t("method.ctaBody")}
          </p>
          <div className="mt-8 flex justify-center">
            <Link to="/pricing">
              <ChromeButton type="button">{t("method.ctaBtn")}</ChromeButton>
            </Link>
          </div>
        </section>
      </main>
      <Footer />
    </>
  );
}