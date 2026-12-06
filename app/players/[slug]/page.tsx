import type { Metadata } from "next";
import { getPlayerPageSlugs } from "../../components/player-profile-source";
import { buildPlayerMetadata } from "./player-metadata";
import { renderPlayerProfilePage } from "./player-profile-page";

type PlayerProfilePageProps = {
  params: Promise<{ slug: string }>;
};

// Every player page is prerendered at build, and any other slug is the static 404: no
// render and no ISR write, so random URLs can't use up the ISR write allowance.
// Wrong-case and old URLs never reach this page: proxy.ts redirects them to the
// canonical slug first.
// Never regenerated (no ISR renders, no CPU): the data changes only with the weekly
// import, which redeploys, so new players and data arrive with each run. The data
// caches behind these pages don't expire either (app/lib/public-player-cache.ts); a
// time-based revalidate there would bring regeneration back.
// Shared ?mode= links are served by mode/[mode]/page.tsx (see proxy.ts).
export const revalidate = false;
export const dynamicParams = false;

export async function generateStaticParams(): Promise<{ slug: string }[]> {
  return (await getPlayerPageSlugs()).map((slug) => ({ slug }));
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
