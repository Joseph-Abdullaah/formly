import type { Metadata } from "next"
import { notFound } from "next/navigation"

import { toDraft } from "@/components/formly/respondent/public-form-view"
import { PreviewView } from "@/components/formly/respondent/preview-view"
import { requireFormAccess } from "@/lib/form-access"
import { parseTheme } from "@/lib/form-theme"
import { getFormById } from "@/lib/services/forms"

export const metadata: Metadata = { title: "Preview · Formly" }

export default async function FormPreviewPage(props: PageProps<"/forms/[formId]/preview">) {
  const { formId } = await props.params
  await requireFormAccess(formId, `/forms/${formId}/preview`)
  const form = await getFormById(formId)
  if (!form) notFound()
  const theme = parseTheme(form.theme)

  return (
    <PreviewView
      formId={formId}
      form={toDraft(form)}
      accent={theme.accent}
      font={theme.font}
      collectEmail={form.settings.collectEmails}
    />
  )
}
