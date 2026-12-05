// src/routes/pricing.tsx
import { useRef, type ReactNode } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { motion, useReducedMotion, useScroll, useTransform } from "motion/react";
import { Check, ShieldCheck, Undo2, X, Zap } from "lucide-react";
import ChromeButton from "@/components/aura/ChromeButton";
import ChromeCursor from "@/components/aura/ChromeCursor";
import PricingCards from "@/components/aura/PricingCards";
import { OldPrice } from "@/components/aura/PlanPrice";
import { usePlans } from "@/lib/usePlans";
import { AURA_PLANS } from "@/lib/plans";
import { useI18n, type TranslationKey } from "@/lib/i18n";
import { seo } from "@/lib/seo";

export const Route = createFileRoute("/pricing")({
  head: () =>
    seo({
      title: "Plans & Pricing",
      description:
        "ΛURΛ Basic, Pro and Elite: three levels of education for barbers. Videos, Certification, reviews and community. Cancel anytime.",
      path: "/pricing",
    }),
  component: PricingPage,
});

const EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];

function Reveal({ children, delay = 0 }: { children: ReactNode; delay?: number }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 44, filter: "blur(8px)" }}
      whileInView={{ opacity: 1, y: 0, filter: "blur(0px)" }}
      viewport={{ once: true, margin: "0px 0px -10% 0px" }}
      transition={{ duration: 0.95, ease: EASE, delay }}
    >
      {children}
    </motion.div>
  );
}

/* ---------------- comparison data ---------------- */

type Cell = boolean | string | { k: TranslationKey };
interface Row { label: TranslationKey; values: [Cell, Cell, Cell] }

const GROUPS: { title: TranslationKey; rows: Row[] }[] = [
  {
    title: "pr.g1",
    rows: [
      { label: "pr.g1.r1", values: [true, true, true] },
      { label: "pr.g1.r2", values: [false, true, true] },
      { label: "pr.g1.r3", values: [false, false, true] },
      { label: "pr.g1.r4", values: [false, true, true] },
      { label: "pr.g1.r5", values: [false, false, true] },
      { label: "pr.g1.r6", values: [false, false, true] },
    ],
  },
  {
    title: "pr.g2",
    rows: [
      { label: "pr.g2.r1", values: [true, true, true] },
      { label: "pr.g2.r2", values: [false, false, true] },
      { label: "pr.g2.r3", values: [false, false, { k: "pr.up4" }] },
      { label: "pr.g2.r4", values: [false, false, true] },
      { label: "pr.g2.r5", values: [false, false, true] },
    ],
  },
  {
    title: "pr.g3",
    rows: [
      { label: "pr.g3.r1", values: [true, true, true] },
      { label: "pr.g3.r2", values: [true, true, true] },
      { label: "pr.g3.r3", values: [false, false, true] },
      { label: "pr.g3.r4", values: [false, false, true] },
      { label: "pr.g3.r5", values: [false, false, true] },
      { label: "pr.g3.r6", values: [false, false, true] },
    ],
  },
  {
    title: "pr.g4",
    rows: [
      { label: "pr.g4.r1", values: [false, "50%", "50%"] },
      { label: "pr.g4.r2", values: [false, "25%", "50%"] },
      { label: "pr.g4.r3", values: [false, false, "25%"] },
      { label: "pr.g4.r4", values: [false, "10%", "10%"] },
    ],
  },
  {
    title: "pr.g5",
    rows: [
      { label: "pr.g5.r1", values: [true, true, true] },
    ],
  },
];

function CellView({ v }: { v: Cell }) {
  const { t } = useI18n();
  if (v === true)
    return (
      <span className="pp-tick" role="img" aria-label={t("pr.incl")}>
        <Check className="size-3.5" strokeWidth={3} />
      </span>
    );
  if (v === false)
    return (
      <span className="pp-cross" role="img" aria-label={t("pr.notIncl")}>
        <X className="size-3.5" />
      </span>
    );
  return <span className="pp-val">{typeof v === "string" ? v : t(v.k)}</span>;
}

const FAQ = [1, 2, 3, 4].map((n) => ({ q: `pr.q${n}` as TranslationKey, a: `pr.a${n}` as TranslationKey }));

/* ---------------- hero ---------------- */

