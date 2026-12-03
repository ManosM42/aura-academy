import { useEffect } from "react";
import type { TourId } from "@/lib/tour/types";
import { useOptionalTour } from "./TourProvider";

/**
 * Launches a page's tour the first time the signed-in user sees it.
 * `ready` must only become true once the page data is loaded and the elements the tour
 * points at are rendered, so the tour never starts on a half-built page.
 */
export function useAutoTour(id: TourId, ready: boolean) {
  const tour = useOptionalTour();
  const loaded = tour?.loaded ?? false;
  const done = tour?.isDone(id) ?? true;
  const active = tour?.isActive ?? false;
  const start = tour?.start;

  useEffect(() => {
    if (!start || !ready || !loaded || done || active) return;
    // Small delay lets entrance animations and layout settle before measuring.
    const timer = window.setTimeout(() => start(id), 900);
    return () => window.clearTimeout(timer);
  }, [id, ready, loaded, done, active, start]);
}
