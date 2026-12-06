import { NextResponse } from "next/server"
import { sendError } from "@/lib/api"
import { isRateLimited } from "@/lib/rate-limit"
import { submitResponseSchema } from "@/lib/validations/response"
import { getResponseForEdit, updateResponse } from "@/lib/services/public"

type Context = { params: Promise<{ editToken: string }> }

// No sign-in: the long secret token in the link IS the permission

// GET /api/public/responses/:editToken → the form + your saved answers
export async function GET(request: Request, { params }: Context) {
  try {
    const { editToken } = await params
    const outcome = await getResponseForEdit(editToken)

    switch (outcome.status) {
      case "not_found":
        return sendError(404, "NOT_FOUND", "This link doesn't work")
      case "editing_off":
        return sendError(
          403,
          "FORBIDDEN",
          "The owner turned off editing for this form"
        )
      case "closed":
        return sendError(
          403,
          "FORM_CLOSED",
          "This form is no longer accepting responses"
        )
      case "ok": {
        const { status, ...data } = outcome
        return NextResponse.json(data)
      }
    }
  } catch (error) {
    console.error(error)
    return sendError(500, "INTERNAL", "Something went wrong")
  }
}

// PUT /api/public/responses/:editToken → replace your answers (same body as submit)
export async function PUT(request: Request, { params }: Context) {
  try {
    const { editToken } = await params

    const ip =
      request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown"
    if (isRateLimited(`${ip}:edit:${editToken}`)) {
      return sendError(
        429,
        "RATE_LIMITED",
        "Too many saves. Wait a minute and try again."
      )
    }

    const body = await request.json().catch(() => null)
    if (body === null)
      return sendError(400, "BAD_REQUEST", "Body must be valid JSON")

    const result = submitResponseSchema.safeParse(body)
    if (!result.success)
      return sendError(422, "VALIDATION_ERROR", "Invalid data")

    const outcome = await updateResponse(editToken, result.data)

    switch (outcome.status) {
      case "not_found":
        return sendError(404, "NOT_FOUND", "This link doesn't work")
      case "editing_off":
        return sendError(
          403,
          "FORBIDDEN",
          "The owner turned off editing for this form"
        )
      case "closed":
        return sendError(
          403,
          "FORM_CLOSED",
          "This form is no longer accepting responses"
        )
      case "invalid":
        return sendError(
          422,
          "VALIDATION_ERROR",
          "Some answers are invalid",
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
