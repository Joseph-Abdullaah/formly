import { prisma } from "@/lib/prisma"
import type { UpdateSectionInput } from "@/lib/validations/section"

type UpdateSectionResult =
  | { status: "ok"; section: { id: string; updatedAt: Date } }
  | { status: "not_found"; message: string }
  | { status: "invalid"; message: string }

export async function updateSection(
  formId: string,
  sectionId: string,
  input: UpdateSectionInput
): Promise<UpdateSectionResult> {
  return prisma.$transaction(async (tx) => {
    // 1. CHECK the section belongs to this form
    const current = await tx.section.findFirst({
      where: { id: sectionId, formId },
      select: { afterAction: true, targetSectionId: true },
    })
    if (!current) return { status: "not_found", message: "Section not found" }

    // 2. WORK OUT what happens after this section
    const afterAction = input.afterAction ?? current.afterAction
    let targetSectionId =
      input.targetSectionId !== undefined
        ? input.targetSectionId
        : current.targetSectionId

    if (afterAction === "GO_TO_SECTION") {
      if (!targetSectionId)
        return { status: "invalid", message: "Pick which section to go to" }
      if (targetSectionId === sectionId)
        return { status: "invalid", message: "A section can't go to itself" }
      const target = await tx.section.findFirst({
        where: { id: targetSectionId, formId },
        select: { id: true },
      })
      if (!target)
        return {
          status: "not_found",
          message: "Target section not found in this form",
        }
    } else {
      targetSectionId = null // only GO_TO_SECTION uses a target
    }

    // 3. SAVE
    const section = await tx.section.update({
      where: { id: sectionId },
      data: {
        ...(input.title !== undefined && { title: input.title }),
        ...(input.description !== undefined && {
          description: input.description,
        }),
        afterAction,
        targetSectionId,
      },
      select: { id: true, updatedAt: true },
    })

    // 4. MARK the form as modified
    await tx.form.update({
      where: { id: formId },
      data: { updatedAt: new Date() },
    })

    return { status: "ok", section }
  }, { timeout: 15000 }) // several round trips to the database; the default 5s is too tight
}
