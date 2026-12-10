import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useI18n } from "@/lib/i18n";

/**
 * Cinematic intro for the Challenges page.
 *
 * A trophy outline is drawn in chrome silver as ONE continuous line (it retraces itself at the
 * handles, like a snake). The page behind stays visible but blacked out; when the line closes,
 * the cup glows, the black lifts and the page fades in.
 *
 * `onReveal` fires when the black starts to lift (the page should start fading in then);
 * `onDone` fires when the overlay is gone. Reduced motion: no animation, both fire immediately.
 */

// One continuous path: rim -> right bowl -> stem -> base -> left bowl -> back to the rim,
// then both handles (drawn out and back) so the line never lifts.
const TROPHY_PATH =
  "M 70 38 L 170 38 " +
  "C 170 96 154 136 132 148 L 132 196 L 168 206 L 168 238 L 72 238 L 72 206 L 108 196 L 108 148 " +
  "C 86 136 70 96 70 38 " +
  "L 70 54 C 30 52 24 108 79 112 C 24 108 30 52 70 54 " +
  "L 70 38 L 170 38 L 170 54 C 210 52 216 108 161 112 C 216 108 210 52 170 54";

const FILL_PATH =
  "M 70 38 L 170 38 C 170 96 154 136 132 148 L 132 196 L 168 206 L 168 238 L 72 238 L 72 206 L 108 196 L 108 148 C 86 136 70 96 70 38 Z";

const DRAW_MS = 3600;
const GLOW_MS = 700;
const EXIT_MS = 900;

type Phase = "draw" | "glow" | "exit";

export default function TrophyIntro({ onReveal, onDone }: { onReveal: () => void; onDone: () => void }) {
  const { t } = useI18n();
  const [phase, setPhase] = useState<Phase>("draw");
  const [canSkip, setCanSkip] = useState(false);
  const revealed = useRef(false);
  const finished = useRef(false);
  const timers = useRef<number[]>([]);

  const reveal = useCallback(() => {
    if (revealed.current) return;
    revealed.current = true;
    onReveal();
  }, [onReveal]);

  const finish = useCallback(() => {
    if (finished.current) return;
    finished.current = true;
    reveal();
    onDone();
  }, [reveal, onDone]);

  const skip = useCallback(() => {
    timers.current.forEach(window.clearTimeout);
    timers.current = [];
    setPhase("exit");
    reveal();
    timers.current.push(window.setTimeout(finish, 520));
  }, [reveal, finish]);

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      finish();
      return;
    }
    const at = (ms: number, fn: () => void) => timers.current.push(window.setTimeout(fn, ms));
    at(900, () => setCanSkip(true));
    at(DRAW_MS, () => setPhase("glow"));
    at(DRAW_MS + GLOW_MS, () => {
      setPhase("exit");
      reveal();
    });
    at(DRAW_MS + GLOW_MS + EXIT_MS, finish);
    return () => timers.current.forEach(window.clearTimeout);
  }, [finish, reveal]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" || e.key === "Enter" || e.key === " ") skip();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [skip]);

  return createPortal(
    <div
      className={`chi-overlay chi-${phase}`}
      role="presentation"
      aria-hidden
      onClick={canSkip ? skip : undefined}
    >
      <style>{INTRO_CSS}</style>
      <div className="chi-stage">
        <svg className="chi-svg" viewBox="0 0 240 280" fill="none" aria-hidden>
          <defs>
            <linearGradient id="chi-metal" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#ffffff" />
              <stop offset=".35" stopColor="#d5dce6" />
              <stop offset=".55" stopColor="#8a94a4" />
              <stop offset=".78" stopColor="#eef2f7" />
              <stop offset="1" stopColor="#ffffff" />
            </linearGradient>
            <filter id="chi-glow" x="-40%" y="-40%" width="180%" height="180%">
              <feGaussianBlur stdDeviation="3.2" result="b" />
              <feMerge>
                <feMergeNode in="b" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>

          {/* faint guide so the viewer reads the shape while it is being drawn */}
          <path d={TROPHY_PATH} className="chi-ghost" pathLength={1} />
          {/* the metal fills in softly once the line has closed */}
          <path d={FILL_PATH} className="chi-fill" fill="url(#chi-metal)" />
          {/* the trail */}
          <path d={TROPHY_PATH} className="chi-trail" pathLength={1} stroke="url(#chi-metal)" filter="url(#chi-glow)" />
          {/* the bright head of the snake */}
          <path d={TROPHY_PATH} className="chi-head" pathLength={1} filter="url(#chi-glow)" />
        </svg>
        <p className="chi-word">{t("ch2.introWord")}</p>
        <div className="chi-bar" aria-hidden>
          <i />
        </div>
      </div>
      {canSkip && phase === "draw" && <span className="chi-skip">{t("ch2.skip")}</span>}
    </div>,
    document.body,
  );
}

