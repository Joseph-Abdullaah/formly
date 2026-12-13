import { Prisma } from "@/generated/prisma/client"
import { prisma } from "@/lib/prisma"
import { TEMPLATES, type TemplateKey, type TemplateQuestion } from "@/lib/templates"
import { nanoid } from "nanoid"

// A new form: blank (one multiple-choice question) or from a template
export async function createForm(userId: string, title?: string, templateKey?: TemplateKey) {
  const template = templateKey ? TEMPLATES[templateKey] : null

  return prisma.$transaction(
    async (tx) => {
      const form = await tx.form.create({
        data: {
          ownerId: userId,
          publicId: nanoid(12),
          title: title || template?.title || "Untitled form",
          description: template?.description ?? null,
          ...(template && {
            theme: { color: template.color, font: "default" },
            collectEmails: template.collectEmails ?? false,
            isQuiz: template.isQuiz ?? false,
          }),
        },
      })

      const section = await tx.section.create({
        data: { formId: form.id, position: 0 },
      })

      const questions: TemplateQuestion[] = template?.questions ?? [
        { type: "MULTIPLE_CHOICE", title: "Untitled question", options: [{ label: "Option 1" }] },
      ]

      for (const [position, q] of questions.entries()) {
        // Positions count separately for each kind of option (choices, rows, columns)
        const next = { CHOICE: 0, ROW: 0, COLUMN: 0 }
        await tx.question.create({
          data: {
            formId: form.id,
            sectionId: section.id,
            type: q.type,
            title: q.title,
            position,
            required: q.required ?? false,
            points: q.points ?? 0,
            config: (q.config ?? {}) as Prisma.InputJsonObject,
            options: {
              create: (q.options ?? []).map((o) => {
                const kind = o.kind ?? "CHOICE"
                return {
                  kind,
                  label: o.label,
                  position: next[kind]++,
                  isCorrect: o.isCorrect ?? false,
                  isOther: o.isOther ?? false,
                }
              }),
            },
          },
        })
      }

      return { id: form.id, publicId: form.publicId, title: form.title }
    },
    { timeout: 20000 } // a template creates several questions
  )
}
