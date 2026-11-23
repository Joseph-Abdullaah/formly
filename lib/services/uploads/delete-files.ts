import { del } from "@vercel/blob"
import { Prisma } from "@/generated/prisma/client"
import { prisma } from "@/lib/prisma"

// Step 1: before deleting rows, remember the file URLs
export async function findFileUrls(where: Prisma.FileAssetWhereInput) {
  const files = await prisma.fileAsset.findMany({
    where,
    select: { url: true },
  })
  return files.map((f) => f.url)
}

// Step 2: after the rows are gone, delete the files from Vercel Blob.
// A failure here only leaves an unused file behind, so it's logged, not thrown.
export async function deleteBlobs(urls: string[]) {
  if (urls.length === 0) return
  try {
    await del(urls)
  } catch (error) {
    console.error("Could not delete files from Vercel Blob", error)
  }
}
