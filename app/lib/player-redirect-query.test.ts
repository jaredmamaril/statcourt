import { NextRequest } from "next/server";
import { unstable_doesMiddlewareMatch } from "next/experimental/testing/server";
import { describe, expect, it, vi } from "vitest";
import { config } from "../../proxy";
import { redirectPlayerWithQuery } from "./player-redirect-query";

const ORIGIN = "https://statcourt.app";
const UTM = "?utm_source=reddit&utm_medium=social&utm_campaign=launch";

// What the static player page answers for a query-less HEAD.
function pageAnswer(status: number, location?: string) {
  return vi.fn(
    async () =>
      new Response(null, { status, headers: location ? { location } : undefined }),
  );
}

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
  ])("runs for a slug that could redirect (%s)", (path) => {
    expect(matches(path)).toBe(true);
  });

  it.each([
    "/players/normal-guard",
    "/players/a-c-green",
    "/players/mike-james",
    "/players",
    "/players/normal-guard/share-image",
    "/players/Normal-Guard/share-image",
    "/rankings",
  ])("doesn't run for canonical player pages or other routes (%s)", (path) => {
    expect(matches(path)).toBe(false);
  });
});

describe("redirectPlayerWithQuery", () => {
  it("keeps every utm parameter on a wrong-case redirect", async () => {
    const fetchPage = pageAnswer(308, "/players/normal-guard");
    const response = await redirectPlayerWithQuery(
      new NextRequest(`${ORIGIN}/players/Normal-Guard${UTM}`),
      fetchPage,
    );

    expect(response.status).toBe(308);
    expect(response.headers.get("location")).toBe(`${ORIGIN}/players/normal-guard${UTM}`);
    // The lookup asks for the path alone, so it's answered from the page's cache.
    expect(fetchPage).toHaveBeenCalledWith(
      new URL(`${ORIGIN}/players/Normal-Guard`),
      expect.objectContaining({ method: "HEAD", redirect: "manual" }),
    );
  });

  it("keeps the full query, mode included, on an old ID-suffix URL", async () => {
    const response = await redirectPlayerWithQuery(
      new NextRequest(`${ORIGIN}/players/normal-guard-1001?mode=peak&utm_source=x&ref=a%20b`),
      pageAnswer(308, "/players/normal-guard"),
    );

    expect(response.headers.get("location")).toBe(
      `${ORIGIN}/players/normal-guard?mode=peak&utm_source=x&ref=a%20b`,
    );
  });

  it("reads a Location header the page sent twice (a cache miss)", async () => {
    const response = await redirectPlayerWithQuery(
      new NextRequest(`${ORIGIN}/players/A.C.-Green${UTM}`),
      vi.fn(
        async () =>
          new Response(null, {
            status: 308,
            headers: [
              ["location", "/players/a-c-green"],
              ["location", "/players/a-c-green"],
            ],
          }),
      ),
    );

    expect(response.headers.get("location")).toBe(`${ORIGIN}/players/a-c-green${UTM}`);
  });

  it("lets canonical pages and unknown players through", async () => {
    for (const status of [200, 404]) {
      const response = await redirectPlayerWithQuery(
        new NextRequest(`${ORIGIN}/players/mike-james-2229${UTM}`),
        pageAnswer(status),
      );

      expect(response.headers.get("x-middleware-next")).toBe("1");
    }
  });

  it("doesn't look anything up without a query string or for RSC requests", async () => {
    const fetchPage = pageAnswer(308, "/players/normal-guard");

    await redirectPlayerWithQuery(new NextRequest(`${ORIGIN}/players/Normal-Guard`), fetchPage);
    await redirectPlayerWithQuery(
      new NextRequest(`${ORIGIN}/players/Normal-Guard?_rsc=abc`, { headers: { rsc: "1" } }),
      fetchPage,
    );

    expect(fetchPage).not.toHaveBeenCalled();
  });

  it("falls back to the page's own redirect if the lookup fails or leaves the site", async () => {
    const failing = vi.fn(async () => {
      throw new Error("network");
    });

    for (const fetchPage of [failing, pageAnswer(308, "https://evil.example/x")]) {
      const response = await redirectPlayerWithQuery(
        new NextRequest(`${ORIGIN}/players/Normal-Guard${UTM}`),
        fetchPage,
      );

      expect(response.headers.get("x-middleware-next")).toBe("1");
    }
  });
});
