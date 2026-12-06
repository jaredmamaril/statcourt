"use client";

import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import { supabase } from "../components/supabase-client";

type AccountLinkProps = {
  href: string;
  className?: string;
  children: ReactNode;
};

// A link to an account page that goes through sign-in for signed-out visitors. The
// session is read in the browser so /privacy can be static. Until it's known the link
// goes to sign-in, which sends signed-in users straight on to `next`. This only picks
// the link target: the account pages do their own auth checks.
export function AccountLink({ href, className, children }: AccountLinkProps) {
  const [isSignedIn, setIsSignedIn] = useState(false);

  useEffect(() => {
    // Also fires once on subscribe, with the stored session (no network request).
    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      setIsSignedIn(Boolean(session?.user));
    });

    return () => data.subscription.unsubscribe();
  }, []);

  return (
    <Link
      href={isSignedIn ? href : `/signin?next=${encodeURIComponent(href)}`}
      prefetch={isSignedIn ? undefined : false}
      className={className}
    >
      {children}
    </Link>
  );
}
