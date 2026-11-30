import { NextResponse } from "next/server"
import { getUser, sendError } from "@/lib/api"
import { getFormRole } from "@/lib/permissions"
import { deleteResponse, getResponse } from "@/lib/services/responses"

type Context = { params: Promise<{ id: string; rid: string }> }

export async function GET(request: Request, { params }: Context) {
  try {
    const user = await getUser()
    if (!user) return sendError(401, "UNAUTHENTICATED", "Sign in to continue")

    const { id, rid } = await params

    const role = await getFormRole(id, user.id)
    if (!role) return sendError(404, "NOT_FOUND", "Form not found")

    const response = await getResponse(id, rid)
    if (!response) return sendError(404, "NOT_FOUND", "Response not found")

    return NextResponse.json(response)
  } catch (error) {
    console.error(error)
    return sendError(500, "INTERNAL", "Something went wrong")
  }
}

export async function DELETE(request: Request, { params }: Context) {
  try {
    const user = await getUser()
    if (!user) return sendError(401, "UNAUTHENTICATED", "Sign in to continue")

    const { id, rid } = await params

    const role = await getFormRole(id, user.id)
    if (!role) return sendError(404, "NOT_FOUND", "Form not found")
    if (role !== "owner")
      return sendError(403, "FORBIDDEN", "Only the owner can delete responses")

    const deleted = await deleteResponse(id, rid)
    if (!deleted) return sendError(404, "NOT_FOUND", "Response not found")

    return new NextResponse(null, { status: 204 })
  } catch (error) {
    console.error(error)
    return sendError(500, "INTERNAL", "Something went wrong")
  }
}
