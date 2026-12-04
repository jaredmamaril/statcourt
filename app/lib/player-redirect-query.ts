import { NextResponse, type NextRequest } from "next/server";

// Player pages are static (ISR), so the 308 a non-canonical slug gets (wrong case,
// encoded name, ID suffix on a unique name) is cached per path and can't see the query
// string: it would drop ?utm_source=... and the rest. proxy.ts runs this only for slugs
// that could be non-canonical (its matcher): it asks the page where the path redirects
// (a query-less HEAD, answered from the ISR cache) and sends the visitor there with
// their full query string.

const REDIRECT_STATUSES = new Set([301, 302, 303, 307, 308]);

// Sent on to the page so a protected preview deployment (Vercel Authentication or a
// protection bypass) answers the lookup like it answers the visitor.
const FORWARDED_HEADERS = ["cookie", "x-vercel-protection-bypass", "x-vercel-set-bypass-cookie"];

export async function redirectPlayerWithQuery(
  request: NextRequest,
  fetchPage: typeof fetch = fetch,
) {
  // No query string: the page's own redirect is already right. RSC requests (client
  // navigations) are left to the router, which handles the page's redirect itself.
  if (!request.nextUrl.search || request.headers.has("rsc")) {
    return NextResponse.next();
  }

  const lookupUrl = new URL(request.nextUrl.pathname, request.url);
  const headers = new Headers();

  for (const name of FORWARDED_HEADERS) {
    const value = request.headers.get(name);

    if (value) headers.set(name, value);
  }

  let lookup: Response;

  try {
    lookup = await fetchPage(lookupUrl, { method: "HEAD", redirect: "manual", headers });
  } catch {
    // The page still redirects; only the extra query parameters would be lost.
    return NextResponse.next();
  }

  // On a cache miss Next sends the page's Location header twice, which fetch joins as
  // "a, a". Player paths never contain ", ", so the first value is the location.
  const location = lookup.headers.get("location")?.split(", ")[0];

  if (!REDIRECT_STATUSES.has(lookup.status) || !location) {
    return NextResponse.next();
  }

  const target = new URL(location, request.url);

  // Same site only: never forward the visitor anywhere the page didn't send them.
  if (target.origin !== request.nextUrl.origin) return NextResponse.next();

  target.search = request.nextUrl.search;

  return NextResponse.redirect(target, lookup.status);
}
