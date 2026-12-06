import { NextResponse } from "next/server"
import { getUser, sendError } from "@/lib/api"
import { isRateLimited } from "@/lib/rate-limit"
import { submitResponseSchema } from "@/lib/validations/response"
import { submitResponse } from "@/lib/services/public"

type Context = { params: Promise<{ publicId: string }> }

export async function POST(request: Request, { params }: Context) {
  try {
    const { publicId } = await params

    // RATE LIMIT first: it's the cheapest check and protects everything after it
    const ip =
      request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown"
    if (isRateLimited(`${ip}:${publicId}`)) {
      return sendError(
        429,
        "RATE_LIMITED",
        "Too many submissions. Wait a minute and try again."
      )
    }

    // 1. WHO? Optional, like the public GET
    const user = await getUser()

    // 2. WHAT did they send?
    const body = await request.json().catch(() => null)
    if (body === null)
      return sendError(400, "BAD_REQUEST", "Body must be valid JSON")

    const result = submitResponseSchema.safeParse(body)
    if (!result.success)
      return sendError(422, "VALIDATION_ERROR", "Invalid data")

    // 3 and 4. AVAILABLE? and DO the work (all checks live in the service)
    const outcome = await submitResponse(
      publicId,
      user?.id ?? null,
      result.data
    )

    // 5. REPLY: one answer per outcome
    switch (outcome.status) {
      case "not_found":
        return sendError(404, "NOT_FOUND", "This form doesn't exist")
      case "closed":
        return sendError(
          403,
          "FORM_CLOSED",
          "This form is no longer accepting responses"
        )
      case "sign_in_required":
        return sendError(
          401,
          "UNAUTHENTICATED",
          "Sign in to respond to this form"
        )
      case "already_responded":
        return sendError(
          403,
          "ALREADY_RESPONDED",
          "You've already responded to this form"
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
        return NextResponse.json(reply, { status: 201 })
      }
    }
  } catch (error) {
    console.error(error)
    return sendError(500, "INTERNAL", "Something went wrong")
  }
}
