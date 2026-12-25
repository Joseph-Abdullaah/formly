import type { Metadata } from "next"

import { SettingsView } from "@/components/formly/editor/settings-view"
import { requireFormAccess } from "@/lib/form-access"

export const metadata: Metadata = { title: "Settings · Formly" }

export default async function FormSettingsPage(props: PageProps<"/forms/[formId]/settings">) {
  const { formId } = await props.params
  await requireFormAccess(formId, `/forms/${formId}/settings`)
  // Settings come from the editor layout, which stays mounted across tabs.
  return <SettingsView />
}
