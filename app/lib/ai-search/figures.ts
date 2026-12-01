// Reasons may describe qualities, never figures: the cards show the real stats, so a
// number the model writes can only be wrong or redundant. A figure is any digit, or a
// number word attached to a stat or unit ("thirty-point", "eight rebounds", "fifty
// percent", "five titles", "eight per game"). Basketball idioms pass: "one of",
// "three-point shooter", "three-pointer", "two-way", "pass-first", "seven-footer",
// "first-team". Fixed patterns only: never a regex built from model text.

const NUMBER_WORD =
  "(?:zero|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred|thousand|million|dozen|half)(?:-(?:one|two|three|four|five|six|seven|eight|nine))?";

const UNIT =
  "(?:points?|pointers?|rebounds?|boards|assists?|dimes|steals?|blocks?|games?|percent|minutes?|seasons?|years?|titles?|championships?|rings?|mvps?|selections?|appearances?|shots?|threes|triple-doubles|double-doubles|per[\\s-]+game)";

// A number word, an optional filler ("straight", "consecutive", ...), then a unit,
// joined by spaces or hyphens.
const FIGURE_WORDS = new RegExp(
  `\\b${NUMBER_WORD}(?:[\\s-]+(?:straight|consecutive|more|career|total|full|plus))?[\\s-]+${UNIT}\\b`,
  "gi",
);

// "three-point" and "three-pointer(s)" are the shot, not a figure.
const THREE_POINT_IDIOM = /^three-point/i;

export function findFigure(text: string) {
  const digit = text.match(/\d+/);

  if (digit) return digit[0];

  for (const match of text.matchAll(FIGURE_WORDS)) {
    if (!THREE_POINT_IDIOM.test(match[0])) return match[0];
  }

  return null;
}

export function hasFigure(text: string) {
  return findFigure(text) !== null;
}
