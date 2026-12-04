// src/components/aura/Navbar.tsx
import { useEffect, useMemo, useState } from "react";
import { Link, useRouter } from "@tanstack/react-router";
import { AnimatePresence, motion } from "motion/react";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/lib/useAuth";
import { isAdminRole, isStaffRole } from "@/lib/roles";
import { useI18n, type TranslationKey } from "@/lib/i18n";
import LanguageToggle from "@/components/aura/LanguageToggle";
import { useOptionalTour } from "@/components/aura/tour/TourProvider";
import { NAV_EVENT } from "@/lib/tour/nav";
import { tourIdForPath } from "@/lib/tour/tours";
import logo from "@/assets/logo.jpg";

interface NavItem {
  to: string;
  label: TranslationKey;
}

const PUBLIC_LINKS: NavItem[] = [
  { to: "/about", label: "nav.link.about" },
  { to: "/contact", label: "nav.link.contact" },
  { to: "/method", label: "nav.link.method" },
  { to: "/pricing", label: "nav.link.pricing" },
  { to: "/seminars", label: "nav.link.seminars" },
  { to: "/online-seminars", label: "nav.link.onlineSeminars" },
  { to: "/gallery", label: "nav.link.gallery" },
  { to: "/book", label: "nav.link.book" },
  { to: "/ai", label: "nav.link.ai" },
];

function UserAvatar({
  src,
  alt,
  size = "h-9 w-9",
}: {
  src?: string | null;
  alt?: string | null;
  size?: string;
}) {
  const { t } = useI18n();
  const avatarFallbackAlt = t("nav.avatarAlt");
  const [error, setError] = useState(false);

  useEffect(() => {
    setError(false);
  }, [src]);

  const initials =
    (alt || "?")
      .trim()
      .split(" ")
      .map((p) => p[0])
      .filter(Boolean)
      .slice(0, 2)
      .join("")
      .toUpperCase() || "?";

  if (!src || error) {
    return (
      <span
        className={`flex ${size} items-center justify-center rounded-full border border-white/20 bg-white/10 text-xs font-medium text-white/80 shadow-[0_0_12px_rgba(255,255,255,0.1)] transition-transform duration-300 group-hover:scale-105 group-hover:border-white/50`}
      >
        {initials}
      </span>
    );
  }

  return (
    <img
      src={src}
      alt={alt || avatarFallbackAlt}
      onError={() => setError(true)}
      className={`${size} rounded-full border border-white/20 object-cover shadow-[0_0_12px_rgba(255,255,255,0.1)] transition-transform duration-300 group-hover:scale-105 group-hover:border-white/50`}
    />
  );
}

