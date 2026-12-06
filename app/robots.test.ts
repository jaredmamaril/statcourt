import { describe, expect, it } from "vitest";
import robots from "./robots";

const SHARE_IMAGES = "/players/*/share-image";

function rulesFor(userAgent: string) {
  const rules = [robots().rules].flat();

  // A crawler follows only the group that names it, or "*" when none does.
  return (
    rules.find((rule) => rule.userAgent === userAgent) ??
    rules.find((rule) => rule.userAgent === "*")!
  );
}

describe("robots.txt", () => {
  it("keeps Amazonbot off share images, on top of the rules for everyone", () => {
    expect(rulesFor("Amazonbot").disallow).toEqual([
      ...(rulesFor("*").disallow as string[]),
      SHARE_IMAGES,
    ]);
    expect(rulesFor("Amazonbot").allow).toBe("/");
  });

  it.each(["Twitterbot", "facebookexternalhit", "LinkedInBot", "Slackbot", "Discordbot", "Googlebot"])(
    "leaves share images open to %s",
    (userAgent) => {
      expect(rulesFor(userAgent).allow).toBe("/");
      expect(rulesFor(userAgent).disallow).not.toContain(SHARE_IMAGES);
    },
  );
});
