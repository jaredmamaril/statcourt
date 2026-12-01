import { render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ASK_STATCOURT_FOCUS_EVENT, ASK_STATCOURT_HREF } from "./open-ask";

let pathname = "/court";

vi.mock("next/navigation", () => ({ usePathname: () => pathname }));

const { AskStatCourtLink } = await import("./ask-statcourt-entry");

afterEach(() => {
  pathname = "/court";
});

describe("AskStatCourtLink", () => {
  it("links to the box on /players from other pages", () => {
    render(<AskStatCourtLink ariaLabel="Ask StatCourt" className="">✦</AskStatCourtLink>);

    expect(screen.getByRole("link", { name: "Ask StatCourt" }).getAttribute("href")).toBe(ASK_STATCOURT_HREF);
  });

  it("focuses the box in place on /players instead of navigating", () => {
    pathname = "/players";
    const onFocusRequest = vi.fn();
    const onNavigate = vi.fn();
    window.addEventListener(ASK_STATCOURT_FOCUS_EVENT, onFocusRequest);

    render(
      <AskStatCourtLink ariaLabel="Ask StatCourt" className="" onNavigate={onNavigate}>
        ✦
      </AskStatCourtLink>,
    );

    const click = new MouseEvent("click", { bubbles: true, cancelable: true });
    screen.getByRole("link", { name: "Ask StatCourt" }).dispatchEvent(click);

    expect(click.defaultPrevented).toBe(true);
    expect(onFocusRequest).toHaveBeenCalledTimes(1);
    expect(onNavigate).toHaveBeenCalledTimes(1);
    window.removeEventListener(ASK_STATCOURT_FOCUS_EVENT, onFocusRequest);
  });
});
