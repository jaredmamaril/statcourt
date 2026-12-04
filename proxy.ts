import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { redirectPlayerWithQuery } from "./app/lib/player-redirect-query";
import { getSafeInternalRedirectPath } from "./app/lib/safe-redirect";

function getRequestDestination(request: NextRequest) {
  return `${request.nextUrl.pathname}${request.nextUrl.search}`;
}

export async function proxy(request: NextRequest) {
  if (request.nextUrl.pathname.startsWith("/players/")) {
    return redirectPlayerWithQuery(request);
  }

  let response = NextResponse.next({
    request,
  });

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!supabaseUrl || !supabaseAnonKey) {
    return response;
  }

  const supabase = createServerClient(supabaseUrl, supabaseAnonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) => {
          request.cookies.set(name, value);
        });

        response = NextResponse.next({
          request,
        });

        cookiesToSet.forEach(({ name, value, options }) => {
          response.cookies.set(name, value, options);
        });
      },
    },
  });

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    const redirectUrl = request.nextUrl.clone();
    redirectUrl.pathname = "/signin";
    redirectUrl.search = "";
    redirectUrl.searchParams.set(
      "next",
      getSafeInternalRedirectPath(getRequestDestination(request), "/profile"),
    );

    return NextResponse.redirect(redirectUrl);
  }

  return response;
}

export const config = {
  matcher: [
    "/profile/:path*",
    "/settings/:path*",
    // Player slugs that could redirect (app/lib/player-redirect-query.ts), so canonical
    // player pages, served from the ISR cache, never run the proxy. Every canonical
    // slug is [a-z0-9] words joined by single dashes; only a slug with another
    // character, a leading, trailing or double dash, or a numeric suffix (an NBA ID,
    // which duplicate-name players' canonical slugs also have) can redirect.
    "/players/:slug([^/]*[^a-z0-9/-][^/]*|-[^/]*|[^/]*-|[^/]*--[^/]*|[^/]*-[0-9]+)",
  ],
};
