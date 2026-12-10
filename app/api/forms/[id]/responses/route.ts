import { NextResponse } from "next/server"
import { getUser, sendError } from "@/lib/api"
import { getFormRole } from "@/lib/permissions"
import {
  listResponsesSchema,
  deleteAllResponsesSchema,
} from "@/lib/validations/response"
import { listResponses, deleteAllResponses } from "@/lib/services/responses"

type Context = { params: Promise<{ id: string }> }

export async function GET(request: Request, { params }: Context) {
  try {
    const user = await getUser()
    if (!user) return sendError(401, "UNAUTHENTICATED", "Sign in to continue")

    const { id } = await params
    const searchParams = new URL(request.url).searchParams
    const result = listResponsesSchema.safeParse(
      Object.fromEntries(searchParams)
    )
    if (!result.success)
      return sendError(422, "VALIDATION_ERROR", "Invalid query")

    const role = await getFormRole(id, user.id)
    if (!role) return sendError(404, "NOT_FOUND", "Form not found")

    const data = await listResponses(id, result.data)

    return NextResponse.json(data)
  } catch (error) {
    console.error(error)
    return sendError(500, "INTERNAL", "Something went wrong")
  }
}

export async function DELETE(request: Request, { params }: Context) {
  try {
    const user = await getUser()
    if (!user) return sendError(401, "UNAUTHENTICATED", "Sign in to continue")

    const { id } = await params
    const body = await request.json().catch(() => null)
    const result = deleteAllResponsesSchema.safeParse(body)
    if (!result.success) {
      return sendError(
        422,
        "VALIDATION_ERROR",
        'Send { "confirm": true } to delete all responses'
      )
    }

    const role = await getFormRole(id, user.id)
    if (!role) return sendError(404, "NOT_FOUND", "Form not found")
    if (role !== "owner")
      return sendError(403, "FORBIDDEN", "Only the owner can delete responses")

    const deleted = await deleteAllResponses(id)

    return NextResponse.json({ deleted })
  } catch (error) {
    console.error(error)
    return sendError(500, "INTERNAL", "Something went wrong")
  }
}
