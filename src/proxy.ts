/**
 * Optimistic route guard (Next.js 16 "proxy", formerly middleware).
 *
 * It only checks that a session cookie EXISTS, which is fast and needs no
 * database call. The real check (is the session valid? is the user an admin?)
 * happens on the server in src/lib/session.ts for every protected page and
 * action. This file just avoids rendering protected pages for obvious guests.
 */
import { NextResponse, type NextRequest } from "next/server";
import { getSessionCookie } from "better-auth/cookies";

export function proxy(request: NextRequest) {
  if (!getSessionCookie(request)) {
    const loginUrl = new URL("/login", request.url);
    loginUrl.searchParams.set("next", request.nextUrl.pathname + request.nextUrl.search);
    return NextResponse.redirect(loginUrl);
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/dashboard/:path*", "/sell/:path*", "/admin/:path*", "/checkout/:path*"],
};
