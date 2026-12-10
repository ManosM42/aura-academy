/**
 * Shared look for every Challenges screen (public page, gate, admin).
 * One <style> block, every class prefixed `ch-`, so nothing leaks into the rest of the app.
 *
 * Fonts: Noto Serif Display (titles) and Manrope (interface) — both include Greek.
 * Palette: near-black, chrome silver, metallic whites. No coloured accents except status dots.
 */
export const challengesCss = `
@import url("https://fonts.googleapis.com/css2?family=Noto+Serif+Display:ital,wght@0,300;0,400;0,500;0,600;1,300;1,400&family=Manrope:wght@300;400;500;600;700&display=swap");

@property --ch-angle { syntax: "<angle>"; initial-value: 0deg; inherits: false; }

.ch-root {
  --ch-bg: #040405;
  --ch-ink: #f4f6f9;
  --ch-mute: rgba(226, 232, 240, 0.58);
  --ch-faint: rgba(226, 232, 240, 0.34);
  --ch-line: rgba(226, 232, 240, 0.12);
  --ch-serif: "Noto Serif Display", "EB Garamond", Georgia, "Times New Roman", serif;
  --ch-sans: "Manrope", system-ui, -apple-system, "Segoe UI", sans-serif;
  --ch-chrome: linear-gradient(180deg, #ffffff 0%, #d3dae3 34%, #8993a2 52%, #e9eef4 76%, #ffffff 100%);

  position: relative;
  min-height: 100vh;
  overflow-x: clip;
  color: var(--ch-ink);
  font-family: var(--ch-sans);
  background:
    radial-gradient(900px 520px at 50% -8%, rgba(214, 222, 234, 0.10), transparent 62%),
    radial-gradient(700px 420px at 100% 30%, rgba(160, 172, 190, 0.05), transparent 60%),
    var(--ch-bg);
}
/* fine horizontal grain, like brushed metal */
.ch-root::before {
  content: ""; position: absolute; inset: 0; pointer-events: none; opacity: 0.5;
  background: repeating-linear-gradient(90deg, rgba(255,255,255,.018) 0 1px, transparent 1px 3px);
  mask-image: linear-gradient(#000, transparent 70%);
}
.ch-root > * { position: relative; }

/* ---------- type ---------- */
.ch-serif { font-family: var(--ch-serif); }
.ch-eyebrow { font-size: 10.5px; font-weight: 600; letter-spacing: .42em; text-transform: uppercase; color: var(--ch-faint); }
.ch-label { font-size: 10px; font-weight: 600; letter-spacing: .3em; text-transform: uppercase; color: var(--ch-mute); }
.ch-body { color: var(--ch-mute); font-weight: 400; line-height: 1.75; }
.ch-num { font-variant-numeric: tabular-nums; font-feature-settings: "tnum"; }

.ch-chrome {
  background: var(--ch-chrome);
  -webkit-background-clip: text; background-clip: text; color: transparent; -webkit-text-fill-color: transparent;
}
/* a slow highlight that travels across the metal */
.ch-sheen {
  background:
    linear-gradient(100deg, transparent 38%, rgba(255,255,255,.95) 50%, transparent 62%) 0 0 / 260% 100% no-repeat,
    var(--ch-chrome);
  -webkit-background-clip: text; background-clip: text; color: transparent; -webkit-text-fill-color: transparent;
  animation: chSheen 7s ease-in-out infinite;
}
@keyframes chSheen { 0%, 20% { background-position: 130% 0, 0 0; } 70%, 100% { background-position: -60% 0, 0 0; } }

/* ---------- surfaces ---------- */
.ch-card {
  position: relative; border-radius: 26px; isolation: isolate;
  background: linear-gradient(180deg, rgba(255,255,255,.05), rgba(255,255,255,.012)), #08080a;
  border: 1px solid rgba(226,232,240,.09);
  box-shadow: 0 40px 90px -50px rgba(170,185,210,.35), inset 0 1px 0 rgba(255,255,255,.06);
}
/* chrome rim that slowly circles the card */
.ch-card::before {
  content: ""; position: absolute; inset: -1px; border-radius: inherit; padding: 1px; z-index: -1; pointer-events: none;
  background: conic-gradient(from var(--ch-angle), transparent 0 62%, rgba(255,255,255,.85) 78%, rgba(150,162,180,.5) 86%, transparent 94%);
  -webkit-mask: linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0);
  -webkit-mask-composite: xor; mask-composite: exclude;
  opacity: .5; animation: chSpin 11s linear infinite;
}
.ch-card-quiet::before { opacity: .18; animation-duration: 18s; }
@keyframes chSpin { to { --ch-angle: 360deg; } }

.ch-divider { height: 1px; background: linear-gradient(90deg, transparent, var(--ch-line) 20%, var(--ch-line) 80%, transparent); }

/* ---------- controls ---------- */
.ch-btn {
  position: relative; overflow: hidden; display: inline-flex; align-items: center; justify-content: center; gap: .6rem;
  border: 0; border-radius: 999px; padding: .95rem 1.6rem; cursor: pointer;
  font: 700 11px/1 var(--ch-sans); letter-spacing: .2em; text-transform: uppercase; color: #09090a;
  background: linear-gradient(180deg, #ffffff 0%, #c4ccd7 52%, #eef2f7 100%);
  box-shadow: 0 0 0 1px rgba(255,255,255,.35) inset, 0 14px 40px -14px rgba(200,212,230,.55);
  transition: transform .25s ease, box-shadow .25s ease, opacity .2s;
}
.ch-btn::after {
  content: ""; position: absolute; inset: 0; transform: translateX(-120%);
  background: linear-gradient(100deg, transparent 30%, rgba(255,255,255,.9) 50%, transparent 70%);
  transition: transform .7s ease;
}
.ch-btn:hover:not(:disabled) { transform: translateY(-1px); box-shadow: 0 0 0 1px rgba(255,255,255,.5) inset, 0 20px 50px -14px rgba(210,222,240,.75); }
.ch-btn:hover:not(:disabled)::after { transform: translateX(120%); }
.ch-btn:disabled { opacity: .38; cursor: not-allowed; }
.ch-btn:focus-visible, .ch-ghost:focus-visible, .ch-field:focus-visible { outline: 2px solid rgba(255,255,255,.7); outline-offset: 3px; }

.ch-ghost {
  display: inline-flex; align-items: center; gap: .5rem; border-radius: 999px; padding: .6rem 1.05rem; cursor: pointer;
  font: 600 10.5px/1 var(--ch-sans); letter-spacing: .16em; text-transform: uppercase; color: rgba(236,240,246,.82);
  background: rgba(255,255,255,.02); border: 1px solid rgba(226,232,240,.18); transition: all .25s ease; text-decoration: none;
}
.ch-ghost:hover { color: #fff; border-color: rgba(255,255,255,.5); background: rgba(255,255,255,.07); box-shadow: 0 0 28px -8px rgba(220,230,245,.45); }
.ch-ghost-danger { color: rgba(253,164,175,.85); border-color: rgba(253,164,175,.25); }
.ch-ghost-danger:hover { color: #fecdd3; border-color: rgba(253,164,175,.6); background: rgba(244,63,94,.08); box-shadow: 0 0 28px -8px rgba(244,63,94,.35); }

.ch-field {
  width: 100%; border-radius: 14px; padding: .9rem 1rem; color: var(--ch-ink); font: 400 14px/1.4 var(--ch-sans);
  background: rgba(255,255,255,.03); border: 1px solid rgba(226,232,240,.14); outline: none; transition: border-color .2s, box-shadow .2s, background .2s;
}
.ch-field::placeholder { color: rgba(226,232,240,.3); }
.ch-field:focus { border-color: rgba(255,255,255,.55); background: rgba(255,255,255,.05); box-shadow: 0 0 0 4px rgba(210,220,236,.08); }
.ch-field[type="datetime-local"] { color-scheme: dark; }

/* ---------- status ---------- */
.ch-chip {
  display: inline-flex; align-items: center; gap: .5rem; border-radius: 999px; padding: .38rem .8rem;
  font: 700 9.5px/1 var(--ch-sans); letter-spacing: .2em; text-transform: uppercase;
  border: 1px solid rgba(226,232,240,.16); color: rgba(226,232,240,.7); background: rgba(255,255,255,.02);
}
.ch-dot { width: 6px; height: 6px; border-radius: 99px; background: #cbd5e1; }
.ch-live .ch-dot { background: #e2e8f0; box-shadow: 0 0 0 0 rgba(226,232,240,.7); animation: chPulse 2.2s ease-out infinite; }
.ch-live { color: #f1f5f9; border-color: rgba(226,232,240,.4); }
@keyframes chPulse { 0% { box-shadow: 0 0 0 0 rgba(226,232,240,.65); } 100% { box-shadow: 0 0 0 10px rgba(226,232,240,0); } }
.ch-done .ch-dot { background: #64748b; }

/* ---------- challenge rail ---------- */
.ch-rail { display: flex; gap: .85rem; overflow-x: auto; padding: .4rem .2rem 1rem; scroll-snap-type: x proximity; scrollbar-width: thin; scrollbar-color: rgba(226,232,240,.2) transparent; }
.ch-tab {
  flex: 0 0 auto; min-width: 15rem; max-width: 19rem; text-align: left; cursor: pointer; scroll-snap-align: start;
  padding: 1rem 1.1rem; border-radius: 18px; color: var(--ch-mute);
  background: rgba(255,255,255,.02); border: 1px solid rgba(226,232,240,.1); transition: all .3s ease;
}
.ch-tab:hover { border-color: rgba(226,232,240,.3); color: #fff; }
.ch-tab[aria-selected="true"] {
  color: #fff; border-color: rgba(255,255,255,.55);
  background: linear-gradient(180deg, rgba(255,255,255,.09), rgba(255,255,255,.02));
  box-shadow: 0 0 42px -14px rgba(220,230,245,.55), inset 0 1px 0 rgba(255,255,255,.14);
}

/* ---------- score ring ---------- */
.ch-ring {
  --p: 0; position: relative; width: 150px; height: 150px; border-radius: 50%; display: grid; place-items: center;
  background: conic-gradient(from -90deg, #ffffff calc(var(--p) * 1%), rgba(255,255,255,.08) 0);
  filter: drop-shadow(0 0 18px rgba(220,230,245,.35));
  animation: chRing 1.6s cubic-bezier(.2,.8,.2,1) both;
}
.ch-ring::before { content: ""; position: absolute; inset: 7px; border-radius: 50%; background: #070708; }
.ch-ring > * { position: relative; }
@keyframes chRing { from { --p: 0; } }
@property --p { syntax: "<number>"; initial-value: 0; inherits: false; }

/* ---------- dropzone ---------- */
.ch-drop {
  display: flex; flex-direction: column; align-items: center; justify-content: center; text-align: center; cursor: pointer;
  border-radius: 20px; padding: 2.1rem 1.2rem; transition: all .3s ease;
  border: 1px dashed rgba(226,232,240,.28); background: radial-gradient(ellipse at 50% 0, rgba(255,255,255,.05), transparent 70%), rgba(255,255,255,.015);
}
.ch-drop:hover, .ch-drop:focus-within { border-color: rgba(255,255,255,.65); background: radial-gradient(ellipse at 50% 0, rgba(255,255,255,.09), transparent 70%), rgba(255,255,255,.03); box-shadow: 0 0 46px -16px rgba(220,230,245,.5); }

/* pending-review scanner line */
.ch-scan { position: relative; overflow: hidden; border-radius: 16px; }
.ch-scan::after { content: ""; position: absolute; left: 0; right: 0; height: 40%; top: -40%; background: linear-gradient(180deg, transparent, rgba(255,255,255,.12), transparent); animation: chScan 3.2s ease-in-out infinite; }
@keyframes chScan { to { top: 100%; } }

/* ---------- podium ---------- */
.ch-podium { display: grid; grid-template-columns: 1fr 1.12fr 1fr; align-items: end; gap: .8rem; }
.ch-step {
  position: relative; border-radius: 20px 20px 10px 10px; padding: 1rem .6rem 1.1rem; text-align: center; overflow: hidden;
  border: 1px solid rgba(226,232,240,.14);
  background: linear-gradient(180deg, rgba(255,255,255,.09), rgba(255,255,255,.015));
}
.ch-step-1 { min-height: 11.5rem; border-color: rgba(255,255,255,.5); box-shadow: 0 0 60px -14px rgba(225,233,246,.6), inset 0 1px 0 rgba(255,255,255,.3); animation: chGlow 4.2s ease-in-out infinite; }
.ch-step-2 { min-height: 9.5rem; }
.ch-step-3 { min-height: 8.2rem; }
@keyframes chGlow { 0%, 100% { box-shadow: 0 0 40px -16px rgba(225,233,246,.4), inset 0 1px 0 rgba(255,255,255,.3); } 50% { box-shadow: 0 0 78px -10px rgba(235,241,252,.75), inset 0 1px 0 rgba(255,255,255,.4); } }
.ch-medal {
  display: grid; place-items: center; width: 38px; height: 38px; margin: 0 auto .6rem; border-radius: 50%;
  font: 600 15px/1 var(--ch-serif); color: #0a0a0b;
  background: conic-gradient(from 210deg, #ffffff, #98a2b3, #f3f6fa, #6b7482, #ffffff);
  box-shadow: 0 0 22px -4px rgba(230,238,250,.55);
}

/* ---------- list rows & tables ---------- */
.ch-row { display: flex; align-items: center; gap: 1rem; padding: .85rem 1rem; border-radius: 16px; border: 1px solid transparent; transition: all .25s ease; }
.ch-row:hover { background: rgba(255,255,255,.03); border-color: rgba(226,232,240,.1); }
.ch-row-me { background: linear-gradient(90deg, rgba(255,255,255,.08), rgba(255,255,255,.02)); border-color: rgba(255,255,255,.3); }
.ch-bar { height: 3px; border-radius: 99px; background: rgba(255,255,255,.08); overflow: hidden; }
.ch-bar > i { display: block; height: 100%; border-radius: inherit; background: var(--ch-chrome); transform-origin: left; animation: chBar 1.2s cubic-bezier(.2,.8,.2,1) both; }
@keyframes chBar { from { transform: scaleX(0); } }

.ch-table-wrap { overflow-x: auto; border-radius: 20px; border: 1px solid rgba(226,232,240,.1); background: rgba(255,255,255,.012); }
.ch-table { width: 100%; border-collapse: collapse; font-size: 13px; }
.ch-table th { position: sticky; top: 0; text-align: left; padding: .9rem 1rem; white-space: nowrap; font: 700 9.5px/1 var(--ch-sans); letter-spacing: .24em; text-transform: uppercase; color: var(--ch-faint); background: #0a0a0c; border-bottom: 1px solid var(--ch-line); }
.ch-table td { padding: .85rem 1rem; border-bottom: 1px solid rgba(226,232,240,.06); color: rgba(236,240,246,.82); vertical-align: middle; }
.ch-table tbody tr { transition: background .2s; }
.ch-table tbody tr:hover { background: rgba(255,255,255,.035); }
.ch-table tbody tr:last-child td { border-bottom: 0; }
.ch-table .ch-just-added { animation: chFlash 2.4s ease-out 1; }
@keyframes chFlash { 0% { background: rgba(255,255,255,.22); } 100% { background: transparent; } }

.ch-tabs { display: inline-flex; padding: .3rem; gap: .2rem; border-radius: 999px; border: 1px solid var(--ch-line); background: rgba(255,255,255,.02); }
.ch-tabs button { border: 0; cursor: pointer; border-radius: 999px; padding: .6rem 1.15rem; font: 700 10px/1 var(--ch-sans); letter-spacing: .2em; text-transform: uppercase; color: var(--ch-mute); background: transparent; transition: all .25s; }
.ch-tabs button[aria-selected="true"] { color: #09090a; background: linear-gradient(180deg, #fff, #c4ccd7); box-shadow: 0 8px 26px -10px rgba(220,230,245,.6); }

/* ---------- reveal ---------- */
.ch-stage { opacity: 0; filter: blur(10px); transform: translateY(14px); transition: opacity .95s ease, filter .95s ease, transform .95s cubic-bezier(.2,.8,.2,1); }
.ch-stage.is-ready { opacity: 1; filter: none; transform: none; }
.ch-rise { opacity: 0; transform: translateY(16px); }
.is-ready .ch-rise { animation: chRise .9s cubic-bezier(.2,.8,.2,1) both; animation-delay: calc(var(--i, 0) * 90ms + 160ms); }
@keyframes chRise { to { opacity: 1; transform: none; } }

@media (max-width: 640px) {
  .ch-podium { gap: .5rem; }
  .ch-ring { width: 124px; height: 124px; }
  .ch-card { border-radius: 22px; }
}
@media (prefers-reduced-motion: reduce) {
  .ch-root *, .ch-root *::before, .ch-root *::after { animation: none !important; transition: none !important; }
  .ch-stage { opacity: 1; filter: none; transform: none; }
  .ch-rise { opacity: 1; transform: none; }
}
`;
