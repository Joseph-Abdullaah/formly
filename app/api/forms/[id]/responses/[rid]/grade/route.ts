import { NextResponse } from "next/server"
import { getUser, sendError } from "@/lib/api"
import { getFormRole } from "@/lib/permissions"
import { gradeResponseSchema } from "@/lib/validations/response"
import { gradeResponse } from "@/lib/services/responses"

type Context = { params: Promise<{ id: string; rid: string }> }

export async function PATCH(request: Request, { params }: Context) {
  try {
    const user = await getUser()
    if (!user) return sendError(401, "UNAUTHENTICATED", "Sign in to continue")

    const { id, rid } = await params
    const body = await request.json().catch(() => null)
    if (body === null)
      return sendError(400, "BAD_REQUEST", "Body must be valid JSON")

    const result = gradeResponseSchema.safeParse(body)
    if (!result.success)
      return sendError(422, "VALIDATION_ERROR", "Invalid data")

    const role = await getFormRole(id, user.id)
    if (!role) return sendError(404, "NOT_FOUND", "Form not found")

    const outcome = await gradeResponse(id, rid, result.data)

    switch (outcome.status) {
      case "not_found":
        return sendError(404, "NOT_FOUND", "Response not found")
      case "not_quiz":
        return sendError(422, "VALIDATION_ERROR", "This form isn't a quiz")
      case "invalid":
        return sendError(
          422,
          "VALIDATION_ERROR",
          "Some scores are invalid",
          outcome.details
        )
      case "ok": {
        const { status, ...reply } = outcome
        return NextResponse.json(reply)
      }
    }
  } catch (error) {
    console.error(error)
    return sendError(500, "INTERNAL", "Something went wrong")
  }
}