function Hero() {
  const { t } = useI18n();
  const ref = useRef<HTMLElement>(null);
  const reduce = useReducedMotion();
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start start", "end start"] });
  const y = useTransform(scrollYProgress, [0, 1], [0, reduce ? 0 : 140]);
  const opacity = useTransform(scrollYProgress, [0, 0.9], [1, 0]);

  return (
    <section ref={ref} className="relative px-5 pb-20 pt-10 text-center sm:pb-28">
      <div className="pp-ring" aria-hidden />
      <motion.div style={{ y, opacity }} className="relative mx-auto max-w-3xl">
        <motion.span
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.8, ease: EASE }}
          className="chrome-text text-[11px] font-semibold uppercase tracking-[0.5em]"
        >
          {t("pr.kicker")}
        </motion.span>
        <motion.h1
          initial={{ opacity: 0, y: 28, filter: "blur(10px)" }}
          animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
          transition={{ duration: 1.1, ease: EASE, delay: 0.15 }}
          className="pp-title mt-6 text-4xl font-bold tracking-tight sm:text-6xl"
        >
          {t("pr.h1")}
        </motion.h1>
        <motion.p
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 1, ease: EASE, delay: 0.35 }}
          className="mx-auto mt-6 max-w-xl text-sm leading-relaxed text-white/55 sm:text-base"
        >
          {t("pr.sub")}
        </motion.p>
      </motion.div>
    </section>
  );
}

/* ---------------- page ---------------- */

