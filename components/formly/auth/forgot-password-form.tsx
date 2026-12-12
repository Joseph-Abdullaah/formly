"use client"

import * as React from "react"
import Link from "next/link"
import { MailIcon } from "lucide-react"
import { toast } from "sonner"

import { AuthHeading, AuthShell, AuthStatus, EMAIL_RE, FormAlert } from "@/components/formly/auth/auth-shell"
import { Button } from "@/components/ui/button"
import { Field, FieldError, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Spinner } from "@/components/ui/spinner"
import { authClient } from "@/lib/auth-client"

function ForgotPasswordForm() {
  const [email, setEmail] = React.useState("")
  const [tried, setTried] = React.useState(false)
  const [sent, setSent] = React.useState(false)
  const [pending, setPending] = React.useState(false)
  const [serverError, setServerError] = React.useState("")

  const bad = !EMAIL_RE.test(email)
  const error = tried && bad ? (email ? "Enter an email address like name@example.com" : "Enter your email") : ""

  /** Always answers the same way, whether or not an account exists, so emails can't be probed. */
  const send = async () => {
    setPending(true)
    setServerError("")
    const { error } = await authClient.requestPasswordReset({ email, redirectTo: "/reset-password" })
    setPending(false)
    if (error) {
      setServerError(
        error.status === 429
          ? "Too many requests. Wait a minute and try again."
          : "We couldn't send the link. Try again in a moment."
      )
      return false
    }
    return true
  }

  return (
    <AuthShell
      labelledBy="fp-title"
      footer={
        <Link href="/sign-in" className="underline-offset-4 hover:underline">
          Back to sign in
        </Link>
      }
    >
      {sent ? (
        <AuthStatus
          icon={MailIcon}
          title="Check your email"
          actions={
            <>
              <Button asChild>
                <Link href="/sign-in">Back to sign in</Link>
              </Button>
              <Button
                variant="outline"
                disabled={pending}
                onClick={async () => {
                  if (await send()) toast(`Sent another link to ${email}`)
                }}
              >
                {pending ? <Spinner data-icon="inline-start" /> : null}
                Resend link
              </Button>
            </>
          }
        >
          If an account uses {email}, a reset link is on its way. The link works for 1 hour.
          {serverError ? <span className="mt-2 block text-destructive">{serverError}</span> : null}
        </AuthStatus>
      ) : (
        <form
          noValidate
          className="flex flex-col gap-5"
          onSubmit={async (e) => {
            e.preventDefault()
            setTried(true)
            if (bad) return
            if (await send()) setSent(true)
          }}
        >
          <AuthHeading
            id="fp-title"
            title="Reset your password"
            description="Enter the email you sign in with and we'll send you a link to choose a new password."
          />
          {serverError ? <FormAlert>{serverError}</FormAlert> : null}
          <Field data-invalid={!!error || undefined}>
            <FieldLabel htmlFor="fp-email">Email</FieldLabel>
            <Input
              id="fp-email"
              type="email"
              autoComplete="email"
              placeholder="you@example.com"
              className="h-10"
              value={email}
              aria-invalid={!!error}
              onChange={(e) => setEmail(e.target.value)}
            />
            {error ? <FieldError>{error}</FieldError> : null}
          </Field>
          <Button type="submit" className="h-10 w-full" disabled={pending}>
            {pending ? <Spinner data-icon="inline-start" /> : null}
            Send reset link
          </Button>
        </form>
      )}
    </AuthShell>
  )
}

export { ForgotPasswordForm }
