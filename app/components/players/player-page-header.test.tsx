import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { PlayerPageHeader } from "./player-page-header";

describe("PlayerPageHeader", () => {
  it("shows a ✦ in the player search that hands off to Ask StatCourt", () => {
    const onAskStatCourt = vi.fn();

    render(<PlayerPageHeader playerSearch="shooting guards" onPlayerSearchChange={vi.fn()} onAskStatCourt={onAskStatCourt} />);

    fireEvent.click(screen.getByRole("button", { name: "Ask StatCourt instead" }));

    expect(onAskStatCourt).toHaveBeenCalledTimes(1);
  });

  it("has no ✦ without a handoff", () => {
    render(<PlayerPageHeader playerSearch="" onPlayerSearchChange={vi.fn()} />);

    expect(screen.queryByRole("button", { name: "Ask StatCourt instead" })).toBeNull();
  });
});
