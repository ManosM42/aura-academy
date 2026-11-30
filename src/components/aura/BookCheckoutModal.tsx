// src/components/aura/BookCheckoutModal.tsx
//
// In-app checkout: 1) shipping details  2) Viva secure checkout redirect  3) done.
import { useEffect, useRef, useState } from "react";
import type { FormEvent, ReactNode } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { AlertCircle, ArrowLeft, Check, Loader2, Minus, Plus, ShieldCheck, X } from "lucide-react";
import {
  confirmBookOrder,
  createBookCheckout,
  formatMoney,
  type BookSettings,
} from "@/lib/book";
import { isVivaCheckoutUrl } from "@/lib/create-viva-checkout";
import { CHROME_FILL, ChromeCTA, ChromeText, EASE, fieldClass } from "@/components/aura/chrome";
import { MemberBadge } from "@/components/aura/DiscountPrice";
import { useI18n, type TranslationKey } from "@/lib/i18n";
import { applyPercent } from "@/lib/discounts";
import { getPlan, type PlanId } from "@/lib/plans";

type Step = "details" | "pay" | "done";

const EMPTY = {
  fullName: "",
  email: "",
  phone: "",
  addressLine1: "",
  addressLine2: "",
  city: "",
  region: "",
  postalCode: "",
  country: "Greece",
  notes: "",
};

const STEPS: { key: Step; label: TranslationKey }[] = [
  { key: "details", label: "bc.step1" },
  { key: "pay", label: "bc.step2" },
  { key: "done", label: "bc.step3" },
];

