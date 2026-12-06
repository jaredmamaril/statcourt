import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { parseStatMode } from "../../../../lib/share";
import { buildPlayerMetadata } from "../../player-metadata";
import { renderPlayerProfilePage } from "../../player-profile-page";

type PlayerModePageProps = {
  params: Promise<{ slug: string; mode: string }>;
};

// /players/{slug}?mode={mode} (a shared stat-mode link): the link's mode is selected on
// load, and the preview image and description follow it. The canonical URL is still
// /players/{slug}.
// Not prerendered (that would be three more pages per player; see the PR for the build
// time): each is rendered on its first visit and then cached until the next deploy,
// never regenerated, like the plain player page. proxy.ts rewrites a mode link here
// only for a known player and 404s direct requests to this path, so unknown slugs
// never render or write here.
export const revalidate = false;

export function generateStaticParams(): { mode: string }[] {
  return [];
}

export async function generateMetadata({ params }: PlayerModePageProps): Promise<Metadata> {
  const { slug, mode } = await params;

  return buildPlayerMetadata(slug, parseStatMode(mode));
}

export default async function PlayerModePage({ params }: PlayerModePageProps) {
  const { slug, mode } = await params;
  const linkMode = parseStatMode(mode);

  if (!linkMode) notFound();

  return renderPlayerProfilePage(slug, linkMode);
}
