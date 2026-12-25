"use client"

import * as React from "react"

import { useFormEditor } from "@/components/formly/editor/form-editor"
import { fromApi, type ApiQuestion } from "@/components/formly/editor/question-mapping"
import { useQuestionSync } from "@/components/formly/editor/use-question-sync"
import type { SectionDraft } from "@/components/formly/form-data"
import { FormBuilder } from "@/components/formly/form-builder"

interface QuestionsViewProps {
  questions: ApiQuestion[]
  sections: SectionDraft[]
}

/** Editor → Questions tab, saved through the questions and sections APIs. */
function QuestionsView({ questions, sections }: QuestionsViewProps) {
  const {
    formId,
    name,
    setName,
    description,
    setDescription,
    accent,
    settings,
    headerImageUrl,
    uploadImage,
    setQuestionStatus,
  } = useFormEditor()
  const sync = useQuestionSync(formId, questions, setQuestionStatus)
  // Map once: FormBuilder owns the list from here on.
  const [initial] = React.useState(() => questions.map(fromApi))

  return (
    <div className="lg:pr-16">
      <FormBuilder
        form={{ title: name, description, questions: initial, sections }}
        accent={accent}
        defaultActive={0}
        stickyTop={128}
        sync={sync}
        formId={formId}
        quiz={settings.isQuiz}
        onUploadImage={uploadImage}
        headerImageUrl={headerImageUrl}
        header={{
          title: name,
          description,
          onChange: (p) => {
            if (p.title !== undefined) setName(p.title)
            if (p.description !== undefined) setDescription(p.description)
          },
        }}
      />
    </div>
  )
}

export { QuestionsView }
