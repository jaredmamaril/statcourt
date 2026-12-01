"use client";

import type { ReactNode } from "react";
import type { AiSearchSurface } from "../../lib/analytics";
import { useAskPanel } from "./ask-panel-context";

type AskStatCourtButtonProps = {
  className: string;
  children: ReactNode;
  entry: AiSearchSurface;
  ariaLabel?: string;
  // Text to hand over (the /players search bar); it's put in the input, not submitted.
  query?: string;
  onOpen?: () => void;
};

// A ✦ button that opens the Ask StatCourt panel. Focus comes back here when it closes.
export function AskStatCourtButton({ className, children, entry, ariaLabel, query, onOpen }: AskStatCourtButtonProps) {
  const { open, isOpen } = useAskPanel();

  return (
    <button
      type="button"
      aria-label={ariaLabel}
      title={ariaLabel}
      aria-haspopup="dialog"
      aria-expanded={isOpen}
      onClick={(event) => {
        onOpen?.();
        open(entry, { query, opener: event.currentTarget });
      }}
      className={className}
    >
      {children}
    </button>
  );
}
