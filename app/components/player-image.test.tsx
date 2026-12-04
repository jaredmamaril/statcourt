import { fireEvent, render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import PlayerImage from "./player-image";
import { getNbaHeadshotUrl } from "./player-images";

const SMALL = getNbaHeadshotUrl(2544);
const LARGE = getNbaHeadshotUrl(2544, "large");

describe("PlayerImage", () => {
  it("uses the NBA CDN sizes as-is, never Image Optimization", () => {
    expect(SMALL).toBe("https://cdn.nba.com/headshots/nba/latest/260x190/2544.png");
    expect(LARGE).toBe("https://cdn.nba.com/headshots/nba/latest/1040x760/2544.png");

    const { container } = render(<PlayerImage src={SMALL} alt="" width={96} height={96} />);
    const image = container.querySelector("img")!;

    expect(image.getAttribute("src")).toBe(SMALL);
    expect(image.getAttribute("srcset")).toBeNull();
    expect(container.querySelector("picture")).toBeNull();
  });

  it("offers the large headshot from the lg breakpoint up", () => {
    const { container } = render(
      <PlayerImage src={SMALL} desktopSrc={LARGE} alt="" width={520} height={380} />,
    );
    const source = container.querySelector("picture > source")!;

    expect(source.getAttribute("media")).toBe("(min-width: 1024px)");
    expect(source.getAttribute("srcset")).toBe(LARGE);
    expect(container.querySelector("picture > img")?.getAttribute("src")).toBe(SMALL);
  });

  it("shows the blank player, without the large source, when a headshot fails", () => {
    const { container } = render(
      <PlayerImage src={SMALL} desktopSrc={LARGE} alt="" width={520} height={380} />,
    );

    fireEvent.error(container.querySelector("img")!);

    expect(container.querySelector("picture")).toBeNull();
    expect(container.querySelector("img")?.getAttribute("src")).toMatch(/\/blank-player\.svg$/);
  });
});
