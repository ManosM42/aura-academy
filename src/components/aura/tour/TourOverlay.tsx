import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useI18n, type TranslationKey } from "@/lib/i18n";
import { NAV_BLURBS } from "@/lib/tour/tours";
import type { TourStep } from "@/lib/tour/types";
import { findTarget, measure, placePopup, prefersReducedMotion, sameBox, type Box } from "./geometry";

interface Props {
  step: TourStep;
  index: number;
  total: number;
  onNext: () => void;
  onPrev: () => void;
  onSkip: () => void;
}

const RADIUS = 14;

/** The destinations the menu really shows right now, read from the live DOM. */
function readNavLinks(): { href: string; label: string }[] {
  return Array.from(document.querySelectorAll<HTMLElement>("#aura-nav-panel [data-nav-link]")).map((el) => ({
    href: el.getAttribute("data-nav-link") ?? "",
    label: (el.textContent ?? "").replace("→", "").replace(/\s+/g, " ").trim(),
  }));
}

export function TourOverlay({ step, index, total, onNext, onPrev, onSkip }: Props) {
  const { t } = useI18n();
  const titleId = useId();
  const bodyId = useId();
  const popupRef = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState<Box | null>(null);
  const [size, setSize] = useState({ width: 360, height: 200 });
  const reduce = useMemo(() => prefersReducedMotion(), []);
  const pad = step.padding ?? 10;
  const isLast = index === total - 1;

  // Follow the real element on every frame while this step is showing (scroll, resize, layout shifts).
  useEffect(() => {
    if (!step.target) {
      setBox(null);
      return;
    }
    let raf = 0;
    let el = findTarget(step.target);
    const loop = () => {
      if (!el || !el.isConnected) el = step.target ? findTarget(step.target) : null;
      const next = el ? measure(el) : null;
      setBox((prev) => (sameBox(prev, next) ? prev : next));
      raf = requestAnimationFrame(loop);
    };
    loop();
    return () => cancelAnimationFrame(raf);
  }, [step.target, step.id]);

  // Measure the card so it can be placed without covering the highlighted element.
  useLayoutEffect(() => {
    const node = popupRef.current;
    if (!node) return;
    const update = () => setSize({ width: node.offsetWidth, height: node.offsetHeight });
    update();
    const ro = new ResizeObserver(update);
    ro.observe(node);
    return () => ro.disconnect();
  }, [step.id]);

  // Move focus into the card for keyboard and screen-reader users.
  useEffect(() => {
    popupRef.current?.focus({ preventScroll: true });
  }, [step.id]);

  // Keyboard: arrows move, Escape skips, Tab stays inside the card.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onSkip();
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        onNext();
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        if (index > 0) onPrev();
      } else if (e.key === "Tab") {
        const focusables = popupRef.current?.querySelectorAll<HTMLElement>("button");
        if (!focusables || focusables.length === 0) return;
        const first = focusables[0]!;
        const last = focusables[focusables.length - 1]!;
        const active = document.activeElement;
        if (e.shiftKey && (active === first || active === popupRef.current)) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && active === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [index, onNext, onPrev, onSkip]);

  const placement = placePopup(box, size, step.placement ?? "auto", pad);
  const navLinks = step.extra === "nav-links" ? readNavLinks() : [];
  const hole = box
    ? {
        x: box.left - pad,
        y: box.top - pad,
        w: box.width + pad * 2,
        // A docked card must never sit on top of the highlighted area: end the window where the card starts.
        h: Math.max(
          40,
          placement.docked ? Math.min(box.height + pad * 2, placement.top - 10 - (box.top - pad)) : box.height + pad * 2,
        ),
      }
    : null;
  const ease = reduce ? undefined : "x 280ms ease, y 280ms ease, width 280ms ease, height 280ms ease";

  const popupStyle: React.CSSProperties = placement.docked
    ? {
        position: "fixed",
        left: 12,
        right: 12,
        bottom: "calc(12px + env(safe-area-inset-bottom, 0px))",
        width: "auto",
        maxWidth: 480,
        marginInline: "auto",
      }
    : { position: "fixed", top: placement.top, left: placement.left, width: "min(380px, calc(100vw - 24px))" };

  return createPortal(
    <div className="fixed inset-0 z-[1000]" data-tour-overlay>
      {/* Dim everything, leave a clear window around the real element. */}
      <svg className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden>
        <defs>
          <mask id="aura-tour-mask">
            <rect width="100%" height="100%" fill="white" />
            {hole && (
              <rect
                x={hole.x}
                y={hole.y}
                width={hole.w}
                height={hole.h}
                rx={RADIUS}
                fill="black"
                style={{ transition: ease }}
              />
            )}
          </mask>
        </defs>
        <rect width="100%" height="100%" fill="rgba(2,2,3,0.8)" mask="url(#aura-tour-mask)" />
        {hole && (
          <rect
            x={hole.x}
            y={hole.y}
            width={hole.w}
            height={hole.h}
            rx={RADIUS}
            fill="none"
            stroke="rgba(226,232,240,0.6)"
            strokeWidth={1.5}
            style={{ transition: ease }}
          />
        )}
      </svg>

      {/* Keeps the page underneath from being clicked while the tour is open. */}
      <div className="absolute inset-0" aria-hidden onClick={(e) => e.stopPropagation()} />

      <div
        ref={popupRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={bodyId}
        aria-label={t("tour.ui.dialog")}
        tabIndex={-1}
        style={popupStyle}
        className="rounded-2xl border border-white/12 bg-[#0b0b0c] p-5 text-left shadow-[0_24px_80px_-12px_rgba(0,0,0,0.9)] outline-none sm:p-6"
      >
        <span
          aria-hidden
          className="absolute inset-x-6 top-0 h-px bg-gradient-to-r from-transparent via-white/45 to-transparent"
        />

        {total > 1 && (
          <div className="mb-4 flex items-center justify-between gap-4">
            <div className="flex flex-1 gap-1" aria-hidden>
              {Array.from({ length: total }, (_, i) => (
                <span
                  key={i}
                  className={`h-[3px] flex-1 rounded-full ${i <= index ? "bg-zinc-200" : "bg-white/12"}`}
                />
              ))}
            </div>
            <span className="shrink-0 text-[11px] tabular-nums tracking-wide text-zinc-500">
              {t("tour.ui.progress", { n: index + 1, total })}
            </span>
          </div>
        )}

        <h2 id={titleId} className="font-aura text-lg font-semibold tracking-tight text-white sm:text-xl">
          {t(step.title)}
        </h2>
        <p id={bodyId} className="mt-2 text-sm leading-relaxed text-zinc-400">
          {t(step.body)}
        </p>

        {navLinks.length > 0 && (
          <ul className="mt-3 max-h-40 space-y-1.5 overflow-y-auto pr-1 text-[13px] leading-snug">
            {navLinks.map((l) => {
              const blurb = NAV_BLURBS[l.href];
              return (
                <li key={l.href} className="flex gap-2">
                  <span className="shrink-0 font-medium text-zinc-100">{l.label}</span>
                  {blurb && <span className="text-zinc-500">— {t(blurb as TranslationKey)}</span>}
                </li>
              );
            })}
          </ul>
        )}

        <div className="mt-5 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={onSkip}
            className="rounded-full px-1 py-2 text-xs text-zinc-500 underline-offset-4 transition-colors hover:text-zinc-200 hover:underline focus-visible:outline focus-visible:outline-1 focus-visible:outline-white/40"
          >
            {t("tour.ui.skip")}
          </button>
          <div className="flex items-center gap-2">
            {index > 0 && (
              <button
                type="button"
                onClick={onPrev}
                className="rounded-full border border-white/15 px-4 py-2.5 text-sm text-zinc-300 transition-colors hover:border-white/35 hover:text-white focus-visible:outline focus-visible:outline-1 focus-visible:outline-white/40"
              >
                {t("tour.ui.back")}
              </button>
            )}
            <button
              type="button"
              onClick={onNext}
              className="rounded-full bg-zinc-100 px-5 py-2.5 text-sm font-medium text-black transition-colors hover:bg-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
            >
              {step.nextLabel ? t(step.nextLabel) : isLast ? t("tour.ui.finish") : t("tour.ui.next")}
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
