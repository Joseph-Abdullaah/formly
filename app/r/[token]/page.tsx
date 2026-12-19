import type { Metadata } from "next"
import Link from "next/link"
import { notFound } from "next/navigation"

import type { Answers } from "@/components/formly/respondent-form"
import { fromApiValue } from "@/components/formly/respondent/answer-values"
import { PublicFormClient } from "@/components/formly/respondent/public-form-client"
import { toDraft } from "@/components/formly/respondent/public-form-view"
import { Button } from "@/components/ui/button"
import { parseTheme } from "@/lib/form-theme"
import { getResponseForEdit, type getPublicForm } from "@/lib/services/public"

export const metadata: Metadata = { title: "Edit your response · Formly" }

type OpenForm = Extract<NonNullable<Awaited<ReturnType<typeof getPublicForm>>>, { status: "open" }>

/** "Edit your response": the link someone gets after submitting, when the owner allows editing. */
export default async function EditResponsePage(props: PageProps<"/r/[token]">) {
  const { token } = await props.params
  const outcome = await getResponseForEdit(token)
  if (outcome.status === "not_found") notFound()

  if (outcome.status !== "ok") {
    return (
      <main className="mx-auto flex min-h-svh max-w-120 flex-col items-center justify-center gap-3 px-5 text-center">
        <h1 className="text-[22px] leading-[30px] font-semibold">
          {outcome.status === "closed" ? "This form is closed" : "Editing is turned off"}
        </h1>
        <p className="text-[15px] leading-[22px] text-muted-foreground">
          {outcome.status === "closed"
            ? "It no longer accepts responses, so your answers can't be changed."
            : "The owner of this form turned off editing responses."}
        </p>
        <Button asChild variant="outline" className="mt-2">
          <Link href="/">Go to Formly</Link>
        </Button>
      </main>
    )
  }

  const form = outcome.form as OpenForm
  const draft = toDraft(form)
  const byId = new Map(draft.questions.map((q) => [q.id, q]))
  const answers: Answers = Object.fromEntries(
    outcome.answers.filter((a) => byId.has(a.questionId)).map((a) => [a.questionId, fromApiValue(byId.get(a.questionId)!, a.value)])
  )
  if (outcome.email) answers.__email = outcome.email
  const theme = parseTheme(form.theme)

  return (
    <div
      data-accent={theme.accent}
      className="min-h-svh bg-[color-mix(in_oklch,var(--form-accent)_5%,var(--background))]"
    >
      <p className="mx-auto max-w-respondent px-4 pt-6 text-sm text-muted-foreground">
        You&apos;re editing the response you submitted. Saving replaces your earlier answers.
      </p>
      <PublicFormClient
        publicId={form.publicId}
        form={draft}
        accent={theme.accent}
        font={theme.font}
        collectEmail={form.collectEmails}
        showProgressBar={form.showProgressBar}
        edit={{ token, answers }}
      />
    </div>
  )
}