function PricingPage() {
  const { t } = useI18n();
  const reduce = useReducedMotion();
  // Live (admin-edited) plans, so the comparison header shows the same price as the cards.
  const { plans: livePlans } = usePlans();
  const live = (id: string) => livePlans.find((pl) => pl.id === id);

  return (
    <div className="pp-root relative min-h-screen w-full overflow-x-clip bg-aura-bg pt-28 text-white sm:pt-32">
      <style>{css}</style>
      <div className="aura-grain" aria-hidden />
      <ChromeCursor />
      <div className="hero-atmosphere absolute inset-0" aria-hidden />
      <div className="pp-grid absolute inset-0" aria-hidden />
      {!reduce && (
        <>
          <motion.div className="pp-orb left-[4%] top-[8%] h-80 w-80" animate={{ y: [0, -34, 0], x: [0, 18, 0] }} transition={{ duration: 15, repeat: Infinity, ease: "easeInOut" }} aria-hidden />
          <motion.div className="pp-orb right-[3%] top-[48%] h-[26rem] w-[26rem]" animate={{ y: [0, 30, 0], x: [0, -22, 0] }} transition={{ duration: 19, repeat: Infinity, ease: "easeInOut" }} aria-hidden />
        </>
      )}

      <div className="relative z-10">
        <Hero />

        {/* plans */}
        <section id="plans" className="mx-auto max-w-6xl scroll-mt-28 px-5 pb-24 sm:px-8">
          <PricingCards />
        </section>

        {/* trust strip */}
        <section className="mx-auto max-w-5xl px-5 pb-28 sm:px-8">
          <Reveal>
            <div className="pp-trust grid gap-px overflow-hidden rounded-2xl sm:grid-cols-3">
              {[
                { icon: Undo2, t: t("pr.tr1"), d: t("pr.tr1d") },
                { icon: ShieldCheck, t: t("pr.tr2"), d: t("pr.tr2d") },
                { icon: Zap, t: t("pr.tr3"), d: t("pr.tr3d") },
              ].map(({ icon: Icon, t: title, d }) => (
                <div key={title} className="pp-trust-item flex flex-col items-center gap-3 px-6 py-8 text-center">
                  <span className="pp-icon"><Icon className="size-5 text-white/85" /></span>
                  <h3 className="text-sm font-semibold tracking-wide">{title}</h3>
                  <p className="text-xs leading-relaxed text-white/50">{d}</p>
                </div>
              ))}
            </div>
          </Reveal>
        </section>

        {/* comparison */}
        <section className="mx-auto max-w-5xl px-5 pb-28 sm:px-8" aria-labelledby="compare-title">
          <Reveal>
            <div className="mb-10 text-center">
              <span className="chrome-text text-[11px] font-semibold uppercase tracking-[0.5em]">{t("pr.cmp")}</span>
              <h2 id="compare-title" className="pp-title mt-4 text-3xl font-bold tracking-tight sm:text-5xl">
                {t("pr.cmpTitle")}
              </h2>
              <p className="mx-auto mt-4 max-w-xl text-sm text-white/50">
                {t("pr.cmpSub")}
              </p>
            </div>
          </Reveal>

          <Reveal delay={0.1}>
            <div className="pp-table-wrap">
              <table className="pp-table w-full min-w-[680px] border-collapse text-left">
                <caption className="sr-only">{t("pr.caption")}</caption>
                <thead>
                  <tr>
                    <th scope="col" className="pp-th-label">{t("pr.perk")}</th>
                    {AURA_PLANS.map((p) => (
                      <th key={p.id} scope="col" className={`pp-th ${p.highlight ? "pp-col-hi" : ""}`}>
                        <span className="block text-xs font-bold tracking-[0.2em]">{p.name}</span>
                        <span className="mt-1 block text-[11px] font-normal text-white/50">
                          {live(p.id)?.originalAmountCents !== undefined && live(p.id) && (
                            <>
                              <OldPrice plan={live(p.id)!} className="mr-1.5 text-[11px] font-normal" />
                            </>
                          )}
                          {(live(p.id) ?? p).priceLabel} {t("pr.perMonth")}
                        </span>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {GROUPS.map((g) => (
                    <GroupRows key={g.title} title={g.title} rows={g.rows} />
                  ))}
                </tbody>
              </table>
            </div>
          </Reveal>
        </section>

        {/* faq */}
        <section className="mx-auto max-w-3xl px-5 pb-28 sm:px-8" aria-labelledby="faq-title">
          <Reveal>
            <h2 id="faq-title" className="pp-title mb-8 text-center text-3xl font-bold tracking-tight sm:text-4xl">
              {t("pr.faq")}
            </h2>
          </Reveal>
          <div className="space-y-3">
            {FAQ.map((f, i) => (
              <Reveal key={f.q} delay={i * 0.08}>
                <details className="pp-faq group">
                  <summary>
                    <span>{t(f.q)}</span>
                    <span className="pp-plus" aria-hidden />
                  </summary>
                  <p className="px-6 pb-6 text-sm leading-relaxed text-white/60">{t(f.a)}</p>
                </details>
              </Reveal>
            ))}
          </div>
        </section>

        {/* final cta */}
        <section className="mx-auto max-w-3xl px-5 pb-32 text-center sm:px-8">
          <Reveal>
            <div className="pp-cta px-6 py-14 sm:px-12">
              <h2 className="pp-title text-3xl font-bold tracking-tight sm:text-5xl">{t("pr.ctaTitle")}</h2>
              <p className="mx-auto mt-5 max-w-md text-sm leading-relaxed text-white/55">
                {t("pr.ctaSub")}
              </p>
              <div className="mt-8 flex justify-center">
                <ChromeButton
                  type="button"
                  onClick={() => document.getElementById("plans")?.scrollIntoView({ behavior: "smooth" })}
                >
                  {t("pr.ctaBtn")}
                </ChromeButton>
              </div>
            </div>
          </Reveal>
        </section>
      </div>
    </div>
  );
}

function GroupRows({ title, rows }: { title: TranslationKey; rows: Row[] }) {
  const { t } = useI18n();
  return (
    <>
      <tr>
        <th colSpan={4} scope="colgroup" className="pp-group">{t(title)}</th>
      </tr>
      {rows.map((r) => (
        <tr key={r.label} className="pp-row">
          <th scope="row" className="pp-label">{t(r.label)}</th>
          {r.values.map((v, i) => (
            <td key={i} className={`pp-cell ${AURA_PLANS[i]?.highlight ? "pp-col-hi" : ""}`}>
              <CellView v={v} />
            </td>
          ))}
        </tr>
      ))}
    </>
  );
}

/* ---------------- styles ---------------- */

const css = `
@keyframes pp-spin { to { transform: rotate(360deg); } }
@keyframes pp-shimmer { 0% { background-position: 200% 0; } 100% { background-position: -200% 0; } }
@keyframes pp-pulse { 0%,100% { opacity: .5; } 50% { opacity: .95; } }

.pp-grid {
  background-image: linear-gradient(rgba(255,255,255,.03) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,.03) 1px, transparent 1px);
  background-size: 58px 58px;
  -webkit-mask-image: radial-gradient(ellipse 75% 50% at 50% 18%, #000 15%, transparent 75%);
          mask-image: radial-gradient(ellipse 75% 50% at 50% 18%, #000 15%, transparent 75%);
  pointer-events: none;
}
.pp-orb { position: absolute; border-radius: 9999px; pointer-events: none; filter: blur(46px);
  background: radial-gradient(circle at 35% 30%, rgba(232,236,242,.15), rgba(160,168,180,.05) 45%, transparent 70%); }
.pp-ring {
  position: absolute; left: 50%; top: 50%; width: min(640px, 90vw); aspect-ratio: 1; transform: translate(-50%, -52%);
  border-radius: 9999px; pointer-events: none; opacity: .55;
  background: conic-gradient(from 0deg, transparent 0 60%, rgba(232,236,242,.35) 80%, transparent 100%);
  -webkit-mask: radial-gradient(farthest-side, transparent calc(100% - 1.5px), #000 calc(100% - 1px));
          mask: radial-gradient(farthest-side, transparent calc(100% - 1.5px), #000 calc(100% - 1px));
  animation: pp-spin 20s linear infinite;
}
.pp-title {
  background: linear-gradient(110deg, #6b7280 0%, #f8fafc 22%, #9ca3af 42%, #ffffff 58%, #8b93a1 78%, #f1f5f9 100%);
  background-size: 250% 100%; -webkit-background-clip: text; background-clip: text; color: transparent;
  animation: pp-shimmer 7s linear infinite;
}

.pp-trust { background: rgba(255,255,255,.08); border: 1px solid rgba(255,255,255,.08); }
.pp-trust-item { background: linear-gradient(180deg, rgba(20,21,27,.95), rgba(9,10,13,.97)); }
.pp-icon { display: grid; place-items: center; width: 46px; height: 46px; border-radius: 9999px;
  border: 1px solid rgba(255,255,255,.16); background: radial-gradient(circle at 30% 25%, rgba(255,255,255,.14), rgba(255,255,255,.02));
  box-shadow: 0 0 28px -8px rgba(232,236,242,.5); }

.pp-table-wrap { overflow-x: auto; border-radius: 1.2rem; border: 1px solid rgba(255,255,255,.1);
  background: linear-gradient(180deg, rgba(20,21,27,.94), rgba(9,10,13,.97)); box-shadow: 0 30px 80px -40px rgba(0,0,0,.9); }
.pp-th-label, .pp-th { padding: 1.4rem 1rem; font-size: 11px; letter-spacing: .25em; text-transform: uppercase; color: rgba(255,255,255,.45); border-bottom: 1px solid rgba(255,255,255,.1); }
.pp-th { text-align: center; color: #f1f5f9; }
.pp-th-label { position: sticky; left: 0; z-index: 2; background: rgba(14,15,19,.98); }
.pp-col-hi { background: linear-gradient(180deg, rgba(232,236,242,.08), rgba(232,236,242,.03)); }
.pp-group { padding: 1.1rem 1rem .6rem; text-align: left; font-size: 10px; letter-spacing: .4em; text-transform: uppercase; color: rgba(255,255,255,.4);
  background: rgba(255,255,255,.025); }
.pp-label { position: sticky; left: 0; z-index: 1; padding: .95rem 1rem; text-align: left; font-size: 13px; font-weight: 400; color: rgba(255,255,255,.8);
  background: rgba(12,13,17,.98); border-top: 1px solid rgba(255,255,255,.05); }
.pp-cell { padding: .85rem 1rem; text-align: center; border-top: 1px solid rgba(255,255,255,.05); }
.pp-row { transition: background .25s; }
.pp-row:hover .pp-cell, .pp-row:hover .pp-label { background-color: rgba(255,255,255,.035); }
.pp-tick { display: inline-grid; place-items: center; width: 24px; height: 24px; border-radius: 9999px; color: #f8fafc;
  border: 1px solid rgba(232,236,242,.5); background: rgba(255,255,255,.08); box-shadow: 0 0 16px -2px rgba(232,236,242,.6); }
.pp-cross { display: inline-grid; place-items: center; width: 24px; height: 24px; color: rgba(255,255,255,.25); }
.pp-val { font-size: 12px; font-weight: 600; letter-spacing: .04em; color: #f1f5f9; text-shadow: 0 0 14px rgba(232,236,242,.5); }

.pp-faq { border-radius: 1rem; border: 1px solid rgba(255,255,255,.1); background: linear-gradient(180deg, rgba(20,21,27,.92), rgba(9,10,13,.95)); transition: border-color .3s; }
.pp-faq:hover, .pp-faq[open] { border-color: rgba(232,236,242,.3); }
.pp-faq summary { display: flex; cursor: pointer; list-style: none; align-items: center; justify-content: space-between; gap: 1rem; padding: 1.3rem 1.5rem; font-size: 14px; font-weight: 500; }
.pp-faq summary::-webkit-details-marker { display: none; }
.pp-plus { position: relative; width: 14px; height: 14px; flex-shrink: 0; }
.pp-plus::before, .pp-plus::after { content: ""; position: absolute; left: 0; right: 0; top: 50%; height: 1.5px; background: #e8ecf2; transition: transform .3s; }
.pp-plus::after { transform: rotate(90deg); }
.pp-faq[open] .pp-plus::after { transform: rotate(0deg); }

.pp-cta { position: relative; overflow: hidden; border-radius: 1.6rem; border: 1px solid rgba(255,255,255,.12);
  background: radial-gradient(70% 90% at 50% 0%, rgba(232,236,242,.12), transparent 70%), linear-gradient(180deg, rgba(22,23,29,.95), rgba(9,10,13,.97)); }

@media (prefers-reduced-motion: reduce) { .pp-ring, .pp-title { animation: none !important; } }
`;