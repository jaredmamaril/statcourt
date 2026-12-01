"use client";

import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from "react";
import { track, type AiSearchSurface } from "../../lib/analytics";

// Open state for the Ask StatCourt panel. The ✦ buttons call open(); the panel returns
// focus to the button that opened it when it closes.

export type AskPanelRequest = {
  // Increments on every open, so the panel can react to each one.
  id: number;
  entry: AiSearchSurface;
  // Text handed over from the /players search bar; never sent to analytics.
  query?: string;
};

type AskPanelContextValue = {
  isOpen: boolean;
  request: AskPanelRequest | null;
  open: (entry: AiSearchSurface, options?: { query?: string; opener?: HTMLElement | null }) => void;
  close: () => void;
};

const AskPanelContext = createContext<AskPanelContextValue | null>(null);

export function AskPanelProvider({ children }: { children: ReactNode }) {
  const [isOpen, setIsOpen] = useState(false);
  const [request, setRequest] = useState<AskPanelRequest | null>(null);
  const openerRef = useRef<HTMLElement | null>(null);

  const open = useCallback<AskPanelContextValue["open"]>((entry, options = {}) => {
    const query = options.query?.trim() || undefined;

    openerRef.current = options.opener ?? null;
    setRequest((current) => ({ id: (current?.id ?? 0) + 1, entry, query }));
    setIsOpen(true);
    track("ai_search_panel_opened", { entry, prefilled: Boolean(query) });
  }, []);

  const close = useCallback(() => {
    setIsOpen(false);

    const opener = openerRef.current;
    openerRef.current = null;

    // After the panel hides; an opener that's gone (e.g. the mobile menu) is skipped.
    if (opener) window.requestAnimationFrame(() => opener.isConnected && opener.focus());
  }, []);

  const value = useMemo(() => ({ isOpen, request, open, close }), [isOpen, request, open, close]);

  return <AskPanelContext.Provider value={value}>{children}</AskPanelContext.Provider>;
}

export function useAskPanel() {
  const value = useContext(AskPanelContext);

  if (!value) throw new Error("useAskPanel needs an AskPanelProvider");

  return value;
}
