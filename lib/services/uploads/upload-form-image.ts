import { put } from "@vercel/blob"

const MAX_BYTES = 5 * 1024 * 1024
const IMAGE_TYPES = ["image/png", "image/jpeg", "image/gif", "image/webp"]

type ImageUploadResult =
  | { status: "ok"; url: string }
  | { status: "invalid"; message: string }

// An image the form's owner or editor adds: the header image or an image block.
// Stored in Vercel Blob next to the form's other files; the caller saves the URL.
export async function uploadFormImage(formId: string, file: File): Promise<ImageUploadResult> {
  if (file.size === 0) return { status: "invalid", message: "The image is empty" }
  if (file.size > MAX_BYTES) return { status: "invalid", message: "Images can be up to 5 MB" }
  if (!IMAGE_TYPES.includes(file.type))
    return { status: "invalid", message: "Use a PNG, JPG, GIF or WebP image" }

  const safeName = file.name.replace(/[^\w.\-]+/g, "_").slice(-100) || "image"
  const blob = await put(`forms/${formId}/images/${safeName}`, file, {
    access: "private", // the store is private; files are served by app/api/files
    addRandomSuffix: true,
    contentType: file.type,
  })
  // Served through the app (app/api/files), which lets anyone see form images
  return { status: "ok", url: `/api/files/${blob.pathname}` }
}
