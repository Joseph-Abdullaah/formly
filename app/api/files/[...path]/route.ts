import { get } from "@vercel/blob"
import { getUser, sendError } from "@/lib/api"
import { getFormRole } from "@/lib/permissions"

type Context = { params: Promise<{ path: string[] }> }

// GET /api/files/forms/:formId/... → a file from the private Vercel Blob store.
// The store is private, so files are served through the app with these rules:
//   forms/:formId/images/...   header images and image blocks: anyone (respondents see them)
//   forms/:formId/:questionId/ files respondents uploaded: only the form's owner and editors
export async function GET(request: Request, { params }: Context) {
  try {
    const { path } = await params
    const pathname = path.map(decodeURIComponent).join("/")
    const [root, formId, kind] = path
    if (root !== "forms" || !formId || !kind || pathname.includes(".."))
      return sendError(404, "NOT_FOUND", "File not found")

    const isFormImage = kind === "images"
    if (!isFormImage) {
      const user = await getUser()
      if (!user) return sendError(401, "UNAUTHENTICATED", "Sign in to continue")
      const role = await getFormRole(formId, user.id)
      if (!role) return sendError(404, "NOT_FOUND", "File not found")
    }

    const file = await get(pathname, { access: "private" })
    if (!file) return sendError(404, "NOT_FOUND", "File not found")

    return new Response(file.stream, {
      headers: {
        "Content-Type": file.blob.contentType ?? "application/octet-stream",
        // Images get a random suffix on upload, so their URL never changes content.
        "Cache-Control": isFormImage ? "public, max-age=86400, immutable" : "private, no-store",
        "X-Content-Type-Options": "nosniff",
        ...(!isFormImage && { "Content-Disposition": "attachment" }),
      },
    })
  } catch (error) {
    console.error(error)
    return sendError(500, "INTERNAL", "Something went wrong")
  }
}
