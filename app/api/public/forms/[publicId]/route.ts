import { NextResponse } from "next/server"
import { getUser, sendError } from "@/lib/api"
import { getPublicForm } from "@/lib/services/public"

type Context = { params: Promise<{ publicId: string }> }

export async function GET(request: Request, { params }: Context) {
  try {
    const user = await getUser()

    const { publicId } = await params

    const form = await getPublicForm(publicId, user?.id ?? null)
    if (!form) return sendError(404, "NOT_FOUND", "This form doesn't exist")

    return NextResponse.json(form)
  } catch (error) {
    console.error(error)
    return sendError(500, "INTERNAL", "Something went wrong")
  }
}
