import { setNavOpen } from "./nav";
import type { TourDefinition, TourId } from "./types";

/**
 * One independent tour per page. Every `target` is a `data-tour="…"` attribute that
 * exists in the real page markup; steps whose element is not on screen are skipped,
 * so a user never sees an explanation for something they cannot see.
 */
export const TOURS: Record<TourId, TourDefinition> = {
  dashboard: {
    id: "dashboard",
    steps: [
      { id: "welcome", title: "tour.dash.welcomeTitle", body: "tour.dash.welcomeBody", nextLabel: "tour.ui.start" },
      { id: "menu-button", target: "nav-menu-button", title: "tour.dash.menuTitle", body: "tour.dash.menuBody", placement: "bottom" },
      {
        id: "nav-links",
        target: "nav-links",
        title: "tour.dash.navTitle",
        body: "tour.dash.navBody",
        extra: "nav-links",
        placement: "left",
        onEnter: () => setNavOpen(true),
        onLeave: () => setNavOpen(false),
      },
      { id: "stats", target: "dash-stats", title: "tour.dash.statsTitle", body: "tour.dash.statsBody" },
      { id: "skill-tree", target: "dash-skilltree", title: "tour.dash.treeTitle", body: "tour.dash.treeBody" },
      { id: "skills", target: "dash-skills", title: "tour.dash.skillsTitle", body: "tour.dash.skillsBody" },
      { id: "learning", target: "dash-learning", title: "tour.dash.learnTitle", body: "tour.dash.learnBody" },
      { id: "done", title: "tour.dash.doneTitle", body: "tour.dash.doneBody" },
    ],
  },
  courses: {
    id: "courses",
    steps: [
      { id: "library", target: "courses-library", title: "tour.courses.libTitle", body: "tour.courses.libBody", placement: "top" },
      { id: "card", target: "courses-card", title: "tour.courses.cardTitle", body: "tour.courses.cardBody" },
      { id: "locked", target: "courses-locked", title: "tour.courses.lockTitle", body: "tour.courses.lockBody" },
    ],
  },
  academy: {
    id: "academy",
    steps: [
      { id: "stories", target: "academy-stories", title: "tour.academy.storiesTitle", body: "tour.academy.storiesBody" },
      { id: "composer", target: "academy-composer", title: "tour.academy.composerTitle", body: "tour.academy.composerBody" },
      { id: "feed", target: "academy-feed", title: "tour.academy.feedTitle", body: "tour.academy.feedBody", placement: "top" },
      { id: "post", target: "academy-post", title: "tour.academy.postTitle", body: "tour.academy.postBody" },
    ],
  },
  elite: {
    id: "elite",
    steps: [
      { id: "group", target: "elite-header", title: "tour.elite.groupTitle", body: "tour.elite.groupBody", placement: "bottom" },
      { id: "members", target: "elite-members", title: "tour.elite.membersTitle", body: "tour.elite.membersBody", placement: "bottom" },
      { id: "thread", target: "elite-thread", title: "tour.elite.threadTitle", body: "tour.elite.threadBody", placement: "top" },
      { id: "composer", target: "elite-composer", title: "tour.elite.composerTitle", body: "tour.elite.composerBody", placement: "top" },
      { id: "voice", target: "elite-voice", title: "tour.elite.voiceTitle", body: "tour.elite.voiceBody", placement: "top" },
    ],
  },
  portfolios: {
    id: "portfolios",
    steps: [
      { id: "intro", target: "pf-header", title: "tour.pf.introTitle", body: "tour.pf.introBody", placement: "bottom" },
      { id: "actions", target: "pf-actions", title: "tour.pf.actionsTitle", body: "tour.pf.actionsBody", placement: "bottom" },
      { id: "grid", target: "pf-grid", title: "tour.pf.gridTitle", body: "tour.pf.gridBody", placement: "top" },
    ],
  },
  "portfolio-profile": {
    id: "portfolio-profile",
    steps: [
      { id: "profile", target: "pfp-header", title: "tour.pfp.headTitle", body: "tour.pfp.headBody", placement: "bottom" },
      { id: "actions", target: "pfp-actions", title: "tour.pfp.actionsTitle", body: "tour.pfp.actionsBody", placement: "bottom" },
      { id: "gallery", target: "pfp-gallery", title: "tour.pfp.galleryTitle", body: "tour.pfp.galleryBody", placement: "top" },
    ],
  },
  messages: {
    id: "messages",
    steps: [
      { id: "list", target: "msg-list", title: "tour.msg.listTitle", body: "tour.msg.listBody", placement: "right" },
      { id: "thread", target: "msg-thread", title: "tour.msg.threadTitle", body: "tour.msg.threadBody", placement: "left" },
      { id: "calls", target: "msg-calls", title: "tour.msg.callsTitle", body: "tour.msg.callsBody", placement: "bottom" },
    ],
  },
  "find-job": {
    id: "find-job",
    steps: [
      { id: "search", target: "fj-search", title: "tour.fj.searchTitle", body: "tour.fj.searchBody", placement: "bottom" },
      { id: "filters", target: "fj-filters", title: "tour.fj.filtersTitle", body: "tour.fj.filtersBody", placement: "bottom" },
      { id: "cards", target: "fj-cards", title: "tour.fj.cardsTitle", body: "tour.fj.cardsBody", placement: "top" },
    ],
  },
};

/** Which tour belongs to a pathname (used by the "Take a tour" replay button). */
export function tourIdForPath(pathname: string): TourId | null {
  if (pathname === "/dashboard") return "dashboard";
  if (pathname === "/courses") return "courses";
  if (pathname === "/academy") return "academy";
  if (pathname === "/elite") return "elite";
  if (pathname === "/portfolios") return "portfolios";
  if (pathname.startsWith("/portfolios/") && pathname !== "/portfolios/create") return "portfolio-profile";
  if (pathname === "/messages") return "messages";
  if (pathname === "/find-job") return "find-job";
  return null;
}

/** Short explanation for each destination, shown only for links that really exist in the menu. */
export const NAV_BLURBS: Record<string, string> = {
  "/dashboard": "tour.nav.dashboard",
  "/courses": "tour.nav.courses",
  "/academy": "tour.nav.academy",
  "/elite": "tour.nav.elite",
  "/messages": "tour.nav.messages",
  "/portfolios": "tour.nav.portfolios",
  "/find-job": "tour.nav.findJob",
  "/seminars": "tour.nav.seminars",
  "/online-seminars": "tour.nav.onlineSeminars",
  "/gallery": "tour.nav.gallery",
  "/book": "tour.nav.book",
  "/ai": "tour.nav.ai",
  "/review": "tour.nav.review",
  "/admin": "tour.nav.admin",
  "/admin/inbox": "tour.nav.inbox",
};
