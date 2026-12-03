/** Pure helpers for the guided tour: finding, measuring and placing things. No React here. */

export interface Box {
  top: number;
  left: number;
  width: number;
  height: number;
}

export const NAV_HEIGHT = 80; // fixed header (h-20) — also exposed as --aura-nav-h in CSS

export function findTarget(name: string): HTMLElement | null {
  const all = Array.from(document.querySelectorAll<HTMLElement>(`[data-tour="${name}"]`));
  return all.find(isVisible) ?? null;
}

export function isVisible(el: HTMLElement): boolean {
  if (!el.isConnected) return false;
  const rect = el.getBoundingClientRect();
  if (rect.width < 2 || rect.height < 2) return false;
  const style = window.getComputedStyle(el);
  return style.visibility !== "hidden" && style.display !== "none";
}

export function measure(el: HTMLElement): Box {
  const r = el.getBoundingClientRect();
  return { top: r.top, left: r.left, width: r.width, height: r.height };
}

export function sameBox(a: Box | null, b: Box | null): boolean {
  if (!a || !b) return a === b;
  return (
    Math.abs(a.top - b.top) < 0.5 &&
    Math.abs(a.left - b.left) < 0.5 &&
    Math.abs(a.width - b.width) < 0.5 &&
    Math.abs(a.height - b.height) < 0.5
  );
}

/** Elements inside the fixed header / drawer never scroll, so we must not try to scroll to them. */
export function isFixedChrome(el: HTMLElement): boolean {
  return !!el.closest("header, #aura-nav-panel");
}

export function prefersReducedMotion(): boolean {
  return typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export function waitForTarget(name: string, timeoutMs: number): Promise<HTMLElement | null> {
  return new Promise((resolve) => {
    const start = performance.now();
    const tick = () => {
      const el = findTarget(name);
      if (el) return resolve(el);
      if (performance.now() - start > timeoutMs) return resolve(null);
      requestAnimationFrame(tick);
    };
    tick();
  });
}

/** Resolves once the page has stopped scrolling (or after a safety timeout). */
export function waitForScrollEnd(timeoutMs = 1400): Promise<void> {
  return new Promise((resolve) => {
    const start = performance.now();
    let last = window.scrollY;
    let stable = 0;
    const tick = () => {
      const now = window.scrollY;
      stable = Math.abs(now - last) < 0.5 ? stable + 1 : 0;
      last = now;
      if (stable >= 6 || performance.now() - start > timeoutMs) return resolve();
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
}

/**
 * Scroll so the element sits comfortably in the free band of the viewport
 * (below the fixed navbar, above the popup on small screens).
 */
export async function bringIntoView(el: HTMLElement, bottomReserve: number) {
  if (isFixedChrome(el)) return;
  const vh = window.innerHeight;
  const topSafe = NAV_HEIGHT + 16;
  const bottomSafe = bottomReserve + 16;
  const band = vh - topSafe - bottomSafe;
  const r = el.getBoundingClientRect();

  let delta = 0;
  if (r.height > band) {
    // Taller than the free area: show its beginning.
    delta = r.top - topSafe;
  } else if (r.top < topSafe || r.bottom > vh - bottomSafe) {
    // Centre it inside the free band.
    delta = r.top + r.height / 2 - (topSafe + band / 2);
  }
  if (Math.abs(delta) < 2) return;
  window.scrollBy({ top: delta, behavior: prefersReducedMotion() ? "auto" : "smooth" });
  await waitForScrollEnd();
}

export interface PopupPlacement {
  top: number;
  left: number;
  docked: boolean; // true = fixed bottom sheet (small screens / oversized target)
}

export function placePopup(
  box: Box | null,
  size: { width: number; height: number },
  preferred: "auto" | "top" | "bottom" | "left" | "right",
  pad: number,
): PopupPlacement {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const margin = 12;
  const gap = 14;
  const clampX = (x: number) => Math.min(Math.max(x, margin), vw - size.width - margin);
  const clampY = (y: number) => Math.min(Math.max(y, margin), vh - size.height - margin);

  if (!box) {
    return { top: clampY((vh - size.height) / 2), left: clampX((vw - size.width) / 2), docked: false };
  }
  if (vw < 640) {
    return { top: vh - size.height - margin, left: margin, docked: true };
  }

  const cx = box.left + box.width / 2;
  const cy = box.top + box.height / 2;
  const order: Array<"top" | "bottom" | "left" | "right"> =
    preferred === "auto" ? ["bottom", "top", "right", "left"] : [preferred, "bottom", "top", "right", "left"];

  for (const side of order) {
    if (side === "bottom") {
      const top = box.top + box.height + pad + gap;
      if (top + size.height <= vh - margin) return { top, left: clampX(cx - size.width / 2), docked: false };
    } else if (side === "top") {
      const top = box.top - pad - gap - size.height;
      if (top >= NAV_HEIGHT * 0 + margin) return { top, left: clampX(cx - size.width / 2), docked: false };
    } else if (side === "right") {
      const left = box.left + box.width + pad + gap;
      if (left + size.width <= vw - margin) return { top: clampY(cy - size.height / 2), left, docked: false };
    } else {
      const left = box.left - pad - gap - size.width;
      if (left >= margin) return { top: clampY(cy - size.height / 2), left, docked: false };
    }
  }
  // Target fills the screen: dock the card at the bottom instead of covering it at random.
  return { top: vh - size.height - margin, left: clampX((vw - size.width) / 2), docked: true };
}
