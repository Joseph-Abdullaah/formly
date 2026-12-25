import type { OptionNav, Question, QuestionOption, QuestionType } from "@/components/formly/form-data"

/**
 * Converts between the API's question shape (what getFormById, getPublicForm
 * and the question routes return) and the editor's `Question`.
 */

export interface ApiOption {
  id: string
  kind: "CHOICE" | "ROW" | "COLUMN"
  label: string
  position: number
  isOther: boolean
  isCorrect?: boolean
  navAction?: "NEXT" | "GO_TO_SECTION" | "SUBMIT"
  targetSectionId?: string | null
}

export interface ApiQuestion {
  id: string
  sectionId: string
  type: string
  title: string
  description: string | null
  required: boolean
  config: unknown
  points?: number
  imageUrl?: string | null
  options: ApiOption[]
}

/** Every type the editor can show and edit. */
export const EDITOR_TYPES: QuestionType[] = [
  "SHORT_ANSWER",
  "PARAGRAPH",
  "MULTIPLE_CHOICE",
  "CHECKBOXES",
  "DROPDOWN",
  "LINEAR_SCALE",
  "DATE",
  "TIME",
  "FILE_UPLOAD",
  "MC_GRID",
  "CHECKBOX_GRID",
  "TITLE_BLOCK",
  "IMAGE_BLOCK",
]

export const isEditorType = (t: string): t is QuestionType => EDITOR_TYPES.includes(t as QuestionType)

type Config = Record<string, unknown>
const asConfig = (c: unknown): Config => (c && typeof c === "object" ? (c as Config) : {})
const byPosition = (a: ApiOption, b: ApiOption) => a.position - b.position
const toOption = (o: ApiOption): QuestionOption => ({ id: o.id, label: o.label })

export function fromApi(q: ApiQuestion): Question {
  const config = asConfig(q.config)
  const choices = q.options.filter((o) => o.kind === "CHOICE").sort(byPosition)
  const plain = choices.filter((o) => !o.isOther)
  const validation = config.validation as Question["validation"] | undefined
  const optionNav: Record<string, OptionNav> = {}
  for (const o of plain) {
    if (o.navAction && o.navAction !== "NEXT") {
      optionNav[o.id] = { action: o.navAction, targetSectionId: o.targetSectionId ?? null }
    }
  }
  return {
    id: q.id,
    sectionId: q.sectionId,
    type: q.type as QuestionType,
    title: q.title === "Untitled question" || q.title === "Untitled title" ? "" : q.title,
    description: q.description ?? "",
    showDescription: q.description !== null,
    required: q.required,
    options: plain.map(toOption),
    hasOther: choices.some((o) => o.isOther),
    shuffle: config.shuffle === true,
    config: {
      min: config.min === 0 ? 0 : 1,
      max: typeof config.max === "number" ? config.max : 5,
      minLabel: typeof config.minLabel === "string" ? config.minLabel : "",
      maxLabel: typeof config.maxLabel === "string" ? config.maxLabel : "",
    },
    validation: validation ?? null,
    rows: q.options.filter((o) => o.kind === "ROW").sort(byPosition).map(toOption),
    columns: q.options.filter((o) => o.kind === "COLUMN").sort(byPosition).map(toOption),
    points: q.points ?? 0,
    correctIds: plain.filter((o) => o.isCorrect).map((o) => o.id),
    imageUrl: q.imageUrl ?? null,
    goToSection: config.goToSectionByAnswer === true,
    optionNav,
  }
}

/** The config JSON the API stores for a question. */
function configOf(q: Question): Config {
  return {
    shuffle: q.shuffle,
    validation: q.validation,
    goToSectionByAnswer: q.goToSection,
    ...(q.type === "LINEAR_SCALE" && {
      min: q.config.min ?? 1,
      max: q.config.max ?? 5,
      minLabel: q.config.minLabel ?? "",
      maxLabel: q.config.maxLabel ?? "",
    }),
  }
}

/** PATCH /api/forms/[id]/questions/[qid] body: only the fields that changed. */
export function questionPatch(prev: Question | undefined, next: Question): Record<string, unknown> {
  const patch: Record<string, unknown> = {}
  if (!prev || prev.type !== next.type) patch.type = next.type
  if (!prev || prev.title !== next.title) patch.title = next.title
  if (!prev || prev.required !== next.required) patch.required = next.required
  if (!prev || prev.points !== next.points) patch.points = next.points
  if (!prev || prev.imageUrl !== next.imageUrl) patch.imageUrl = next.imageUrl
  const desc = (q: Question) => (q.showDescription ? q.description : null)
  if (!prev || desc(prev) !== desc(next)) patch.description = desc(next)
  if (!prev || JSON.stringify(configOf(prev)) !== JSON.stringify(configOf(next))) patch.config = configOf(next)
  return patch
}

const CHOICE_TYPES: QuestionType[] = ["MULTIPLE_CHOICE", "CHECKBOXES", "DROPDOWN"]
export const hasChoices = (t: QuestionType) => CHOICE_TYPES.includes(t)
export const hasOptions = (t: QuestionType) => hasChoices(t) || t === "MC_GRID" || t === "CHECKBOX_GRID"

/** Did anything the option list stores change (labels, order, Other, answer key, navigation)? */
export function optionsChanged(prev: Question | undefined, next: Question) {
  if (!prev || prev.type !== next.type) return true
  const key = (q: Question) =>
    JSON.stringify([
      q.options.map((o) => [o.id, o.label]),
      q.rows.map((o) => [o.id, o.label]),
      q.columns.map((o) => [o.id, o.label]),
      q.hasOther && q.type !== "DROPDOWN",
      [...q.correctIds].sort(),
      q.goToSection ? q.optionNav : null,
    ])
  return key(prev) !== key(next)
}

/** PUT /api/forms/[id]/questions/[qid]/options body. `serverId` maps editor ids to saved ones. */
export function optionsPayload(q: Question, serverId: (localId: string) => string | undefined, otherId?: string) {
  if (q.type === "MC_GRID" || q.type === "CHECKBOX_GRID") {
    return [
      ...q.rows.map((o) => ({ id: serverId(o.id), kind: "ROW" as const, label: o.label })),
      ...q.columns.map((o) => ({ id: serverId(o.id), kind: "COLUMN" as const, label: o.label })),
    ]
  }
  const nav = (id: string) => (q.goToSection && q.type !== "CHECKBOXES" ? q.optionNav[id] : undefined)
  return [
    ...q.options.map((o) => ({
      id: serverId(o.id),
      kind: "CHOICE" as const,
      label: o.label,
      isCorrect: q.correctIds.includes(o.id),
      navAction: nav(o.id)?.action ?? "NEXT",
      targetSectionId: nav(o.id)?.action === "GO_TO_SECTION" ? (nav(o.id)?.targetSectionId ?? null) : null,
    })),
    ...(q.hasOther && q.type !== "DROPDOWN"
      ? [{ id: otherId, kind: "CHOICE" as const, label: "Other", isOther: true }]
      : []),
  ]
}
