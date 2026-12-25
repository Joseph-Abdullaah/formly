import { prisma } from "@/lib/prisma"

export async function getPublicForm(publicId: string, userId: string | null) {
  const form = await prisma.form.findUnique({
    where: { publicId },
    select: {
      id: true,
      publicId: true,
      title: true,
      description: true,
      theme: true,
      acceptingResponses: true,
      closedMessage: true,
      collectEmails: true,
      limitOneResponse: true,
      showProgressBar: true,
      shuffleQuestions: true,
      showSubmitAnother: true,
      sections: {
        orderBy: { position: "asc" },
        select: {
          id: true,
          title: true,
          description: true,
          position: true,
          afterAction: true,
          targetSectionId: true,
          questions: {
            where: { deletedAt: null },
            orderBy: { position: "asc" },
            select: {
              id: true,
              type: true,
              title: true,
              description: true,
              required: true,
              position: true,
              imageUrl: true,
              config: true,
              options: {
                orderBy: [{ kind: "asc" }, { position: "asc" }],
                select: {
                  id: true,
                  kind: true,
                  label: true,
                  position: true,
                  isOther: true,
                  imageUrl: true,
                  navAction: true,
                  targetSectionId: true,
                },
              },
            },
          },
        },
      },
    },
  })

  if (!form) return null

  if (!form.acceptingResponses) {
    return {
      status: "closed" as const,
      publicId: form.publicId,
      title: form.title,
      description: form.description,
      theme: form.theme,
      closedMessage: form.closedMessage,
    }
  }

  let alreadyResponded = false
  if (form.limitOneResponse && userId) {
    const previous = await prisma.response.count({
      where: { formId: form.id, respondentId: userId },
    })
    alreadyResponded = previous > 0
  }

  const { id, acceptingResponses, closedMessage, ...publicFields } = form

  return {
    status: "open" as const,
    ...publicFields,
    requiresSignIn: form.limitOneResponse && !userId, // must sign in before answering
    alreadyResponded,
  }
}
