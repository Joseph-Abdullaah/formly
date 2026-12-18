import Link from "next/link"
import { LockIcon, LogInIcon } from "lucide-react"

import type { ApiQuestion } from "@/components/formly/editor/question-mapping"
import { fromApi, isEditorType } from "@/components/formly/editor/question-mapping"
import type { Accent, FormDraft } from "@/components/formly/form-data"
import { FormHeaderCard } from "@/components/formly/form-header-card"
import { PublicFormClient } from "@/components/formly/respondent/public-form-client"
import { Button } from "@/components/ui/button"
import { parseTheme } from "@/lib/form-theme"
import type { getPublicForm } from "@/lib/services/public"

type PublicFormData = NonNullable<Awaited<ReturnType<typeof getPublicForm>>>

function shuffled<T>(list: T[]): T[] {
  const a = list.slice()
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

/**
 * The form as the respondent form shows it: sections in order, then their
 * questions. Shuffling happens here, on the server, so the page renders the
 * same order on the server and in the browser.
 */
export function toDraft(
  form: {
    title: string
    description: string | null
    theme?: unknown
    sections: {
      id: string
      title: string | null
      description: string | null
      afterAction: "NEXT" | "GO_TO_SECTION" | "SUBMIT"
      targetSectionId: string | null
      questions: Omit<ApiQuestion, "sectionId">[]
    }[]
  },
  opts: { shuffleQuestions?: boolean } = {}
): FormDraft {
  return {
    title: form.title,
    description: form.description ?? "",
    headerImageUrl: parseTheme(form.theme).headerImageUrl,
    sections: form.sections.map((s) => ({
      id: s.id,
      title: s.title ?? "",
      description: s.description ?? "",
      afterAction: s.afterAction,
      targetSectionId: s.targetSectionId,
    })),
    questions: form.sections.flatMap((s) => {
      const list = s.questions
        .filter((q) => isEditorType(q.type))
        .map((q) => {
          const draft = fromApi({ ...q, sectionId: s.id })
          return draft.shuffle ? { ...draft, options: shuffled(draft.options) } : draft
        })
      return opts.shuffleQuestions ? shuffled(list) : list
    }),
  }
}

function RespondentFooter() {
  return (
    <footer className="flex flex-col items-center gap-3 px-4 pt-4 pb-8 text-center">
      <p className="text-xs text-muted-foreground">Never submit passwords through Formly.</p>
      <Link
        href="/"
        className="inline-flex items-center gap-2 text-sm font-semibold tracking-[-0.02em] text-muted-foreground underline-offset-4 hover:underline"
      >
        <span
          aria-hidden="true"
          className="flex size-5 flex-col items-start justify-center gap-[1.5px] rounded-[5px] bg-muted-foreground pl-[5px]"
        >
          <i className="block h-[3px] w-2.5 rounded-full bg-background" />
          <i className="block h-[3px] w-[7px] rounded-full bg-background" />
          <i className="block size-[3px] rounded-full bg-background" />
        </span>
        Make your own form with Formly
      </Link>
    </footer>
  )
}

/** Title card with a short message: closed, sign in, already answered. */
function MessageCard({
  title,
  icon: Icon,
  heading,
  children,
  action,
}: {
  title: string
  icon: typeof LockIcon
  heading: string
  children?: React.ReactNode
  action?: React.ReactNode
}) {
  return (
    <div className="mx-auto w-full max-w-respondent px-3 py-4 sm:px-4 sm:py-10">
      <FormHeaderCard editable={false} title={title}>
        <div className="mt-5 flex items-start gap-3">
          <span className="grid size-8 flex-none place-items-center rounded-full bg-muted">
            <Icon aria-hidden="true" className="size-4" />
          </span>
          <div>
            <p className="text-base font-medium">{heading}</p>
            {children ? <p className="mt-1.5 text-[15px] leading-[22px] text-muted-foreground">{children}</p> : null}
            {action ? <div className="mt-4">{action}</div> : null}
          </div>
        </div>
      </FormHeaderCard>
    </div>
  )
}

/** The public page at /f/[publicId]: the open form, or why it can't be answered. */
function PublicFormView({ form }: { form: PublicFormData }) {
  const theme = parseTheme(form.theme)
  const accent: Accent = theme.accent

  let body: React.ReactNode
  if (form.status === "closed") {
    body = (
      <MessageCard title={form.title} icon={LockIcon} heading="This form is no longer accepting responses.">
        {form.closedMessage}
      </MessageCard>
    )
  } else if (form.requiresSignIn) {
    body = (
      <MessageCard
        title={form.title}
        icon={LogInIcon}
        heading="Sign in to respond"
        action={
          <Button asChild variant="accent">
            <Link href={`/sign-in?callbackURL=${encodeURIComponent(`/f/${form.publicId}`)}`}>Sign in</Link>
          </Button>
        }
      >
        This form takes one response per person, so it needs to know who you are.
      </MessageCard>
    )
  } else if (form.alreadyResponded) {
    body = (
      <MessageCard title={form.title} icon={LockIcon} heading="You've already responded">
        This form takes one response per person.
      </MessageCard>
    )
  } else {
    body = (
      <PublicFormClient
        publicId={form.publicId}
        form={toDraft(form, { shuffleQuestions: form.shuffleQuestions })}
        accent={accent}
        font={theme.font}
        collectEmail={form.collectEmails}
        showProgressBar={form.showProgressBar}
        showSubmitAnother={form.showSubmitAnother}
      />
    )
  }

  return (
    <div
      data-accent={accent}
      className="flex min-h-svh flex-col bg-[color-mix(in_oklch,var(--form-accent)_5%,var(--background))]"
    >
      <div className="flex-1">{body}</div>
      <RespondentFooter />
    </div>
  )
}

/** 404 for a public link that doesn't match any form. */
function FormNotFound() {
  return (
    <div className="flex min-h-svh flex-col bg-background">
      <main className="mx-auto flex w-full max-w-120 flex-1 flex-col items-center justify-center gap-3 px-5 py-18 text-center">
        <p className="text-[56px] leading-[56px] font-semibold tracking-[-0.04em] text-muted-foreground tabular-nums">
          404
        </p>
        <h1 className="text-[22px] leading-[30px] font-semibold">This form doesn&apos;t exist</h1>
        <p className="text-[15px] leading-[22px] text-muted-foreground">
          The link may be mistyped, or the owner deleted the form. Ask the person who sent it for a new link.
        </p>
        <Button asChild variant="outline" className="mt-2">
          <Link href="/">Go to Formly</Link>
        </Button>
      </main>
      <RespondentFooter />
    </div>
  )
}

export { PublicFormView, FormNotFound }
