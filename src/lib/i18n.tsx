// src/lib/i18n.tsx
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

import { homeEl, homeEn } from "@/lib/translations/home";
import { globalEl, globalEn } from "@/lib/translations/global";
import { pagesEl, pagesEn } from "@/lib/translations/pages";
import { seminarsEl, seminarsEn } from "@/lib/translations/seminars";
import { galleryEl, galleryEn } from "@/lib/translations/gallery";
import { legalEl, legalEn } from "@/lib/translations/legal";
import { authEl, authEn } from "@/lib/translations/auth";
import { checkoutEl, checkoutEn } from "@/lib/translations/checkout";
import { billingEl, billingEn } from "@/lib/translations/billing";
import { academyEl, academyEn } from "@/lib/translations/academy";
import { profileEl, profileEn } from "@/lib/translations/profile";
import { eliteEl, eliteEn } from "@/lib/translations/elite";
import { libmsgsEl, libmsgsEn } from "@/lib/translations/libmsgs";
import { aichatEl, aichatEn } from "@/lib/translations/aichat";
import { portfolioEl, portfolioEn } from "@/lib/translations/portfolio";
import { storiesEl, storiesEn } from "@/lib/translations/stories";
import { callsEl, callsEn } from "@/lib/translations/calls";
import { jobsEl, jobsEn } from "@/lib/translations/jobs";
import { fixesEl, fixesEn } from "@/lib/translations/fixes";
import { termsEl, termsEn } from "@/lib/translations/terms";
import { tourEl, tourEn } from "@/lib/translations/tour";
import { challengesEl, challengesEn } from "@/lib/translations/challenges";
import { CONTENT_EN, CONTENT_EL } from "@/lib/translations/content";

export const LANGS = ["el", "en"] as const;
export type Lang = (typeof LANGS)[number];

export const DEFAULT_LANG: Lang = "en";
const STORAGE_KEY = "aura.lang";

function isLang(value: unknown): value is Lang {
  return typeof value === "string" && (LANGS as readonly string[]).includes(value);
}

