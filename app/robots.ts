import type { MetadataRoute } from "next";
import { siteUrl } from "./lib/seo";

const disallow = [
  "/api/",
  // PostHog's analytics proxy (next.config.ts rewrites); nothing to index.
  "/ingest/",
  "/admin/",
  "/auth/",
  "/profile",
  "/settings",
  "/signin",
  "/reset-password",
];

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      { userAgent: "*", allow: "/", disallow },
      // Each share image costs about a second of CPU to draw, and Amazonbot crawls them.
      // Every other bot may fetch them: link previews (X, Facebook, Slack...) need them.
      // A crawler follows only its own group, so this one repeats the shared rules.
      {
        userAgent: "Amazonbot",
        allow: "/",
        disallow: [...disallow, "/players/*/share-image"],
      },
    ],
    sitemap: `${siteUrl}/sitemap.xml`,
  };
}
