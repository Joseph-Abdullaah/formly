import { prisma } from "@/lib/prisma"
import type { CreateSectionInput } from "@/lib/validations/section"

export async function createSection(formId: string, input: CreateSectionInput) {
  const { afterSectionId, splitAtQuestionId, title, description } = input

  return prisma.$transaction(async (tx) => {
    // 1. FIND the new position
    let position: number
    if (afterSectionId) {
      const after = await tx.section.findFirst({
        where: { id: afterSectionId, formId },
        select: { position: true },
      })
      if (!after) return null
      position = after.position + 1
    } else {
      const last = await tx.section.findFirst({
        where: { formId },
        orderBy: { position: "desc" },
        select: { position: true },
      })
      position = last ? last.position + 1 : 0
    }

    // 2. CHECK the split question (it must be in the section we're adding after)
    let split: { sectionId: string; position: number } | null = null
    if (splitAtQuestionId) {
      if (!afterSectionId) return null
      split = await tx.question.findFirst({
        where: {
          id: splitAtQuestionId,
          formId,
          sectionId: afterSectionId,
          deletedAt: null,
        },
        select: { sectionId: true, position: true },
      })
      if (!split) return null
    }

    // 3. MAKE ROOM: sections at or after the new spot move down by one
    await tx.section.updateMany({
      where: { formId, position: { gte: position } },
      data: { position: { increment: 1 } },
    })

    // 4. CREATE the section
    const section = await tx.section.create({
      data: {
        formId,
        position,
        title: title ?? null,
        description: description ?? null,
      },
    })

    // 5. SPLIT: move the split question and everything below it into the new section
    if (split) {
      const moving = await tx.question.findMany({
        where: {
          sectionId: split.sectionId,
          position: { gte: split.position },
        },
        orderBy: { position: "asc" },
        select: { id: true },
      })
      for (let index = 0; index < moving.length; index++) {
        await tx.question.update({
          where: { id: moving[index].id },
          data: { sectionId: section.id, position: index },
        })
      }
    }

    // 6. MARK the form as modified
    await tx.form.update({
      where: { id: formId },
      data: { updatedAt: new Date() },
    })

    // 7. RETURN the new section with its questions
    return tx.section.findUnique({
      where: { id: section.id },
      include: {
        questions: {
          where: { deletedAt: null },
          orderBy: { position: "asc" },
          include: {
            options: { orderBy: [{ kind: "asc" }, { position: "asc" }] },
          },
        },
      },
    })
  }, { timeout: 15000 }) // several round trips to the database; the default 5s is too tight
}
