import { render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { curry, fixturePlayers, mikeJamesA, wilt } from "../../lib/ai-search/test-fixtures";
import { AI_SEARCH_RESULTS_LABEL, AiSearchResults } from "./ai-search-results";

describe("AiSearchResults", () => {
  it("shows HTML and script in model text and the query as literal text", () => {
    const { container } = render(
      <AiSearchResults
        query={'<img src=x onerror="alert(1)">'}
        players={fixturePlayers}
        results={[
          {
            slug: "stephen-curry",
            name: "Stephen Curry",
            reason: '<script>alert("xss")</script><b>Best</b> shooter **ever**',
          },
        ]}
      />,
    );

    expect(screen.getByText('<script>alert("xss")</script><b>Best</b> shooter **ever**')).toBeInTheDocument();
    expect(screen.getByText('“<img src=x onerror="alert(1)">”')).toBeInTheDocument();
    expect(container.querySelector("script, b, img, strong")).toBeNull();
  });

  it("labels results as AI-picked with stats from StatCourt data", () => {
    render(<AiSearchResults query="guards" players={fixturePlayers} results={[]} />);

    expect(screen.getByText(AI_SEARCH_RESULTS_LABEL)).toBeInTheDocument();
    expect(AI_SEARCH_RESULTS_LABEL).toBe("AI-picked · stats from StatCourt data");
  });

  it("renders stats from our player data, not from the model, with — for untracked stats", () => {
    render(
      <AiSearchResults
        query="legends"
        players={fixturePlayers}
        results={[
          { slug: "stephen-curry", name: "ignored model name", reason: "Shooter." },
          { slug: "wilt-chamberlain", name: "Wilt Chamberlain", reason: "Scorer." },
        ]}
      />,
    );

    const [curryCard, wiltCard] = screen.getAllByRole("listitem");

    expect(within(curryCard).getByRole("link").textContent).toContain(curry.name);
    expect(within(curryCard).getByText("24.7")).toBeInTheDocument();
    expect(within(wiltCard).getByText(String(wilt.stats.ppg))).toBeInTheDocument();
    expect(within(wiltCard).getByText("FG%")).toBeInTheDocument();
  });

  it("links each result to its canonical player page and reports clicks", () => {
    const onResultClick = vi.fn();

    render(
      <AiSearchResults
        query="guards"
        players={fixturePlayers}
        onResultClick={onResultClick}
        results={[{ slug: "mike-james-2229", name: "Mike James", reason: "A guard." }]}
      />,
    );

    const link = screen.getByRole("link", { name: /Mike James/ });
    link.click();

    expect(link.getAttribute("href")).toBe(`/players/mike-james-${mikeJamesA.nbaId}`);
    expect(onResultClick).toHaveBeenCalledWith(1, "mike-james-2229");
  });

  it("shows our stats without a reason line when the reason was dropped", () => {
    render(
      <AiSearchResults query="guards" players={fixturePlayers} results={[{ slug: "stephen-curry", name: "Stephen Curry", reason: "" }]} />,
    );

    const card = screen.getByRole("listitem");

    expect(within(card).getByText("24.7")).toBeInTheDocument();
    expect(card.querySelectorAll("p.leading-snug")).toHaveLength(0);
  });

  it("shows the name and reason before player data loads", () => {
    render(
      <AiSearchResults query="guards" players={null} results={[{ slug: "stephen-curry", name: "Stephen Curry", reason: "Shooter." }]} />,
    );

    expect(screen.getByText("Shooter.")).toBeInTheDocument();
    expect(screen.queryByText("PPG")).toBeNull();
  });
});
