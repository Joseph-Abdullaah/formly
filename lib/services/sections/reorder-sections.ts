import { prisma } from "@/lib/prisma"
import type { ReorderSectionsInput } from "@/lib/validations/section"

export async function reorderSections(
  formId: string,
  input: ReorderSectionsInput
): Promise<"ok" | "conflict"> {
  const { orderedIds } = input

  return prisma.$transaction(async (tx) => {
    // 1. CHECK the list is exactly this form's sections (none missing, none extra)
    const current = await tx.section.findMany({
      where: { formId },
      select: { id: true },
    })
    const sent = new Set(orderedIds)
    const sameList =
      current.length === sent.size && current.every((s) => sent.has(s.id))
    if (!sameList) return "conflict"

    // 2. SAVE the new order: position = place in the list
    for (let index = 0; index < orderedIds.length; index++) {
      await tx.section.update({
        where: { id: orderedIds[index] },
        data: { position: index },
      })
    }

    // 3. MARK the form as modified
    await tx.form.update({
      where: { id: formId },
      data: { updatedAt: new Date() },
    })

    return "ok"
  })
}
