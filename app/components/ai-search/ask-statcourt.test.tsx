import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fixturePlayers } from "../../lib/ai-search/test-fixtures";

const track = vi.fn();

vi.mock("../../lib/analytics", () => ({ track: (...args: unknown[]) => track(...args) }));
vi.mock("../../lib/player-api-cache", () => ({ getCachedApiPlayers: vi.fn(async () => fixturePlayers) }));

const { AskStatCourt, AI_SEARCH_EXAMPLES } = await import("./ask-statcourt");
const { requestAskFocus } = await import("./open-ask");

function respondWith(status: number, body: unknown) {
  let resolve!: (response: Response) => void;
  const pending = new Promise<Response>((done) => (resolve = done));
  const fetchMock = vi.fn(() => pending);

  vi.stubGlobal("fetch", fetchMock);

  return { fetchMock, finish: () => act(async () => resolve(Response.json(body, { status }))) };
}

// A message shows once on screen and once in the screen-reader status region.
function expectMessage(text: string) {
  const copies = screen.getAllByText(text);

  expect(copies.some((element) => element.getAttribute("role") !== "status")).toBe(true);
  expect(screen.getByRole("status").textContent).toBe(text);
}

function ask(text: string) {
  fireEvent.change(screen.getByRole("searchbox", { name: "Ask StatCourt about NBA players" }), { target: { value: text } });
  fireEvent.click(screen.getByRole("button", { name: "Ask" }));
}

beforeEach(() => track.mockReset());
afterEach(() => vi.unstubAllGlobals());

describe("AskStatCourt", () => {
  it("the focus-target box takes focus and the handed-over text from an entry point", () => {
    const scrollIntoView = vi.fn();
    Element.prototype.scrollIntoView = scrollIntoView;
    vi.stubGlobal("matchMedia", () => ({ matches: true }));

    render(<AskStatCourt surface="players" focusTarget />);

    const input = screen.getByRole("searchbox", { name: "Ask StatCourt about NBA players" });
    act(() => requestAskFocus("shooting guards"));

    expect(input).toHaveFocus();
    expect(input).toHaveValue("shooting guards");
    expect(scrollIntoView).toHaveBeenCalledWith({ block: "center", behavior: "auto" });
    expect(document.getElementById("ask")).not.toBeNull();
  });

  it("other boxes ignore focus requests", () => {
    render(<AskStatCourt surface="home" />);

    act(() => requestAskFocus("shooting guards"));

    expect(screen.getByRole("searchbox", { name: "Ask StatCourt about NBA players" })).toHaveValue("");
    expect(document.getElementById("ask")).toBeNull();
  });

  it("shows a loading state, then cards from our data with the AI label", async () => {
    const { fetchMock, finish } = respondWith(200, {
      outcome: "ok",
      query: "best shooters",
      results: [{ slug: "stephen-curry", name: "Stephen Curry", reason: "The best shooter ever." }],
      message: null,
      cached: false,
    });

    render(<AskStatCourt surface="players" players={fixturePlayers} />);
    ask("best shooters");

    expect(screen.getByTestId("ai-search-loading")).toBeInTheDocument();
    expect(screen.getByRole("status").textContent).toBe("Searching players…");
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/ai-search",
      expect.objectContaining({ method: "POST", body: JSON.stringify({ query: "best shooters" }) }),
    );

    await finish();

    expect(screen.queryByTestId("ai-search-loading")).toBeNull();
    expect(screen.getByText("AI-picked · stats from StatCourt data")).toBeInTheDocument();
    expect(screen.getByText("The best shooter ever.")).toBeInTheDocument();
    expect(screen.getByText("24.7")).toBeInTheDocument();
  });

  it("shows the refusal message with no results", async () => {
    const { finish } = respondWith(200, {
      outcome: "refused",
      query: "weather",
      results: [],
      message: "I can only answer questions about NBA players.",
      cached: false,
    });

    render(<AskStatCourt surface="home" />);
    ask("what's the weather");
    await finish();

    expectMessage("I can only answer questions about NBA players.");
    expect(screen.queryByRole("list")).toBeNull();
    expect(track).toHaveBeenCalledWith("ai_search_submitted", expect.objectContaining({ outcome: "refused", result_count: 0 }));
  });

  it("shows the error message for fallbacks, rate limits and network errors", async () => {
    for (const [status, body, outcome] of [
      [503, { outcome: "fallback", results: [], message: "Search is unavailable right now. Try the filters instead." }, "fallback"],
      [429, { error: "Too many requests. Try again later." }, "rate_limited"],
    ] as const) {
      const { finish } = respondWith(status, body);
      const view = render(<AskStatCourt surface="home" />);

      ask("best guards");
      await finish();

      expectMessage("message" in body ? body.message : body.error);
      expect(track).toHaveBeenLastCalledWith("ai_search_submitted", expect.objectContaining({ outcome }));
      view.unmount();
    }

    vi.stubGlobal("fetch", vi.fn(async () => Promise.reject(new Error("offline"))));
    render(<AskStatCourt surface="home" />);
    ask("best guards");

    await waitFor(() => expectMessage("Search is unavailable right now. Try the filters instead."));
    expect(track).toHaveBeenLastCalledWith("ai_search_submitted", expect.objectContaining({ outcome: "network_error" }));
  });

  it("runs an example chip as a search", async () => {
    const { fetchMock, finish } = respondWith(200, { outcome: "ok", results: [], message: "No players matched that search." });

    render(<AskStatCourt surface="home" />);
    fireEvent.click(screen.getByRole("button", { name: AI_SEARCH_EXAMPLES[0] }));

    expect(fetchMock).toHaveBeenCalledWith(
      "/api/ai-search",
      expect.objectContaining({ body: JSON.stringify({ query: AI_SEARCH_EXAMPLES[0] }) }),
    );
    expect((screen.getByRole("searchbox") as HTMLInputElement).value).toBe(AI_SEARCH_EXAMPLES[0]);
    await finish();
  });

  it("never sends the search text to analytics", async () => {
    const { finish } = respondWith(200, {
      outcome: "ok",
      results: [{ slug: "stephen-curry", name: "Stephen Curry", reason: "Shooter." }],
      cached: true,
    });

    render(<AskStatCourt surface="players" players={fixturePlayers} />);
    ask("my secret search about curry");
    await finish();
    screen.getByRole("link", { name: /Stephen Curry/ }).click();

    expect(track).toHaveBeenCalledWith("ai_search_submitted", {
      surface: "players",
      outcome: "ok",
      result_count: 1,
      cached: true,
      latency_bucket: expect.any(String),
    });
    expect(track).toHaveBeenCalledWith("ai_search_result_clicked", { surface: "players", rank: 1, slug: "stephen-curry" });
    expect(JSON.stringify(track.mock.calls)).not.toContain("secret");
  });

  it("limits the input to 200 characters and shows the count", () => {
    render(<AskStatCourt surface="home" />);
    const input = screen.getByRole("searchbox") as HTMLInputElement;

    fireEvent.change(input, { target: { value: "best guards" } });

    expect(input.maxLength).toBe(200);
    expect(screen.getByText("11/200")).toBeInTheDocument();
  });
});
