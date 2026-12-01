// Entry points to Ask StatCourt (the header buttons, the /players search bar). The
// box lives on /players; entries elsewhere link to it, and entries on /players ask the
// box to focus itself through a window event.

export const ASK_STATCOURT_HASH = "ask";
export const ASK_STATCOURT_HREF = `/players#${ASK_STATCOURT_HASH}`;
export const ASK_STATCOURT_FOCUS_EVENT = "statcourt:ask-focus";

export type AskFocusDetail = { query?: string };

export function requestAskFocus(query?: string) {
  window.dispatchEvent(
    new CustomEvent<AskFocusDetail>(ASK_STATCOURT_FOCUS_EVENT, { detail: { query } }),
  );
}

// Matches the site's reduced-motion system: the user setting wins, else the OS setting.
export function prefersReducedMotion() {
  const root = document.documentElement;

  if (root.classList.contains("statcourt-reduced-motion")) return true;
  if (root.dataset.statcourtReducedMotion === "off") return false;

  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}
