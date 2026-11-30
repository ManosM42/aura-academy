import { createFileRoute, Link } from "@tanstack/react-router";
import { motion } from "framer-motion";
import Footer from "@/components/aura/Footer";
import { useI18n } from "@/lib/i18n";

export const Route = createFileRoute("/terms")({
  head: () => ({
    meta: [
      { title: "ΛURΛ — Terms of Service & Privacy Policy" },
      { name: "description", content: "Terms of Service and Privacy Policy for ΛURΛ Hair Method Academy." },
    ],
  }),
  component: TermsPage,
});

const fadeInUp = {
  initial: { opacity: 0, y: 30 },
  animate: { opacity: 1, y: 0 },
  transition: { duration: 0.8, ease: [0.16, 1, 0.3, 1] },
};

function TermsPage() {
  const { t } = useI18n();
  return (
    <div className="relative min-h-screen bg-[#050505] text-zinc-100 selection:bg-zinc-200 selection:text-black">
      <main className="mx-auto max-w-4xl px-5 pt-36 pb-24 sm:px-8 sm:pt-44">
        
        {/* Header */}
        <motion.div {...fadeInUp} className="text-center md:text-left">
          <div className="inline-flex items-center gap-2 rounded-full border border-zinc-700/60 bg-zinc-950 px-3.5 py-1 backdrop-blur-md">
            <span className="h-1.5 w-1.5 rounded-full bg-white animate-pulse" />
            <span className="inline-block scale-x-110 origin-left text-[10px] font-extralight uppercase tracking-[0.4em] text-zinc-400">
              {t("tm.1")}
            </span>
          </div>

          <h1 className="mt-6 text-3xl font-extrabold uppercase tracking-tight sm:text-5xl md:text-6xl">
            TERMS &{" "}
            <span className="bg-gradient-to-r from-white via-zinc-300 to-zinc-600 bg-clip-text text-transparent">
              {t("tm.2")}
            </span>
          </h1>
          <p className="mt-4 text-xs font-extralight uppercase tracking-[0.3em] text-zinc-500">
            {t("tm.3")}
          </p>
        </motion.div>

        {/* Content Section */}
        <motion.div
          {...fadeInUp}
          className="mt-12 space-y-10 rounded-2xl border border-zinc-800/80 bg-zinc-950/60 p-6 backdrop-blur-xl sm:p-10 shadow-[inset_0_1px_1px_rgba(255,255,255,0.05)] text-sm font-extralight leading-relaxed text-zinc-300"
        >
          {/* Section 1 */}
          <section className="space-y-3">
            <h2 className="text-xs font-bold uppercase tracking-[0.3em] text-white border-b border-zinc-800 pb-2">
              {t("tm.4")}
            </h2>
            <p>
              {t("tm.5")}
            </p>
          </section>

          {/* Section 2 */}
          <section className="space-y-3">
            <h2 className="text-xs font-bold uppercase tracking-[0.3em] text-white border-b border-zinc-800 pb-2">
              {t("tm.6")}
            </h2>
            <p>
              {t("tm.7")}
            </p>
          </section>

          {/* Section 3 */}
          <section className="space-y-3">
            <h2 className="text-xs font-bold uppercase tracking-[0.3em] text-white border-b border-zinc-800 pb-2">
              {t("tm.8")}
            </h2>
            <p>
              {t("tm.9")}
            </p>
          </section>

          {/* Section 4 */}
          <section className="space-y-3">
            <h2 className="text-xs font-bold uppercase tracking-[0.3em] text-white border-b border-zinc-800 pb-2">
              {t("tm.10")}
            </h2>
            <p>
              {t("tm.11")}
            </p>
          </section>

          <div className="pt-6 border-t border-zinc-900 text-center">
            <Link
              to="/login"
              className="inline-block rounded-full border border-zinc-700 px-6 py-2.5 text-xs uppercase tracking-[0.3em] text-zinc-200 transition-colors hover:border-white hover:text-white"
            >
              {t("tm.12")}
            </Link>
          </div>
        </motion.div>

      </main>
      <Footer />
    </div>
  );
}