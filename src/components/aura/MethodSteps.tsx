import { useState } from "react";
import { useI18n, type TranslationKey } from "@/lib/i18n";

interface Step {
  index: string;
  title: TranslationKey;
  subtitle: TranslationKey;
  body: TranslationKey;
  image: string;
}

const STEPS: Step[] = [
  { index: "01", title: "ms.1.title", subtitle: "ms.1.sub", body: "ms.1.body", image: "/images/method/observe.jpg" },
  { index: "02", title: "ms.2.title", subtitle: "ms.2.sub", body: "ms.2.body", image: "/images/method/analyze.jpg" },
  { index: "03", title: "ms.3.title", subtitle: "ms.3.sub", body: "ms.3.body", image: "/images/method/design.jpg" },
  { index: "04", title: "ms.4.title", subtitle: "ms.4.sub", body: "ms.4.body", image: "/images/method/execute.jpg" },
  { index: "05", title: "ms.5.title", subtitle: "ms.5.sub", body: "ms.5.body", image: "/images/method/evaluate.jpg" },
  { index: "06", title: "ms.6.title", subtitle: "ms.6.sub", body: "ms.6.body", image: "/images/method/evolve.jpg" },
];

function StepMedia({ step }: { step: Step }) {
  const { t } = useI18n();
  const [failed, setFailed] = useState(false);

  return (
    <div className="relative aspect-[4/3] w-full overflow-hidden rounded-2xl border border-white/10 bg-[#0A0A0A]">
      {failed ? (
        <div
          aria-hidden
          className="flex h-full w-full items-center justify-center bg-[radial-gradient(circle_at_30%_20%,rgba(255,255,255,0.10),transparent_60%)]"
        >
          <span className="text-5xl font-semibold tracking-[0.3em] text-white/10">
            {step.index}
          </span>
        </div>
      ) : (
        <img
          src={step.image}
          alt={`${t("ms.imgAlt")} ${t(step.title)}`}
          loading="lazy"
          onError={() => setFailed(true)}
          className="h-full w-full object-cover grayscale transition-all duration-700 hover:scale-[1.03] hover:grayscale-0"
        />
      )}
    </div>
  );
}

export default function MethodSteps() {
  const { t } = useI18n();
  return (
    <ol className="space-y-20">
      {STEPS.map((step, i) => (
        <li
          key={step.title}
          className="grid items-center gap-8 lg:grid-cols-2 lg:gap-14"
        >
          <div className={i % 2 === 1 ? "lg:order-2" : undefined}>
            <StepMedia step={step} />
          </div>
          <div className={i % 2 === 1 ? "lg:order-1" : undefined}>
            <span className="text-xs uppercase tracking-[0.4em] text-neutral-600">
              {t("ms.step")} {step.index}
            </span>
            <h3 className="mt-3 text-3xl font-semibold tracking-tight text-neutral-100 sm:text-4xl">
              {t(step.title)}
            </h3>
            <p className="mt-2 text-sm uppercase tracking-[0.2em] text-neutral-500">
              {t(step.subtitle)}
            </p>
            <p className="mt-5 max-w-prose text-base leading-relaxed text-neutral-400">
              {t(step.body)}
            </p>
          </div>
        </li>
      ))}
    </ol>
  );
}