import { NextResponse } from "next/server"
import { getUser, sendError } from "@/lib/api"
import { getFormRole } from "@/lib/permissions"
import { importQuestionsSchema } from "@/lib/validations/questions"
import { importQuestions } from "@/lib/services/questions"

type Context = { params: Promise<{ id: string }> }

export async function POST(request: Request, { params }: Context) {
  try {
    const user = await getUser()
    if (!user) return sendError(401, "UNAUTHENTICATED", "Sign in to continue")

    const { id } = await params
    const body = await request.json().catch(() => null)
    if (body === null)
      return sendError(400, "BAD_REQUEST", "Body must be valid JSON")

    const result = importQuestionsSchema.safeParse(body)
    if (!result.success)
      return sendError(422, "VALIDATION_ERROR", "Invalid data")

    const targetRole = await getFormRole(id, user.id)
    if (!targetRole) return sendError(404, "NOT_FOUND", "Form not found")

    const sourceRole = await getFormRole(result.data.sourceFormId, user.id)
    if (!sourceRole) return sendError(404, "NOT_FOUND", "Source form not found")

    const questions = await importQuestions(id, result.data)
    if (!questions)
      return sendError(
        404,
        "NOT_FOUND",
        "Some questions or the section weren't found"
      )

    return NextResponse.json({ items: questions }, { status: 201 })
  } catch (error) {
    console.error(error)
    return sendError(500, "INTERNAL", "Something went wrong")
  }
}
