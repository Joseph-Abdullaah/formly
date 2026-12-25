import { prisma } from "@/lib/prisma"

export function getResponseQuestions(formId: string) {
  return prisma.question.findMany({
    where: {
      formId,
      type: { notIn: ["TITLE_BLOCK", "IMAGE_BLOCK"] },
      OR: [{ deletedAt: null }, { answers: { some: {} } }],
    },
    orderBy: [{ section: { position: "asc" } }, { position: "asc" }],
    select: {
      id: true,
      title: true,
      type: true,
      deletedAt: true,
      points: true,
      options: { select: { id: true, kind: true, label: true } },
    },
  })
}
