import "server-only"

import { cache } from "react"
import { notFound } from "next/navigation"

import { getFormRole } from "@/lib/permissions"
import { requireUser } from "@/lib/session"

/**
 * For editor pages: the signed-in user and their role on the form.
 * Signed out → sign in; no access → 404 (same as a form that doesn't exist).
 * Layouts and pages render in parallel, so every page calls this itself.
 */
export const requireFormAccess = cache(async (formId: string, returnTo: string) => {
  const user = await requireUser(returnTo)
  const role = await getFormRole(formId, user.id)
  if (!role) notFound()
  return { user, role }
})
