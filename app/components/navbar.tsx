"use client";

import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { supabase } from "./supabase-client";
import { FeedbackMenu } from "./feedback/feedback-menu";
import { AskStatCourtButton } from "./ai-search/ask-statcourt-entry";
import { useUserProfile } from "../lib/use-user-profile";
import { resetStatCourtTheme } from "../lib/themes";
import {
  Activity,
  Bookmark,
  Globe2,
  LayoutDashboard,
  LogOut,
  Menu,
  Settings,
  Sparkles,
  Trophy,
  User,
  UserCircle,
  Users,
  X,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";

{
  /* Future: consider adding a mobile menu for smaller screens, and implementing user authentication to conditionally show different nav items or a user profile dropdown when signed in */
}
type NavItem = {
  label: string;
  href: string;
  icon: LucideIcon;
  color: string;
};
{
  /* Nav items | Future: generated from API or database in the future for easier maintenance and scalability */
}
const navItems: NavItem[] = [
  { label: "court", href: "/court", icon: Activity, color: "#A855F7" },
  { label: "players", href: "/players", icon: Users, color: "#1bc2ec" },
  { label: "community", href: "/community", icon: Globe2, color: "#14F1D9" },
  { label: "rankings", href: "/rankings", icon: Trophy, color: "#EFBF04" },
  {
    label: "lineups",
    href: "/lineups",
    icon: LayoutDashboard,
    color: "#22C55E",
  },
];

// Ask StatCourt in the header: a ✦ icon on mobile and between lg and xl, the
// "Ask StatCourt ✦" text button from xl. On mobile, Create Account is icon-only to fit.
const headerIconButton =
  "flex h-11 w-11 items-center justify-center rounded-md border border-[color:rgb(var(--court-accent-rgb)/0.45)] bg-[color:rgb(var(--court-accent-rgb)/0.1)] text-[var(--court-accent)] shadow-[0_0_14px_rgb(var(--court-accent-rgb)/0.18)] transition hover:border-[color:rgb(var(--court-accent-rgb)/0.8)] hover:bg-[color:rgb(var(--court-accent-rgb)/0.18)] hover:text-white";

export default function Navbar() {
  // Path to desired page
  const pathname = usePathname();
  const {
    user,
    isLoadingUser,
    isLoadingProfile,
    displayName: userDisplayName,
    initial: userInitial,
    avatarUrl: userAvatarUrl,
  } = useUserProfile();

  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [isUserMenuOpen, setIsUserMenuOpen] = useState(false);
  const mobileMenuId = "statcourt-mobile-navigation";
  const userMenuId = "statcourt-account-menu";
  const mobileMenuButtonRef = useRef<HTMLButtonElement | null>(null);
  const mobileMenuPanelRef = useRef<HTMLDivElement | null>(null);
  const userMenuRef = useRef<HTMLDivElement | null>(null);

  async function signOut() {
    await supabase.auth.signOut();
    resetStatCourtTheme();
    setIsUserMenuOpen(false);
  }

  // Scrolling to the top when new page is clicked
  useEffect(() => {
    window.scrollTo({
      top: 0,
      behavior: "auto",
    });
  }, [pathname]);

  useEffect(() => {
    if (!isMobileMenuOpen && !isUserMenuOpen) {
      return;
    }

    function closeOpenMenus(event: PointerEvent) {
      const target = event.target;

      if (!(target instanceof Node)) {
        return;
      }

      const clickedMobileMenu =
        mobileMenuButtonRef.current?.contains(target) ||
        mobileMenuPanelRef.current?.contains(target);
      const clickedUserMenu = userMenuRef.current?.contains(target);

      if (isMobileMenuOpen && !clickedMobileMenu) {
        setIsMobileMenuOpen(false);
      }

      if (isUserMenuOpen && !clickedUserMenu) {
        setIsUserMenuOpen(false);
      }
    }

    function closeOnEscape(event: KeyboardEvent) {
      if (event.key !== "Escape") {
        return;
      }

      setIsMobileMenuOpen(false);
      setIsUserMenuOpen(false);
    }

    document.addEventListener("pointerdown", closeOpenMenus);
    document.addEventListener("keydown", closeOnEscape);

    return () => {
      document.removeEventListener("pointerdown", closeOpenMenus);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [isMobileMenuOpen, isUserMenuOpen]);

  if (pathname === "/") {
    return null; // Don't render the navbar on the homepage
  }

  return (
    <>
      <header
        className="border-b border-white/10 bg-background"
        style={{
          position: "fixed",
          top: 0,
          left: 0,
          right: 0,
          zIndex: 999999, // On top of everything
        }}
      >
        <div className="grid h-12 w-full grid-cols-[auto_1fr_auto] items-center gap-2 px-2 lg:px-3">
          {/* Logo and site name on the left */}
          <Link
            href="/"
            onClick={() => {
              setIsMobileMenuOpen(false);
              setIsUserMenuOpen(false);
            }}
            className="flex w-fit items-center gap-3"
          >
            <Image
              src="/statcourt-logo.svg"
              alt="StatCourt Logo"
              width={32}
              height={32}
              priority
              className="h-10 w-10 rounded-md lg:h-12 lg:w-12"
            />
            {/* Hidden on the narrowest phones so the header icons fit. */}
            <span className="hidden font-michroma text-lg font-bold text-[var(--court-accent)] min-[390px]:block min-[420px]:text-xl xl:text-2xl">
              statcourt
            </span>
          </Link>
          <nav className="hidden items-center justify-center gap-3 lg:flex xl:gap-6">
            {/* Navigation links */}
            {navItems.map((item) => {
              const isActive = pathname === item.href;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  scroll={true}
                  onClick={() => {
                    setIsMobileMenuOpen(false);
                    setIsUserMenuOpen(false);
                  }}
                  className={`font-michroma text-base transition-colors duration-200 ${isActive ? "text-[var(--court-accent)] text-lg font-bold" : "text-white/90 hover:text-[var(--court-accent)]"}`}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>
          <div className="flex items-center justify-end justify-self-end gap-2">
            <AskStatCourtButton
              entry="header"
              onOpen={() => {
                setIsMobileMenuOpen(false);
                setIsUserMenuOpen(false);
              }}
              className="hidden min-h-10 items-center gap-2 whitespace-nowrap rounded-md border border-[color:rgb(var(--court-accent-rgb)/0.45)] bg-[color:rgb(var(--court-accent-rgb)/0.08)] px-3 font-michroma text-[9px] uppercase tracking-wide text-[var(--court-accent)] shadow-[0_0_14px_rgb(var(--court-accent-rgb)/0.16)] transition hover:border-[color:rgb(var(--court-accent-rgb)/0.75)] hover:bg-[color:rgb(var(--court-accent-rgb)/0.14)] hover:text-white xl:inline-flex"
            >
              Ask StatCourt
              <Sparkles aria-hidden="true" className="h-3.5 w-3.5" />
            </AskStatCourtButton>

            {!isLoadingUser && !isLoadingProfile ? (
              <FeedbackMenu isSignedIn={Boolean(user)} />
            ) : null}

            {/* The ✦ icon: on mobile, and between lg and xl, where the text button
                doesn't fit beside the nav links. */}
            <AskStatCourtButton
              ariaLabel="Ask StatCourt"
              entry="header"
              onOpen={() => {
                setIsMobileMenuOpen(false);
                setIsUserMenuOpen(false);
              }}
              className={`${headerIconButton} xl:hidden`}
            >
              <Sparkles aria-hidden="true" className="h-4 w-4" />
            </AskStatCourtButton>

            <button
              ref={mobileMenuButtonRef}
              type="button"
              onClick={() => {
                setIsMobileMenuOpen((current) => !current);
                setIsUserMenuOpen(false);
              }}
              className="flex h-11 w-11 items-center justify-center rounded-md border border-[color:rgb(var(--court-accent-rgb)/0.45)] bg-[color:rgb(var(--court-accent-rgb)/0.1)] text-[var(--court-accent)] shadow-[0_0_14px_rgb(var(--court-accent-rgb)/0.18)] transition hover:border-[color:rgb(var(--court-accent-rgb)/0.8)] hover:bg-[color:rgb(var(--court-accent-rgb)/0.18)] hover:text-white lg:hidden"
              aria-label="Toggle navigation menu"
              aria-expanded={isMobileMenuOpen}
              aria-controls={mobileMenuId}
              aria-haspopup="true"
            >
              {isMobileMenuOpen ? (
                <X className="h-4 w-4" />
              ) : (
                <Menu className="h-4 w-4" />
              )}
            </button>

            {isLoadingUser || isLoadingProfile ? (
              <div className="h-9 w-9 rounded-md border border-white/10 bg-white/5 lg:h-10 lg:w-44" />
            ) : user ? (
              <>
                <div ref={userMenuRef} className="relative">
                  <button
                    type="button"
                    onClick={() => {
                      setIsUserMenuOpen((current) => !current);
                      setIsMobileMenuOpen(false);
                    }}
                    className="flex h-11 w-11 items-center justify-center rounded-md border border-[color:rgb(var(--court-accent-rgb)/0.6)] bg-[color:rgb(var(--court-accent-rgb)/0.1)] font-michroma text-[12px] text-[var(--court-accent)] shadow-[0_0_18px_rgb(var(--court-accent-rgb)/0.24)] transition hover:border-[var(--court-accent)] hover:bg-[color:rgb(var(--court-accent-rgb)/0.2)] hover:text-white hover:shadow-[0_0_24px_rgb(var(--court-accent-rgb)/0.42)] lg:h-10 lg:w-44 lg:justify-start lg:gap-2 lg:px-3"
                    aria-expanded={isUserMenuOpen}
                    aria-controls={userMenuId}
                    aria-haspopup="menu"
                    aria-label="Open account menu"
                  >
                    <span className="relative flex h-7 w-7 shrink-0 items-center justify-center overflow-hidden rounded bg-[var(--court-panel)] text-[10px] uppercase text-[var(--court-accent)]">
                      {userAvatarUrl ? (
                        <Image
                          src={userAvatarUrl}
                          alt=""
                          fill
                          sizes="28px"
                          className="object-cover"
                        />
                      ) : (
                        userInitial
                      )}
                    </span>

                    <span className="hidden min-w-0 flex-1 truncate text-left lg:block">
                      {userDisplayName}
                    </span>
                  </button>

                  <div
                    id={userMenuId}
                    role="menu"
                    className={`absolute right-0 top-10 z-999 w-36 rounded-md border border-white/10 bg-[color:color-mix(in_srgb,var(--court-panel)_95%,transparent)] p-1.5 shadow-[0_0_20px_rgba(0,0,0,0.4)] transition lg:top-11 lg:w-44 lg:p-2 ${
                      isUserMenuOpen
                        ? "pointer-events-auto translate-y-0 opacity-100"
                        : "pointer-events-none -translate-y-1 opacity-0"
                    }`}
                  >
                    <Link
                      role="menuitem"
                      href="/profile"
                      onClick={() => setIsUserMenuOpen(false)}
                      className="flex items-center gap-1.5 rounded px-2 py-1.5 text-left font-michroma text-[7px] uppercase text-white/90 transition hover:bg-white/5 hover:text-[var(--court-accent)] lg:gap-2 lg:px-3 lg:py-2 lg:text-[10px]"
                    >
                      <UserCircle className="h-3 w-3 lg:h-3.5 lg:w-3.5" />
                      My Profile
                    </Link>

                    <Link
                      role="menuitem"
                      href="/lineups?tab=saved"
                      onClick={() => setIsUserMenuOpen(false)}
                      className="flex items-center gap-1.5 rounded px-2 py-1.5 text-left font-michroma text-[7px] uppercase text-white/90 transition hover:bg-white/5 hover:text-[var(--court-accent)] lg:gap-2 lg:px-3 lg:py-2 lg:text-[10px]"
                    >
                      <Bookmark className="h-3 w-3 lg:h-3.5 lg:w-3.5" />
                      Saved Lineups
                    </Link>

                    <Link
                      role="menuitem"
                      href="/settings"
                      onClick={() => setIsUserMenuOpen(false)}
                      className="flex items-center gap-1.5 rounded px-2 py-1.5 text-left font-michroma text-[7px] uppercase text-white/90 transition hover:bg-white/5 hover:text-[var(--court-accent)] lg:gap-2 lg:px-3 lg:py-2 lg:text-[10px]"
                    >
                      <Settings className="h-3 w-3 lg:h-3.5 lg:w-3.5" />
                      Settings
                    </Link>

                    <button
                      role="menuitem"
                      type="button"
                      onClick={signOut}
                      className="mt-1 flex w-full cursor-pointer items-center gap-1.5 rounded border-t border-white/10 px-2 py-1.5 text-left font-michroma text-[7px] uppercase text-red-600/80 transition hover:bg-white/5 hover:text-red-600 lg:gap-2 lg:px-3 lg:py-2 lg:text-[10px]"
                    >
                      <LogOut className="h-3 w-3 lg:h-3.5 lg:w-3.5" />
                      Sign Out
                    </button>
                  </div>
                </div>
              </>
            ) : (
              <Link
                href="/signin?mode=signup"
                aria-label="Create account"
                className="w-11 justify-center px-0 lg:w-auto lg:justify-start
                  group inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-md
                  border border-[color:rgb(var(--court-accent-rgb)/0.6)] bg-[color:color-mix(in_srgb,var(--court-panel)_80%,transparent)]
                  py-2 font-michroma text-[7px] uppercase tracking-wide
                  text-[var(--court-accent)] shadow-[0_0_18px_rgb(var(--court-accent-rgb)/0.22)]
                  transition duration-200
                  hover:border-[color:rgb(var(--court-accent-rgb)/0.8)] hover:bg-[color:rgb(var(--court-accent-rgb)/0.1)]
                  hover:text-white hover:shadow-[0_0_20px_rgb(var(--court-accent-rgb)/0.35)]
                  active:scale-[0.97]
                  lg:gap-2 lg:px-3.5 lg:text-[9px]
                "
              >
                <User
                  aria-hidden="true"
                  className="h-4 w-4 transition group-hover:brightness-125 lg:h-3.5 lg:w-3.5"
                />
                <span className="hidden lg:inline">
                  Create account
                </span>
              </Link>
            )}
          </div>
        </div>
      </header>

      {isMobileMenuOpen && (
        <div
          id={mobileMenuId}
          ref={mobileMenuPanelRef}
          role="navigation"
          aria-label="Mobile navigation"
          className="fixed left-0 right-0 top-12 z-999998 border-b border-[color:rgb(var(--court-accent-rgb)/0.2)] bg-[color:color-mix(in_srgb,var(--court-panel)_95%,transparent)] px-3 py-2 shadow-[0_0_24px_rgba(0,0,0,0.45)] lg:hidden"
        >
          <div className="grid gap-1.5">
            {navItems.map((item) => {
              const isActive = pathname === item.href;
              const Icon = item.icon;

              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => {
                    setIsMobileMenuOpen(false);
                    setIsUserMenuOpen(false);
                  }}
                  className="flex items-center gap-2 rounded-md border bg-black/20 px-2.5 py-2 font-michroma text-[8px] uppercase tracking-wide transition hover:bg-white/5"
                  style={{
                    borderColor: isActive ? item.color : `${item.color}55`,
                    color: item.color,
                    boxShadow: isActive ? `0 0 14px ${item.color}33` : "none",
                  }}
                >
                  <Icon className="h-3 w-3 shrink-0" />
                  <span className="min-w-0 truncate">{item.label}</span>
                </Link>
              );
            })}

            {!isLoadingUser && !isLoadingProfile && !user && (
              <div className="mt-1 border-t border-white/10 pt-2">
                <Link
                  href="/signin?mode=signup"
                  onClick={() => setIsMobileMenuOpen(false)}
                  className="block rounded-md border border-[color:rgb(var(--court-accent-rgb)/0.55)] bg-[color:rgb(var(--court-accent-rgb)/0.1)] px-2.5 py-2 text-center font-michroma text-[7px] uppercase tracking-wide text-[var(--court-accent)] transition hover:bg-[color:rgb(var(--court-accent-rgb)/0.18)] hover:text-white"
                >
                  Create account
                </Link>
              </div>
            )}
          </div>
        </div>
      )}

      <div className="h-12" aria-hidden="true" />
    </>
  );
}
