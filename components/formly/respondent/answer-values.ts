import type { Question } from "@/components/formly/form-data"
import type { AnswerValue } from "@/components/formly/respondent-question"

// Converting answers between the respondent form and the API.
// A plain module (no "use client") so server pages can use it too.

/** "Other" answers are stored with this prefix so the free text travels with the choice. */
export const OTHER_PREFIX = "__other__:"
/** File answers are stored as "fileId::name" so the chip can show the name. */
export const FILE_SEP = "::"

/** Turn the form's answer values into the API's answer shapes (lib/question-types.ts). */
export function toApiValue(q: Question, value: AnswerValue): unknown {
  switch (q.type) {
    case "MULTIPLE_CHOICE": {
      const v = value as string
      return v.startsWith(OTHER_PREFIX) ? { other: v.slice(OTHER_PREFIX.length) } : { optionId: v }
    }
    case "DROPDOWN":
      return { optionId: value as string }
    case "CHECKBOXES": {
      const list = value as string[]
      const other = list.find((x) => x.startsWith(OTHER_PREFIX))
      const otherText = other?.slice(OTHER_PREFIX.length).trim()
      return {
        optionIds: list.filter((x) => !x.startsWith(OTHER_PREFIX)),
        ...(otherText && { other: otherText }),
      }
    }
    case "LINEAR_SCALE":
      return Number(value)
    case "FILE_UPLOAD":
      return { fileIds: (value as string[]).map((x) => x.split(FILE_SEP)[0]) }
    default:
      // text, date, time, and grids ({ rowId: col } / { rowId: [cols] }) are already in shape
      return value
  }
}

/** The reverse, for editing a saved response. */
export function fromApiValue(q: Question, value: unknown): AnswerValue {
  const v = (value ?? {}) as { optionId?: string; optionIds?: string[]; other?: string; fileIds?: string[] }
  switch (q.type) {
    case "MULTIPLE_CHOICE":
      return v.optionId ?? (v.other !== undefined ? OTHER_PREFIX + v.other : undefined)
    case "DROPDOWN":
      return v.optionId
    case "CHECKBOXES":
      return [...(v.optionIds ?? []), ...(v.other ? [OTHER_PREFIX + v.other] : [])]
    case "LINEAR_SCALE":
      return value == null ? undefined : String(value)
    case "FILE_UPLOAD":
      return (v.fileIds ?? []).map((id, i) => `${id}${FILE_SEP}Uploaded file ${i + 1}`)
    case "MC_GRID":
    case "CHECKBOX_GRID":
      return (value as Record<string, string | string[]>) ?? undefined
    default:
      return typeof value === "string" ? value : undefined
  }
}

export function isBlank(value: AnswerValue) {
  if (value === undefined || value === null || value === "" || value === OTHER_PREFIX) return true
  if (Array.isArray(value)) return value.filter((x) => x !== OTHER_PREFIX).length === 0
  if (typeof value === "object") return Object.keys(value).length === 0
  return false
}

