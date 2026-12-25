import {
  AlignLeftIcon,
  CalendarIcon,
  CircleChevronDownIcon,
  CircleDotIcon,
  ClockIcon,
  Grid3x3Icon,
  HeadingIcon,
  ImageIcon,
  SlidersHorizontalIcon,
  SquareCheckIcon,
  TextCursorInputIcon,
  UploadIcon,
  type LucideIcon,
} from "lucide-react"

/**
 * UI-side shapes for the Formly components. They mirror the Prisma models
 * (QuestionType enum, Form.theme.color) so the screens can be wired to the
 * API later without renaming anything.
 */

export const ACCENTS = [
  "violet",
  "blue",
  "sky",
  "emerald",
  "amber",
  "orange",
  "rose",
  "slate",
] as const
export type Accent = (typeof ACCENTS)[number]

export type QuestionType =
  | "SHORT_ANSWER"
  | "PARAGRAPH"
  | "MULTIPLE_CHOICE"
  | "CHECKBOXES"
  | "DROPDOWN"
  | "LINEAR_SCALE"
  | "DATE"
  | "TIME"
  | "FILE_UPLOAD"
  | "MC_GRID"
  | "CHECKBOX_GRID"
  | "TITLE_BLOCK"
  | "IMAGE_BLOCK"

/** What happens after an option is picked ("go to section based on answer"). */
export interface OptionNav {
  action: "NEXT" | "GO_TO_SECTION" | "SUBMIT"
  targetSectionId: string | null
}

export interface QuestionOption {
  id: string
  label: string
}

export interface Question {
  id: string
  /** The section it belongs to, once saved. */
  sectionId?: string
  type: QuestionType
  title: string
  description: string
  showDescription: boolean
  required: boolean
  options: QuestionOption[]
  hasOther: boolean
  shuffle: boolean
  config: {
    min?: 0 | 1
    max?: number
    minLabel?: string
    maxLabel?: string
  }
  validation: { kind: "length" | "email" | "number"; value?: number } | null
  /** Grid questions: one row per item, one column per rating. */
  rows: QuestionOption[]
  columns: QuestionOption[]
  /** Quiz: points the question is worth, and the ids of the correct options. */
  points: number
  correctIds: string[]
  /** Image blocks. */
  imageUrl: string | null
  /** Multiple choice / dropdown: send people to a section based on their answer. */
  goToSection: boolean
  /** Keyed by option id. Missing = continue to the next section. */
  optionNav: Record<string, OptionNav>
}

/** A page of the form. The first section uses the form title as its header. */
export interface SectionDraft {
  id: string
  title: string
  description: string
  afterAction: "NEXT" | "GO_TO_SECTION" | "SUBMIT"
  targetSectionId: string | null
}

export interface FormDraft {
  title: string
  description: string
  questions: Question[]
  /** Sections in order; omitted or one section = a single page. */
  sections?: SectionDraft[]
  headerImageUrl?: string | null
}

export interface QuestionTypeMeta {
  value: QuestionType
  label: string
  icon: LucideIcon
}

/** The question-type picker, grouped the way the Select shows them. */
export const QUESTION_TYPE_GROUPS: QuestionTypeMeta[][] = [
  [
    { value: "SHORT_ANSWER", label: "Short answer", icon: TextCursorInputIcon },
    { value: "PARAGRAPH", label: "Paragraph", icon: AlignLeftIcon },
  ],
  [
    { value: "MULTIPLE_CHOICE", label: "Multiple choice", icon: CircleDotIcon },
    { value: "CHECKBOXES", label: "Checkboxes", icon: SquareCheckIcon },
    { value: "DROPDOWN", label: "Dropdown", icon: CircleChevronDownIcon },
  ],
  [
    { value: "LINEAR_SCALE", label: "Linear scale", icon: SlidersHorizontalIcon },
    { value: "DATE", label: "Date", icon: CalendarIcon },
    { value: "TIME", label: "Time", icon: ClockIcon },
    { value: "FILE_UPLOAD", label: "File upload", icon: UploadIcon },
  ],
  [
    { value: "MC_GRID", label: "Multiple choice grid", icon: Grid3x3Icon },
    { value: "CHECKBOX_GRID", label: "Checkbox grid", icon: Grid3x3Icon },
  ],
]

