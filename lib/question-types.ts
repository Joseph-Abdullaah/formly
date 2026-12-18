import { z } from "zod"
import type { QuestionType, OptionKind } from "@/generated/prisma/client"

// No type annotation: TypeScript remembers each schema's exact shape
export const answerSchemas = {
  SHORT_ANSWER: z.string().max(10_000),
  PARAGRAPH: z.string().max(50_000),
  MULTIPLE_CHOICE: z.union([
    z.object({ optionId: z.string() }),
    z.object({ other: z.string().max(500) }),
  ]),
  CHECKBOXES: z.object({
    optionIds: z.array(z.string()),
    other: z.string().max(500).optional(),
  }),
  DROPDOWN: z.object({ optionId: z.string() }),
  LINEAR_SCALE: z.number().int().min(0).max(10),
  DATE: z.string().regex(/^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2})?$/),
  TIME: z.string().regex(/^\d{2}:\d{2}$/),
  MC_GRID: z.record(z.string(), z.string()),
  CHECKBOX_GRID: z.record(z.string(), z.array(z.string())),
  FILE_UPLOAD: z.object({ fileIds: z.array(z.string()).max(10) }),
}

type CheckableQuestion = {
  type: QuestionType
  config: unknown
  options: { id: string; kind: OptionKind; isOther: boolean }[]
}

export function isEmptyAnswer(value: unknown): boolean {
  if (value === undefined || value === null || value === "") return true
  if (Array.isArray(value)) return value.length === 0
  if (typeof value === "object") {
    const v = value as Record<string, unknown>
    if (Array.isArray(v.optionIds)) return v.optionIds.length === 0 && !v.other
    if (Array.isArray(v.fileIds)) return v.fileIds.length === 0
    return Object.keys(v).length === 0 // e.g. a grid with no rows answered
  }
  return false
}

const INVALID = "This answer isn't valid"

// "Response validation" on short answer and paragraph questions:
// config.validation = { kind: "length", value: maxChars } | { kind: "email" } | { kind: "number" }
// Returns an error message, or null if the text passes (or there is no rule).
export function checkTextRule(rule: unknown, text: string): string | null {
  const r = (rule ?? null) as { kind?: string; value?: number } | null
  if (!r?.kind) return null
  if (r.kind === "length" && typeof r.value === "number" && text.length > r.value)
    return `Use at most ${r.value} characters`
  if (r.kind === "email" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(text.trim()))
    return "Enter an email address like name@example.com"
  if (r.kind === "number" && (text.trim() === "" || Number.isNaN(Number(text.trim()))))
    return "Enter a number"
  return null
}

