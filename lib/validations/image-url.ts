import { z } from "zod"

// An image the app can show: a file served by app/api/files (uploads go to the
// private Blob store), or an http(s) URL. Anything else (javascript:, data:) is refused.
export const imageUrlSchema = z
  .string()
  .max(2000)
  .refine(
    (v) => /^\/api\/files\/forms\/[\w-]+\/images\/[\w.\-/]+$/.test(v) || /^https?:\/\/\S+$/.test(v),
    "Use an uploaded image or an http(s) link"
  )
