"use client"

import * as React from "react"
import Link from "next/link"
import { ArrowLeftIcon, CheckIcon, CircleAlertIcon, EyeIcon } from "lucide-react"

import { ConfirmDialog } from "@/components/formly/confirm-dialog"
import type { Accent, FormDraft, Question, SectionDraft } from "@/components/formly/form-data"
import { FormHeaderCard } from "@/components/formly/form-header-card"
import {
  isEmptyAnswer,
  OTHER_PREFIX,
  RespondentQuestion,
  type AnswerValue,
  type EmailQuestion,
  type UploadFn,
} from "@/components/formly/respondent-question"
import { Button } from "@/components/ui/button"
import { Spinner } from "@/components/ui/spinner"
import { checkTextRule } from "@/lib/question-types"
import { cn } from "@/lib/utils"

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export type Answers = Record<string, AnswerValue>

export type SubmitOutcome =
  | {
      ok: true
      confirmationMessage?: string
      /** Quiz score, when grades are released straight away. */
      score?: number | null
      maxScore?: number | null
      /** Link to change the answers later ("Allow response editing"). */
      editUrl?: string | null
    }
  | { ok: false; errors?: Record<string, string>; message?: string }

export interface RespondentFormProps {
  form: FormDraft
  accent?: Accent
  /** Optional respondent font (Form.theme.font). */
  font?: "default" | "serif" | "mono"
  /** Adds a required, validated Email question first. */
  collectEmail?: boolean
  /** Shows a banner; nothing is recorded. */
  preview?: boolean
  confirmationMessage?: string
  showSubmitAnother?: boolean
  showProgressBar?: boolean
  /** Answers to start from (editing a submitted response). */
  initialAnswers?: Answers
  /** "Submit" or, when editing, "Save changes". */
  submitLabel?: string
  /** Send the answers. Return { ok: false, errors } to show the server's checks. */
  onSubmit?: (answers: Answers) => void | Promise<SubmitOutcome | void>
  /** Uploads files for file-upload questions. */
  onUpload?: UploadFn
  className?: string
}

type Item = Question | EmailQuestion
const ALL: SectionDraft = { id: "__all", title: "", description: "", afterAction: "NEXT", targetSectionId: null }

