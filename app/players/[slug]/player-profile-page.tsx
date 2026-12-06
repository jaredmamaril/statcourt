import { notFound, permanentRedirect } from "next/navigation";
import { Suspense } from "react";
import type { StatMode } from "../../components/court-data";
import {
  getPlayerForSlug,
  getPlayersForSlugEntries,
} from "../../components/player-profile-source";
import { getDuplicatePlayerSlugs, getPlayerHref } from "../../lib/player-slug";
import { withModeParam } from "../../lib/share";
import { PlayerDisambiguation } from "./player-disambiguation";
import { PlayerProfileClient } from "./player-profile-client";
import { SimilarPlayers } from "./similar-players";
import { SimilarPlayersFallback } from "./similar-players-list";

// Shared by /players/{slug} and /players/{slug}/mode/{mode} (where proxy.ts rewrites
// /players/{slug}?mode={mode}). Both are static and regenerated in the background
// (ISR), so this reads no request data: the stat mode comes from the path. Only
// canonical slugs are prerendered, and proxy.ts redirects the others first, so the
// redirect below is a fallback.
// - Unknown slug: a real 404 (not-found.tsx).
// - Non-canonical slug for one player (wrong case, encoded name, ID suffix on a unique
//   name): 308 to the canonical URL, keeping the mode link's ?mode=.
// - A bare name shared by several players: "Which Mike James?" page.
// Similar players need every player; they're rendered into the static page too.
export async function renderPlayerProfilePage(slug: string, linkMode: StatMode | null) {
  const { player, match, slugIndex, loadError } = await getPlayerForSlug(slug);

  // With the database down only the fallback players exist. Fail instead of caching
  // that until the next deploy: the build fails (a prerendered page) or the visitor
  // gets a 5xx that isn't cached (a mode page's first render). Search engines retry a
  // 5xx, where a 404 would be dropped.
  if (loadError) throw new Error(loadError);

  if (match.status === "not-found" || (match.status === "found" && !player)) {
    notFound();
  }

  if (slug !== match.canonicalSlug) {
    const canonicalPath = `/players/${match.canonicalSlug}`;

    permanentRedirect(linkMode ? withModeParam(canonicalPath, linkMode) : canonicalPath);
  }

  const duplicateSlugs = getDuplicatePlayerSlugs(slugIndex);

  if (match.status === "ambiguous") {
    const players = await getPlayersForSlugEntries(match.players);

    return (
      <PlayerDisambiguation
        name={match.players[0].name}
        choices={players.map((choice) => ({
          player: choice,
          href: getPlayerHref(choice, duplicateSlugs),
        }))}
      />
    );
  }

  return (
    <PlayerProfileClient
      player={player}
      loadError={loadError}
      linkMode={linkMode}
      canonicalPath={player ? getPlayerHref(player, duplicateSlugs) : null}
      similarPlayers={
        player ? (
          <Suspense fallback={<SimilarPlayersFallback />}>
            <SimilarPlayers player={player} />
          </Suspense>
        ) : null
      }
    />
  );
}
