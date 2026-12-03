/** Tiny bridge so tours can open/close the navigation drawer without importing Navbar. */
export const NAV_EVENT = "aura:nav";

export function setNavOpen(open: boolean) {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent(NAV_EVENT, { detail: { open } }));
}
