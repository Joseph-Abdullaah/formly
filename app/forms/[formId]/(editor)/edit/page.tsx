import type { Metadata } from "next"
import { notFound } from "next/navigation"

import { isEditorType, type ApiQuestion } from "@/components/formly/editor/question-mapping"
import { QuestionsView } from "@/components/formly/editor/questions-view"
import type { SectionDraft } from "@/components/formly/form-data"
import { requireFormAccess } from "@/lib/form-access"
import { getFormById } from "@/lib/services/forms"

export const metadata: Metadata = { title: "Questions · Formly" }

export default async function EditFormPage(props: PageProps<"/forms/[formId]/edit">) {
  const { formId } = await props.params
  await requireFormAccess(formId, `/forms/${formId}/edit`)
  const form = await getFormById(formId)
  if (!form) notFound()

  const sections: SectionDraft[] = form.sections.map((s) => ({
    id: s.id,
    title: s.title ?? "",
    description: s.description ?? "",
    afterAction: s.afterAction,
    targetSectionId: s.targetSectionId,
  }))

  // Sections in order, then questions in order, as one list.
  const questions: ApiQuestion[] = form.sections.flatMap((s) =>
    s.questions
      .filter((q) => isEditorType(q.type))
      .map((q) => ({
        id: q.id,
        sectionId: q.sectionId,
        type: q.type,
        title: q.title,
        description: q.description,
        required: q.required,
        config: q.config,
        points: q.points,
        imageUrl: q.imageUrl,
        options: q.options.map((o) => ({
          id: o.id,
          kind: o.kind,
          label: o.label,
          position: o.position,
          isOther: o.isOther,
          isCorrect: o.isCorrect,
          navAction: o.navAction,
          targetSectionId: o.targetSectionId,
        })),
      }))
  )

  return <QuestionsView questions={questions} sections={sections} />
}
