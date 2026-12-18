import type { Metadata } from "next"
import { cache } from "react"
import { notFound } from "next/navigation"

import { PublicFormView } from "@/components/formly/respondent/public-form-view"
import { getPublicForm } from "@/lib/services/public"
import { getSession } from "@/lib/session"

// Signed-in visitors matter for "Limit to 1 response"; everyone else answers anonymously.
const loadForm = cache(async (publicId: string) => {
  const session = await getSession()
  return getPublicForm(publicId, session?.user.id ?? null)
})

export async function generateMetadata(props: PageProps<"/f/[publicId]">): Promise<Metadata> {
  const { publicId } = await props.params
  const form = await loadForm(publicId)
  return { title: form ? form.title : "Form not found · Formly" }
}

export default async function PublicFormPage(props: PageProps<"/f/[publicId]">) {
  const { publicId } = await props.params
  const form = await loadForm(publicId)
  if (!form) notFound()
  return <PublicFormView form={form} />
}
