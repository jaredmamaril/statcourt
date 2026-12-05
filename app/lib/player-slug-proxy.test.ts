import { NextRequest } from "next/server";
import { unstable_doesMiddlewareMatch } from "next/experimental/testing/server";
import { describe, expect, it, vi } from "vitest";
import { config } from "../../proxy";
import {
  createPlayerSlugProxy,
  LINK_MODES,
  NOT_FOUND_PATH,
  PLAYER_SLUG_INDEX_PATH,
} from "./player-slug-proxy";
import { STAT_MODES } from "./share";

const ORIGIN = "https://statcourt.app";
const UTM = "?utm_source=reddit&utm_medium=social&utm_campaign=launch";

// /data/player-slug-index.json as the build writes it: [name, nbaId] per player.
const SLUG_INDEX: [string, number | null][] = [
  ["Normal Guard", 1001],
  ["A.C. Green", 920],
  ["Mike James", 2229],
  ["Mike James", 1628455],
];

function indexFetch() {
  return vi.fn(async () => Response.json(SLUG_INDEX));
}

async function handle(path: string, fetchIndex = indexFetch()) {
  return createPlayerSlugProxy(fetchIndex)(new NextRequest(`${ORIGIN}${path}`));
}

const rewriteOf = (response: Response) => response.headers.get("x-middleware-rewrite");
const passesThrough = (response: Response) =>
  response.headers.get("x-middleware-next") === "1";

describe("proxy matcher for player pages", () => {
  const matches = (path: string) =>
    unstable_doesMiddlewareMatch({ config, url: `${ORIGIN}${path}` });

  it.each([
    "/players/Normal-Guard",
    "/players/NORMAL-GUARD",
    "/players/Normal%20Guard",
    "/players/a.c.-green",
    "/players/normal-guard-1001",
    "/players/mike-james-2229",
    "/players/-normal-guard",
    "/players/normal-guard-",
    "/players/normal--guard",
    "/players/normal-guard?mode=peak",
    "/players/normal-guard/mode/peak",
  ])("runs for a URL that isn't simply a prerendered page (%s)", (path) => {
    expect(matches(path)).toBe(true);
  });

  it.each([
    "/players/normal-guard",
    "/players/normal-guard?utm_source=reddit",
    "/players/a-c-green",
    "/players/mike-james",
    "/players",
    "/players/normal-guard/share-image",
    "/players/normal-guard/share-image?mode=peak",
    "/rankings",
  ])("doesn't run for canonical player pages or other routes (%s)", (path) => {
    expect(matches(path)).toBe(false);
  });
});

describe("wrong-case and old player URLs", () => {
  it("keeps every utm parameter on a wrong-case redirect", async () => {
    const fetchIndex = indexFetch();
    const response = await handle(`/players/Normal-Guard${UTM}`, fetchIndex);

    expect(response.status).toBe(308);
    expect(response.headers.get("location")).toBe(`${ORIGIN}/players/normal-guard${UTM}`);
    expect(fetchIndex).toHaveBeenCalledWith(
      new URL(`${ORIGIN}${PLAYER_SLUG_INDEX_PATH}`),
      expect.anything(),
    );
  });

  it.each([
    ["/players/normal-guard-1001?mode=peak&utm_source=x&ref=a%20b", "/players/normal-guard?mode=peak&utm_source=x&ref=a%20b"],
    ["/players/Normal%20Guard", "/players/normal-guard"],
    ["/players/a.c.-green?utm_campaign=launch", "/players/a-c-green?utm_campaign=launch"],
    ["/players/MIKE-JAMES-2229", "/players/mike-james-2229"],
    ["/players/MIKE-JAMES", "/players/mike-james"],
  ])("redirects %s to %s", async (path, target) => {
    const response = await handle(path);

    expect(response.status).toBe(308);
    expect(response.headers.get("location")).toBe(`${ORIGIN}${target}`);
  });

  it("lets canonical pages through", async () => {
    expect(passesThrough(await handle(`/players/mike-james-2229${UTM}`))).toBe(true);
  });

  it("sends unknown players to the static 404, without rendering a page", async () => {
    for (const path of ["/players/not-a-player-123", "/players/Not-A-Player", "/players/x?mode=peak"]) {
      expect(rewriteOf(await handle(path))).toBe(`${ORIGIN}${NOT_FOUND_PATH}`);
    }
  });

  it("loads the slug index once, and retries after a failure", async () => {
    const fetchIndex = vi
      .fn<typeof fetch>()
      .mockRejectedValueOnce(new Error("network"))
      .mockImplementation(async () => Response.json(SLUG_INDEX));
    const proxy = createPlayerSlugProxy(fetchIndex);
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});

    // Failed load: let it through (a canonical page still works; others get the 404).
    expect(passesThrough(await proxy(new NextRequest(`${ORIGIN}/players/Normal-Guard`)))).toBe(true);
    expect((await proxy(new NextRequest(`${ORIGIN}/players/Normal-Guard`))).status).toBe(308);
    await proxy(new NextRequest(`${ORIGIN}/players/A.C.-Green`));

    expect(fetchIndex).toHaveBeenCalledTimes(2);
    expect(consoleError).toHaveBeenCalledOnce();
    consoleError.mockRestore();
  });
});

describe("shared stat-mode links", () => {
  it("uses the same modes as the share links", () => {
    expect([...LINK_MODES]).toEqual([...STAT_MODES]);
  });

  it("rewrites a known player's mode link to its mode page, keeping the query", async () => {
    expect(rewriteOf(await handle("/players/normal-guard?mode=current&utm_source=x"))).toBe(
      `${ORIGIN}/players/normal-guard/mode/current?mode=current&utm_source=x`,
    );
  });

  it("serves the plain page for an invalid mode", async () => {
    expect(passesThrough(await handle("/players/normal-guard?mode=PEAK"))).toBe(true);
  });

  it("404s direct requests to the mode pages' internal path", async () => {
    const fetchIndex = indexFetch();

    expect(rewriteOf(await handle("/players/normal-guard/mode/peak", fetchIndex))).toBe(
      `${ORIGIN}${NOT_FOUND_PATH}`,
    );
    expect(fetchIndex).not.toHaveBeenCalled();
  });
});
