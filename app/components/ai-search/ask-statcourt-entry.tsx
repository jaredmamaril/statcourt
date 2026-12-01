"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { ASK_STATCOURT_HREF, requestAskFocus } from "./open-ask";

type AskStatCourtLinkProps = {
  className: string;
  children: ReactNode;
  ariaLabel?: string;
  onNavigate?: () => void;
};

// Opens Ask StatCourt: on /players it focuses the box in place; elsewhere it links there.
export function AskStatCourtLink({ className, children, ariaLabel, onNavigate }: AskStatCourtLinkProps) {
  const pathname = usePathname();

  return (
    <Link
      href={ASK_STATCOURT_HREF}
      aria-label={ariaLabel}
      title={ariaLabel}
      onClick={(event) => {
        onNavigate?.();

        if (pathname === "/players") {
          event.preventDefault();
          requestAskFocus();
        }
      }}
      className={className}
    >
      {children}
    </Link>
  );
}