export const QUESTION_TYPES = QUESTION_TYPE_GROUPS.flat()

/** Title and image blocks: added from the toolbar, not picked as a type. */
const BLOCK_TYPES: QuestionTypeMeta[] = [
  { value: "TITLE_BLOCK", label: "Title and description", icon: HeadingIcon },
  { value: "IMAGE_BLOCK", label: "Image", icon: ImageIcon },
]

export function questionTypeMeta(type: QuestionType): QuestionTypeMeta {
  return [...QUESTION_TYPES, ...BLOCK_TYPES].find((t) => t.value === type) ?? QUESTION_TYPES[0]
}

const CHOICE_TYPES: QuestionType[] = ["MULTIPLE_CHOICE", "CHECKBOXES", "DROPDOWN"]
export const isChoiceType = (type: QuestionType) => CHOICE_TYPES.includes(type)
export const isGridType = (type: QuestionType) => type === "MC_GRID" || type === "CHECKBOX_GRID"
export const isBlockType = (type: QuestionType) => type === "TITLE_BLOCK" || type === "IMAGE_BLOCK"

export const newId = () => Math.random().toString(36).slice(2, 9)

export function makeQuestion(
  type: QuestionType = "MULTIPLE_CHOICE",
  overrides: Partial<Question> = {}
): Question {
  return {
    id: newId(),
    type,
    title: "",
    description: "",
    showDescription: false,
    required: false,
    options: isChoiceType(type) ? [{ id: newId(), label: "Option 1" }] : [],
    hasOther: false,
    shuffle: false,
    config:
      type === "LINEAR_SCALE" ? { min: 1, max: 5, minLabel: "", maxLabel: "" } : {},
    validation: null,
    rows: isGridType(type) ? [{ id: newId(), label: "Row 1" }] : [],
    columns: isGridType(type) ? [{ id: newId(), label: "Column 1" }] : [],
    points: 0,
    correctIds: [],
    imageUrl: null,
    goToSection: false,
    optionNav: {},
    ...overrides,
  }
}

/** Switch a question's type, keeping what still applies. */
export function changeQuestionType(q: Question, type: QuestionType): Question {
  const next: Question = { ...q, type }
  if (isChoiceType(type) && !isChoiceType(q.type)) {
    next.options = [{ id: newId(), label: "Option 1" }]
  }
  if (isGridType(type) && !isGridType(q.type)) {
    next.rows = [{ id: newId(), label: "Row 1" }]
    next.columns = [{ id: newId(), label: "Column 1" }]
  }
  if (!isChoiceType(type)) {
    next.goToSection = false
    next.correctIds = []
  }
  if (type === "LINEAR_SCALE" && !q.config.max) {
    next.config = { min: 1, max: 5, minLabel: "", maxLabel: "" }
  }
  return next
}

/** Placeholder content for the showcase and screens until the API is wired. */
export const SAMPLE_FORM: FormDraft = {
  title: "Meetup registration",
  description:
    "Monthly meetup for network engineers. 12 November, 17:00, Mogadishu. Takes about two minutes.",
  questions: [
    makeQuestion("SHORT_ANSWER", { id: "q1", title: "Full name", required: true }),
    makeQuestion("MULTIPLE_CHOICE", {
      id: "q2",
      title: "Will you attend in person?",
      required: true,
      options: [
        { id: "o1", label: "Yes, in person" },
        { id: "o2", label: "Online, via the stream" },
        { id: "o3", label: "Not sure yet" },
      ],
    }),
    makeQuestion("CHECKBOXES", {
      id: "q3",
      title: "Which sessions will you join?",
      options: [
        { id: "o4", label: "BGP route filtering workshop" },
        { id: "o5", label: "IPv6 deployment panel" },
        { id: "o6", label: "Lightning talks" },
      ],
    }),
    makeQuestion("LINEAR_SCALE", {
      id: "q4",
      title: "How familiar are you with BGP?",
      required: true,
      config: { min: 1, max: 5, minLabel: "New to it", maxLabel: "Run it daily" },
    }),
    makeQuestion("PARAGRAPH", {
      id: "q5",
      title: "Anything you'd like the organisers to know?",
    }),
  ],
}
