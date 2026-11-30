import { createFileRoute } from "@tanstack/react-router";
import ContactForm from "@/components/aura/ContactForm";
import Footer from "@/components/aura/Footer";
import { useI18n } from "@/lib/i18n";

export const Route = createFileRoute("/contact")({
  head: () => ({
    meta: [
      { title: "ΛURΛ — Contact" },
      { name: "description", content: "Send a message or book an appointment with ΛURΛ Academy." },
    ],
  }),
  component: ContactPage,
});

function ContactPage() {
  const { t } = useI18n();
  return (
    <>
      <main className="mx-auto max-w-6xl px-5 pb-24 pt-32 sm:px-8 sm:pt-40">
        <div className="grid gap-12 lg:grid-cols-[1fr_1.2fr] lg:gap-16">
          <header>
            <p className="text-[11px] uppercase tracking-[0.5em] text-neutral-600">{t("contact.kicker")}</p>
            <h1 className="mt-5 text-4xl font-semibold leading-[1.05] tracking-tight text-neutral-100 sm:text-5xl">
              {t("contact.title")}
            </h1>
            <p className="mt-6 text-base leading-relaxed text-neutral-400">
              {t("contact.intro")}
            </p>

            <dl className="mt-10 space-y-6 border-t border-white/10 pt-8">
              <div>
                <dt className="text-[11px] uppercase tracking-[0.25em] text-neutral-600">
                  {t("contact.respT")}
                </dt>
                <dd className="mt-2 text-sm text-neutral-300">{t("contact.respV")}</dd>
              </div>
              <div>
                <dt className="text-[11px] uppercase tracking-[0.25em] text-neutral-600">
                  {t("contact.apptT")}
                </dt>
                <dd className="mt-2 text-sm text-neutral-300">
                  {t("contact.apptV")}
                </dd>
              </div>
              <div>
                <dt className="text-[11px] uppercase tracking-[0.25em] text-neutral-600">
                  {t("contact.stuT")}
                </dt>
                <dd className="mt-2 text-sm text-neutral-300">
                  {t("contact.stuV")}
                </dd>
              </div>
            </dl>
          </header>

          <ContactForm />
        </div>
      </main>
      <Footer />
    </>
  );
}