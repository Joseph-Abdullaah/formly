import type { Metadata } from "next"

import { ResponsesView, type ResponseRow } from "@/components/formly/editor/responses-view"
import { requireFormAccess } from "@/lib/form-access"
import { formatDateTime } from "@/lib/format"
import { getResponseSummary, listResponses } from "@/lib/services/responses"

export const metadata: Metadata = { title: "Responses · Formly" }

const PAGE_SIZE = 50

export default async function FormResponsesPage(props: PageProps<"/forms/[formId]/responses">) {
  const { formId } = await props.params
  const { role } = await requireFormAccess(formId, `/forms/${formId}/responses`)

  const [summary, list] = await Promise.all([
    getResponseSummary(formId),
    listResponses(formId, { page: 1, pageSize: PAGE_SIZE }),
  ])

  const rows: ResponseRow[] = list.items.map((r) => ({
    id: r.id,
    submitted: formatDateTime(r.submittedAt),
    email: r.email,
    name: r.name,
    score: r.score != null && r.maxScore != null ? `${r.score} / ${r.maxScore}` : null,
    answers: Object.fromEntries(Object.entries(r.answers).map(([qid, a]) => [qid, a.text])),
  }))

  return (
    <ResponsesView
      canDelete={role === "owner"}
      total={summary.total}
      cards={summary.questions}
      columns={list.questions}
      firstPage={rows}
      pageSize={PAGE_SIZE}
    />
  )
}
