import { createFileRoute, Link } from "@tanstack/react-router";
import { motion } from "framer-motion";
import Footer from "@/components/aura/Footer";
import { useI18n } from "@/lib/i18n";

export const Route = createFileRoute("/terms")({
  head: () => ({
    meta: [
      { title: "ΛURΛ — Terms of Service & Privacy Policy" },
      {
        name: "description",
        content:
          "Terms of Service, payments, subscriptions, consumer rights and Privacy Policy for ΛURΛ Hair Method Academy.",
      },
    ],
  }),
  component: TermsPage,
});

const fadeInUp = {
  initial: { opacity: 0, y: 30 },
  animate: { opacity: 1, y: 0 },
  transition: { duration: 0.8, ease: [0.16, 1, 0.3, 1] },
};

const sections = [
  {
    id: "operator",
    title: "terms.s0.title",
    paragraphs: ["terms.s0.p0", "terms.s0.p1", "terms.s0.p2", "terms.s0.p3"],
  },
  {
    id: "eligibility",
    title: "terms.s1.title",
    paragraphs: ["terms.s1.p0", "terms.s1.p1", "terms.s1.p2", "terms.s1.p3", "terms.s1.p4"],
  },
  {
    id: "services",
    title: "terms.s2.title",
    paragraphs: ["terms.s2.p0", "terms.s2.p1", "terms.s2.p2", "terms.s2.p3"],
  },
  {
    id: "ip",
    title: "terms.s3.title",
    paragraphs: ["terms.s3.p0", "terms.s3.p1", "terms.s3.p2", "terms.s3.p3", "terms.s3.p4"],
  },
  {
    id: "user-content",
    title: "terms.s4.title",
    paragraphs: ["terms.s4.p0", "terms.s4.p1", "terms.s4.p2", "terms.s4.p3"],
  },
  {
    id: "orders",
    title: "terms.s5.title",
    paragraphs: ["terms.s5.p0", "terms.s5.p1", "terms.s5.p2", "terms.s5.p3", "terms.s5.p4", "terms.s5.p5", "terms.s5.p6"],
  },
  {
    id: "subscriptions",
    title: "terms.s6.title",
    paragraphs: ["terms.s6.p0", "terms.s6.p1", "terms.s6.p2", "terms.s6.p3", "terms.s6.p4"],
  },
  {
    id: "withdrawal-refunds",
    title: "terms.s7.title",
    paragraphs: ["terms.s7.p0", "terms.s7.p1", "terms.s7.p2", "terms.s7.p3", "terms.s7.p4", "terms.s7.p5", "terms.s7.p6", "terms.s7.p7", "terms.s7.p8", "terms.s7.p9", "terms.s7.p10", "terms.s7.p11", "terms.s7.p12"],
  },
  {
    id: "seminars",
    title: "terms.s8.title",
    paragraphs: ["terms.s8.p0", "terms.s8.p1", "terms.s8.p2", "terms.s8.p3"],
  },
  {
    id: "tax",
    title: "terms.s9.title",
    paragraphs: ["terms.s9.p0", "terms.s9.p1", "terms.s9.p2", "terms.s9.p3", "terms.s9.p4", "terms.s9.p5", "terms.s9.p6", "terms.s9.p7", "terms.s9.p8"],
  },
  {
    id: "cross-border",
    title: "terms.s10.title",
    paragraphs: ["terms.s10.p0", "terms.s10.p1", "terms.s10.p2", "terms.s10.p3", "terms.s10.p4", "terms.s10.p5", "terms.s10.p6", "terms.s10.p7", "terms.s10.p8"],
  },
  {
    id: "conduct",
    title: "terms.s11.title",
    paragraphs: ["terms.s11.p0", "terms.s11.p1"],
  },
  {
    id: "privacy-controller",
    title: "terms.s12.title",
    paragraphs: ["terms.s12.p0", "terms.s12.p1", "terms.s12.p2"],
  },
  {
    id: "privacy-data",
    title: "terms.s13.title",
    paragraphs: ["terms.s13.p0", "terms.s13.p1", "terms.s13.p2", "terms.s13.p3"],
  },
  {
    id: "privacy-sharing",
    title: "terms.s14.title",
    paragraphs: ["terms.s14.p0", "terms.s14.p1", "terms.s14.p2", "terms.s14.p3", "terms.s14.p4", "terms.s14.p5", "terms.s14.p6"],
  },
  {
    id: "privacy-retention",
    title: "terms.s15.title",
    paragraphs: ["terms.s15.p0", "terms.s15.p1", "terms.s15.p2", "terms.s15.p3"],
  },
  {
    id: "cookies",
    title: "terms.s16.title",
    paragraphs: ["terms.s16.p0", "terms.s16.p1", "terms.s16.p2", "terms.s16.p3"],
  },
  {
    id: "third-party",
    title: "terms.s17.title",
    paragraphs: ["terms.s17.p0", "terms.s17.p1"],
  },
  {
    id: "disclaimers",
    title: "terms.s18.title",
    paragraphs: ["terms.s18.p0", "terms.s18.p1", "terms.s18.p2"],
  },
  {
    id: "termination",
    title: "terms.s19.title",
    paragraphs: ["terms.s19.p0", "terms.s19.p1", "terms.s19.p2"],
  },
  {
    id: "law",
    title: "terms.s20.title",
    paragraphs: ["terms.s20.p0", "terms.s20.p1", "terms.s20.p2"],
  },
  {
    id: "changes",
    title: "terms.s21.title",
    paragraphs: ["terms.s21.p0", "terms.s21.p1"],
  },
] as const;

