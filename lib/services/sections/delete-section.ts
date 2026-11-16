import { prisma } from "@/lib/prisma"
import type { DeleteSectionInput } from "@/lib/validations/section"

type DeleteSectionResult = "ok" | "not_found" | "last_section"

export async function deleteSection(
  formId: string,
  sectionId: string,
  input: DeleteSectionInput
): Promise<DeleteSectionResult> {
  return prisma.$transaction(
    async (tx) => {
      // 1. LOAD all sections in order and find the one to delete
      const sections = await tx.section.findMany({
        where: { formId },
        orderBy: { position: "asc" },
        select: { id: true },
      })
      const index = sections.findIndex((s) => s.id === sectionId)
      if (index === -1) return "not_found"
      if (sections.length === 1) return "last_section" // a form always keeps one section

      // Its questions go to the section above it (or below, if it's the first)
      const neighbourId =
        index > 0 ? sections[index - 1].id : sections[index + 1].id

      // 2. FIND where the moved questions start in the neighbour (after its last question)
      const last = await tx.question.findFirst({
        where: { sectionId: neighbourId },
        orderBy: { position: "desc" },
        select: { position: true },
      })
      let nextPosition = last ? last.position + 1 : 0

      const questions = await tx.question.findMany({
        where: { sectionId },
        orderBy: { position: "asc" },
        select: {
          id: true,
          deletedAt: true,
          _count: { select: { answers: true } },
        },
      })

      for (const q of questions) {
        const hasAnswers = q._count.answers > 0

        if (input.mode === "merge" || hasAnswers || q.deletedAt) {
          // MOVE it (merge mode), or keep answered/deleted ones hidden so their answers survive
          await tx.question.update({
            where: { id: q.id },
            data: {
              sectionId: neighbourId,
              position: nextPosition++,
              ...(input.mode === "delete" && {
                deletedAt: q.deletedAt ?? new Date(),
              }),
            },
          })
        } else {
          // "delete" mode and nobody answered it: erase it
          await tx.question.delete({ where: { id: q.id } })
        }
      }

      // 3. UNLINK anything that jumped to this section ("go to section X")
      await tx.section.updateMany({
        where: { formId, targetSectionId: sectionId },
        data: { afterAction: "NEXT", targetSectionId: null },
      })
      await tx.questionOption.updateMany({
        where: { targetSectionId: sectionId, question: { formId } },
        data: { navAction: "NEXT", targetSectionId: null },
      })

      // 4. DELETE the section (now empty)
      await tx.section.delete({ where: { id: sectionId } })

      // 5. RENUMBER the remaining sections 0, 1, 2…
      const remaining = sections.filter((s) => s.id !== sectionId)
      for (let i = 0; i < remaining.length; i++) {
        await tx.section.update({
          where: { id: remaining[i].id },
          data: { position: i },
        })
      }

      // 6. MARK the form as modified
      await tx.form.update({
        where: { id: formId },
        data: { updatedAt: new Date() },
      })

      return "ok"
    },
    { timeout: 20000 }
  )
}
