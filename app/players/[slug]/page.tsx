import type { Metadata } from "next";
import { buildPlayerMetadata } from "./player-metadata";
import { renderPlayerProfilePage } from "./player-profile-page";

type PlayerProfilePageProps = {
  params: Promise<{ slug: string }>;
};

// Static, regenerated in the background at most once a day (the data updates weekly).
// Must be a literal; keep it equal to PUBLIC_PLAYER_DATA_REVALIDATE_SECONDS
// (app/lib/public-player-cache.ts). No player is prerendered at build time: each is
// rendered on its first visit, then served from the cache.
// Shared ?mode= links are served by mode/[mode]/page.tsx (see next.config.ts).
export const revalidate = 86400;

export function generateStaticParams(): { slug: string }[] {
  return [];
}

export async function generateMetadata({
  params,
}: PlayerProfilePageProps): Promise<Metadata> {
  const { slug } = await params;

  return buildPlayerMetadata(slug, null);
}

export default async function PlayerProfilePage({ params }: PlayerProfilePageProps) {
  const { slug } = await params;

  return renderPlayerProfilePage(slug, null);
}
