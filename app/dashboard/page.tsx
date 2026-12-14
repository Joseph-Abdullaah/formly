import type { Metadata } from "next"

import { DashboardView, type DashboardForm } from "@/components/formly/dashboard/dashboard-view"
import { formatRelative } from "@/lib/format"
import { parseTheme } from "@/lib/form-theme"
import { listForms } from "@/lib/services/forms"
import { requireUser } from "@/lib/session"

export const metadata: Metadata = { title: "My forms · Formly" }

export default async function DashboardPage() {
  const user = await requireUser("/dashboard")
  // Search and sort run in the browser over the 100 most recently edited forms.
  const { items } = await listForms(user.id, { sort: "updated", page: 1, pageSize: 100 })
  const now = new Date()

  const forms: DashboardForm[] = items.map((f) => ({
    id: f.id,
    title: f.title,
    accent: parseTheme(f.theme).accent,
    edited: formatRelative(f.updatedAt, now),
    responses: f.responseCount,
    status: !f.acceptingResponses ? "closed" : f.isQuiz ? "quiz" : undefined,
    role: f.role === "owner" ? "owner" : "editor",
    updatedAt: f.updatedAt.toISOString(),
    lastOpenedAt: f.lastOpenedAt?.toISOString() ?? null,
  }))

  return <DashboardView user={{ name: user.name, email: user.email, image: user.image }} forms={forms} />
}
