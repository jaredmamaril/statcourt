import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { AI_SEARCH_RESULTS_LABEL, AiSearchResults } from "./ai-search-results";

describe("AiSearchResults", () => {
  it("shows HTML and script in model text as literal text", () => {
    const { container } = render(
      <AiSearchResults
        query={'<img src=x onerror="alert(1)">'}
        message={null}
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
    expect(container.querySelector("script, b, img, strong")).toBeNull();
    expect(screen.getByRole("region").getAttribute("aria-label")).toBe(
      'AI search results for <img src=x onerror="alert(1)">',
    );
  });

  it("labels results as AI-picked with stats from StatCourt data", () => {
    render(<AiSearchResults query="guards" message={null} results={[]} />);

    expect(screen.getByText(AI_SEARCH_RESULTS_LABEL)).toBeInTheDocument();
    expect(AI_SEARCH_RESULTS_LABEL).toBe("AI-picked · stats from StatCourt data");
  });

  it("links each result to its player page by slug only", () => {
    render(
      <AiSearchResults
        query="guards"
        message={null}
        results={[{ slug: "mike-james-2229", name: "Mike James", reason: "A guard." }]}
      />,
    );

    expect(screen.getByRole("link", { name: "Mike James" }).getAttribute("href")).toBe("/players/mike-james-2229");
  });
});