export function Navbar() {
  const router = useRouter();
  const { t } = useI18n();
  const { session, profile, user: authUser } = useAuth();
  const user = authUser ?? session?.user ?? null;
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const tour = useOptionalTour();

  const pathname = router.state.location.pathname;
  const role = profile?.role ?? null;
  const staff = isStaffRole(role);
  const admin = isAdminRole(role);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  // Lets the guided tour open and close the menu without reaching into this component.
  useEffect(() => {
    const onNav = (e: Event) => setOpen(!!(e as CustomEvent<{ open: boolean }>).detail?.open);
    window.addEventListener(NAV_EVENT, onNav);
    return () => window.removeEventListener(NAV_EVENT, onNav);
  }, []);

  useEffect(() => {
    if (typeof document === "undefined") return;
    document.body.style.overflow = open ? "hidden" : "";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = "";
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  async function handleSignOut() {
    await supabase.auth.signOut();
    setOpen(false);
    router.navigate({ to: "/" });
  }

  const links = useMemo<NavItem[]>(() => {
    if (!user) return PUBLIC_LINKS;
    const authed = [
      { to: "/dashboard", label: "nav.link.dashboard" },
      { to: "/courses", label: "nav.link.courses" },
      { to: "/academy", label: "nav.link.academy" },
      { to: "/elite", label: "nav.link.elite" },
      { to: "/messages", label: "nav.link.messages" },
      { to: "/portfolios", label: "nav.link.portfolios" },
      { to: "/challenges", label: "nav.link.challenges" },
      { to: "/seminars", label: "nav.link.seminars" },
      { to: "/online-seminars", label: "nav.link.onlineSeminars" },
      { to: "/gallery", label: "nav.link.gallery" },
      { to: "/book", label: "nav.link.book" },
      { to: "/find-job", label: "nav.link.findJob" },
      { to: "/ai", label: "nav.link.ai" },


      ...(staff ? [{ to: "/review", label: "nav.link.reviewQueue" }] : []),
      ...(admin
        ? [
            { to: "/admin", label: "nav.link.admin" },
            { to: "/admin/inbox", label: "nav.link.inbox" },
          ]
        : []),
    ] as NavItem[];
    return authed;
  }, [user, staff, admin]);

  const avatarSrc =
    profile?.avatar_url ||
    user?.user_metadata?.avatar_url ||
    user?.user_metadata?.picture ||
    null;

  const displayName = profile?.full_name || user?.email || "";

  const isActive = (to: string) =>
    pathname === to || pathname.startsWith(`${to}/`);

  return (
    <>
      <header
        className={[
          "fixed inset-x-0 top-0 z-50 transition-all duration-300",
          scrolled
            ? "border-b border-white/10 bg-black/80 backdrop-blur-md"
            : "border-b border-transparent bg-transparent",
        ].join(" ")}
      >
        <nav
          aria-label={t("nav.mainNav")}
          className="mx-auto flex h-20 max-w-6xl items-center justify-between gap-4 px-5 sm:px-8"
        >
          {/* Brand Logo */}
          <Link
            to="/"
            className="flex items-center gap-3.5 group notranslate"
            aria-label={t("nav.home")}
          >
            <div className="relative flex items-center justify-center">
              <div className="absolute inset-0 rounded-full bg-white/10 blur-sm opacity-0 transition-opacity duration-300 group-hover:opacity-100" />
              <img
                src={logo}
                alt="ΛURΛ"
                aria-hidden
                className="relative h-11 w-11 rounded-full border border-white/20 object-cover shadow-[0_0_15px_rgba(255,255,255,0.08)] transition-transform duration-300 group-hover:scale-105"
              />
            </div>

            <div className="flex flex-col justify-center">
              <span className="inline-block origin-left scale-x-125 text-base font-extralight tracking-[0.45em] text-neutral-100 leading-none">
                ΛURΛ
              </span>
              <span className="inline-block origin-left scale-x-110 text-[9px] font-extralight tracking-[0.35em] text-neutral-400 uppercase mt-1 leading-none">
                {t("nav.brandSub")}
              </span>
            </div>
          </Link>

          {/* Right Header Actions */}
          <div className="flex items-center gap-3">
            <LanguageToggle className="scale-90 sm:scale-100" />

            {user ? (
              <Link
                to="/profile"
                className="group relative flex items-center justify-center focus:outline-none focus-visible:ring-2 focus-visible:ring-white/50"
                aria-label={t("nav.viewProfile")}
              >
                <UserAvatar src={avatarSrc} alt={displayName} size="h-9 w-9" />
              </Link>
            ) : (
              <Link
                to="/pricing"
                className="hidden rounded-full border border-white/20 px-5 py-2 text-[10px] font-extralight uppercase tracking-[0.35em] text-neutral-100 transition-all duration-300 scale-x-105 hover:-translate-y-0.5 hover:border-white/45 hover:shadow-[0_0_24px_-8px_rgba(255,255,255,0.35)] focus:outline-none focus-visible:ring-2 focus-visible:ring-white/50 sm:inline-flex"
              >
                {t("nav.start")}
              </Link>
            )}

            {/* Hamburger Button (Mobile & Desktop) */}
            <button
              type="button"
              onClick={() => setOpen((v) => !v)}
              aria-label={open ? t("nav.closeMenu") : t("nav.openMenu")}
              aria-expanded={open}
              aria-controls="aura-nav-panel"
              data-tour="nav-menu-button"
              className="chrome-surface group flex h-10 w-10 items-center justify-center rounded-xl focus:outline-none focus-visible:ring-2 focus-visible:ring-white/50"
            >
              <span
                aria-hidden
                className="flex flex-col items-center justify-center gap-[5px]"
              >
                <span
                  className={[
                    "block h-[1.5px] w-4 bg-neutral-900 transition-transform duration-300",
                    open ? "translate-y-[6.5px] rotate-45" : "",
                  ].join(" ")}
                />
                <span
                  className={[
                    "block h-[1.5px] w-4 bg-neutral-900 transition-opacity duration-200",
                    open ? "opacity-0" : "opacity-100",
                  ].join(" ")}
                />
                <span
                  className={[
                    "block h-[1.5px] w-4 bg-neutral-900 transition-transform duration-300",
                    open ? "-translate-y-[6.5px] -rotate-45" : "",
                  ].join(" ")}
                />
              </span>
            </button>
          </div>
        </nav>
      </header>

      <AnimatePresence>
        {open && (
          <>
            <motion.button
              type="button"
              aria-label={t("nav.closeMenu")}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setOpen(false)}
              className="fixed inset-0 z-40 cursor-default bg-black/60 backdrop-blur-sm"
            />

            <motion.aside
              id="aura-nav-panel"
              data-tour="nav-panel"
              initial={{ x: "100%" }}
              animate={{ x: 0 }}
              exit={{ x: "100%" }}
              transition={{
                type: "tween",
                duration: 0.35,
                ease: [0.22, 1, 0.36, 1],
              }}
              className="fixed inset-y-0 right-0 z-50 flex w-full max-w-sm flex-col overflow-y-auto border-l border-white/10 bg-[#050505] px-6 py-6"
            >
              <div className="flex items-center justify-between">
                <span className="inline-block scale-x-110 origin-left text-[10px] font-extralight uppercase tracking-[0.4em] text-neutral-500">
                  {t("nav.menu")}
                </span>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  aria-label={t("nav.closeMenu")}
                  className="chrome-surface flex h-9 w-9 items-center justify-center rounded-lg text-lg leading-none text-neutral-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-white/50"
                >
                  ✕
                </button>
              </div>

              {/* Profile Card */}
              {user && (
                <Link
                  to="/profile"
                  onClick={() => setOpen(false)}
                  className="mt-6 flex items-center gap-4 rounded-2xl border border-white/10 bg-[#0A0A0A] p-4 transition-colors hover:border-white/25"
                >
                  <UserAvatar
                    src={avatarSrc}
                    alt={displayName}
                    size="h-11 w-11"
                  />
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-extralight text-neutral-100">
                      {displayName || t("nav.myProfile")}
                    </span>
                    <span className="block text-[10px] font-extralight uppercase tracking-[0.2em] text-neutral-500">
                      {t("nav.viewProfile")}
                    </span>
                  </span>
                </Link>
              )}

              {/* Navigation Links inside Drawer */}
              <ul className="mt-6 flex-1 space-y-1" data-tour="nav-links">
                {links.map((item) => (
                  <li key={item.to}>
                    <Link
                      to={item.to}
                      data-nav-link={item.to}
                      onClick={() => setOpen(false)}
                      aria-current={isActive(item.to) ? "page" : undefined}
                      className={[
                        "group flex items-center justify-between rounded-xl px-4 py-3.5 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-white/50",
                        isActive(item.to)
                          ? "bg-white/[0.06] text-white font-normal"
                          : "text-neutral-400 hover:bg-white/[0.04] hover:text-neutral-100",
                      ].join(" ")}
                    >
                      <span className="inline-block scale-x-110 origin-left text-xs font-extralight uppercase tracking-[0.3em]">
                        {t(item.label)}
                      </span>
                      <span
                        aria-hidden
                        className="text-neutral-600 transition-transform duration-300 group-hover:translate-x-1"
                      >
                        →
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>

              <div className="mt-6 border-t border-white/10 pt-5">
                <div className="mb-5 flex justify-center">
                  <LanguageToggle />
                </div>
                {user && tour && tourIdForPath(pathname) && (
                  <button
                    type="button"
                    onClick={() => {
                      const id = tourIdForPath(pathname);
                      setOpen(false);
                      if (id) window.setTimeout(() => tour.start(id, { force: true }), 400);
                    }}
                    className="mb-4 w-full rounded-full px-5 py-2 text-center text-[10px] font-extralight uppercase tracking-[0.3em] text-neutral-500 transition-colors hover:text-neutral-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-white/40"
                  >
                    {t("tour.ui.replay")}
                  </button>
                )}
                {user ? (
                  <button
                    type="button"
                    onClick={handleSignOut}
                    className="w-full rounded-full border border-white/15 px-5 py-3 text-[10px] font-extralight uppercase tracking-[0.3em] text-neutral-300 transition-colors hover:border-white/40 hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-white/50"
                  >
                    {t("nav.signOut")}
                  </button>
                ) : (
                  <div className="space-y-3">
                    <Link
                      to="/pricing"
                      onClick={() => setOpen(false)}
                      className="block rounded-full border border-white/25 px-5 py-3 text-center text-[10px] font-extralight uppercase tracking-[0.3em] text-neutral-100 transition-colors hover:border-white/50 focus:outline-none focus-visible:ring-2 focus-visible:ring-white/50"
                    >
                      {t("nav.startNow")}
                    </Link>
                    <Link
                      to="/login"
                      onClick={() => setOpen(false)}
                      className="block px-5 py-2 text-center text-[10px] font-extralight uppercase tracking-[0.35em] text-neutral-500 transition-colors hover:text-neutral-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-white/50"
                    >
                      {t("nav.signIn")}
                    </Link>
                  </div>
                )}
                <p className="mt-5 text-center text-[9px] font-extralight uppercase tracking-[0.35em] text-neutral-600">
                  {t("nav.footerTag")}
                </p>
              </div>
            </motion.aside>
          </>
        )}
      </AnimatePresence>
    </>
  );
}