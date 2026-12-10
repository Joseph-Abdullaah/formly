import { NextResponse } from "next/server"
import { getUser, sendError } from "@/lib/api"
import { getFormRole } from "@/lib/permissions"
import {
  deleteSectionSchema,
  updateSectionSchema,
} from "@/lib/validations/section"
import { deleteSection, updateSection } from "@/lib/services/sections"

type Context = { params: Promise<{ id: string; sid: string }> }

export async function PATCH(request: Request, { params }: Context) {
  try {
    const user = await getUser()
    if (!user) return sendError(401, "UNAUTHENTICATED", "Sign in to continue")

    const { id, sid: sectionId } = await params
    const body = await request.json().catch(() => null)
    if (body === null)
      return sendError(400, "BAD_REQUEST", "Body must be valid JSON")

    const result = updateSectionSchema.safeParse(body)
    if (!result.success)
      return sendError(422, "VALIDATION_ERROR", "Invalid data")

    const role = await getFormRole(id, user.id)
    if (!role) return sendError(404, "NOT_FOUND", "Form not found")

    const outcome = await updateSection(id, sectionId, result.data)
    if (outcome.status === "not_found")
      return sendError(404, "NOT_FOUND", outcome.message)
    if (outcome.status === "invalid")
      return sendError(422, "VALIDATION_ERROR", outcome.message)

    return NextResponse.json(outcome.section)
  } catch (error) {
    console.error(error)
    return sendError(500, "INTERNAL", "Something went wrong")
  }
}

export async function DELETE(request: Request, { params }: Context) {
  try {
    const user = await getUser()
    if (!user) return sendError(401, "UNAUTHENTICATED", "Sign in to continue")

    const { id, sid: sectionId } = await params
    const body = await request.json().catch(() => null)
    const result = deleteSectionSchema.safeParse(body)
    if (!result.success) {
      return sendError(
        422,
        "VALIDATION_ERROR",
        'Send { "mode": "merge" } or { "mode": "delete" }'
      )
    }

    const role = await getFormRole(id, user.id)
    if (!role) return sendError(404, "NOT_FOUND", "Form not found")

    const outcome = await deleteSection(id, sectionId, result.data)
    if (outcome === "not_found")
      return sendError(404, "NOT_FOUND", "Section not found")
    if (outcome === "last_section") {
      return sendError(
        422,
        "VALIDATION_ERROR",
        "A form needs at least one section"
      )
    }

    return new NextResponse(null, { status: 204 })
  } catch (error) {
    console.error(error)
    return sendError(500, "INTERNAL", "Something went wrong")
  }
}