export default function BookCheckoutModal({
  open,
  onClose,
  settings,
  discountPercent = 0,
  planId = null,
}: {
  open: boolean;
  onClose: () => void;
  settings: BookSettings;
  /** Member discount for this visitor (0 for guests / BASIC). Display only: the server decides the real price. */
  discountPercent?: number;
  planId?: PlanId | null;
}) {
  const { t, tc } = useI18n();
  const reduce = useReducedMotion();
  const [step, setStep] = useState<Step>("details");
  const [form, setForm] = useState(EMPTY);
  const [quantity, setQuantity] = useState(1);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [orderId, setOrderId] = useState<string | null>(null);
  const [confirmed, setConfirmed] = useState(false);
  // What the server will really charge, returned by create-book-checkout.
  const [serverQuote, setServerQuote] = useState<{ total: number; percent: number } | null>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  const maxQty = Math.min(10, settings.stock ?? 10);
  const unitCents = applyPercent(settings.price_cents, discountPercent);
  const listSubtotal = settings.price_cents * quantity;
  const subtotal = unitCents * quantity;
  const saving = listSubtotal - subtotal;
  const hasDiscount = discountPercent > 0 && saving > 0;
  const total = subtotal + settings.shipping_cents; // shipping is never discounted
  const payTotal = serverQuote?.total ?? total;
  const payPercent = serverQuote ? serverQuote.percent : discountPercent;
  const planName = tc(getPlan(planId)?.name ?? t("bc.member"));

  // Reset every time it opens
  useEffect(() => {
    if (!open) return;
    setStep("details");
    setForm(EMPTY);
    setQuantity(1);
    setBusy(false);
    setError(null);
    setOrderId(null);
    setServerQuote(null);
    setConfirmed(false);
  }, [open]);

  // Scroll lock + Escape
  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !busy) onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
    };
  }, [open, busy, onClose]);

  function set<K extends keyof typeof EMPTY>(key: K, value: string) {
    setForm((f) => ({ ...f, [key]: value }));
  }

  async function handleDetails(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    setError(null);
    setBusy(true);
    let redirecting = false;
    try {
      const res = await createBookCheckout({ quantity, ...form });
      setOrderId(res.orderId);
      setServerQuote({ total: res.totalCents, percent: res.discountPercent ?? 0 });

      // Viva's payment page cannot be embedded: send the customer there. They come back to
      // /checkout/return, which confirms the payment with Viva before showing anything.
      if (!res.redirectUrl || !isVivaCheckoutUrl(res.redirectUrl)) {
        throw new Error(t("bc.errNoPage"));
      }
      redirecting = true;
      window.location.assign(res.redirectUrl);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      // Keep the button disabled while the browser is leaving for Viva.
      if (!redirecting) setBusy(false);
    }
  }

  // Handle Viva payment redirection trigger
  async function handleVivaPayment() {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const res = await createBookCheckout({ quantity, ...form });
      if (res.redirectUrl && isVivaCheckoutUrl(res.redirectUrl)) {
        window.location.assign(res.redirectUrl);
      } else {
        throw new Error(t("bc.errNoViva"));
      }
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  const stepIndex = STEPS.findIndex((s) => s.key === step);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-label={t("bc.aria")}
          className="fixed inset-0 z-[90] flex items-end justify-center sm:items-center sm:p-6"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.3 }}
        >
          {/* backdrop */}
          <div
            className="absolute inset-0 bg-black/85 backdrop-blur-md"
            onClick={() => !busy && onClose()}
          />

          {/* panel */}
          <motion.div
            ref={panelRef}
            initial={{ opacity: 0, y: 40, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 30, scale: 0.97 }}
            transition={{ duration: 0.55, ease: EASE }}
            className="relative max-h-[94vh] w-full max-w-3xl overflow-y-auto rounded-t-3xl p-px sm:rounded-3xl border border-white/20 bg-gradient-to-b from-[#121316] via-[#090a0c] to-[#040405] shadow-[0_0_120px_rgba(192,202,219,0.15)]"
          >
            <div className="relative rounded-t-[23px] bg-[#09090a] p-5 sm:rounded-[23px] sm:p-8">
              {/* top sheen + ambient glow */}
              <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-32" style={{ background: "linear-gradient(180deg, rgba(255,255,255,0.07), transparent)" }} />
              <motion.div
                aria-hidden
                className="pointer-events-none absolute -top-24 left-1/2 h-64 w-64 -translate-x-1/2 rounded-full bg-white/10 blur-[90px]"
                animate={reduce ? undefined : { opacity: [0.4, 1, 0.4] }}
                transition={{ duration: 6, repeat: Infinity, ease: "easeInOut" }}
              />

              {/* close */}
              <button
                type="button"
                onClick={onClose}
                disabled={busy}
                aria-label={t("bc.close")}
                className="absolute right-4 top-4 z-10 flex size-9 items-center justify-center rounded-full border border-white/15 bg-white/[0.05] text-white/70 outline-none transition-all hover:border-white/50 hover:bg-white/10 hover:text-white hover:shadow-[0_0_20px_rgba(255,255,255,0.25)] focus-visible:ring-2 focus-visible:ring-white/60 disabled:opacity-40"
              >
                <X className="size-4" />
              </button>

              {/* header */}
              <div className="relative">
                <p className="text-[11px] uppercase tracking-[0.4em] text-transparent bg-clip-text bg-gradient-to-r from-slate-300 via-neutral-100 to-slate-400 font-semibold">{t("bc.kicker")}</p>
                <h2 className="mt-2 text-2xl font-extrabold tracking-tight sm:text-3xl">
                  <ChromeText>{settings.title}</ChromeText>
                </h2>

                {/* stepper */}
                <ol className="mt-6 flex items-center gap-2">
                  {STEPS.map((s, i) => {
                    const done = i < stepIndex || step === "done";
                    const on = i === stepIndex;
                    return (
                      <li key={s.key} className="flex flex-1 items-center gap-2 last:flex-none">
                        <span
                          className="flex size-7 shrink-0 items-center justify-center rounded-full text-xs font-bold transition-all duration-500"
                          style={{
                            backgroundImage: done || on ? CHROME_FILL : undefined,
                            background: done || on ? undefined : "rgba(255,255,255,0.06)",
                            color: done || on ? "#0a0a0a" : "rgba(255,255,255,0.4)",
                            boxShadow: on ? "0 0 22px rgba(255,255,255,0.55)" : "none",
                          }}
                        >
                          {done ? <Check className="size-3.5" /> : i + 1}
                        </span>
                        <span className={`hidden text-xs font-semibold sm:block ${on || done ? "text-white" : "text-white/35"}`}>{t(s.label)}</span>
                        {i < STEPS.length - 1 && (
                          <span className="relative mx-1 h-px flex-1 bg-white/10">
                            <motion.span
                              className="absolute inset-y-0 left-0 bg-gradient-to-r from-white/80 to-white/30"
                              initial={false}
                              animate={{ width: i < stepIndex ? "100%" : "0%" }}
                              transition={{ duration: 0.6, ease: EASE }}
                            />
                          </span>
                        )}
                      </li>
                    );
                  })}
                </ol>
              </div>

              {/* body */}
              <div className="relative mt-8">
                <AnimatePresence mode="wait">
                  {/* ------------------------- DETAILS ------------------------- */}
                  {step === "details" && (
                    <motion.form
                      key="details"
                      onSubmit={handleDetails}
                      initial={{ opacity: 0, x: 24 }}
                      animate={{ opacity: 1, x: 0 }}
                      exit={{ opacity: 0, x: -24 }}
                      transition={{ duration: 0.4, ease: EASE }}
                      className="grid gap-8 md:grid-cols-[1.4fr_1fr]"
                    >
                      <div className="space-y-4">
                        <Field label={t("bc.fullName")} required>
                          <input required autoFocus autoComplete="name" className={fieldClass} value={form.fullName} onChange={(e) => set("fullName", e.target.value)} placeholder={t("bc.fullNamePh")} />
                        </Field>
                        <div className="grid gap-4 sm:grid-cols-2">
                          <Field label={t("bc.email")} required>
                            <input required type="email" autoComplete="email" className={fieldClass} value={form.email} onChange={(e) => set("email", e.target.value)} placeholder="you@email.com" />
                          </Field>
                          <Field label={t("bc.phone")} required>
                            <input required type="tel" autoComplete="tel" className={fieldClass} value={form.phone} onChange={(e) => set("phone", e.target.value)} placeholder="+30 ..." />
                          </Field>
                        </div>
                        <Field label={t("bc.address")} required>
                          <input required autoComplete="address-line1" className={fieldClass} value={form.addressLine1} onChange={(e) => set("addressLine1", e.target.value)} placeholder={t("bc.addressPh")} />
                        </Field>
                        <Field label={t("bc.apt")}>
                          <input autoComplete="address-line2" className={fieldClass} value={form.addressLine2} onChange={(e) => set("addressLine2", e.target.value)} placeholder="Optional" />
                        </Field>
                        <div className="grid gap-4 sm:grid-cols-2">
                          <Field label={t("bc.city")} required>
                            <input required autoComplete="address-level2" className={fieldClass} value={form.city} onChange={(e) => set("city", e.target.value)} />
                          </Field>
                          <Field label={t("bc.region")}>
                            <input autoComplete="address-level1" className={fieldClass} value={form.region} onChange={(e) => set("region", e.target.value)} placeholder="Optional" />
                          </Field>
                        </div>
                        <div className="grid gap-4 sm:grid-cols-2">
                          <Field label={t("bc.postal")} required>
                            <input required autoComplete="postal-code" className={fieldClass} value={form.postalCode} onChange={(e) => set("postalCode", e.target.value)} />
                          </Field>
                          <Field label={t("bc.country")} required>
                            <input required autoComplete="country-name" className={fieldClass} value={form.country} onChange={(e) => set("country", e.target.value)} />
                          </Field>
                        </div>
                        <Field label={t("bc.notes")}>
                          <textarea rows={2} className={fieldClass} value={form.notes} onChange={(e) => set("notes", e.target.value)} placeholder={t("bc.notesPh")} />
                        </Field>
                      </div>

                      {/* summary */}
                      <div className="md:sticky md:top-0 md:self-start">
                        <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-5">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <p className="text-xs font-semibold uppercase tracking-[0.3em] text-white/50">Summary</p>
                            {hasDiscount && <MemberBadge planId={planId} percent={discountPercent} />}
                          </div>

                          <div className="mt-4 flex items-center justify-between">
                            <span className="text-sm text-white/80">{t("bc.qty")}</span>
                            <div className="flex items-center gap-1 rounded-full border border-white/15 bg-black/50 p-1">
                              <QtyBtn label={t("bc.dec")} disabled={quantity <= 1} onClick={() => setQuantity((q) => Math.max(1, q - 1))}><Minus className="size-3.5" /></QtyBtn>
                              <AnimatePresence mode="popLayout" initial={false}>
                                <motion.span key={quantity} initial={{ y: 8, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: -8, opacity: 0 }} transition={{ duration: 0.2 }} className="w-8 text-center text-sm font-bold text-white">
                                  {quantity}
                                </motion.span>
                              </AnimatePresence>
                              <QtyBtn label={t("bc.inc")} disabled={quantity >= maxQty} onClick={() => setQuantity((q) => Math.min(maxQty, q + 1))}><Plus className="size-3.5" /></QtyBtn>
                            </div>
                          </div>

                          <dl className="mt-5 space-y-2.5 border-t border-white/10 pt-4 text-sm">
                            <Row
                              label={t("bc.bookX", { n: quantity })}
                              value={
                                hasDiscount ? (
                                  <s className="font-normal text-white/40 decoration-white/40">
                                    {formatMoney(listSubtotal, settings.currency)}
                                  </s>
                                ) : (
                                  formatMoney(subtotal, settings.currency)
                                )
                              }
                            />
                            {hasDiscount && (
                              <Row
                                label={t("bc.memberPrice", { name: planName })}
                                value={
                                  <span
                                    className="font-bold drop-shadow-[0_0_14px_rgba(255,255,255,0.4)]"
                                    style={{
                                      backgroundImage: CHROME_FILL,
                                      WebkitBackgroundClip: "text",
                                      backgroundClip: "text",
                                      WebkitTextFillColor: "transparent",
                                    }}
                                  >
                                    {formatMoney(subtotal, settings.currency)}
                                  </span>
                                }
                              />
                            )}
                            <Row label={t("bc.shipping")} value={settings.shipping_cents > 0 ? formatMoney(settings.shipping_cents, settings.currency) : t("bc.free")} />
                          </dl>

                          <div className="mt-4 flex items-baseline justify-between border-t border-white/10 pt-4">
                            <span className="text-sm text-white/70">{t("bc.total")}</span>
                            <motion.span key={total} initial={{ scale: 1.15, opacity: 0.5 }} animate={{ scale: 1, opacity: 1 }} className="text-2xl font-extrabold text-white drop-shadow-[0_0_18px_rgba(255,255,255,0.5)]">
                              {formatMoney(total, settings.currency)}
                            </motion.span>
                          </div>
                        </div>

                        {error && (
                          <p role="alert" className="mt-4 flex items-start gap-2 rounded-xl border border-white/20 bg-white/[0.05] p-3 text-sm text-white/85">
                            <AlertCircle className="mt-0.5 size-4 shrink-0" />
                            {error}
                          </p>
                        )}

                        <div className="relative group mt-5">
                          <div className="absolute -inset-0.5 rounded-full bg-gradient-to-r from-white via-slate-300 to-slate-500 opacity-75 blur-md transition duration-500 group-hover:opacity-100" />
                          <ChromeCTA type="submit" disabled={busy} className="relative w-full">
                            {busy ? <Loader2 className="size-4 animate-spin" /> : <ShieldCheck className="size-4" />}
                            {busy ? t("bc.redirecting") : t("bc.continue")}
                          </ChromeCTA>
                        </div>
                        <p className="mt-3 text-center text-[11px] text-white/35">{t("bc.secure")}</p>
                      </div>
                    </motion.form>
                  )}

                  {/* -------------------------- PAY --------------------------- */}
                  {step === "pay" && (
                    <motion.div
                      key="pay"
                      initial={{ opacity: 0, x: 24 }}
                      animate={{ opacity: 1, x: 0 }}
                      exit={{ opacity: 0, x: -24 }}
                      transition={{ duration: 0.4, ease: EASE }}
                      className="py-12 text-center"
                    >
                      <div className="mb-6 flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/[0.03] px-4 py-3 max-w-md mx-auto">
                        <span className="text-sm text-white/70">
                          {t("bc.summary", { n: quantity, city: form.city })}
                        </span>
                        <span className="flex flex-col items-end gap-1.5">
                          {payPercent > 0 && <MemberBadge planId={planId} percent={payPercent} />}
                          <span className="text-lg font-extrabold text-white">{formatMoney(payTotal, settings.currency)}</span>
                        </span>
                      </div>
                      
                      <p className="max-w-md mx-auto text-sm leading-relaxed text-slate-300 mb-6">
                        {t("bc.redirectText")} <strong className="text-white font-medium">Viva.com</strong> {t("bc.redirectEnd")}
                      </p>

                      <div className="relative group max-w-xs mx-auto">
                        <div className="absolute -inset-0.5 rounded-full bg-gradient-to-r from-white via-slate-300 to-slate-500 opacity-75 blur-md transition duration-500 group-hover:opacity-100" />
                        <button
                          type="button"
                          onClick={() => void handleVivaPayment()}
                          disabled={busy}
                          className="relative flex items-center justify-center gap-3 w-full rounded-full bg-gradient-to-r from-white via-slate-100 to-slate-300 px-7 py-3.5 text-xs font-bold uppercase tracking-[0.25em] text-black shadow-[0_0_30px_rgba(255,255,255,0.4)] transition-all hover:scale-[1.02]"
                        >
                          {busy ? <Loader2 className="size-4 animate-spin text-black" /> : <ShieldCheck className="size-4 text-black" />}
                          <span>{busy ? t("bc.moving") : t("bc.payViva")}</span>
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={() => { setStep("details"); setOrderId(null); }}
                        className="mt-6 inline-flex items-center gap-2 text-xs text-white/50 outline-none transition-colors hover:text-white focus-visible:text-white"
                      >
                        <ArrowLeft className="size-3.5" /> {t("bc.edit")}
                      </button>
                    </motion.div>
                  )}

                  {/* -------------------------- DONE -------------------------- */}
                  {step === "done" && (
                    <motion.div
                      key="done"
                      initial={{ opacity: 0, scale: 0.96 }}
                      animate={{ opacity: 1, scale: 1 }}
                      transition={{ duration: 0.6, ease: EASE }}
                      className="py-8 text-center"
                    >
                      <div className="relative mx-auto mb-6 flex size-24 items-center justify-center">
                        {!reduce && (
                          <motion.span
                            aria-hidden
                            className="absolute inset-0 rounded-full border border-white/60"
                            animate={{ scale: [1, 1.8], opacity: [0.6, 0] }}
                            transition={{ duration: 2, repeat: Infinity, ease: "easeOut" }}
                          />
                        )}
                        <motion.span
                          initial={{ scale: 0 }}
                          animate={{ scale: 1 }}
                          transition={{ type: "spring", stiffness: 220, damping: 14, delay: 0.1 }}
                          className="flex size-20 items-center justify-center rounded-full text-neutral-950"
                          style={{ backgroundImage: CHROME_FILL, boxShadow: "0 0 50px rgba(255,255,255,0.6), inset 0 1px 0 rgba(255,255,255,0.95)" }}
                        >
                          <Check className="size-9" strokeWidth={3} />
                        </motion.span>
                      </div>
                      <h3 className="text-2xl font-extrabold sm:text-3xl"><ChromeText>{t("bc.received")}</ChromeText></h3>
                      <p className="mx-auto mt-4 max-w-md text-sm leading-relaxed text-white/60">
                        {t("bc.thanks", { name: form.fullName.split(" ")[0] || t("bc.friend") })}{" "}
                        <span className="text-white">{form.addressLine1}, {form.city}</span>. {t("bc.contactAt")}{" "}
                        <span className="text-white">{form.email}</span> {t("bc.aboutDelivery")}
                      </p>
                      <p className="mt-3 text-xs text-white/35">
                        {confirmed ? t("bc.confirmed") : t("bc.confirming")}
                      </p>
                      <ChromeCTA type="button" onClick={onClose} className="mt-8">{t("bc.done")}</ChromeCTA>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

function Field({ label, required, children }: { label: string; required?: boolean; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.2em] text-white/45">
        {label}
        {required && <span className="text-white/70"> *</span>}
      </span>
      {children}
    </label>
  );
}

function Row({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="flex items-center justify-between">
      <dt className="text-white/55">{label}</dt>
      <dd className="font-medium text-white">{value}</dd>
    </div>
  );
}

function QtyBtn({ children, onClick, disabled, label }: { children: ReactNode; onClick: () => void; disabled?: boolean; label: string }) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      disabled={disabled}
      className="flex size-7 items-center justify-center rounded-full text-white/80 outline-none transition-all hover:bg-white/15 hover:text-white focus-visible:ring-2 focus-visible:ring-white/60 disabled:opacity-30"
    >
      {children}
    </button>
  );
}