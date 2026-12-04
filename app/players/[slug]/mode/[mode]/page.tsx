import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { parseStatMode } from "../../../../lib/share";
import { buildPlayerMetadata } from "../../player-metadata";
import { renderPlayerProfilePage } from "../../player-profile-page";

type PlayerModePageProps = {
  params: Promise<{ slug: string; mode: string }>;
};

// /players/{slug}?mode={mode} (a shared stat-mode link), rewritten here by
// next.config.ts so the page stays static: the link's mode is selected on load and the
// preview image and description follow it. The canonical URL is still
// /players/{slug}. Static and revalidated like the plain player page (page.tsx).
export const revalidate = 86400;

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
