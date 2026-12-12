"use client"

import * as React from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"

import {
  AuthDivider,
  AuthHeading,
  AuthShell,
  EMAIL_RE,
  FormAlert,
  GoogleButton,
  PasswordInput,
} from "@/components/formly/auth/auth-shell"
import { Button } from "@/components/ui/button"
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Spinner } from "@/components/ui/spinner"
import { authClient } from "@/lib/auth-client"

interface SignInFormProps {
  /** Where to go after signing in (already checked to be a path on this site). */
  callbackURL: string
}

function SignInForm({ callbackURL }: SignInFormProps) {
  const router = useRouter()
  const [email, setEmail] = React.useState("")
  const [password, setPassword] = React.useState("")
  const [tried, setTried] = React.useState(false)
  const [serverError, setServerError] = React.useState("")
  const [pending, setPending] = React.useState<"email" | "google" | null>(null)

  const errors = {
    email: !EMAIL_RE.test(email) ? (email ? "Enter an email address like name@example.com" : "Enter your email") : "",
    password: password ? "" : "Enter your password",
  }
  const show = (k: keyof typeof errors) => (tried ? errors[k] : "")

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setTried(true)
    if (errors.email || errors.password) return
    setPending("email")
    setServerError("")
    const { error } = await authClient.signIn.email({ email, password })
    if (error) {
      setPending(null)
      setServerError(
        error.status === 401 || error.code === "INVALID_EMAIL_OR_PASSWORD"
          ? "That email and password don't match. Check them or reset your password."
          : error.status === 429
            ? "Too many attempts. Wait a minute and try again."
            : "We couldn't sign you in. Try again in a moment."
      )
      return
    }
    router.replace(callbackURL)
    router.refresh()
  }

  const google = async () => {
    setPending("google")
    setServerError("")
    const { error } = await authClient.signIn.social({ provider: "google", callbackURL })
    if (error) {
      setPending(null)
      setServerError("Google sign-in didn't work. Try again or use your email.")
    }
  }

  return (
    <AuthShell
      labelledBy="si-title"
      footer={
        <>
          No account yet?{" "}
          <Link
            href={callbackURL === "/dashboard" ? "/sign-up" : `/sign-up?callbackURL=${encodeURIComponent(callbackURL)}`}
            className="font-medium text-foreground underline-offset-4 hover:underline"
          >
            Sign up
          </Link>
        </>
      }
    >
      <form noValidate onSubmit={submit} className="flex flex-col gap-5">
        <AuthHeading id="si-title" title="Sign in to Formly" description="Your forms and responses are waiting." />
        <GoogleButton onClick={google} disabled={pending !== null}>
          {pending === "google" ? <Spinner /> : null}
          Continue with Google
        </GoogleButton>
        <AuthDivider />
        {serverError ? <FormAlert>{serverError}</FormAlert> : null}
        <FieldGroup className="gap-5">
          <Field data-invalid={!!show("email") || undefined}>
            <FieldLabel htmlFor="si-email">Email</FieldLabel>
            <Input
              id="si-email"
              type="email"
              autoComplete="email"
              placeholder="you@example.com"
              className="h-10"
              value={email}
              aria-invalid={!!show("email")}
              onChange={(e) => {
                setEmail(e.target.value)
                setServerError("")
              }}
            />
            {show("email") ? <FieldError>{show("email")}</FieldError> : null}
          </Field>
          <Field data-invalid={!!show("password") || undefined}>
            <div className="flex items-center justify-between">
              <FieldLabel htmlFor="si-pass">Password</FieldLabel>
              <Link href="/forgot-password" className="text-xs underline-offset-4 hover:underline">
                Forgot password?
              </Link>
            </div>
            <PasswordInput
              id="si-pass"
              autoComplete="current-password"
              value={password}
              aria-invalid={!!show("password")}
              onChange={(e) => {
                setPassword(e.target.value)
                setServerError("")
              }}
            />
            {show("password") ? <FieldError>{show("password")}</FieldError> : null}
          </Field>
        </FieldGroup>
        <Button type="submit" className="h-10 w-full" disabled={pending !== null}>
          {pending === "email" ? <Spinner data-icon="inline-start" /> : null}
          Sign in
        </Button>
      </form>
    </AuthShell>
  )
}

export { SignInForm }
