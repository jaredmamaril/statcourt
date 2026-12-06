import { act, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

type AuthCallback = (event: string, session: { user: { id: string } } | null) => void;

const listeners = new Set<AuthCallback>();

vi.mock("../components/supabase-client", () => ({
  supabase: {
    auth: {
      onAuthStateChange: (callback: AuthCallback) => {
        listeners.add(callback);

        return { data: { subscription: { unsubscribe: () => listeners.delete(callback) } } };
      },
    },
  },
}));

const { default: PrivacyPage } = await import("./page");

function setSession(session: { user: { id: string } } | null) {
  act(() => listeners.forEach((listener) => listener("INITIAL_SESSION", session)));
}

function hrefOf(name: string) {
  return screen.getByRole("link", { name }).getAttribute("href");
}

beforeEach(() => listeners.clear());

describe("/privacy", () => {
  it("sends signed-out visitors through sign-in", () => {
    // Not async: the page reads no cookies or session on the server, so it's static.
    render(<PrivacyPage />);
    setSession(null);

    expect(hrefOf("Privacy Settings")).toBe("/signin?next=%2Fsettings");
    expect(hrefOf("View Activity")).toBe("/signin?next=%2Fprofile");
    expect(hrefOf("Manage Lineups")).toBe("/signin?next=%2Flineups%3Ftab%3Dsaved");
  });

  it("links signed-in users straight to their account pages", () => {
    const { unmount } = render(<PrivacyPage />);
    setSession({ user: { id: "user-1" } });

    expect(hrefOf("Privacy Settings")).toBe("/settings");
    expect(hrefOf("View Activity")).toBe("/profile");
    expect(hrefOf("Manage Lineups")).toBe("/lineups?tab=saved");

    unmount();
    expect(listeners.size).toBe(0);
  });
});
