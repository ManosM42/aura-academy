import type { TranslationKey } from "@/lib/i18n";

export type TourId =
  | "dashboard"
  | "courses"
  | "academy"
  | "elite"
  | "portfolios"
  | "portfolio-profile"
  | "messages"
  | "find-job";

export type TourPlacement = "auto" | "top" | "bottom" | "left" | "right";

export interface TourStep {
  id: string;
  /** Value of the `data-tour` attribute on the element to highlight. Omit for a centred card. */
  target?: string;
  title: TranslationKey;
  body: TranslationKey;
  placement?: TourPlacement;
  /** Extra content generated from what is really on screen (never from a fixed list). */
  extra?: "nav-links";
  /** Runs before the step is shown (e.g. open the navigation menu). */
  onEnter?: () => void | Promise<void>;
  /** Runs when the step is left (e.g. close the navigation menu again). */
  onLeave?: () => void;
  /** Label of the primary button on this step (defaults to Next / Finish). */
  nextLabel?: TranslationKey;
  /** Extra space around the highlighted element, in px. */
  padding?: number;
}

export interface TourDefinition {
  id: TourId;
  steps: TourStep[];
}

export interface TourCompletion {
  done: boolean;
  skipped?: boolean;
  at: string;
}

export type TourCompletionMap = Partial<Record<TourId, TourCompletion>>;
