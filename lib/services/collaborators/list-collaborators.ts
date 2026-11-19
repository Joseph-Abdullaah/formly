import { prisma } from "@/lib/prisma"

// The owner first, then every editor
export async function listCollaborators(formId: string) {
  const form = await prisma.form.findUnique({
    where: { id: formId },
    select: {
      owner: { select: { id: true, name: true, email: true, image: true } },
      collaborators: {
        orderBy: { createdAt: "asc" },
        select: {
          createdAt: true,
          user: { select: { id: true, name: true, email: true, image: true } },
        },
      },
    },
  })
  if (!form) return null

  return [
    {
      userId: form.owner.id,
      name: form.owner.name,
      email: form.owner.email,
      image: form.owner.image,
      role: "owner" as const,
    },
    ...form.collaborators.map((c) => ({
      userId: c.user.id,
      name: c.user.name,
      email: c.user.email,
      image: c.user.image,
      role: "editor" as const,
      addedAt: c.createdAt,
    })),
  ]
}
