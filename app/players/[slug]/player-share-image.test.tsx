// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ loadCards: vi.fn(), getCard: vi.fn(), readFile: vi.fn() }));

vi.mock("node:fs/promises", () => ({ readFile: mocks.readFile, default: { readFile: mocks.readFile } }));
vi.mock("next/og", () => ({
  ImageResponse: class extends Response {
    constructor(_element: unknown, options: { headers?: HeadersInit }) {
      super("png", { headers: options.headers });
    }
  },
}));
vi.mock("../../components/player-data-source", () => ({
  getAppPlayerShareCardSources: mocks.loadCards,
}));
vi.mock("../../lib/player-share-card", () => ({ getPlayerShareCard: mocks.getCard }));

const { renderPlayerShareImage } = await import("./player-share-image");

const LONG_CACHE = "public, s-maxage=31536000";

async function getCacheControl() {
  const response = await renderPlayerShareImage("lamelo-ball", "peak", { "Cache-Control": LONG_CACHE });

  return response.headers.get("Cache-Control");
}

beforeEach(() => {
  mocks.loadCards.mockReset().mockResolvedValue([]);
  mocks.getCard.mockReset().mockReturnValue({ name: "LaMelo Ball" });
  mocks.readFile.mockReset().mockResolvedValue(Buffer.from("font"));
});

describe("renderPlayerShareImage caching", () => {
  it("uses the caller's cache headers for a complete card", async () => {
    expect(await getCacheControl()).toBe(LONG_CACHE);
  });

  it("never caches the fallback card when the player data can't be loaded", async () => {
    mocks.loadCards.mockRejectedValue(new Error("database down"));

    expect(await getCacheControl()).toBe("no-store");
  });

  it("never caches a card drawn without its font", async () => {
    mocks.readFile.mockRejectedValue(new Error("missing"));

    expect(await getCacheControl()).toBe("no-store");
  });
});
