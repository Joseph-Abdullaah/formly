import { NextRequest, NextResponse } from "next/server"
import { getSessionCookie } from "better-auth/cookies"

// Optimistic check: no session cookie means not signed in, so send the visitor
// to sign in and bring them back afterwards. Pages still verify the session
// itself (lib/session.ts), because a cookie can be stale.
export function proxy(request: NextRequest) {
  if (getSessionCookie(request)) return NextResponse.next()

  const signIn = new URL("/sign-in", request.url)
  signIn.searchParams.set("callbackURL", request.nextUrl.pathname + request.nextUrl.search)
  return NextResponse.redirect(signIn)
}

export const config = {
  matcher: ["/dashboard/:path*", "/forms/:path*"],
}
