import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

const open = vi.fn();

vi.mock("../ai-search/ask-panel-context", () => ({ useAskPanel: () => ({ open, isOpen: false }) }));

const { PlayerPageHeader } = await import("./player-page-header");

describe("PlayerPageHeader", () => {
  it("shows a ✦ in the player search that opens Ask StatCourt with the typed text", () => {
    render(<PlayerPageHeader playerSearch="shooting guards" onPlayerSearchChange={vi.fn()} showAskStatCourt />);

    fireEvent.click(screen.getByRole("button", { name: "Ask StatCourt instead" }));

    expect(open).toHaveBeenCalledWith("player_search", expect.objectContaining({ query: "shooting guards" }));
  });

  it("has no ✦ unless asked", () => {
    render(<PlayerPageHeader playerSearch="" onPlayerSearchChange={vi.fn()} />);

    expect(screen.queryByRole("button", { name: "Ask StatCourt instead" })).toBeNull();
  });
});
