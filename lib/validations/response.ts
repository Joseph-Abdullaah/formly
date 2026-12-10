import { z } from "zod"

export const submitResponseSchema = z.object({
  email: z.string().trim().email().optional(),
  answers: z
    .array(
      z.object({
        questionId: z.string().min(1),
        value: z.unknown(), // checked per question type later
      })
    )
    .max(500)
    .refine(
      (answers) =>
        new Set(answers.map((a) => a.questionId)).size === answers.length,
      "Each question can be answered only once"
    ),
})

export type SubmitResponseInput = z.infer<typeof submitResponseSchema>

export const listResponsesSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(50),
})

export type ListResponsesInput = z.infer<typeof listResponsesSchema>

export const deleteAllResponsesSchema = z.object({
  confirm: z.literal(true), // must be exactly true
})

export const gradeResponseSchema = z
  .object({
    scores: z.record(z.string().min(1), z.number().min(0)).default({}), // { questionId: points }
    release: z.boolean().optional(), // true = show the grade to the respondent
  })
  .refine(
    (data) => Object.keys(data.scores).length > 0 || data.release !== undefined,
    "Send scores or release"
  )
export type GradeResponseInput = z.infer<typeof gradeResponseSchema>
