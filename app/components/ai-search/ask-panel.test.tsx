import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fixturePlayers } from "../../lib/ai-search/test-fixtures";

const track = vi.fn();

vi.mock("../../lib/analytics", () => ({ track: (...args: unknown[]) => track(...args) }));
vi.mock("../../lib/player-api-cache", () => ({ getCachedApiPlayers: vi.fn(async () => fixturePlayers) }));

const { AskPanelProvider } = await import("./ask-panel-context");
const { AskStatCourtPanel } = await import("./ask-panel");
const { AskStatCourtButton } = await import("./ask-statcourt-entry");

function renderPanel(query?: string) {
  return render(
    <AskPanelProvider>
      <AskStatCourtButton entry={query ? "player_search" : "header"} query={query} ariaLabel="Ask StatCourt" className="">
        ✦
      </AskStatCourtButton>
      <AskStatCourtPanel />
    </AskPanelProvider>,
  );
}

const dialog = () => screen.getByRole("dialog", { name: /Ask StatCourt/ });
const opener = () => screen.getByRole("button", { name: "Ask StatCourt" });

beforeEach(() => track.mockReset());

describe("AskStatCourtPanel", () => {
  it("is closed and inert until a ✦ button opens it", async () => {
    renderPanel();

    expect(dialog()).toHaveAttribute("aria-modal", "true");
    expect(dialog().parentElement).toHaveAttribute("inert");

    fireEvent.click(opener());

    expect(dialog().parentElement).not.toHaveAttribute("inert");
    expect(opener()).toHaveAttribute("aria-expanded", "true");
    await waitFor(() => expect(screen.getByRole("searchbox", { name: "Ask StatCourt about NBA players" })).toHaveFocus());
  });

  it("closes on Esc and returns focus to the button that opened it", async () => {
    renderPanel();
    opener().focus();
    fireEvent.click(opener());

    fireEvent.keyDown(dialog(), { key: "Escape" });

    expect(dialog().parentElement).toHaveAttribute("inert");
    await waitFor(() => expect(opener()).toHaveFocus());
  });

  it("closes on Esc and pulls Tab back in even when focus fell out of the panel", () => {
    renderPanel();
    fireEvent.click(opener());
    (document.activeElement as HTMLElement | null)?.blur();

    fireEvent.keyDown(document.body, { key: "Tab" });
    expect(screen.getByRole("button", { name: "Close Ask StatCourt" })).toHaveFocus();

    (document.activeElement as HTMLElement | null)?.blur();
    fireEvent.keyDown(document.body, { key: "Escape" });
    expect(dialog().parentElement).toHaveAttribute("inert");
  });

  it("closes from the ✕ button", () => {
    renderPanel();
    fireEvent.click(opener());

    fireEvent.click(screen.getByRole("button", { name: "Close Ask StatCourt" }));

    expect(dialog().parentElement).toHaveAttribute("inert");
  });

  it("keeps Tab inside the panel", () => {
    renderPanel();
    fireEvent.click(opener());

    const close = screen.getByRole("button", { name: "Close Ask StatCourt" });
    const chips = screen.getAllByRole("button").filter((button) => dialog().contains(button));
    const last = chips.at(-1)!;

    last.focus();
    fireEvent.keyDown(dialog(), { key: "Tab" });
    expect(close).toHaveFocus();

    fireEvent.keyDown(dialog(), { key: "Tab", shiftKey: true });
    expect(last).toHaveFocus();
  });

  it("opens with the /players search text and tracks the open without it", () => {
    renderPanel("shooting guards");

    fireEvent.click(opener());

    expect(screen.getByRole("searchbox", { name: "Ask StatCourt about NBA players" })).toHaveValue("shooting guards");
    expect(track).toHaveBeenCalledWith("ai_search_panel_opened", { entry: "player_search", prefilled: true });
    expect(JSON.stringify(track.mock.calls)).not.toContain("shooting");
  });

  it("tracks a plain open from the header", () => {
    renderPanel();

    fireEvent.click(opener());

    expect(track).toHaveBeenCalledWith("ai_search_panel_opened", { entry: "header", prefilled: false });
  });

  it("locks page scroll while open", () => {
    renderPanel();

    fireEvent.click(opener());
    expect(document.body.style.overflow).toBe("hidden");

    act(() => fireEvent.keyDown(dialog(), { key: "Escape" }));
    expect(document.body.style.overflow).toBe("");
  });
});
