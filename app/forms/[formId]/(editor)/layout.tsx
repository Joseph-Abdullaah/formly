import { notFound } from "next/navigation"

import { FormEditorProvider, type EditorForm, type FormSettings } from "@/components/formly/editor/form-editor"
import { requireFormAccess } from "@/lib/form-access"
import { parseTheme } from "@/lib/form-theme"
import { getFormById, markFormOpened } from "@/lib/services/forms"

// Shared header and tabs for Questions, Responses and Settings. The layout
// stays mounted while you switch tabs, so each page loads its own data.
export default async function FormEditorLayout(props: LayoutProps<"/forms/[formId]">) {
  const { formId } = await props.params
  const { user, role } = await requireFormAccess(formId, `/forms/${formId}/edit`)
  const form = await getFormById(formId)
  if (!form) notFound()
  await markFormOpened(formId)

  const theme = parseTheme(form.theme)
  const editorForm: EditorForm = {
    id: form.id,
    publicId: form.publicId,
    title: form.title,
    description: form.description ?? "",
    accent: theme.accent,
    font: theme.font,
    headerImageUrl: theme.headerImageUrl,
    settings: form.settings as FormSettings,
    responseCount: form.responseCount,
    role,
  }

  return (
    <FormEditorProvider form={editorForm} user={{ name: user.name, email: user.email, image: user.image }}>
      {props.children}
    </FormEditorProvider>
  )
}
