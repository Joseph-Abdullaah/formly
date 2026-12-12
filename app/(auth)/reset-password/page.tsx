import type { Metadata } from "next"

import { ResetPasswordForm } from "@/components/formly/auth/reset-password-form"

export const metadata: Metadata = { title: "Choose a new password · Formly" }

// The email link goes through /api/auth/reset-password/:token, which redirects
// here with ?token=... (valid) or ?error=INVALID_TOKEN (expired or used).
export default async function ResetPasswordPage(props: PageProps<"/reset-password">) {
  const { token, error } = await props.searchParams
  const value = typeof token === "string" && !error ? token : null
  return <ResetPasswordForm token={value} />
}
