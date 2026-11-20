import { NextResponse } from "next/server"
import { getUser, sendError } from "@/lib/api"
import { getFormRole } from "@/lib/permissions"
import { removeCollaborator } from "@/lib/services/collaborators"

type Context = { params: Promise<{ id: string; userId: string }> }

export async function DELETE(request: Request, { params }: Context) {
  try {
    const user = await getUser()
    if (!user) return sendError(401, "UNAUTHENTICATED", "Sign in to continue")

    const { id, userId } = await params

    const role = await getFormRole(id, user.id)
    if (!role) return sendError(404, "NOT_FOUND", "Form not found")

    const removingSelf = userId === user.id
    if (role !== "owner" && !removingSelf) {
      return sendError(
        403,
        "FORBIDDEN",
        "Only the owner can remove collaborators"
      )
    }

    const removed = await removeCollaborator(id, userId)
    if (!removed)
      return sendError(
        404,
        "NOT_FOUND",
        "That person isn't a collaborator on this form"
      )

    return new NextResponse(null, { status: 204 })
  } catch (error) {
    console.error(error)
    return sendError(500, "INTERNAL", "Something went wrong")
  }
}
