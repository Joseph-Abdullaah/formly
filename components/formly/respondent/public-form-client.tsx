"use client"

import type { Accent, FormDraft } from "@/components/formly/form-data"
import { RespondentForm, type Answers, type SubmitOutcome } from "@/components/formly/respondent-form"
import type { UploadFn } from "@/components/formly/respondent-question"
import { isBlank, toApiValue } from "@/components/formly/respondent/answer-values"
import { ApiError, api, errorMessage } from "@/lib/api-client"
import type { FormFont } from "@/lib/form-theme"

interface PublicFormClientProps {
  publicId: string
  form: FormDraft
  accent: Accent
  font: FormFont
  collectEmail: boolean
  showProgressBar?: boolean
  showSubmitAnother?: boolean
  /** Editing a submitted response: the secret token from the edit link, and its answers. */
  edit?: { token: string; answers: Answers }
}

type Reply = {
  confirmationMessage: string
  score: number | null
  maxScore: number | null
  editUrl: string | null
}

/** The live public form: POST (new) or PUT (edit) to /api/public/forms/[publicId]/responses. */
function PublicFormClient({
  publicId,
  form,
  accent,
  font,
  collectEmail,
  showProgressBar,
  showSubmitAnother = true,
  edit,
}: PublicFormClientProps) {
  const byId = new Map(form.questions.map((q) => [q.id, q]))
  const base = `/api/public/forms/${publicId}/responses`

  const submit = async (answers: Answers): Promise<SubmitOutcome> => {
    const body = {
      ...(collectEmail && { email: String(answers.__email ?? "").trim() }),
      answers: Object.entries(answers)
        .filter(([id, v]) => byId.has(id) && !isBlank(v))
        .map(([id, v]) => ({ questionId: id, value: toApiValue(byId.get(id)!, v) })),
    }
    try {
      const reply = edit
        ? await api<Reply>(`${base}/${edit.token}`, { method: "PUT", body })
        : await api<Reply>(base, { method: "POST", body })
      return {
        ok: true,
        confirmationMessage: reply.confirmationMessage,
        score: reply.score,
        maxScore: reply.maxScore,
        editUrl: reply.editUrl,
      }
    } catch (e) {
      if (e instanceof ApiError && e.details) {
        // The server keys errors by question id, and the email field as "email".
        const errors = Object.fromEntries(
          Object.entries(e.details).map(([k, msg]) => [k === "email" ? "__email" : k, msg])
        )
        return { ok: false, errors }
      }
      return { ok: false, message: errorMessage(e, "Your response didn't send. Try again.") }
    }
  }

  const upload: UploadFn = async (questionId, file) => {
    const data = new FormData()
    data.set("file", file)
    data.set("publicId", publicId)
    data.set("questionId", questionId)
    const res = await fetch("/api/uploads", { method: "POST", body: data }).catch(() => null)
    const json = await res?.json().catch(() => null)
    if (!res?.ok) throw new Error(json?.error?.message ?? "The file didn't upload. Try again.")
    return { fileId: json.fileId as string, name: json.name as string }
  }

  return (
    <RespondentForm
      form={form}
      accent={accent}
      font={font}
      collectEmail={collectEmail}
      showProgressBar={showProgressBar}
      showSubmitAnother={!edit && showSubmitAnother}
      initialAnswers={edit?.answers}
      submitLabel={edit ? "Save changes" : "Submit"}
      onSubmit={submit}
      onUpload={upload}
      className="bg-transparent"
    />
  )
}

export { PublicFormClient }
