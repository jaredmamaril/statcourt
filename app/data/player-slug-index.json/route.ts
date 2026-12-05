import { getPlayerSlugRoutingIndex } from "../../components/player-profile-source";

// Every player's [name, nbaId], generated once at build and served as a static file
// (no function runs). proxy.ts reads it to send wrong-case and old player URLs to their
// canonical slug, and to 404 unknown slugs before anything renders. Player pages are
// prerendered from the same build, and the weekly import redeploys, so it stays in step
// with them.
export const dynamic = "force-static";

export async function GET() {
  return Response.json(await getPlayerSlugRoutingIndex());
}