const INTRO_CSS = `
.chi-overlay {
  position: fixed; inset: 0; z-index: 400; display: grid; place-items: center; cursor: pointer;
  background: rgba(2, 2, 3, 0.94);
  transition: opacity ${EXIT_MS}ms ease, backdrop-filter ${EXIT_MS}ms ease;
  backdrop-filter: blur(2px);
}
.chi-exit { opacity: 0; pointer-events: none; backdrop-filter: blur(0); }
.chi-stage { display: flex; flex-direction: column; align-items: center; gap: 1.6rem; }
.chi-svg { width: min(58vw, 290px); height: auto; overflow: visible; }

.chi-ghost { stroke: rgba(226,232,240,.07); stroke-width: 1.2; stroke-linecap: round; stroke-linejoin: round; }
.chi-trail, .chi-head { stroke-linecap: round; stroke-linejoin: round; }
.chi-trail {
  stroke-width: 2.2; stroke-dasharray: 1; stroke-dashoffset: 1;
  animation: chiDraw ${DRAW_MS}ms cubic-bezier(.62,.02,.28,1) forwards;
}
.chi-head {
  stroke: #ffffff; stroke-width: 3.4; stroke-dasharray: .035 2; stroke-dashoffset: .035;
  animation: chiHead ${DRAW_MS}ms cubic-bezier(.62,.02,.28,1) forwards;
}
@keyframes chiDraw { to { stroke-dashoffset: 0; } }
@keyframes chiHead { 0% { stroke-dashoffset: .035; opacity: 1; } 96% { opacity: 1; } 100% { stroke-dashoffset: -.965; opacity: 0; } }

.chi-fill { opacity: 0; }
.chi-glow .chi-fill, .chi-exit .chi-fill { opacity: .11; transition: opacity ${GLOW_MS}ms ease; }
.chi-glow .chi-svg, .chi-exit .chi-svg { animation: chiPulse ${GLOW_MS + EXIT_MS}ms ease-out both; }
@keyframes chiPulse {
  0% { filter: drop-shadow(0 0 4px rgba(225,233,246,.4)); transform: scale(1); }
  45% { filter: drop-shadow(0 0 38px rgba(240,245,255,.95)); transform: scale(1.025); }
  100% { filter: drop-shadow(0 0 22px rgba(225,233,246,.3)); transform: scale(1.06); }
}

.chi-word {
  margin: 0; font: 600 10.5px/1 "Manrope", system-ui, sans-serif; letter-spacing: .55em; text-transform: uppercase;
  color: rgba(226,232,240,.0); padding-left: .55em;
  animation: chiWord 1.6s ease ${Math.round(DRAW_MS * 0.55)}ms forwards;
}
@keyframes chiWord { to { color: rgba(226,232,240,.62); } }
.chi-bar { width: 140px; height: 1px; background: rgba(226,232,240,.12); overflow: hidden; }
.chi-bar > i { display: block; height: 100%; background: linear-gradient(90deg, transparent, #fff, transparent); transform: translateX(-100%); animation: chiBar ${DRAW_MS}ms linear forwards; }
@keyframes chiBar { to { transform: translateX(0); } }

.chi-skip {
  position: absolute; bottom: 2.2rem; font: 600 10px/1 "Manrope", system-ui, sans-serif; letter-spacing: .3em; text-transform: uppercase;
  color: rgba(226,232,240,.4); animation: chiSkip .6s ease both;
}
@keyframes chiSkip { from { opacity: 0; } }
@media (prefers-reduced-motion: reduce) { .chi-overlay { display: none; } }
`;
