import { prisma } from "@/lib/prisma"

// Delete ONE response. Returns false if it doesn't exist in this form.
export async function deleteResponse(formId: string, responseId: string) {
  const result = await prisma.response.deleteMany({
    where: { id: responseId, formId },
  })
  return result.count > 0
}

// Delete ALL responses of a form. Returns how many were deleted.
export async function deleteAllResponses(formId: string) {
  const result = await prisma.response.deleteMany({ where: { formId } })
  return result.count
}
