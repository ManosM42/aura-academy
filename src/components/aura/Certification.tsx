import { useState } from "react";
import {
  motion,
  useMotionValue,
  useSpring,
  useTransform,
  useReducedMotion,
} from "motion/react";
import ChromeButton from "./ChromeButton";
import certFrontImg from "../assets/certification2.jpg";
import certBackImg from "../assets/certification1.jpg";

export default function Certification() {
  const shouldReduceMotion = useReducedMotion();
  // Even steps show front (0°, 360°...), odd steps show back (180°, 540°...)
  const [flipStep, setFlipStep] = useState(0);

  // Subtle interactive 3D tilt tracking on pointer move
  const mouseX = useMotionValue(0);
  const mouseY = useMotionValue(0);

  const springConfig = { stiffness: 210, damping: 24, mass: 0.65 };
  const rotateX = useSpring(
    useTransform(mouseY, [-0.5, 0.5], [10, -10]),
    springConfig
  );
  const tiltY = useSpring(
    useTransform(mouseX, [-0.5, 0.5], [-10, 10]),
    springConfig
  );

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (shouldReduceMotion) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const xPct = (e.clientX - rect.left) / rect.width - 0.5;
    const yPct = (e.clientY - rect.top) / rect.height - 0.5;
    mouseX.set(xPct);
    mouseY.set(yPct);
  };

  const handlePointerLeave = () => {
    mouseX.set(0);
    mouseY.set(0);
  };

  const handleFlip = () => {
    setFlipStep((prev) => prev + 1);
  };

  const isBackShowing = flipStep % 2 === 1;

  // Sculpted chrome silver frame styling
  const chromeFrameStyle: React.CSSProperties = {
    background:
      "linear-gradient(135deg, #f4f7fa 0%, #8f98a3 20%, #e6ebf0 45%, #5b636e 72%, #d8dee6 90%, #7d8691 100%)",
    boxShadow:
      "inset 0 1.5px 2px rgba(255, 255, 255, 0.9), inset 0 -2px 4px rgba(15, 20, 28, 0.85), 0 26px 55px -12px rgba(0, 0, 0, 0.92), 0 0 42px -10px rgba(210, 224, 240, 0.28)",
  };

  return (
    <section
      id="certification"
      className="relative mx-auto max-w-6xl overflow-hidden px-6 py-32"
    >
      {/* Ambient Dark-Chrome Backdrop Glow */}
      <motion.div
        aria-hidden="true"
        animate={
          shouldReduceMotion
            ? undefined
            : {
                opacity: [0.35, 0.6, 0.35],
                scale: [0.96, 1.05, 0.96],
              }
        }
        transition={{
          duration: 6.5,
          repeat: Infinity,
          ease: "easeInOut",
        }}
        className="pointer-events-none absolute right-0 top-1/2 -z-10 h-[420px] w-[420px] -translate-y-1/2 rounded-full bg-gradient-to-tr from-slate-400/15 via-white/10 to-zinc-500/10 blur-3xl"
      />

      <div className="grid items-center gap-14 lg:grid-cols-12">
        {/* Left Column: Copy & Value Proposition */}
        <motion.div
          initial={{ opacity: 0, x: -30 }}
          whileInView={{ opacity: 1, x: 0 }}
          viewport={{ once: true, margin: "-100px" }}
          transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1] }}
          className="lg:col-span-6"
        >
          <span className="font-aura text-xs uppercase tracking-[0.5em] text-aura-text-muted">
            Prestige, Verified
          </span>
          <h2 className="chrome-text font-aura mt-4 text-4xl font-extrabold tracking-tight md:text-5xl">
            CERTIFICATION.
          </h2>
          <p className="font-aura mt-6 text-sm leading-relaxed text-aura-text-secondary">
            Every credential is issued with a unique, officially traceable
            verification ID — a mark of mastery built to the standard of luxury
            credentials, not participation certificates.
          </p>

          {/* Skill Tree & Complimentary Shipping Callout */}
          <div className="relative mt-6 overflow-hidden rounded-xl border border-white/15 bg-gradient-to-br from-white/[0.06] via-white/[0.02] to-transparent p-4 shadow-[0_0_30px_-15px_rgba(220,232,245,0.25)] backdrop-blur-md">
            <div className="chrome-line absolute left-4 right-4 top-0 h-px opacity-70" />
            <p className="font-aura text-xs uppercase tracking-[0.25em] text-aura-text">
              From Digital Mastery to Tangible Prestige
            </p>
            <p className="font-aura mt-2 text-sm leading-relaxed text-aura-text-secondary">
              Conquer the entire mastery skill tree to unlock your bespoke
              physical credential — crafted on heavyweight archival stock and
              delivered directly to your doorstep, with complimentary shipping
              covered entirely by us.
            </p>
          </div>

          <div className="mt-8">
            <ChromeButton>Claim Your Credential</ChromeButton>
          </div>
        </motion.div>

        {/* Right Column: Floating 3D Chrome-Framed Certificate Canvas */}
        <motion.div
          initial={{ opacity: 0, scale: 0.94, y: 30 }}
          whileInView={{ opacity: 1, scale: 1, y: 0 }}
          viewport={{ once: true, margin: "-100px" }}
          transition={{ duration: 1, delay: 0.15, ease: [0.22, 1, 0.36, 1] }}
          className="flex w-full flex-col items-center justify-center lg:col-span-6"
        >
          {/* Ambient Levitation Wrapper */}
          <motion.div
            animate={
              shouldReduceMotion
                ? undefined
                : {
                    y: [-8, 8, -8],
                  }
            }
            transition={{
              duration: 5.5,
              repeat: Infinity,
              ease: "easeInOut",
            }}
            onPointerMove={handlePointerMove}
            onPointerLeave={handlePointerLeave}
            onClick={handleFlip}
            role="button"
            tabIndex={0}
            aria-label={`Chrome-framed physical certificate showing ${
              isBackShowing ? "back" : "front"
            } side. Click to rotate 180 degrees.`}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                handleFlip();
              }
            }}
            style={{ perspective: 1400 }}
            className="group relative w-full max-w-[390px] cursor-pointer select-none sm:max-w-[430px]"
          >
            {/* Floating Chrome & Shadow Aura Below Frame */}
            <motion.div
              animate={
                shouldReduceMotion
                  ? undefined
                  : {
                      scale: [0.92, 1.06, 0.92],
                      opacity: [0.45, 0.75, 0.45],
                    }
              }
              transition={{
                duration: 5.5,
                repeat: Infinity,
                ease: "easeInOut",
              }}
              className="pointer-events-none absolute -bottom-8 left-1/2 h-6 w-4/5 -translate-x-1/2 rounded-full bg-gradient-to-r from-slate-300/20 via-white/30 to-slate-300/20 blur-xl"
            />

            {/* Pointer Tilt Layer */}
            <motion.div
              style={{
                rotateX: shouldReduceMotion ? 0 : rotateX,
                rotateY: shouldReduceMotion ? 0 : tiltY,
                transformStyle: "preserve-3d",
              }}
              className="w-full"
            >
              {/* 360-Degree Flip Layer (0° -> 180° -> 360°) */}
              <motion.div
                animate={{ rotateY: flipStep * 180 }}
                transition={{
                  duration: 0.85,
                  ease: [0.22, 1, 0.36, 1],
                }}
                style={{ transformStyle: "preserve-3d" }}
                className="relative w-full"
              >
                {/* FRONT FACE: certification2.jpg inside Chrome Silver Frame */}
                <div
                  style={{
                    backfaceVisibility: "hidden",
                    ...chromeFrameStyle,
                  }}
                  className="relative rounded-md p-[11px] transition-shadow duration-500 group-hover:shadow-[inset_0_1.5px_2px_rgba(255,255,255,0.95),0_28px_60px_-10px_rgba(0,0,0,0.95),0_0_55px_-6px_rgba(226,236,248,0.42)] sm:p-3.5"
                >
                  {/* Precision Mitered Corner Accents */}
                  <span className="pointer-events-none absolute left-1.5 top-1.5 h-3 w-3 border-l border-t border-white/80" />
                  <span className="pointer-events-none absolute right-1.5 top-1.5 h-3 w-3 border-r border-t border-white/80" />
                  <span className="pointer-events-none absolute bottom-1.5 left-1.5 h-3 w-3 border-b border-l border-slate-900/70" />
                  <span className="pointer-events-none absolute bottom-1.5 right-1.5 h-3 w-3 border-b border-r border-slate-900/70" />

                  {/* Inner Metallic Bevel & Full Uncropped Image */}
                  <div className="relative overflow-hidden rounded-[3px] border border-white/30 bg-[#0d1015] shadow-[inset_0_2px_10px_rgba(0,0,0,0.9)]">
                    <img
                      src={certFrontImg}
                      alt="Aura Academy Official Physical Certificate — Front"
                      className="block h-auto w-full object-contain transition-transform duration-500 group-hover:scale-[1.015]"
                    />
                    {/* Animated Chrome Reflection Sweep */}
                    <motion.div
                      aria-hidden="true"
                      animate={
                        shouldReduceMotion
                          ? undefined
                          : {
                              x: ["-140%", "220%"],
                            }
                      }
                      transition={{
                        duration: 5.5,
                        repeat: Infinity,
                        repeatDelay: 2.5,
                        ease: "easeInOut",
                      }}
                      className="pointer-events-none absolute inset-y-0 w-1/3 -skew-x-12 bg-gradient-to-r from-transparent via-white/15 to-transparent"
                    />
                  </div>
                </div>

                {/* BACK FACE: certification1.jpg inside Matching Chrome Silver Frame */}
                <div
                  style={{
                    backfaceVisibility: "hidden",
                    transform: "rotateY(180deg)",
                    ...chromeFrameStyle,
                  }}
                  className="absolute inset-0 flex flex-col justify-center rounded-md p-[11px] sm:p-3.5"
                >
                  {/* Precision Mitered Corner Accents */}
                  <span className="pointer-events-none absolute left-1.5 top-1.5 h-3 w-3 border-l border-t border-white/80" />
                  <span className="pointer-events-none absolute right-1.5 top-1.5 h-3 w-3 border-r border-t border-white/80" />
                  <span className="pointer-events-none absolute bottom-1.5 left-1.5 h-3 w-3 border-b border-l border-slate-900/70" />
                  <span className="pointer-events-none absolute bottom-1.5 right-1.5 h-3 w-3 border-b border-r border-slate-900/70" />

                  {/* Inner Metallic Bevel & Full Uncropped Image */}
                  <div className="relative flex h-full w-full items-center justify-center overflow-hidden rounded-[3px] border border-white/30 bg-[#0d1015] shadow-[inset_0_2px_10px_rgba(0,0,0,0.9)]">
                    <img
                      src={certBackImg}
                      alt="Aura Academy Official Physical Certificate — Back"
                      className="block h-full w-full object-contain transition-transform duration-500 group-hover:scale-[1.015]"
                    />
                  </div>
                </div>
              </motion.div>
            </motion.div>
          </motion.div>

          {/* Side Indicator & Interactive Rotate Trigger Below Certificate */}
          <div className="mt-10 flex flex-col items-center gap-2">
            <span className="font-aura rounded-full border border-white/15 bg-white/[0.04] px-3.5 py-1 text-[10px] uppercase tracking-[0.28em] text-aura-text shadow-[0_0_20px_-6px_rgba(226,236,248,0.35)]">
              {isBackShowing ? "Back • Ledger & Crest" : "Front • Official Seal"}
            </span>
            <button
              type="button"
              onClick={handleFlip}
              className="font-aura inline-flex items-center gap-2 text-[10px] uppercase tracking-[0.3em] text-aura-text-muted transition-colors hover:text-white"
            >
              <span className="inline-block h-1.5 w-1.5 rounded-full bg-slate-200 shadow-[0_0_8px_rgba(255,255,255,0.85)]" />
              Click to Rotate 360° ({isBackShowing ? "Show Front" : "Show Back"})
            </button>
          </div>
        </motion.div>
      </div>
    </section>
  );
}