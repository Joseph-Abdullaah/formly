import { put } from "@vercel/blob"
import { prisma } from "@/lib/prisma"

type UploadResult =
  | {
      status: "ok"
      file: {
        fileId: string
        url: string
        name: string
        size: number
        mimeType: string
      }
    }
  | { status: "not_found" | "closed" }
  | { status: "invalid"; message: string }

// Does the file type match the question's allowed list?
// Entries can be exact ("application/pdf") or a family ("image/*"). An empty list allows anything.
function isAllowedType(mimeType: string, allowedTypes: string[]) {
  if (allowedTypes.length === 0) return true
  return allowedTypes.some((allowed) =>
    allowed.endsWith("/*")
      ? mimeType.startsWith(allowed.slice(0, -1))
      : mimeType === allowed
  )
}

export async function uploadFile(
  publicId: string,
  questionId: string,
  file: File
): Promise<UploadResult> {
  // 1. CHECK the form is open and the question is a file-upload question in it
  const question = await prisma.question.findFirst({
    where: {
      id: questionId,
      type: "FILE_UPLOAD",
      deletedAt: null,
      form: { publicId },
    },
    select: {
      formId: true,
      config: true,
      form: { select: { acceptingResponses: true } },
    },
  })
  if (!question) return { status: "not_found" }
  if (!question.form.acceptingResponses) return { status: "closed" }

  // 2. CHECK the file against the question's settings
  const config = (question.config ?? {}) as {
    allowedTypes?: string[]
    maxSizeMb?: number
  }
  const maxBytes = (config.maxSizeMb ?? 10) * 1024 * 1024

  if (file.size === 0)
    return { status: "invalid", message: "The file is empty" }
  if (file.size > maxBytes)
    return {
      status: "invalid",
      message: `Files can be up to ${config.maxSizeMb ?? 10} MB`,
    }
  if (!isAllowedType(file.type, config.allowedTypes ?? [])) {
    return {
      status: "invalid",
      message: "This type of file isn't allowed for this question",
    }
  }

  // 3. UPLOAD to Vercel Blob (a random suffix makes the URL impossible to guess)
  const safeName = file.name.replace(/[^\w.\-]+/g, "_").slice(-100) || "file"
  const blob = await put(
    `forms/${question.formId}/${questionId}/${safeName}`,
    file,
    {
      access: "private", // respondents' files: only the form's owner and editors can read them (app/api/files)
      addRandomSuffix: true,
      contentType: file.type || undefined,
    }
  )

  // 4. SAVE a FileAsset row, not attached to a response yet (that happens on submit)
  const asset = await prisma.fileAsset.create({
    data: {
      questionId,
      url: blob.url,
      name: file.name.slice(0, 255),
      size: file.size,
      mimeType: file.type || "application/octet-stream",
    },
  })

  return {
    status: "ok",
    file: {
      fileId: asset.id,
      url: asset.url,
      name: asset.name,
      size: asset.size,
      mimeType: asset.mimeType,
    },
  }
}
