"use client"

import * as React from "react"
import { ArrowLeftIcon } from "lucide-react"

import {
  questionTypeMeta,
  type QuestionType,
} from "@/components/formly/form-data"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Skeleton } from "@/components/ui/skeleton"
import { Spinner } from "@/components/ui/spinner"
import { api, errorMessage } from "@/lib/api-client"

type FormRow = { id: string; title: string; responseCount: number }
type SourceQuestion = { id: string; type: string; title: string }

interface ImportQuestionsDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** The form being edited (left out of the list). */
  formId: string
  onImport: (sourceFormId: string, questionIds: string[]) => Promise<void>
}

/** "Import questions": pick another of your forms, then the questions to copy. */
function ImportQuestionsDialog({
  open,
  onOpenChange,
  ...props
}: ImportQuestionsDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-130">
        {/* Mounted only while open, so each opening starts fresh. */}
        <ImportQuestions {...props} onDone={() => onOpenChange(false)} />
      </DialogContent>
    </Dialog>
  )
}

function ImportQuestions({
  formId,
  onImport,
  onDone,
}: Pick<ImportQuestionsDialogProps, "formId" | "onImport"> & {
  onDone: () => void
}) {
  const [forms, setForms] = React.useState<FormRow[] | null>(null)
  const [source, setSource] = React.useState<FormRow | null>(null)
  const [questions, setQuestions] = React.useState<SourceQuestion[] | null>(
    null
  )
  const [picked, setPicked] = React.useState<string[]>([])
  const [error, setError] = React.useState("")
  const [importing, setImporting] = React.useState(false)

  React.useEffect(() => {
    let stale = false
    api<{ items: FormRow[] }>("/api/forms?pageSize=100")
      .then(({ items }) => {
        if (!stale) setForms(items.filter((f) => f.id !== formId))
      })
      .catch((e) => {
        if (!stale) setError(errorMessage(e, "We couldn't load your forms."))
      })
    return () => {
      stale = true
    }
  }, [formId])

  const choose = async (f: FormRow) => {
    setSource(f)
    setQuestions(null)
    setPicked([])
    try {
      const form = await api<{ sections: { questions: SourceQuestion[] }[] }>(
        `/api/forms/${f.id}`
      )
      setQuestions(form.sections.flatMap((s) => s.questions))
    } catch (e) {
      setError(errorMessage(e, "We couldn't load that form's questions."))
    }
  }

  const submit = async () => {
    if (!source || !picked.length) return
    setImporting(true)
    try {
      await onImport(source.id, picked)
      onDone()
    } catch (e) {
      setError(
        errorMessage(e, "We couldn't import those questions. Try again.")
      )
    } finally {
      setImporting(false)
    }
  }

  return (
    <>
      <DialogHeader>
        <DialogTitle>
          {source ? `Import from “${source.title}”` : "Import questions"}
        </DialogTitle>
        <DialogDescription>
          {source
            ? "Pick the questions to copy. They're added below the question you're on."
            : "Choose one of your forms to copy questions from."}
        </DialogDescription>
      </DialogHeader>

      <div className="max-h-[50vh] overflow-y-auto">
        {error ? <p className="text-sm text-destructive">{error}</p> : null}
        {!source ? (
          forms === null ? (
            <div className="flex flex-col gap-2">
              <Skeleton className="h-11" />
              <Skeleton className="h-11" />
              <Skeleton className="h-11" />
            </div>
          ) : forms.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">
              You have no other forms yet.
            </p>
          ) : (
            <ul className="flex flex-col divide-y rounded-lg border">
              {forms.map((f) => (
                <li key={f.id}>
                  <button
                    type="button"
                    onClick={() => choose(f)}
                    className="flex w-full items-center justify-between gap-3 px-3 py-3 text-left text-sm outline-none hover:bg-accent focus-visible:bg-accent"
                  >
                    <span className="truncate font-medium">{f.title}</span>
                    <span className="flex-none text-xs text-muted-foreground">
                      {f.responseCount} responses
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )
        ) : questions === null ? (
          <div className="flex flex-col gap-2">
            <Skeleton className="h-10" />
            <Skeleton className="h-10" />
          </div>
        ) : questions.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted-foreground">
            That form has no questions.
          </p>
        ) : (
          <ul className="flex flex-col gap-1">
            <li className="flex items-center gap-3 border-b px-1 pb-2">
              <Checkbox
                id="import-all"
                checked={
                  picked.length === questions.length
                    ? true
                    : picked.length
                      ? "indeterminate"
                      : false
                }
                onCheckedChange={(v) =>
                  setPicked(v === true ? questions.map((q) => q.id) : [])
                }
              />
              <label htmlFor="import-all" className="text-sm font-medium">
                Select all
              </label>
            </li>
            {questions.map((q) => {
              const meta = questionTypeMeta(q.type as QuestionType)
              return (
                <li key={q.id} className="flex items-center gap-3 px-1 py-1.5">
                  <Checkbox
                    id={`imp-${q.id}`}
                    checked={picked.includes(q.id)}
                    onCheckedChange={(v) =>
                      setPicked((p) =>
                        v === true ? [...p, q.id] : p.filter((x) => x !== q.id)
                      )
                    }
                  />
                  <label
                    htmlFor={`imp-${q.id}`}
                    className="flex min-w-0 flex-1 items-center gap-2 text-sm"
                  >
                    <meta.icon
                      aria-hidden="true"
                      className="size-4 flex-none text-muted-foreground"
                    />
                    <span className="truncate">
                      {q.title || "Untitled question"}
                    </span>
                  </label>
                </li>
              )
            })}
          </ul>
        )}
      </div>

      <DialogFooter className="sm:justify-between">
        {source ? (
          <Button variant="ghost" onClick={() => setSource(null)}>
            <ArrowLeftIcon data-icon="inline-start" />
            Other forms
          </Button>
        ) : (
          <span />
        )}
        <div className="flex gap-2">
          <DialogClose asChild>
            <Button variant="outline">Cancel</Button>
          </DialogClose>
          <Button disabled={!picked.length || importing} onClick={submit}>
            {importing ? <Spinner data-icon="inline-start" /> : null}
            Import {picked.length ? picked.length : ""}
          </Button>
        </div>
      </DialogFooter>
    </>
  )
}

export { ImportQuestionsDialog }