/** Πηγή αλήθειας για τα κλειδιά. Ό,τι μπαίνει εδώ, απαιτείται και στα αγγλικά. */
const coreEl = {
  "nav.mainNav": "Κύρια πλοήγηση",
  "nav.home": "ΛURΛ — Αρχική",
  "nav.menu": "Μενού",
  "nav.openMenu": "Άνοιγμα μενού",
  "nav.closeMenu": "Κλείσιμο μενού",
  "nav.language": "Γλώσσα",
  "nav.about": "ΕΜΕΙΣ",
  "nav.contact": "ΕΠΙΚΟΙΝΩΝΙΑ",
  "nav.method": "ΜΕΘΟΔΟΣ",
  "nav.prices": "ΤΙΜΕΣ",
  "nav.dashboard": "Dashboard",
  "nav.academy": "Ακαδημία",
  "nav.courses": "Courses",
  "nav.skills": "Δεξιότητες",
  "nav.reviewQueue": "Ουρά αξιολόγησης",
  "nav.adminPanel": "Πάνελ Admin",
  "nav.inbox": "Μηνύματα",
  "nav.start": "ΞΕΚΙΝΑ",
  "nav.startNow": "ΞΕΚΙΝΑ ΤΩΡΑ",
  "nav.signIn": "Σύνδεση",
  "nav.signOut": "Αποσύνδεση",
  "nav.myProfile": "Το προφίλ μου",
  "nav.viewProfile": "Προβολή προφίλ",
  "nav.tagline": "ΛURΛ — HAIR METHOD",
  "nav.link.about": "Ποιοι είμαστε",
  "nav.link.contact": "Επικοινωνία",
  "nav.link.method": "Μέθοδος",
  "nav.link.pricing": "Τιμές",
  "nav.link.seminars": "Κλείσε το σεμινάριό σου",
  "nav.link.onlineSeminars": "Online σεμινάρια",
  "nav.link.gallery": "Γκαλερί",
  "nav.link.book": "Παράγγειλε το βιβλίο",
  "nav.link.challenges": "Προκλήσεις",
  "nav.link.ai": "ΛURΛ AI demo",
  "nav.link.dashboard": "Dashboard",
  "nav.link.courses": "Μαθήματα",
  "nav.link.academy": "Ακαδημία",
  "nav.link.elite": "Elite κοινότητα",
  "nav.link.messages": "Μηνύματα",
  "nav.link.portfolios": "Portfolios",
  "nav.link.findJob": "Βρες δουλειά",
  "nav.link.reviewQueue": "Ουρά αξιολόγησης",
  "nav.link.admin": "Πάνελ Admin",
  "nav.link.inbox": "Εισερχόμενα",
  "nav.brandSub": "HAIR METHOD",
  "nav.footerTag": "Το λειτουργικό σύστημα του σύγχρονου barber.",
  "nav.avatarAlt": "Άβαταρ",
  "hero.ariaLabel": "ΛURΛ Academy",
  "hero.srTitle": "ΛURΛ Hair Method – Η απόλυτη ακαδημία εκπαίδευσης barber",
  "hero.emblemAlt": "Έμβλημα ΛURΛ Hair Method",
  "hero.sub": "Η απόλυτη ακαδημία εκπαίδευσης barber",
  "hero.cta": "ΞΕΚΙΝΑ ΝΑ ΜΑΘΑΙΝΕΙΣ",
  "hero.scrollDown": "Κύλιση προς τα κάτω",
  "footer.tagline": "Το λειτουργικό σύστημα του σύγχρονου barber. Μάθε. Εξασκήσου. Απόδειξέ το.",
  "footer.startLearning": "Ξεκίνα να μαθαίνεις",
  "footer.explore": "Εξερεύνηση",
  "footer.support": "Υποστήριξη",
  "footer.follow": "Ακολούθησέ μας",
  "footer.method": "Μέθοδος",
  "footer.pricing": "Τιμές",
  "footer.about": "Ποιοι είμαστε",
  "footer.contact": "Επικοινωνία",
  "footer.terms": "Όροι χρήσης",
  "footer.secureCheckout": "Ασφαλής πληρωμή μέσω",
  "footer.paymentNote": "Οι διαθέσιμοι τρόποι πληρωμής διαφέρουν ανά χώρα και συσκευή.",
  "footer.backToTop": "Επιστροφή στην κορυφή",
  "auth.finishingTitle": "Ολοκληρώνουμε τη σύνδεση…",
  "auth.finishingKicker": "ΣΥΝΔΕΣΗ",
  "auth.timeoutKicker": "ΚΑΘΥΣΤΕΡΗΣΗ",
  "auth.timeoutTitle": "Η σύνδεση δεν ολοκληρώθηκε",
  "auth.timeoutBody":
    "Δεν καταφέραμε να επιβεβαιώσουμε τη σύνδεσή σου. Δοκίμασε ξανά από τη σελίδα σύνδεσης.",
  "auth.errorKicker": "ΣΦΑΛΜΑ",
  "auth.errorTitle": "Η σύνδεση απέτυχε",
  "auth.backToLogin": "ΠΙΣΩ ΣΤΗ ΣΥΝΔΕΣΗ",
  "auth.goHome": "Αρχική",
} as const;

const el = { ...coreEl, ...homeEl, ...globalEl, ...pagesEl, ...fixesEl, ...jobsEl, ...callsEl, ...storiesEl, ...portfolioEl, ...aichatEl, ...libmsgsEl, ...eliteEl, ...profileEl, ...academyEl, ...billingEl, ...checkoutEl, ...authEl, ...legalEl, ...galleryEl, ...seminarsEl, ...termsEl, ...tourEl, ...challengesEl };

export type TranslationKey = keyof typeof el;

