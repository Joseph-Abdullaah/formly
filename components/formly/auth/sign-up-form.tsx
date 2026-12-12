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
} from "@/components/formly/auth/auth-shell"
import { Button } from "@/components/ui/button"
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Spinner } from "@/components/ui/spinner"
import { authClient } from "@/lib/auth-client"
import { cn } from "@/lib/utils"

const STRENGTH_WORDS = ["Use at least 8 characters.", "Okay. Longer is stronger.", "Good.", "Strong.", "Very strong."]

function passwordScore(p: string) {
  let score = 0
  if (p.length >= 8) score++
  if (p.length >= 12) score++
  if (/[0-9]/.test(p) && /[a-zA-Z]/.test(p)) score++
  if (/[^a-zA-Z0-9]/.test(p)) score++
  return score
}

interface SignUpFormProps {
  /** Where to go after creating the account (already checked to be a path on this site). */
  callbackURL: string
}

function SignUpForm({ callbackURL }: SignUpFormProps) {
  const router = useRouter()
  const [name, setName] = React.useState("")
  const [email, setEmail] = React.useState("")
  const [password, setPassword] = React.useState("")
  const [tried, setTried] = React.useState(false)
  const [serverError, setServerError] = React.useState("")
  const [pending, setPending] = React.useState<"email" | "google" | null>(null)

  const errors = {
    name: name.trim() ? "" : "Enter your name",
    email: !EMAIL_RE.test(email) ? (email ? "Enter an email address like name@example.com" : "Enter your email") : "",
    password: password.length < 8 ? "Use at least 8 characters" : "",
  }
  const show = (k: keyof typeof errors) => (tried ? errors[k] : "")
  const score = passwordScore(password)

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setTried(true)
    if (errors.name || errors.email || errors.password) return
    setPending("email")
    setServerError("")
    const { error } = await authClient.signUp.email({ name: name.trim(), email, password })
    if (error) {
      setPending(null)
      setServerError(
        error.code?.startsWith("USER_ALREADY_EXISTS")
          ? "An account already uses that email. Sign in instead, or reset your password."
          : error.status === 429
            ? "Too many attempts. Wait a minute and try again."
            : "We couldn't create your account. Try again in a moment."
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
      setServerError("Google sign-up didn't work. Try again or use your email.")
    }
  }

  return (
    <AuthShell
      labelledBy="su-title"
      footer={
        <>
          Already have an account?{" "}
          <Link
            href={callbackURL === "/dashboard" ? "/sign-in" : `/sign-in?callbackURL=${encodeURIComponent(callbackURL)}`}
            className="font-medium text-foreground underline-offset-4 hover:underline"
          >
            Sign in
          </Link>
        </>
      }
    >
      <form noValidate onSubmit={submit} className="flex flex-col gap-[18px]">
        <AuthHeading
          id="su-title"
          title="Create your Formly account"
          description="Build a form in minutes and share it with one link."
        />
        <GoogleButton onClick={google} disabled={pending !== null}>
          {pending === "google" ? <Spinner /> : null}
          Sign up with Google
        </GoogleButton>
        <AuthDivider />
        {serverError ? <FormAlert>{serverError}</FormAlert> : null}
        <FieldGroup className="gap-[18px]">
          <Field data-invalid={!!show("name") || undefined}>
            <FieldLabel htmlFor="su-name">Name</FieldLabel>
            <Input
              id="su-name"
              autoComplete="name"
              className="h-10"
              value={name}
              aria-invalid={!!show("name")}
              onChange={(e) => setName(e.target.value)}
            />
            {show("name") ? <FieldError>{show("name")}</FieldError> : null}
          </Field>
          <Field data-invalid={!!show("email") || undefined}>
            <FieldLabel htmlFor="su-email">Email</FieldLabel>
            <Input
              id="su-email"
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
            <FieldLabel htmlFor="su-pass">Password</FieldLabel>
            <Input
              id="su-pass"
              type="password"
              autoComplete="new-password"
              className="h-10"
              value={password}
              aria-invalid={!!show("password")}
              aria-describedby="su-pass-help"
              onChange={(e) => setPassword(e.target.value)}
            />
            <div aria-hidden="true" className="grid grid-cols-4 gap-1">
              {[1, 2, 3, 4].map((n) => (
                <span
                  key={n}
                  className={cn(
                    "h-1 rounded-full bg-border transition-colors",
                    score >= n && "bg-foreground",
                    n === 1 && password.length > 0 && score < 1 && "bg-destructive"
                  )}
                />
              ))}
            </div>
            {show("password") ? (
              <FieldError id="su-pass-help">{show("password")}</FieldError>
            ) : (
              <FieldDescription id="su-pass-help" aria-live="polite">
                {password.length ? STRENGTH_WORDS[score] : STRENGTH_WORDS[0]}
              </FieldDescription>
            )}
          </Field>
        </FieldGroup>
        <Button type="submit" className="h-10 w-full" disabled={pending !== null}>
          {pending === "email" ? <Spinner data-icon="inline-start" /> : null}
          Create account
        </Button>
      </form>
    </AuthShell>
  )
}

export { SignUpForm }