// Returns an error message, or null if the answer is fine
export function checkAnswer(
  question: CheckableQuestion,
  value: unknown
): string | null {
  const idsOf = (kind: OptionKind) =>
    new Set(question.options.filter((o) => o.kind === kind).map((o) => o.id))
  const choices = idsOf("CHOICE")
  const hasOther = question.options.some((o) => o.isOther)
  const config = (question.config ?? {}) as Record<string, unknown>

  switch (question.type) {
    case "MULTIPLE_CHOICE": {
      const parsed = answerSchemas.MULTIPLE_CHOICE.safeParse(value)
      if (!parsed.success) return INVALID
      const answer = parsed.data // { optionId } or { other }

      if ("optionId" in answer) {
        if (!choices.has(answer.optionId)) return "Pick one of the options"
      } else if (!hasOther) {
        return "Pick one of the options"
      }
      return null
    }

    case "DROPDOWN": {
      const parsed = answerSchemas.DROPDOWN.safeParse(value)
      if (!parsed.success) return INVALID
      if (!choices.has(parsed.data.optionId)) return "Pick one of the options"
      return null
    }

    case "CHECKBOXES": {
      const parsed = answerSchemas.CHECKBOXES.safeParse(value)
      if (!parsed.success) return INVALID
      const answer = parsed.data // { optionIds, other? }

      if (answer.optionIds.some((id) => !choices.has(id)))
        return "Pick from the options"
      if (answer.other && !hasOther) return "Pick from the options"
      return null
    }

    case "LINEAR_SCALE": {
      const parsed = answerSchemas.LINEAR_SCALE.safeParse(value)
      if (!parsed.success) return INVALID

      const min = typeof config.min === "number" ? config.min : 1
      const max = typeof config.max === "number" ? config.max : 5
      if (parsed.data < min || parsed.data > max)
        return `Pick a number from ${min} to ${max}`
      return null
    }

    case "MC_GRID":
    case "CHECKBOX_GRID": {
      const parsed = answerSchemas[question.type].safeParse(value)
      if (!parsed.success) return INVALID

      const rows = idsOf("ROW")
      const columns = idsOf("COLUMN")
      for (const [rowId, picked] of Object.entries(parsed.data)) {
        if (!rows.has(rowId)) return INVALID
        const pickedColumns = Array.isArray(picked) ? picked : [picked]
        if (pickedColumns.some((c) => !columns.has(c))) return INVALID
      }
      return null
    }

    case "SHORT_ANSWER":
    case "PARAGRAPH": {
      const parsed = answerSchemas[question.type].safeParse(value)
      if (!parsed.success) return INVALID
      return checkTextRule(config.validation, parsed.data)
    }

    case "DATE":
    case "TIME":
    case "FILE_UPLOAD":
      // The shape check is enough for now (validation rules and files come later)
      return answerSchemas[question.type].safeParse(value).success
        ? null
        : INVALID

    default:
      // TITLE_BLOCK, IMAGE_BLOCK: not questions
      return "This item can't be answered"
  }
}

type FormattableQuestion = {
  type: QuestionType
  options: { id: string; kind: OptionKind; label: string }[]
}

// Turns a stored answer into text a person can read
export function formatAnswer(
  question: FormattableQuestion,
  value: unknown
): string {
  const labelOf = (id: string) =>
    question.options.find((o) => o.id === id)?.label ?? "(deleted option)"

  switch (question.type) {
    case "MULTIPLE_CHOICE": {
      const parsed = answerSchemas.MULTIPLE_CHOICE.safeParse(value)
      if (!parsed.success) return ""
      return "optionId" in parsed.data
        ? labelOf(parsed.data.optionId)
        : `Other: ${parsed.data.other}`
    }

    case "DROPDOWN": {
      const parsed = answerSchemas.DROPDOWN.safeParse(value)
      return parsed.success ? labelOf(parsed.data.optionId) : ""
    }

    case "CHECKBOXES": {
      const parsed = answerSchemas.CHECKBOXES.safeParse(value)
      if (!parsed.success) return ""
      const parts = parsed.data.optionIds.map(labelOf)
      if (parsed.data.other) parts.push(`Other: ${parsed.data.other}`)
      return parts.join(", ")
    }

    case "MC_GRID": {
      const parsed = answerSchemas.MC_GRID.safeParse(value)
      if (!parsed.success) return ""
      return Object.entries(parsed.data)
        .map(([row, column]) => `${labelOf(row)}: ${labelOf(column)}`)
        .join("; ")
    }

    case "CHECKBOX_GRID": {
      const parsed = answerSchemas.CHECKBOX_GRID.safeParse(value)
      if (!parsed.success) return ""
      return Object.entries(parsed.data)
        .map(
          ([row, columns]) =>
            `${labelOf(row)}: ${columns.map(labelOf).join(", ")}`
        )
        .join("; ")
    }

    case "FILE_UPLOAD": {
      const parsed = answerSchemas.FILE_UPLOAD.safeParse(value)
      if (!parsed.success) return ""
      const count = parsed.data.fileIds.length
      return `${count} file${count === 1 ? "" : "s"}`
    }

    default:
      // SHORT_ANSWER, PARAGRAPH, DATE, TIME, LINEAR_SCALE: already readable
      return typeof value === "string" || typeof value === "number"
        ? String(value)
        : ""
  }
}
