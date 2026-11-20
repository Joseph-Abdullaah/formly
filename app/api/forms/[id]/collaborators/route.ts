import { NextResponse } from "next/server"
import { getUser, sendError } from "@/lib/api"
import { getFormRole } from "@/lib/permissions"
import { addCollaboratorSchema } from "@/lib/validations/collaborator"
import {
  addCollaborator,
  listCollaborators,
} from "@/lib/services/collaborators"

type Context = { params: Promise<{ id: string }> }

export async function GET(request: Request, { params }: Context) {
  try {
    const user = await getUser()
    if (!user) return sendError(401, "UNAUTHENTICATED", "Sign in to continue")

    const { id } = await params

    const role = await getFormRole(id, user.id)
    if (!role) return sendError(404, "NOT_FOUND", "Form not found")

    const people = await listCollaborators(id)
    if (!people) return sendError(404, "NOT_FOUND", "Form not found")

    return NextResponse.json({ items: people })
  } catch (error) {
    console.error(error)
    return sendError(500, "INTERNAL", "Something went wrong")
  }
}

export async function POST(request: Request, { params }: Context) {
  try {
    const user = await getUser()
    if (!user) return sendError(401, "UNAUTHENTICATED", "Sign in to continue")

    const { id } = await params
    const body = await request.json().catch(() => null)
    if (body === null)
      return sendError(400, "BAD_REQUEST", "Body must be valid JSON")

    const result = addCollaboratorSchema.safeParse(body)
    if (!result.success)
      return sendError(
        422,
        "VALIDATION_ERROR",
        "Enter an email address like name@example.com"
      )

    const role = await getFormRole(id, user.id)
    if (!role) return sendError(404, "NOT_FOUND", "Form not found")
    if (role !== "owner")
      return sendError(403, "FORBIDDEN", "Only the owner can add collaborators")

    // 4. WORK
    const outcome = await addCollaborator(id, user.id, result.data)

    switch (outcome.status) {
      case "user_not_found":
        return sendError(
          404,
          "USER_NOT_FOUND",
          "No Formly account uses that email. Ask them to sign up first."
        )
      case "is_owner":
        return sendError(422, "VALIDATION_ERROR", "You already own this form")
      case "already_added":
        return sendError(409, "CONFLICT", "That person already has access")
      case "ok":
        return NextResponse.json(outcome.collaborator, { status: 201 })
    }
  } catch (error) {
    console.error(error)
    return sendError(500, "INTERNAL", "Something went wrong")
  }
}
