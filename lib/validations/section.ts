import { z } from "zod"

// POST /api/forms/:id/sections
export const createSectionSchema = z.object({
  afterSectionId: z.string().min(1).optional(), // put the new section after this one (default: at the end)
  splitAtQuestionId: z.string().min(1).optional(), // move this question and the ones below it into the new section
  title: z.string().max(500).optional(),
  description: z.string().max(5000).optional(),
})
export type CreateSectionInput = z.infer<typeof createSectionSchema>

// PATCH /api/forms/:id/sections/:sectionId
export const updateSectionSchema = z
  .object({
    title: z.string().max(500).nullable(),
    description: z.string().max(5000).nullable(),
    afterAction: z.enum(["NEXT", "GO_TO_SECTION", "SUBMIT"]),
    targetSectionId: z.string().min(1).nullable(),
  })
  .partial()
  .strict()
  .refine(
    (data) => Object.keys(data).length > 0,
    "Send at least one field to update"
  )
export type UpdateSectionInput = z.infer<typeof updateSectionSchema>

// DELETE /api/forms/:id/sections/:sectionId
export const deleteSectionSchema = z.object({
  mode: z.enum(["merge", "delete"]), // merge = keep its questions, delete = remove them
})
export type DeleteSectionInput = z.infer<typeof deleteSectionSchema>

// PUT /api/forms/:id/sections/order
export const reorderSectionsSchema = z.object({
  orderedIds: z
    .array(z.string().min(1))
    .min(1)
    .max(200)
    .refine(
      (ids) => new Set(ids).size === ids.length,
      "Each section can appear only once"
    ),
})
export type ReorderSectionsInput = z.infer<typeof reorderSectionsSchema>
