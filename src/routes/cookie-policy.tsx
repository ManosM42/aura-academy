// src/routes/cookie-policy.tsx
import { createFileRoute } from "@tanstack/react-router";
import { useI18n } from "@/lib/i18n";

export const Route = createFileRoute("/cookie-policy")({
  component: CookiePolicyPage,
  head: () => ({
    meta: [
      { title: "Cookie Policy — ΛURΛ" },
      { name: "description", content: "Cookie policy of ΛURΛ." },
    ],
  }),
});

function CookiePolicyPage() {
  const { t } = useI18n();
  return (
    <main className="mx-auto max-w-3xl px-5 pb-24 pt-32 sm:px-8">
      <p className="text-[10px] font-extralight uppercase tracking-[0.4em] text-neutral-500">
        {t("ck.1")}
      </p>
      <h1 className="mt-3 text-2xl font-extralight tracking-wide text-neutral-100 sm:text-3xl">
        {t("ck.2")}
      </h1>

      <div className="mt-8 space-y-8 text-sm font-extralight leading-relaxed text-neutral-300">
        <section>
          <h2 className="text-xs font-normal uppercase tracking-[0.3em] text-neutral-100">
            {t("ck.3")}
          </h2>
          <p className="mt-3">
            {t("ck.4")}
          </p>
        </section>

        <section>
          <h2 className="text-xs font-normal uppercase tracking-[0.3em] text-neutral-100">
            {t("ck.5")}
          </h2>
          <p className="mt-3">
            {t("ck.6")}
          </p>
        </section>

        <section>
          <h2 className="text-xs font-normal uppercase tracking-[0.3em] text-neutral-100">
            {t("ck.7")}
          </h2>
          <p className="mt-3">
            {t("ck.8")}
          </p>
        </section>

        <section>
          <h2 className="text-xs font-normal uppercase tracking-[0.3em] text-neutral-100">
            {t("ck.9")}
          </h2>
          <p className="mt-3">
            {t("ck.10")}
          </p>
        </section>

        <section>
          <h2 className="text-xs font-normal uppercase tracking-[0.3em] text-neutral-100">
            {t("ck.11")}
          </h2>
          <p className="mt-3">
            {t("ck.12")}
          </p>
        </section>
      </div>
    </main>
  );
}