/** The public form: pages per section, validation, error summary, confirmation. */
function RespondentForm({
  form,
  accent = "violet",
  font = "default",
  collectEmail = false,
  preview = false,
  confirmationMessage = "Your response has been recorded.",
  showSubmitAnother = true,
  showProgressBar = false,
  initialAnswers,
  submitLabel = "Submit",
  onSubmit,
  onUpload,
  className,
}: RespondentFormProps) {
  const sections = React.useMemo(() => (form.sections && form.sections.length > 1 ? form.sections : [ALL]), [form.sections])
  const paged = sections[0] !== ALL

  /** Questions on each page; the email question goes first on page 1. */
  const pages = React.useMemo(() => {
    const email: EmailQuestion[] = collectEmail ? [{ id: "__email", type: "EMAIL", title: "Email", required: true }] : []
    return sections.map((s, i): Item[] => [
      ...(i === 0 ? email : []),
      ...(paged ? form.questions.filter((q) => q.sectionId === s.id) : form.questions),
    ])
  }, [collectEmail, form.questions, paged, sections])

  const [answers, setAnswers] = React.useState<Answers>(initialAnswers ?? {})
  const [errors, setErrors] = React.useState<Record<string, string>>({})
  const [tried, setTried] = React.useState(false)
  const [page, setPage] = React.useState(0)
  const [history, setHistory] = React.useState<number[]>([])
  const [done, setDone] = React.useState<Extract<SubmitOutcome, { ok: true }> | null>(null)
  const [submitting, setSubmitting] = React.useState(false)
  const [formError, setFormError] = React.useState("")
  // Errors came from the server's checks (not just "required").
  const [serverChecked, setServerChecked] = React.useState(false)
  const rootRef = React.useRef<HTMLDivElement>(null)

  /** Same rules as the server (lib/sections.ts): section default, overridden by an answer. */
  const nextPage = (index: number): number => {
    if (!paged) return -1
    const s = sections[index]
    let action = s.afterAction
    let target = s.targetSectionId
    for (const q of form.questions) {
      if (q.sectionId !== s.id || !q.goToSection) continue
      const picked = answers[q.id]
      const nav = typeof picked === "string" ? q.optionNav[picked] : undefined
      if (nav && nav.action !== "NEXT") {
        action = nav.action
        target = nav.targetSectionId
      }
    }
    if (action === "SUBMIT") return -1
    const next = action === "GO_TO_SECTION" ? sections.findIndex((x) => x.id === target) : index + 1
    return next >= sections.length || [...history, index].includes(next) ? -1 : next
  }

  const errorFor = (q: Item, v: AnswerValue): string | null => {
    if (q.type === "TITLE_BLOCK" || q.type === "IMAGE_BLOCK") return null
    if (isEmptyAnswer(v)) return q.required ? "This is a required question" : null
    if (q.type === "EMAIL" && typeof v === "string" && !EMAIL_RE.test(v)) return "Enter an email address like name@example.com"
    if ((q.type === "SHORT_ANSWER" || q.type === "PARAGRAPH") && typeof v === "string") return checkTextRule(q.validation, v)
    return null
  }

  const validatePage = (index: number, a: Answers) => {
    const e: Record<string, string> = {}
    for (const q of pages[index]) {
      const msg = errorFor(q, a[q.id])
      if (msg) e[q.id] = msg
    }
    return e
  }

  const set = (id: string, v: AnswerValue) => {
    const next = { ...answers, [id]: v }
    setAnswers(next)
    if (tried) setErrors(validatePage(page, next))
  }

  const reset = () => {
    setAnswers({})
    setErrors({})
    setTried(false)
    setDone(null)
    setPage(0)
    setHistory([])
    setFormError("")
  }

  const focusFirst = (e: Record<string, string>) => {
    const first = pages.flat().find((q) => e[q.id])?.id
    if (!first) return
    requestAnimationFrame(() => {
      const el = rootRef.current?.querySelector<HTMLElement>(`[data-question="${first}"]`)
      el?.scrollIntoView({ block: "center", behavior: "smooth" })
      el?.querySelector<HTMLElement>("input, textarea, button")?.focus({ preventScroll: true })
    })
  }

  const toTop = () => requestAnimationFrame(() => rootRef.current?.scrollIntoView({ block: "start" }))

  const goNext = () => {
    setTried(true)
    const e = validatePage(page, answers)
    setErrors(e)
    if (Object.keys(e).length) return focusFirst(e)
    const next = nextPage(page)
    if (next < 0) return
    setHistory((h) => [...h, page])
    setPage(next)
    setTried(false)
    toTop()
  }

  const goBack = () => {
    const prev = history[history.length - 1]
    if (prev === undefined) return
    setHistory((h) => h.slice(0, -1))
    setPage(prev)
    setErrors({})
    setTried(false)
    toTop()
  }

  const submit = async (ev: React.FormEvent) => {
    ev.preventDefault()
    if (submitting) return
    if (nextPage(page) >= 0) return goNext() // Enter on a middle page = Next
    setTried(true)
    setFormError("")
    setServerChecked(false)
    const e = validatePage(page, answers)
    setErrors(e)
    if (Object.keys(e).length) return focusFirst(e)

    // Only send what the person actually saw (skipped sections are left out).
    const seen = new Set([...history, page].flatMap((i) => pages[i].map((q) => q.id)))
    const sent = Object.fromEntries(Object.entries(answers).filter(([id]) => seen.has(id)))

    setSubmitting(true)
    const outcome = await onSubmit?.(sent)
    setSubmitting(false)
    if (outcome && !outcome.ok) {
      if (outcome.errors && Object.keys(outcome.errors).length) {
        // Jump to the page with the first problem.
        const firstId = pages.flat().find((q) => outcome.errors![q.id])?.id
        const errPage = pages.findIndex((p) => p.some((q) => q.id === firstId))
        if (errPage >= 0 && errPage !== page) {
          setHistory((h) => h.slice(0, Math.max(0, h.indexOf(errPage))))
          setPage(errPage)
        }
        setErrors(outcome.errors)
        setServerChecked(true)
        focusFirst(outcome.errors)
      }
      if (outcome.message) setFormError(outcome.message)
      return
    }
    setDone(outcome && outcome.ok ? outcome : { ok: true })
    toTop()
  }

  const nErr = Object.keys(errors).length
  const fontClass = font === "serif" ? "font-serif" : font === "mono" ? "font-mono" : undefined
  const section = sections[page]
  const isLast = nextPage(page) < 0
  const progress = Math.round(((history.length + 1) / sections.length) * 100)

  return (
    <div
      ref={rootRef}
      data-accent={accent}
      className={cn(
        "min-h-full bg-[color-mix(in_oklch,var(--form-accent)_5%,var(--background))] px-3 py-4 sm:px-4 sm:py-10",
        fontClass,
        className
      )}
    >
      <div className="mx-auto flex w-full max-w-respondent flex-col gap-3">
        {done ? (
          <FormHeaderCard editable={false} title={form.title} accent={accent} imageUrl={form.headerImageUrl}>
            <div aria-live="polite" className="mt-5 flex items-start gap-3">
              <span className="grid size-8 flex-none place-items-center rounded-full bg-form-accent text-on-form-accent">
                <CheckIcon aria-hidden="true" className="size-4" />
              </span>
              <div className="pt-1">
                <p className="text-base">
                  {preview
                    ? "Preview only. Your answers were not recorded."
                    : done.confirmationMessage || confirmationMessage || "Your response has been recorded."}
                </p>
                {done.score != null && done.maxScore != null ? (
                  <p className="mt-2 text-base font-medium">
                    Your score: {done.score} / {done.maxScore}
                  </p>
                ) : null}
              </div>
            </div>
            {done.editUrl || showSubmitAnother ? (
              <div className="mt-6 flex flex-wrap gap-x-6 gap-y-2 border-t pt-4">
                {done.editUrl ? (
                  <Button asChild variant="link" className="px-0 text-base">
                    <Link href={done.editUrl}>Edit your response</Link>
                  </Button>
                ) : null}
                {showSubmitAnother ? (
                  <Button variant="link" className="px-0 text-base" onClick={reset}>
                    Submit another response
                  </Button>
                ) : null}
              </div>
            ) : null}
          </FormHeaderCard>
        ) : (
          <form noValidate onSubmit={submit} className="flex flex-col gap-3">
            {preview ? (
              <div className="flex items-center gap-2 rounded-lg border bg-card px-4 py-3 text-sm">
                <EyeIcon aria-hidden="true" className="size-4" />
                Preview. Responses are not recorded.
              </div>
            ) : null}
            {page === 0 ? (
              <FormHeaderCard
                editable={false}
                title={form.title}
                description={form.description}
                accent={accent}
                imageUrl={form.headerImageUrl}
                requiredNote={form.questions.some((q) => q.required) || collectEmail}
              />
            ) : (
              <section className="relative overflow-hidden rounded-lg border bg-card px-6 pt-7 pb-5 shadow-sm before:absolute before:inset-x-0 before:top-0 before:h-2 before:bg-form-accent">
                <p className="text-xs text-muted-foreground">{form.title}</p>
                <h2 className="mt-1 text-xl font-semibold">{section.title || `Section ${page + 1}`}</h2>
                {section.description ? (
                  <p className="mt-1 text-sm whitespace-pre-line text-muted-foreground">{section.description}</p>
                ) : null}
              </section>
            )}
            {paged && showProgressBar ? (
              <div className="flex items-center gap-3 px-1" aria-label={`Page ${history.length + 1} of about ${sections.length}`}>
                <div className="h-2 flex-1 overflow-hidden rounded-full bg-muted">
                  <div className="h-full rounded-full bg-form-accent transition-[width]" style={{ width: `${isLast ? 100 : progress}%` }} />
                </div>
                <span className="text-xs text-muted-foreground tabular-nums">
                  Page {history.length + 1} of {sections.length}
                </span>
              </div>
            ) : null}
            {nErr ? (
              <div
                role="alert"
                className="flex items-center gap-2 rounded-lg border border-destructive bg-card px-4 py-3 text-sm text-destructive"
              >
                <CircleAlertIcon aria-hidden="true" className="size-4" />
                {serverChecked
                  ? nErr === 1
                    ? "1 answer needs fixing before you can submit."
                    : `${nErr} answers need fixing before you can submit.`
                  : nErr === 1
                    ? "1 question needs an answer before you can continue."
                    : `${nErr} questions need an answer before you can continue.`}
              </div>
            ) : null}
            {formError ? (
              <div
                role="alert"
                className="flex items-center gap-2 rounded-lg border border-destructive bg-card px-4 py-3 text-sm text-destructive"
              >
                <CircleAlertIcon aria-hidden="true" className="size-4" />
                {formError}
              </div>
            ) : null}
            {pages[page].map((q) => (
              <div key={q.id} data-question={q.id}>
                <RespondentQuestion
                  question={q}
                  value={answers[q.id]}
                  error={errors[q.id]}
                  onChange={(v) => set(q.id, v)}
                  onUpload={onUpload}
                />
              </div>
            ))}
            <div className="mt-1 flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-1 flex-wrap gap-2 sm:flex-none">
                {history.length ? (
                  <Button type="button" variant="outline" size="lg" className="h-12 sm:h-10" onClick={goBack}>
                    <ArrowLeftIcon data-icon="inline-start" />
                    Back
                  </Button>
                ) : null}
                {isLast ? (
                  <Button
                    type="submit"
                    variant="accent"
                    size="lg"
                    disabled={submitting}
                    className="h-12 min-w-30 flex-1 sm:h-10 sm:flex-none"
                  >
                    {submitting ? <Spinner data-icon="inline-start" /> : null}
                    {submitLabel}
                  </Button>
                ) : (
                  <Button type="button" variant="accent" size="lg" className="h-12 min-w-30 flex-1 sm:h-10 sm:flex-none" onClick={goNext}>
                    Next
                  </Button>
                )}
              </div>
              <ConfirmDialog
                trigger={
                  <Button type="button" variant="ghost">
                    Clear form
                  </Button>
                }
                title="Clear form?"
                description="This removes your answers from all questions."
                confirmLabel="Clear form"
                onConfirm={reset}
              />
            </div>
          </form>
        )}
      </div>
    </div>
  )
}

export { RespondentForm, OTHER_PREFIX }
