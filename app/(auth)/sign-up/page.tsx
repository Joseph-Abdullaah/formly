import type { Metadata } from "next"
import { redirect } from "next/navigation"

import { SignUpForm } from "@/components/formly/auth/sign-up-form"
import { safeRedirect } from "@/lib/safe-redirect"
import { getSession } from "@/lib/session"

export const metadata: Metadata = { title: "Sign up · Formly" }

export default async function SignUpPage(props: PageProps<"/sign-up">) {
  const { callbackURL } = await props.searchParams
  const target = safeRedirect(callbackURL)
  if (await getSession()) redirect(target)
  return <SignUpForm callbackURL={target} />
}