const coreEn: Record<keyof typeof coreEl, string> = {
  "nav.mainNav": "Main navigation",
  "nav.home": "ΛURΛ — Home",
  "nav.menu": "Menu",
  "nav.openMenu": "Open menu",
  "nav.closeMenu": "Close menu",
  "nav.language": "Language",
  "nav.about": "ABOUT US",
  "nav.contact": "CONTACT",
  "nav.method": "METHOD",
  "nav.prices": "PRICES",
  "nav.dashboard": "Dashboard",
  "nav.academy": "Academy",
  "nav.courses": "Courses",
  "nav.skills": "Skills",
  "nav.reviewQueue": "Review Queue",
  "nav.adminPanel": "Admin Panel",
  "nav.inbox": "Inbox",
  "nav.start": "START",
  "nav.startNow": "START NOW",
  "nav.signIn": "Sign in",
  "nav.signOut": "Sign out",
  "nav.myProfile": "My profile",
  "nav.viewProfile": "View profile",
  "nav.tagline": "ΛURΛ — HAIR METHOD",
  "nav.link.about": "About",
  "nav.link.contact": "Contact",
  "nav.link.method": "Method",
  "nav.link.pricing": "Pricing",
  "nav.link.seminars": "Book Your Seminars",
  "nav.link.onlineSeminars": "Online Seminars",
  "nav.link.gallery": "Gallery",
  "nav.link.book": "Order Book",
  "nav.link.ai": "ΛURΛ AI demo",
  "nav.link.dashboard": "Dashboard",
  "nav.link.courses": "Courses",
  "nav.link.academy": "Academy",
  "nav.link.elite": "Elite Community",
  "nav.link.messages": "Messages",
  "nav.link.portfolios": "Portfolios",
  "nav.link.findJob": "Find Job",
  "nav.link.challenges": "Challenges",
  "nav.link.reviewQueue": "Review Queue",
  "nav.link.admin": "Admin Panel",
  "nav.link.inbox": "Inbox",
  "nav.brandSub": "HAIR METHOD",
  "nav.footerTag": "The operating system for the modern barber.",
  "nav.avatarAlt": "Avatar",
  "hero.ariaLabel": "ΛURΛ Academy",
  "hero.srTitle": "ΛURΛ Hair Method – The Ultimate Barber Education Academy",
  "hero.emblemAlt": "ΛURΛ Hair Method emblem",
  "hero.sub": "The Ultimate Barber Education Academy",
  "hero.cta": "START LEARNING",
  "hero.scrollDown": "Scroll down",
  "footer.tagline": "The operating system for the modern barber. Learn. Practice. Prove.",
  "footer.startLearning": "Start learning",
  "footer.explore": "Explore",
  "footer.support": "Support",
  "footer.follow": "Follow",
  "footer.method": "Method",
  "footer.pricing": "Pricing",
  "footer.about": "About",
  "footer.contact": "Contact",
  "footer.terms": "Terms",
  "footer.secureCheckout": "Secure checkout, powered by",
  "footer.paymentNote": "Available payment methods vary by country and device.",
  "footer.backToTop": "Back to top",
  "auth.finishingTitle": "Finishing your sign-in…",
  "auth.finishingKicker": "SIGNING IN",
  "auth.timeoutKicker": "TAKING TOO LONG",
  "auth.timeoutTitle": "Sign-in did not complete",
  "auth.timeoutBody": "We could not confirm your session. Please try again from the login page.",
  "auth.errorKicker": "ERROR",
  "auth.errorTitle": "Sign-in failed",
  "auth.backToLogin": "BACK TO LOGIN",
  "auth.goHome": "Home",
};

const en: Record<TranslationKey, string> = { ...coreEn, ...homeEn, ...globalEn, ...pagesEn, ...fixesEn, ...jobsEn, ...callsEn, ...storiesEn, ...portfolioEn, ...aichatEn, ...libmsgsEn, ...eliteEn, ...profileEn, ...academyEn, ...billingEn, ...checkoutEn, ...authEn, ...legalEn, ...galleryEn, ...seminarsEn, ...termsEn, ...tourEn, ...challengesEn };

function brandKey(text: string): string {
  return text.replace(/\bAURA\b/g, "ΛURΛ");
}

