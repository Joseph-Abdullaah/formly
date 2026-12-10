import { Prisma } from "@/generated/prisma/client"
import { prisma } from "@/lib/prisma"
import type { ImportQuestionsInput } from "@/lib/validations/questions"

// Copies questions from another form into this one, at the end of a section.
// The caller must already have checked the user can edit BOTH forms.
export async function importQuestions(
  formId: string,
  input: ImportQuestionsInput
) {
  const { sourceFormId, questionIds, sectionId } = input

  // 1. READ the questions to copy (only from the source form, not deleted)
  const sources = await prisma.question.findMany({
    where: { id: { in: questionIds }, formId: sourceFormId, deletedAt: null },
    orderBy: [{ section: { position: "asc" } }, { position: "asc" }], // keep their original order
    include: { options: { orderBy: [{ kind: "asc" }, { position: "asc" }] } },
  })
  if (sources.length !== questionIds.length) return null // some ids aren't in the source form

  return prisma.$transaction(
    async (tx) => {
      // 2. FIND the target section: the one asked for, or this form's last section
      const target = sectionId
        ? await tx.section.findFirst({
            where: { id: sectionId, formId },
            select: { id: true },
          })
        : await tx.section.findFirst({
            where: { formId },
            orderBy: { position: "desc" },
            select: { id: true },
          })
      if (!target) return null

      // 3. START after the section's last question
      const last = await tx.question.findFirst({
        where: { sectionId: target.id },
        orderBy: { position: "desc" },
        select: { position: true },
      })
      let position = last ? last.position + 1 : 0

      // 4. COPY each question with its options
      const created = []
      for (const q of sources) {
        const copy = await tx.question.create({
          data: {
            formId,
            sectionId: target.id,
            position: position++,
            type: q.type,
            title: q.title,
            description: q.description,
            required: q.required,
            imageUrl: q.imageUrl,
            config: q.config as Prisma.InputJsonValue,
            points: q.points,
            feedback: (q.feedback ?? undefined) as
              Prisma.InputJsonValue | undefined,
            options: {
              create: q.options.map((o) => ({
                kind: o.kind,
                label: o.label,
                position: o.position,
                isOther: o.isOther,
                isCorrect: o.isCorrect,
                imageUrl: o.imageUrl,
                // "go to section" pointed at the OTHER form's sections, so reset it
                navAction: "NEXT" as const,
                targetSectionId: null,
              })),
            },
          },
          include: {
            options: { orderBy: [{ kind: "asc" }, { position: "asc" }] },
          },
        })
        created.push(copy)
      }

      // 5. MARK the form as modified
      await tx.form.update({
        where: { id: formId },
        data: { updatedAt: new Date() },
      })

      return created
    },
    { timeout: 20000 }
  )
}
