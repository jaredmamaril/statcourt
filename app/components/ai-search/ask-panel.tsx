"use client";

import { Sparkles, X } from "lucide-react";
import { useEffect, useRef } from "react";
import { useAskPanel } from "./ask-panel-context";
import { AskStatCourt } from "./ask-statcourt";

// The Ask StatCourt panel: a right-side panel on desktop, a full-screen sheet on mobile.
// It's a modal dialog: Esc and ✕ close it, focus stays inside while it's open and goes
// back to the ✦ button that opened it. It stays mounted, so the last answer is still
// there when it's reopened; nothing is sent to the model but the current question.

export const ASK_PANEL_TITLE_ID = "ask-statcourt-panel-title";

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])';

export function AskStatCourtPanel() {
  const { isOpen, request, close } = useAskPanel();
  const panelRef = useRef<HTMLDivElement | null>(null);

  // No page scroll behind the panel.
  useEffect(() => {
    if (!isOpen) return;

    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    return () => {
      document.body.style.overflow = previous;
    };
  }, [isOpen]);

  // Esc closes and Tab stays inside, wherever focus is (a button that turns disabled
  // mid-search drops focus to the page).
  useEffect(() => {
    if (!isOpen) return;

    function onKeyDown(event: KeyboardEvent) {
      const panel = panelRef.current;

      if (!panel) return;

      if (event.key === "Escape") {
        event.preventDefault();
        close();
        return;
      }

      if (event.key !== "Tab") return;

      const focusable = [...panel.querySelectorAll<HTMLElement>(FOCUSABLE)];
      const first = focusable[0];
      const last = focusable.at(-1);

      if (!first || !last) return;

      const active = document.activeElement;
      const outside = !active || !panel.contains(active);

      if (event.shiftKey && (outside || active === first)) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (outside || active === last)) {
        event.preventDefault();
        first.focus();
      }
    }

    document.addEventListener("keydown", onKeyDown);

    return () => document.removeEventListener("keydown", onKeyDown);
  }, [isOpen, close]);

  return (
    <div className={isOpen ? "" : "pointer-events-none"} inert={!isOpen}>
      {/* Desktop: dims the page; a click outside the panel closes it. */}
      <div
        aria-hidden="true"
        onClick={close}
        className={`fixed inset-0 z-[1000000] hidden bg-black/55 transition-opacity duration-200 lg:block ${
          isOpen ? "opacity-100" : "opacity-0"
        }`}
      />

      {/* Visible as soon as it opens (so the input can take focus); hidden only once it
          has slid out. */}
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={ASK_PANEL_TITLE_ID}
        className={`fixed inset-0 z-[1000001] flex h-dvh flex-col bg-[color:color-mix(in_srgb,var(--court-panel)_97%,black)] duration-200 ease-out lg:left-auto lg:w-[440px] lg:border-l lg:border-[rgb(var(--court-accent-rgb)/0.3)] lg:shadow-[0_0_40px_rgba(0,0,0,0.55)] ${
          isOpen
            ? "visible translate-y-0 transition-transform lg:translate-x-0"
            : "invisible translate-y-full transition-[transform,visibility] lg:translate-x-full lg:translate-y-0"
        }`}
      >
        <div className="flex h-12 shrink-0 items-center justify-between gap-2 border-b border-white/10 px-3 lg:h-14 lg:px-4">
          <h2
            id={ASK_PANEL_TITLE_ID}
            className="flex items-center gap-1.5 font-michroma text-[11px] uppercase tracking-wide text-[var(--court-accent)] lg:text-sm"
          >
            Ask StatCourt
            <Sparkles aria-hidden="true" className="h-3.5 w-3.5 lg:h-4 lg:w-4" />
          </h2>
          <button
            type="button"
            onClick={close}
            aria-label="Close Ask StatCourt"
            className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-md border border-white/10 text-white/70 transition hover:border-[rgb(var(--court-accent-rgb)/0.6)] hover:text-white"
          >
            <X aria-hidden="true" className="h-4 w-4" />
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] lg:p-4">
          {/* A result link opens the player page, so the panel closes behind it. */}
          <AskStatCourt request={request} isOpen={isOpen} onResultNavigate={close} />
        </div>
      </div>
    </div>
  );
}
