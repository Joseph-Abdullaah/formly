import { NextResponse } from "next/server"
import { getUser, sendError } from "@/lib/api"
import { getFormRole } from "@/lib/permissions"
import { uploadFormImage } from "@/lib/services/uploads"

type Context = { params: Promise<{ id: string }> }

// POST /api/forms/:id/images → multipart/form-data with: file
// For the form's owner and editors: header images and image blocks.
export async function POST(request: Request, { params }: Context) {
  try {
    // 1. WHO?
    const user = await getUser()
    if (!user) return sendError(401, "UNAUTHENTICATED", "Sign in to continue")

    const { id } = await params

    // 2. WHAT did they send?
    const formData = await request.formData().catch(() => null)
    const file = formData?.get("file")
    if (!(file instanceof File))
      return sendError(422, "VALIDATION_ERROR", "Send the image as multipart/form-data with a file field")

    // 3. ALLOWED?
    const role = await getFormRole(id, user.id)
    if (!role) return sendError(404, "NOT_FOUND", "Form not found")

    // 4. DO the work
    const outcome = await uploadFormImage(id, file)
    if (outcome.status === "invalid") return sendError(422, "VALIDATION_ERROR", outcome.message)

    // 5. REPLY
    return NextResponse.json({ url: outcome.url }, { status: 201 })
  } catch (error) {
    console.error(error)
    return sendError(500, "INTERNAL", "Something went wrong")
  }
}