const DICTIONARIES: Record<Lang, Record<TranslationKey, string>> = { el, en };

export type Translate = (key: TranslationKey, vars?: Record<string, string | number>) => string;

interface I18nValue {
  lang: Lang;
  setLang: (lang: Lang) => void;
  t: Translate;
  /** BCP-47 locale for dates and numbers, follows the selected language. */
  locale: string;
  /** Translate dynamic/database text (Greek source) and apply the ΛURΛ brand spelling. */
  tc: (text: string | null | undefined) => string;
}

const I18nContext = createContext<I18nValue | null>(null);

function readStoredLang(): Lang | null {
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    return isLang(stored) ? stored : null;
  } catch {
    // localStorage μπλοκαρισμένο (private mode) — αγνοούμε σιωπηλά.
    return null;
  }
}

function detectBrowserLang(): Lang {
  const candidates = navigator.languages?.length ? navigator.languages : [navigator.language];
  for (const value of candidates) {
    if (typeof value !== "string") continue;
    const base = value.slice(0, 2).toLowerCase();
    if (base === "el") return "el";
    if (base === "en") return "en";
  }
  return DEFAULT_LANG;
}

let currentLang: Lang = DEFAULT_LANG;

/** Translate outside React (lib/ error messages etc.). Uses the language currently selected in the UI. */
export function tNow(key: TranslationKey, vars?: Record<string, string | number>): string {
  const template = DICTIONARIES[currentLang][key] ?? DICTIONARIES[DEFAULT_LANG][key] ?? key;
  if (!vars) return template;
  return template.replace(/\{(\w+)\}/g, (match, name: string) => {
    const value = vars[name];
    return value === undefined ? match : String(value);
  });
}

/** Current BCP-47 locale outside React. */
export function getLocale(): string {
  return currentLang === "el" ? "el-GR" : "en-GB";
}

export function I18nProvider({ children }: { children: ReactNode }) {
  // Ο server δεν έχει localStorage: ξεκινάμε ντετερμινιστικά και συγχρονίζουμε στον client.
  const [lang, setLangState] = useState<Lang>(DEFAULT_LANG);
  currentLang = lang;

  useEffect(() => {
    const next = readStoredLang() ?? DEFAULT_LANG;
    if (next !== DEFAULT_LANG) setLangState(next);
  }, []);

  useEffect(() => {
    if (typeof document !== "undefined") document.documentElement.lang = lang;
  }, [lang]);

  const setLang = useCallback((next: Lang) => {
    setLangState(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // Δεν είναι κρίσιμο· η γλώσσα απλά δεν θυμάται μεταξύ sessions.
    }
  }, []);

  const t = useCallback<Translate>(
    (key, vars) => {
      const template = DICTIONARIES[lang][key] ?? DICTIONARIES[DEFAULT_LANG][key] ?? key;
      if (!vars) return template;
      return template.replace(/\{(\w+)\}/g, (match, name: string) => {
        const value = vars[name];
        return value === undefined ? match : String(value);
      });
    },
    [lang],
  );

  const tc = useCallback(
    (text: string | null | undefined) => {
      if (!text) return "";
      const base = (lang === "en" ? CONTENT_EN[brandKey(text)] ?? CONTENT_EN[text] : CONTENT_EL[brandKey(text)] ?? CONTENT_EL[text]) ?? text;
      return base.replace(/\bAURA\b/g, "ΛURΛ");
    },
    [lang],
  );

  const value = useMemo<I18nValue>(() => ({ lang, setLang, t, tc, locale: lang === "el" ? "el-GR" : "en-GB" }), [lang, setLang, t, tc]);

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nValue {
  const ctx = useContext(I18nContext);
  if (!ctx) throw new Error("useI18n must be used inside <I18nProvider>.");
  return ctx;
}
/** Like useI18n().t but safe outside <I18nProvider> (error / 404 screens). */
export function useTranslate(): Translate {
  const ctx = useContext(I18nContext);
  return ctx ? ctx.t : tNow;
}
