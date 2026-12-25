import type { Metadata } from "next"
import { redirect } from "next/navigation"

import { SignInForm } from "@/components/formly/auth/sign-in-form"
import { safeRedirect } from "@/lib/safe-redirect"
import { getSession } from "@/lib/session"

export const metadata: Metadata = { title: "Sign in · Formly" }

export default async function SignInPage(props: PageProps<"/sign-in">) {
  const { callbackURL } = await props.searchParams
  const target = safeRedirect(callbackURL)
  if (await getSession()) redirect(target)
  return <SignInForm callbackURL={target} />
}