function TermsPage() {
  const { t } = useI18n();
  return (
    <div className="relative min-h-screen bg-[#050505] text-zinc-100 selection:bg-zinc-200 selection:text-black">
      <main className="mx-auto max-w-4xl px-5 pt-36 pb-24 sm:px-8 sm:pt-44">
        <motion.div {...fadeInUp} className="text-center md:text-left">
          <div className="inline-flex items-center gap-2 rounded-full border border-zinc-700/60 bg-zinc-950 px-3.5 py-1 backdrop-blur-md">
            <span className="h-1.5 w-1.5 rounded-full bg-white animate-pulse" />
            <span className="inline-block scale-x-110 origin-left text-[10px] font-extralight uppercase tracking-[0.4em] text-zinc-400">
              {t("terms.legalTag")}
            </span>
          </div>

          <h1 className="mt-6 text-3xl font-extrabold uppercase tracking-tight sm:text-5xl md:text-6xl">
            {t("terms.h1a")}{" "}
            <span className="bg-gradient-to-r from-white via-zinc-300 to-zinc-600 bg-clip-text text-transparent">
              {t("terms.h1b")}
            </span>
          </h1>
          <p className="mt-4 text-xs font-extralight uppercase tracking-[0.3em] text-zinc-500">
            {t("terms.updated")}
          </p>
          <p className="mt-5 max-w-3xl text-sm font-light leading-relaxed text-zinc-400">
            {t("terms.intro")}
          </p>
        </motion.div>

        <motion.div
          {...fadeInUp}
          className="mt-12 space-y-10 rounded-2xl border border-zinc-800/80 bg-zinc-950/60 p-6 shadow-[inset_0_1px_1px_rgba(255,255,255,0.05)] backdrop-blur-xl sm:p-10"
        >
          <div className="rounded-xl border border-amber-900/50 bg-amber-950/20 p-4 text-xs leading-relaxed text-amber-100/90">
            <strong className="mb-1 block uppercase tracking-[0.18em]">
              {t("terms.checkTitle")}
            </strong>
            {t("terms.checkBody")}
          </div>

          <nav aria-label={t("terms.navAria")} className="border-b border-zinc-800 pb-8">
            <h2 className="mb-4 text-xs font-bold uppercase tracking-[0.3em] text-white">
              {t("terms.contents")}
            </h2>
            <div className="grid gap-x-6 gap-y-2 sm:grid-cols-2">
              {sections.map((section) => (
                <a
                  key={section.id}
                  href={`#${section.id}`}
                  className="text-xs font-light text-zinc-400 transition-colors hover:text-white"
                >
                  {t(section.title)}
                </a>
              ))}
            </div>
          </nav>

          {sections.map((section) => (
            <section
              key={section.id}
              id={section.id}
              className="scroll-mt-24 space-y-3"
            >
              <h2 className="border-b border-zinc-800 pb-2 text-xs font-bold uppercase tracking-[0.3em] text-white">
                {t(section.title)}
              </h2>
              {section.paragraphs.map((paragraph, index) => (
                <p key={index} className="text-sm font-extralight leading-relaxed text-zinc-300">
                  {t(paragraph)}
                </p>
              ))}
            </section>
          ))}

          <section className="space-y-3 border-t border-zinc-800 pt-8">
            <h2 className="border-b border-zinc-800 pb-2 text-xs font-bold uppercase tracking-[0.3em] text-white">
              {t("terms.officialTitle")}
            </h2>
            <p className="text-sm font-extralight leading-relaxed text-zinc-300">
              {t("terms.offPre")}{" "}
              <a
                href="https://eur-lex.europa.eu/eli/reg/2016/679/oj"
                target="_blank"
                rel="noreferrer"
                className="text-white underline underline-offset-4"
              >
                {t("terms.offL1")}
              </a>
              {t("terms.offSep")}{" "}
              <a
                href="https://taxation-customs.ec.europa.eu/taxation/vat/vat-directive/place-taxation_en"
                target="_blank"
                rel="noreferrer"
                className="text-white underline underline-offset-4"
              >
                {t("terms.offL2")}
              </a>
              {t("terms.offSep")}{" "}
              <a
                href="https://vat-one-stop-shop.ec.europa.eu/one-stop-shop_en"
                target="_blank"
                rel="noreferrer"
                className="text-white underline underline-offset-4"
              >
                {t("terms.offL3")}
              </a>
              {t("terms.offSep")}{" "}
              <a
                href="https://www.aade.gr/mydata"
                target="_blank"
                rel="noreferrer"
                className="text-white underline underline-offset-4"
              >
                {t("terms.offL4")}
              </a>
              {t("terms.offLast")}{" "}
              <a
                href="https://www.gov.gr/el/sdg/consumer-rights/consumer-rights-and-guarantees/general/right-of-cancellation"
                target="_blank"
                rel="noreferrer"
                className="text-white underline underline-offset-4"
              >
                {t("terms.offL5")}
              </a>
              {t("terms.offPost")}
            </p>
          </section>

          <div className="border-t border-zinc-900 pt-6 text-center">
            <Link
              to="/login"
              className="inline-block rounded-full border border-zinc-700 px-6 py-2.5 text-xs uppercase tracking-[0.3em] text-zinc-200 transition-colors hover:border-white hover:text-white"
            >
              {t("terms.back")}
            </Link>
          </div>
        </motion.div>
      </main>
      <Footer />
    </div>
  );
}
