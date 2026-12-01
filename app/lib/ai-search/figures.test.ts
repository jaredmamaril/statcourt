import { describe, expect, it } from "vitest";
import { findFigure, hasFigure } from "./figures";

describe("figures in reasons", () => {
  it("lets basketball idioms through", () => {
    for (const reason of [
      "One of the era's best scorers.",
      "Among the most efficient scorers of his era.",
      "Smooth three-point stroke and deep range.",
      "A volume three-point shooter who changed spacing.",
      "Hit big three-pointers in the clutch.",
      "Elite two-way guard who defends every position.",
      "Pass-first point guard who runs the offense.",
      "Scoring-first wing with a quick release.",
      "Seven-footer who protects the rim.",
      "First-team All-Defense anchor.",
      "Elite rebounder for a guard.",
      "Accuracy from three is among the best ever.",
      "A weighty presence and someone tenacious on defense.",
    ]) {
      expect(findFigure(reason), reason).toBeNull();
    }
  });

  it("catches digits, including years and decades", () => {
    expect(findFigure("Averaging near 28 points per game.")).toBe("28");
    expect(findFigure("Dominant in his mid-2000s stretch.")).toBe("2000");
    expect(findFigure("Shot 45% from three.")).toBe("45");
  });

  it("catches number words tied to a stat or unit", () => {
    for (const [reason, figure] of [
      ["Reached the thirty-point mark often.", "thirty-point"],
      ["Grabbed over eight rebounds a night.", "eight rebounds"],
      ["Shot fifty percent from the field.", "fifty percent"],
      ["Won five titles with Boston.", "five titles"],
      ["Averaged ten assists per game.", "ten assists"],
      ["Scored twenty-five points a night.", "twenty-five points"],
      ["Nearly eight per game on the glass.", "eight per game"],
      ["Three straight MVPs.", "Three straight MVPs"],
      ["Averaged three points off the bench.", "three points"],
    ] as const) {
      expect(findFigure(reason), reason).toBe(figure);
    }
  });

  it("answers yes or no", () => {
    expect(hasFigure("Two-way star.")).toBe(false);
    expect(hasFigure("Twelve rebounds a game.")).toBe(true);
  });
});
