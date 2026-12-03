import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useAuth } from "@/hooks/useAuth";
import { loadCompletion, saveCompletion } from "@/lib/tour/storage";
import { TOURS } from "@/lib/tour/tours";
import type { TourCompletionMap, TourId, TourStep } from "@/lib/tour/types";
import { bringIntoView, findTarget, isVisible, waitForTarget } from "./geometry";
import { TourOverlay } from "./TourOverlay";

interface Run {
  id: TourId;
  steps: TourStep[];
  index: number;
  ready: boolean;
}

interface TourApi {
  /** Start a tour. Without `force`, a tour the user already finished is not shown again. */
  start: (id: TourId, opts?: { force?: boolean }) => void;
  isActive: boolean;
  /** True once we know which tours this user has already completed. */
  loaded: boolean;
  isDone: (id: TourId) => boolean;
}

const TourContext = createContext<TourApi | null>(null);

export function useTour(): TourApi {
  const ctx = useContext(TourContext);
  if (!ctx) throw new Error("useTour must be used inside <TourProvider>");
  return ctx;
}

/** Same as useTour, but returns null outside the provider (error / 404 screens). */
export function useOptionalTour(): TourApi | null {
  return useContext(TourContext);
}

const isSmallScreen = () => typeof window !== "undefined" && window.innerWidth < 640;

export function TourProvider({ children }: { children: ReactNode }) {
  const auth = useAuth();
  const userId = auth.user?.id ?? auth.session?.user?.id ?? null;

  const [completion, setCompletion] = useState<TourCompletionMap>({});
  const [loadedFor, setLoadedFor] = useState<string | null>(null);
  const [run, setRun] = useState<Run | null>(null);
  const runRef = useRef<Run | null>(null);
  const token = useRef(0);

  const setRunBoth = useCallback((next: Run | null) => {
    runRef.current = next;
    setRun(next);
  }, []);

  // Load this user's completed tours whenever the signed-in user changes.
  useEffect(() => {
    setLoadedFor(null);
    setCompletion({});
    if (!userId) return;
    let cancelled = false;
    void loadCompletion(userId).then((map) => {
      if (cancelled) return;
      setCompletion(map);
      setLoadedFor(userId);
    });
    return () => {
      cancelled = true;
    };
  }, [userId]);

  // Another tab finished a tour: pick it up so we don't show it again here.
  useEffect(() => {
    if (!userId) return;
    const onStorage = (e: StorageEvent) => {
      if (e.key === `aura:tours:v1:${userId}` && e.newValue) {
        try {
          setCompletion((prev) => ({ ...prev, ...(JSON.parse(e.newValue ?? "{}") as TourCompletionMap) }));
        } catch {
          /* ignore malformed value */
        }
      }
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, [userId]);

  // If the user signs out or leaves while a tour is open, close it cleanly.
  useEffect(() => {
    if (!userId && runRef.current) {
      runRef.current.steps[runRef.current.index]?.onLeave?.();
      setRunBoth(null);
    }
  }, [userId, setRunBoth]);

  const finish = useCallback(
    (skipped: boolean) => {
      const current = runRef.current;
      if (!current) return;
      token.current += 1;
      current.steps[current.index]?.onLeave?.();
      setRunBoth(null);
      setCompletion((prev) => ({ ...prev, [current.id]: { done: true, skipped, at: new Date().toISOString() } }));
      if (userId) void saveCompletion(userId, current.id, skipped);
    },
    [setRunBoth, userId],
  );

  const goTo = useCallback(
    async (id: TourId, steps: TourStep[], index: number, dir: 1 | -1) => {
      const my = ++token.current;
      const step = steps[index];
      if (!step) return finish(false);

      const live = runRef.current;
      setRunBoth({ id, steps, index, ready: false });

      // Leave the previous step (e.g. close the menu) before preparing the next one.
      const previous = live && live.steps[live.index];
      if (previous && previous.id !== step.id) previous.onLeave?.();

      await step.onEnter?.();
      if (my !== token.current) return;

      if (step.target) {
        const el = await waitForTarget(step.target, step.onEnter ? 2200 : 1200);
        if (my !== token.current) return;
        if (!el) {
          // Never highlight something that isn't there: drop the step and carry on.
          const rest = steps.filter((_, i) => i !== index);
          if (rest.length === 0) return finish(false);
          const nextIndex = dir > 0 ? index : index - 1;
          if (nextIndex >= rest.length) return finish(false);
          return void goTo(id, rest, Math.max(0, nextIndex), dir);
        }
        // Leave room for the card below the element when it fits; otherwise the card docks at the bottom.
        const targetHeight = el.getBoundingClientRect().height;
        const roomForCard = targetHeight + 290 + 96 < window.innerHeight;
        await bringIntoView(el, isSmallScreen() ? 250 : roomForCard ? 290 : 0);
        if (my !== token.current) return;
      }
      setRunBoth({ id, steps, index, ready: true });
    },
    [finish, setRunBoth],
  );

  const start = useCallback(
    (id: TourId, opts?: { force?: boolean }) => {
      if (runRef.current) return;
      if (!opts?.force && completion[id]?.done) return;
      const def = TOURS[id];
      // Keep steps that will open something themselves; drop the ones whose element isn't on screen.
      const steps = def.steps.filter((s) => {
        if (!s.target || s.onEnter) return true;
        const el = findTarget(s.target);
        return !!el && isVisible(el);
      });
      if (steps.length === 0) return;
      void goTo(id, steps, 0, 1);
    },
    [completion, goTo],
  );

  const next = useCallback(() => {
    const r = runRef.current;
    if (!r || !r.ready) return;
    if (r.index >= r.steps.length - 1) return finish(false);
    void goTo(r.id, r.steps, r.index + 1, 1);
  }, [finish, goTo]);

  const prev = useCallback(() => {
    const r = runRef.current;
    if (!r || !r.ready || r.index === 0) return;
    void goTo(r.id, r.steps, r.index - 1, -1);
  }, [goTo]);

  const skip = useCallback(() => finish(true), [finish]);

  const api = useMemo<TourApi>(
    () => ({
      start,
      isActive: run !== null,
      loaded: userId !== null && loadedFor === userId,
      isDone: (id) => !!completion[id]?.done,
    }),
    [start, run, userId, loadedFor, completion],
  );

  const current = run && run.ready ? run.steps[run.index] : null;

  return (
    <TourContext.Provider value={api}>
      {children}
      {run && current && (
        <TourOverlay
          step={current}
          index={run.index}
          total={run.steps.length}
          onNext={next}
          onPrev={prev}
          onSkip={skip}
        />
      )}
    </TourContext.Provider>
  );
}
