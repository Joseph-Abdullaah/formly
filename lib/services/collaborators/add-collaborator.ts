import { prisma } from "@/lib/prisma"
import type { AddCollaboratorInput } from "@/lib/validations/collaborator"

type AddCollaboratorResult =
  | {
      status: "ok"
      collaborator: {
        userId: string
        name: string
        email: string
        image: string | null
        role: "editor"
      }
    }
  | { status: "user_not_found" | "is_owner" | "already_added" }

export async function addCollaborator(
  formId: string,
  ownerId: string,
  input: AddCollaboratorInput
): Promise<AddCollaboratorResult> {
  // FIND the person by email (they must already have a Formly account)
  const user = await prisma.user.findFirst({
    where: { email: { equals: input.email, mode: "insensitive" } },
    select: { id: true, name: true, email: true, image: true },
  })
  if (!user) return { status: "user_not_found" }

  // 2. The owner can't be added as their own editor
  if (user.id === ownerId) return { status: "is_owner" }

  // 3. Already added?
  const existing = await prisma.formCollaborator.findUnique({
    where: { formId_userId: { formId, userId: user.id } },
    select: { userId: true },
  })
  if (existing) return { status: "already_added" }

  // 4. ADD
  await prisma.formCollaborator.create({ data: { formId, userId: user.id } })

  return {
    status: "ok",
    collaborator: {
      userId: user.id,
      name: user.name,
      email: user.email,
      image: user.image,
      role: "editor",
    },
  }
}
