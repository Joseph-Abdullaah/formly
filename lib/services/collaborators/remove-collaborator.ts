import { prisma } from "@/lib/prisma"

// Returns false if that person isn't an editor of this form
export async function removeCollaborator(formId: string, userId: string) {
  const result = await prisma.formCollaborator.deleteMany({
    where: { formId, userId },
  })
  return result.count > 0
}
