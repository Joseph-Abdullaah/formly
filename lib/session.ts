import "server-only"

import { cache } from "react"
import { headers } from "next/headers"
import { redirect } from "next/navigation"

import { auth } from "@/lib/auth"

/** The signed-in session for this request, or null. Cached per request. */
export const getSession = cache(async () => {
  return auth.api.getSession({ headers: await headers() })
})

/** For pages that need a user: sends signed-out visitors to sign in, then back here. */
export async function requireUser(returnTo: string) {
  const session = await getSession()
  if (!session) redirect(`/sign-in?callbackURL=${encodeURIComponent(returnTo)}`)
  return session.user
}
