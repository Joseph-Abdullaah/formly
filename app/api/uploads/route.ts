import { NextResponse } from "next/server"
import { sendError } from "@/lib/api"
import { isRateLimited } from "@/lib/rate-limit"
import { uploadFile } from "@/lib/services/uploads"

// POST /api/uploads → multipart/form-data with: file, publicId, questionId
// No sign-in needed: respondents upload while filling in the form.
export async function POST(request: Request) {
  try {
    // RATE LIMIT: 20 uploads per minute per person
    const ip =
      request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown"
    if (isRateLimited(`${ip}:upload`, 20)) {
      return sendError(
        429,
        "RATE_LIMITED",
        "Too many uploads. Wait a minute and try again."
      )
    }

    // 2. WHAT did they send? (a form, not JSON)
    const formData = await request.formData().catch(() => null)
    if (!formData)
      return sendError(
        400,
        "BAD_REQUEST",
        "Send the file as multipart/form-data"
      )

    const file = formData.get("file")
    const publicId = formData.get("publicId")
    const questionId = formData.get("questionId")

    if (
      !(file instanceof File) ||
      typeof publicId !== "string" ||
      typeof questionId !== "string"
    ) {
      return sendError(
        422,
        "VALIDATION_ERROR",
        "Send file, publicId and questionId"
      )
    }

    // 3 + 4. AVAILABLE? and DO the work
    const outcome = await uploadFile(publicId, questionId, file)

    // 5. REPLY
    switch (outcome.status) {
      case "not_found":
        return sendError(404, "NOT_FOUND", "Question not found")
      case "closed":
        return sendError(
          403,
          "FORM_CLOSED",
          "This form is no longer accepting responses"
        )
      case "invalid":
        return sendError(422, "VALIDATION_ERROR", outcome.message)
      case "ok":
        return NextResponse.json(outcome.file, { status: 201 })
    }
  } catch (error) {
    console.error(error)
    return sendError(500, "INTERNAL", "Something went wrong")
  }
}
