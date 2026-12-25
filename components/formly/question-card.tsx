"use client"

import * as React from "react"
import {
  closestCenter,
  DndContext,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core"
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable"
import { CSS } from "@dnd-kit/utilities"
import {
  CalendarIcon,
  CircleCheckIcon,
  ClockIcon,
  CopyIcon,
  EllipsisVerticalIcon,
  GripHorizontalIcon,
  GripVerticalIcon,
  ImageIcon,
  ImageUpIcon,
  Trash2Icon,
  UploadIcon,
  XIcon,
} from "lucide-react"

import {
  changeQuestionType,
  isBlockType,
  isChoiceType,
  isGridType,
  newId,
  QUESTION_TYPE_GROUPS,
  questionTypeMeta,
  type Accent,
  type OptionNav,
  type Question,
  type QuestionOption,
  type QuestionType,
} from "@/components/formly/form-data"
import { AutoGrowTextarea, InlineInput } from "@/components/formly/inline-edit"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Input } from "@/components/ui/input"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectSeparator,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Separator } from "@/components/ui/separator"
import { Spinner } from "@/components/ui/spinner"
import { Switch } from "@/components/ui/switch"
import { Label } from "@/components/ui/label"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { cn } from "@/lib/utils"

/** A section the "go to section" pickers can point at. */
export interface SectionChoice {
  id: string
  label: string
}

/* ------------------------------------------------------------------ */
/* Small pieces                                                        */
/* ------------------------------------------------------------------ */

function IconButton({
  label,
  children,
  ...props
}: React.ComponentProps<typeof Button> & { label: string }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button type="button" variant="ghost" size="icon" aria-label={label} {...props}>
          {children}
        </Button>
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  )
}

/** The marker in front of an option: radio, checkbox or number. */
function OptionMarker({ type, index }: { type: QuestionType; index: number }) {
  if (type === "DROPDOWN") {
    return <span className="w-5 text-right text-sm text-muted-foreground tabular-nums">{index + 1}.</span>
  }
  return (
    <span
      aria-hidden="true"
      className={cn(
        "size-4 flex-none border-2 border-input",
        type === "MULTIPLE_CHOICE" || type === "MC_GRID" ? "rounded-full" : "rounded-[4px]"
      )}
    />
  )
}

function QuestionTypeSelect({
  value,
  onValueChange,
}: {
  value: QuestionType
  onValueChange: (t: QuestionType) => void
}) {
  return (
    <Select value={value} onValueChange={(v) => onValueChange(v as QuestionType)}>
      <SelectTrigger aria-label="Question type" className="w-full sm:w-56">
        <SelectValue />
      </SelectTrigger>
      <SelectContent align="end">
        {QUESTION_TYPE_GROUPS.map((group, gi) => (
          <React.Fragment key={gi}>
            {gi > 0 ? <SelectSeparator /> : null}
            <SelectGroup>
              {group.map((t) => (
                <SelectItem key={t.value} value={t.value}>
                  <t.icon />
                  {t.label}
                </SelectItem>
              ))}
            </SelectGroup>
          </React.Fragment>
        ))}
      </SelectContent>
    </Select>
  )
}

/** "After this answer": continue, go to a section, or submit. */
function NavSelect({
  value,
  sections,
  onChange,
  label,
}: {
  value: OptionNav | undefined
  sections: SectionChoice[]
  onChange: (nav: OptionNav) => void
  label: string
}) {
  const current = !value || value.action === "NEXT" ? "NEXT" : value.action === "SUBMIT" ? "SUBMIT" : `S:${value.targetSectionId}`
  return (
    <Select
      value={current}
      onValueChange={(v) =>
        onChange(
          v === "NEXT" || v === "SUBMIT"
            ? { action: v, targetSectionId: null }
            : { action: "GO_TO_SECTION", targetSectionId: v.slice(2) }
        )
      }
    >
      <SelectTrigger aria-label={label} size="sm" className="w-40 flex-none text-xs sm:w-48">
        <SelectValue />
      </SelectTrigger>
      <SelectContent align="end">
        <SelectItem value="NEXT">Continue to next section</SelectItem>
        {sections.map((s) => (
          <SelectItem key={s.id} value={`S:${s.id}`}>
            Go to {s.label}
          </SelectItem>
        ))}
        <SelectItem value="SUBMIT">Submit form</SelectItem>
      </SelectContent>
    </Select>
  )
}

/* ------------------------------------------------------------------ */
/* Options editor (choice types)                                       */
/* ------------------------------------------------------------------ */

function SortableOption({
  option,
  index,
  question,
  canRemove,
  quiz,
  sections,
  onLabel,
  onEnter,
  onRemove,
  onMove,
  onToggleCorrect,
  onNav,
  inputRef,
}: {
  option: QuestionOption
  index: number
  question: Question
  canRemove: boolean
  quiz: boolean
  sections: SectionChoice[]
  onLabel: (label: string) => void
  onEnter: () => void
  onRemove: () => void
  onMove: (dir: -1 | 1) => void
  onToggleCorrect: () => void
  onNav: (nav: OptionNav) => void
  inputRef: (el: HTMLInputElement | null) => void
}) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } =
    useSortable({ id: option.id })
  const correct = question.correctIds.includes(option.id)
  const showNav = question.goToSection && question.type !== "CHECKBOXES" && sections.length > 0

  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={cn(
        "group/option -ml-6 flex items-center gap-2 rounded-md bg-card",
        isDragging && "relative z-10 shadow-md"
      )}
    >
      <button
        type="button"
        ref={setActivatorNodeRef}
        aria-label={`Reorder option ${index + 1}`}
        className="grid h-9 w-4 cursor-grab place-items-center rounded-sm text-muted-foreground opacity-0 outline-none group-hover/option:opacity-100 focus-visible:opacity-100 focus-visible:ring-[3px] focus-visible:ring-ring/50 active:cursor-grabbing"
        {...attributes}
        {...listeners}
      >
        <GripVerticalIcon aria-hidden="true" className="size-4" />
      </button>
      <OptionMarker type={question.type} index={index} />
      <InlineInput
        ref={inputRef}
        aria-label={`Option ${index + 1}`}
        value={option.label}
        onChange={(e) => onLabel(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault()
            onEnter()
          } else if (e.key === "Backspace" && option.label === "" && canRemove) {
            e.preventDefault()
            onRemove()
          } else if (e.altKey && (e.key === "ArrowUp" || e.key === "ArrowDown")) {
            e.preventDefault()
            onMove(e.key === "ArrowUp" ? -1 : 1)
          }
        }}
        className={cn("text-sm", correct && "font-medium")}
      />
      {quiz ? (
        <IconButton
          label={correct ? "Correct answer (click to unmark)" : "Mark as correct answer"}
          aria-pressed={correct}
          onClick={onToggleCorrect}
          className={correct ? "text-emerald-700 dark:text-emerald-400" : "text-muted-foreground"}
        >
          <CircleCheckIcon />
        </IconButton>
      ) : null}
      {showNav ? (
        <NavSelect
          value={question.optionNav[option.id]}
          sections={sections}
          onChange={onNav}
          label={`After answer ${option.label || index + 1}`}
        />
      ) : null}
      {canRemove ? (
        <IconButton label="Remove option" onClick={onRemove} className="text-muted-foreground">
          <XIcon />
        </IconButton>
      ) : (
        <span className="size-9 flex-none" />
      )}
    </li>
  )
}

function OptionsEditor({
  question,
  onChange,
  quiz,
  sections,
}: {
  question: Question
  onChange: (q: Question) => void
  quiz: boolean
  sections: SectionChoice[]
}) {
  const inputs = React.useRef(new Map<string, HTMLInputElement>())
  const focusNext = React.useRef<string | null>(null)
  // Stable id so dnd-kit's aria-describedby matches between server and client.
  const dndId = React.useId()
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  )

  React.useEffect(() => {
    if (focusNext.current) {
      inputs.current.get(focusNext.current)?.focus()
      focusNext.current = null
    }
  })

  const setOptions = (options: QuestionOption[]) => onChange({ ...question, options })
  const opts = question.options

  const addAfter = (index: number) => {
    const opt = { id: newId(), label: `Option ${opts.length + 1}` }
    const next = opts.slice()
    next.splice(index + 1, 0, opt)
    focusNext.current = opt.id
    setOptions(next)
  }
  const remove = (index: number) => {
    const gone = opts[index]
    const next = opts.filter((_, i) => i !== index)
    focusNext.current = next[Math.max(0, index - 1)]?.id ?? null
    onChange({ ...question, options: next, correctIds: question.correctIds.filter((id) => id !== gone.id) })
  }
  const move = (index: number, dir: -1 | 1) => {
    const to = index + dir
    if (to < 0 || to >= opts.length) return
    focusNext.current = opts[index].id
    setOptions(arrayMove(opts, index, to))
  }
  const toggleCorrect = (id: string) => {
    const isCorrect = question.correctIds.includes(id)
    // Multiple choice and dropdown have one right answer; checkboxes can have several.
    const correctIds = isCorrect
      ? question.correctIds.filter((x) => x !== id)
      : question.type === "CHECKBOXES"
        ? [...question.correctIds, id]
        : [id]
    onChange({ ...question, correctIds })
  }
  const onDragEnd = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return
    const from = opts.findIndex((o) => o.id === active.id)
    const to = opts.findIndex((o) => o.id === over.id)
    setOptions(arrayMove(opts, from, to))
  }

  return (
    <div className="flex flex-col gap-2 pl-6">
      <DndContext id={dndId} sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
        <SortableContext items={opts.map((o) => o.id)} strategy={verticalListSortingStrategy}>
          <ul className="flex flex-col gap-2">
            {opts.map((opt, i) => (
              <SortableOption
                key={opt.id}
                option={opt}
                index={i}
                question={question}
                canRemove={opts.length > 1}
                quiz={quiz}
                sections={sections}
                onLabel={(label) => setOptions(opts.map((o) => (o.id === opt.id ? { ...o, label } : o)))}
                onEnter={() => addAfter(i)}
                onRemove={() => remove(i)}
                onMove={(dir) => move(i, dir)}
                onToggleCorrect={() => toggleCorrect(opt.id)}
                onNav={(nav) => onChange({ ...question, optionNav: { ...question.optionNav, [opt.id]: nav } })}
                inputRef={(el) => {
                  if (el) inputs.current.set(opt.id, el)
                  else inputs.current.delete(opt.id)
                }}
              />
            ))}
          </ul>
        </SortableContext>
      </DndContext>

      {question.hasOther && question.type !== "DROPDOWN" ? (
        <div className="flex items-center gap-2">
          <OptionMarker type={question.type} index={opts.length} />
          <span className="flex-1 border-b border-dotted py-1 text-sm text-muted-foreground">Other…</span>
          <IconButton
            label="Remove “Other”"
            onClick={() => onChange({ ...question, hasOther: false })}
            className="text-muted-foreground"
          >
            <XIcon />
          </IconButton>
        </div>
      ) : null}

      <div className="flex flex-wrap items-center gap-2 text-sm">
        <OptionMarker type={question.type} index={opts.length + (question.hasOther ? 1 : 0)} />
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="-ml-1 px-1 text-muted-foreground"
          onClick={() => addAfter(opts.length - 1)}
        >
          Add option
        </Button>
        {!question.hasOther && question.type !== "DROPDOWN" ? (
          <>
            <span className="text-muted-foreground">or</span>
            <Button
              type="button"
              variant="link"
              size="sm"
              className="px-1"
              onClick={() => onChange({ ...question, hasOther: true })}
            >
              add “Other”
            </Button>
          </>
        ) : null}
      </div>
      {quiz ? (
        <p className="text-xs text-muted-foreground">
          {question.correctIds.length
            ? "Answer key set. Matching answers are scored automatically."
            : "Mark the correct answer with the check button to score this question automatically."}
        </p>
      ) : null}
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Grid editor: rows and columns                                       */
/* ------------------------------------------------------------------ */

function LabelList({
  items,
  noun,
  type,
  onChange,
}: {
  items: QuestionOption[]
  noun: "Row" | "Column"
  type: QuestionType
  onChange: (items: QuestionOption[]) => void
}) {
  const inputs = React.useRef(new Map<string, HTMLInputElement>())
  const focusNext = React.useRef<string | null>(null)
  React.useEffect(() => {
    if (focusNext.current) {
      inputs.current.get(focusNext.current)?.focus()
      focusNext.current = null
    }
  })
  const add = (at: number) => {
    const item = { id: newId(), label: `${noun} ${items.length + 1}` }
    const next = items.slice()
    next.splice(at, 0, item)
    focusNext.current = item.id
    onChange(next)
  }
  return (
    <div className="flex flex-col gap-2">
      <span className="text-sm font-medium">{noun}s</span>
      <ol className="flex flex-col gap-2">
        {items.map((item, i) => (
          <li key={item.id} className="flex items-center gap-2">
            {noun === "Column" ? (
              <OptionMarker type={type} index={i} />
            ) : (
              <span className="w-5 text-right text-sm text-muted-foreground tabular-nums">{i + 1}.</span>
            )}
            <InlineInput
              ref={(el) => {
                if (el) inputs.current.set(item.id, el)
                else inputs.current.delete(item.id)
              }}
              aria-label={`${noun} ${i + 1}`}
              value={item.label}
              onChange={(e) => onChange(items.map((x) => (x.id === item.id ? { ...x, label: e.target.value } : x)))}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault()
                  add(i + 1)
                } else if (e.key === "Backspace" && item.label === "" && items.length > 1) {
                  e.preventDefault()
                  focusNext.current = items[Math.max(0, i - 1)]?.id ?? null
                  onChange(items.filter((x) => x.id !== item.id))
                }
              }}
              className="text-sm"
            />
            {items.length > 1 ? (
              <IconButton
                label={`Remove ${noun.toLowerCase()}`}
                onClick={() => onChange(items.filter((x) => x.id !== item.id))}
                className="text-muted-foreground"
              >
                <XIcon />
              </IconButton>
            ) : (
              <span className="size-9 flex-none" />
            )}
          </li>
        ))}
      </ol>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        className="self-start px-1 text-muted-foreground"
        onClick={() => add(items.length)}
      >
        Add {noun.toLowerCase()}
      </Button>
    </div>
  )
}

function GridEditor({ question, onChange }: { question: Question; onChange: (q: Question) => void }) {
  return (
    <div className="grid gap-6 sm:grid-cols-2">
      <LabelList items={question.rows} noun="Row" type={question.type} onChange={(rows) => onChange({ ...question, rows })} />
      <LabelList
        items={question.columns}
        noun="Column"
        type={question.type}
        onChange={(columns) => onChange({ ...question, columns })}
      />
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Image block                                                         */
/* ------------------------------------------------------------------ */

function ImageEditor({
  question,
  onChange,
  onUploadImage,
}: {
  question: Question
  onChange: (q: Question) => void
  onUploadImage?: (file: File) => Promise<string>
}) {
  const input = React.useRef<HTMLInputElement>(null)
  const [uploading, setUploading] = React.useState(false)
  const [error, setError] = React.useState("")

  const pick = async (file: File | undefined) => {
    if (!file || !onUploadImage) return
    setUploading(true)
    setError("")
    try {
      onChange({ ...question, imageUrl: await onUploadImage(file) })
    } catch (e) {
      setError(e instanceof Error ? e.message : "The image didn't upload. Try again.")
    } finally {
      setUploading(false)
      if (input.current) input.current.value = ""
    }
  }

  return (
    <div className="flex flex-col gap-3">
      <input
        ref={input}
        type="file"
        accept="image/png,image/jpeg,image/gif,image/webp"
        className="sr-only"
        tabIndex={-1}
        aria-hidden="true"
        onChange={(e) => pick(e.target.files?.[0])}
      />
      {question.imageUrl ? (
        // eslint-disable-next-line @next/next/no-img-element -- user-uploaded image on any host
        <img src={question.imageUrl} alt={question.title || "Form image"} className="max-h-80 w-full rounded-md border object-contain" />
      ) : (
        <div className="grid h-40 place-items-center rounded-md border border-dashed text-muted-foreground">
          <ImageIcon aria-hidden="true" className="size-8" />
        </div>
      )}
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={uploading || !onUploadImage}
          onClick={() => input.current?.click()}
        >
          {uploading ? <Spinner data-icon="inline-start" /> : <ImageUpIcon data-icon="inline-start" />}
          {question.imageUrl ? "Replace image" : "Upload image"}
        </Button>
        {question.imageUrl ? (
          <Button type="button" variant="ghost" size="sm" onClick={() => onChange({ ...question, imageUrl: null })}>
            Remove image
          </Button>
        ) : null}
      </div>
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Type-specific bodies                                                */
/* ------------------------------------------------------------------ */

function AnswerPlaceholder({ children, wide }: { children: React.ReactNode; wide?: boolean }) {
  return (
    <div className={cn("border-b border-dotted py-2 text-sm text-muted-foreground", wide ? "w-full" : "w-full sm:w-1/2")}>
      {children}
    </div>
  )
}

function LinearScaleEditor({ question, onChange }: { question: Question; onChange: (q: Question) => void }) {
  const { min = 1, max = 5, minLabel = "", maxLabel = "" } = question.config
  const setConfig = (patch: Partial<Question["config"]>) =>
    onChange({ ...question, config: { ...question.config, ...patch } })

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center gap-3 text-sm">
        <Select value={String(min)} onValueChange={(v) => setConfig({ min: Number(v) as 0 | 1 })}>
          <SelectTrigger aria-label="Scale starts at" className="w-20">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="0">0</SelectItem>
            <SelectItem value="1">1</SelectItem>
          </SelectContent>
        </Select>
        <span className="text-muted-foreground">to</span>
        <Select value={String(max)} onValueChange={(v) => setConfig({ max: Number(v) })}>
          <SelectTrigger aria-label="Scale ends at" className="w-20">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {[2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => (
              <SelectItem key={n} value={String(n)}>
                {n}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div className="grid gap-2 text-sm sm:w-2/3">
        {(
          [
            ["minLabel", min, minLabel],
            ["maxLabel", max, maxLabel],
          ] as const
        ).map(([key, n, val]) => (
          <div key={key} className="flex items-center gap-3">
            <span className="w-5 text-muted-foreground tabular-nums">{n}</span>
            <InlineInput
              aria-label={`Label for ${n} (optional)`}
              placeholder="Label (optional)"
              value={val}
              onChange={(e) => setConfig({ [key]: e.target.value })}
            />
          </div>
        ))}
      </div>
    </div>
  )
}

/** Short answer / paragraph: a rule the answer must follow. */
function ValidationEditor({ question, onChange }: { question: Question; onChange: (q: Question) => void }) {
  const v = question.validation
  if (!v) return null
  return (
    <div className="flex flex-wrap items-center gap-2 rounded-md bg-muted px-3 py-2 text-sm">
      <span className="text-muted-foreground">Answer must be</span>
      <Select
        value={v.kind}
        onValueChange={(kind) =>
          onChange({
            ...question,
            validation: kind === "length" ? { kind: "length", value: v.value ?? 100 } : { kind: kind as "email" | "number" },
          })
        }
      >
        <SelectTrigger aria-label="Validation rule" size="sm" className="w-48 bg-background">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="length">At most this many characters</SelectItem>
          <SelectItem value="email">An email address</SelectItem>
          <SelectItem value="number">A number</SelectItem>
        </SelectContent>
      </Select>
      {v.kind === "length" ? (
        <Input
          type="number"
          min={1}
          max={50000}
          aria-label="Maximum characters"
          value={v.value ?? ""}
          onChange={(e) =>
            onChange({ ...question, validation: { kind: "length", value: Math.max(1, Number(e.target.value) || 1) } })
          }
          className="h-8 w-24 bg-background"
        />
      ) : null}
    </div>
  )
}

function QuestionBody({
  question,
  onChange,
  quiz,
  sections,
  onUploadImage,
}: {
  question: Question
  onChange: (q: Question) => void
  quiz: boolean
  sections: SectionChoice[]
  onUploadImage?: (file: File) => Promise<string>
}) {
  switch (question.type) {
    case "SHORT_ANSWER":
      return <AnswerPlaceholder>Short answer text</AnswerPlaceholder>
    case "PARAGRAPH":
      return <AnswerPlaceholder wide>Long answer text</AnswerPlaceholder>
    case "MULTIPLE_CHOICE":
    case "CHECKBOXES":
    case "DROPDOWN":
      return <OptionsEditor question={question} onChange={onChange} quiz={quiz} sections={sections} />
    case "MC_GRID":
    case "CHECKBOX_GRID":
      return <GridEditor question={question} onChange={onChange} />
    case "LINEAR_SCALE":
      return <LinearScaleEditor question={question} onChange={onChange} />
    case "DATE":
      return (
        <AnswerPlaceholder>
          <span className="flex items-center justify-between">
            Day, month, year <CalendarIcon aria-hidden="true" className="size-4" />
          </span>
        </AnswerPlaceholder>
      )
    case "TIME":
      return (
        <AnswerPlaceholder>
          <span className="flex items-center justify-between">
            Time <ClockIcon aria-hidden="true" className="size-4" />
          </span>
        </AnswerPlaceholder>
      )
    case "FILE_UPLOAD":
      return (
        <div className="flex items-center gap-2 rounded-md border border-dashed px-3 py-3 text-sm text-muted-foreground">
          <UploadIcon aria-hidden="true" className="size-4" />
          Respondents upload one file, up to 10 MB.
        </div>
      )
    case "IMAGE_BLOCK":
      return <ImageEditor question={question} onChange={onChange} onUploadImage={onUploadImage} />
    case "TITLE_BLOCK":
      return null
  }
}

/** Read-only preview shown on inactive cards. */
function QuestionPreview({ question, quiz }: { question: Question; quiz: boolean }) {
  const q = question
  const meta = questionTypeMeta(q.type)

  if (q.type === "TITLE_BLOCK") {
    return (
      <div className="flex flex-col gap-1">
        <p className="text-lg font-semibold">{q.title || <span className="text-muted-foreground">Untitled title</span>}</p>
        {q.description ? <p className="text-sm text-muted-foreground">{q.description}</p> : null}
      </div>
    )
  }
  if (q.type === "IMAGE_BLOCK") {
    return (
      <div className="flex flex-col gap-2">
        {q.title ? <p className="text-base">{q.title}</p> : null}
        {q.imageUrl ? (
          // eslint-disable-next-line @next/next/no-img-element -- user-uploaded image on any host
          <img src={q.imageUrl} alt={q.title || "Form image"} className="max-h-60 rounded-md border object-contain" />
        ) : (
          <span className="flex items-center gap-2 text-sm text-muted-foreground">
            <ImageIcon aria-hidden="true" className="size-4" />
            No image yet
          </span>
        )}
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-3">
      <p className="text-base">
        {q.title || <span className="text-muted-foreground">Untitled question</span>}
        {q.required ? (
          <span className="text-destructive" aria-label="required">
            {" "}
            *
          </span>
        ) : null}
        {quiz && q.points ? (
          <span className="ml-2 text-xs text-muted-foreground">
            {q.points} {q.points === 1 ? "point" : "points"}
          </span>
        ) : null}
      </p>
      {q.showDescription && q.description ? <p className="text-sm text-muted-foreground">{q.description}</p> : null}
      {isChoiceType(q.type) ? (
        <ul className="flex flex-col gap-2">
          {q.options.map((o, i) => (
            <li key={o.id} className="flex items-center gap-3 text-sm">
              <OptionMarker type={q.type} index={i} />
              {o.label}
              {quiz && q.correctIds.includes(o.id) ? (
                <CircleCheckIcon aria-label="correct answer" className="size-4 text-emerald-700 dark:text-emerald-400" />
              ) : null}
            </li>
          ))}
          {q.hasOther && q.type !== "DROPDOWN" ? (
            <li className="flex items-center gap-3 text-sm">
              <OptionMarker type={q.type} index={q.options.length} />
              Other…
            </li>
          ) : null}
        </ul>
      ) : isGridType(q.type) ? (
        <div className="overflow-x-auto text-sm">
          <table className="text-left">
            <thead>
              <tr>
                <th />
                {q.columns.map((c) => (
                  <th key={c.id} className="px-3 py-1 text-xs font-normal text-muted-foreground">
                    {c.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {q.rows.map((r) => (
                <tr key={r.id}>
                  <td className="py-1 pr-3">{r.label}</td>
                  {q.columns.map((c) => (
                    <td key={c.id} className="px-3 py-1">
                      <OptionMarker type={q.type} index={0} />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : q.type === "LINEAR_SCALE" ? (
        <div className="flex items-center gap-4 text-sm text-muted-foreground">
          <span>{q.config.minLabel}</span>
          <div className="flex gap-3">
            {Array.from({ length: (q.config.max ?? 5) - (q.config.min ?? 1) + 1 }, (_, i) => (
              <span key={i} className="flex flex-col items-center gap-1 text-xs">
                {(q.config.min ?? 1) + i}
                <span className="size-4 rounded-full border-2 border-input" />
              </span>
            ))}
          </div>
          <span>{q.config.maxLabel}</span>
        </div>
      ) : (
        <span className="flex items-center gap-2 text-sm text-muted-foreground">
          <meta.icon aria-hidden="true" className="size-4" />
          {meta.label}
        </span>
      )}
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* QuestionCard                                                        */
/* ------------------------------------------------------------------ */

export interface QuestionCardProps {
  question: Question
  onChange: (q: Question) => void
  active?: boolean
  onActivate?: () => void
  onDuplicate?: (q: Question) => void
  onDelete?: (q: Question) => void
  /** Spread onto the card's grip (dnd-kit listeners + attributes). */
  dragHandleProps?: React.HTMLAttributes<HTMLButtonElement>
  dragHandleRef?: (el: HTMLElement | null) => void
  isDragging?: boolean
  isOver?: boolean
  accent?: Accent
  index?: number
  /** Quiz forms: points and answer key. */
  quiz?: boolean
  /** Other sections, for "go to section based on answer". */
  sections?: SectionChoice[]
  /** Uploads an image for image blocks and returns its URL. */
  onUploadImage?: (file: File) => Promise<string>
  className?: string
  style?: React.CSSProperties
  ref?: React.Ref<HTMLDivElement>
  titleRef?: React.Ref<HTMLInputElement>
}

function QuestionCard({
  question,
  onChange,
  active = false,
  onActivate,
  onDuplicate,
  onDelete,
  dragHandleProps,
  dragHandleRef,
  isDragging,
  isOver,
  accent,
  index,
  quiz = false,
  sections = [],
  onUploadImage,
  className,
  style,
  ref,
  titleRef,
}: QuestionCardProps) {
  const id = React.useId()
  const q = question
  const block = isBlockType(q.type)
  const noun = q.type === "TITLE_BLOCK" ? "title" : q.type === "IMAGE_BLOCK" ? "image" : "question"
  const canGoToSection = (q.type === "MULTIPLE_CHOICE" || q.type === "DROPDOWN") && sections.length > 0

  return (
    <div
      ref={ref}
      style={style}
      data-accent={accent}
      tabIndex={active ? -1 : 0}
      role={active ? "group" : "button"}
      aria-label={
        active
          ? `${noun === "question" ? "Question" : noun === "title" ? "Title" : "Image"} ${index !== undefined ? index + 1 : ""}`.trim()
          : `Edit ${noun}${index !== undefined ? ` ${index + 1}` : ""}: ${q.title || `Untitled ${noun}`}`
      }
      onClick={active ? undefined : onActivate}
      onKeyDown={(e) => {
        if (!active && (e.key === "Enter" || e.key === " ") && e.target === e.currentTarget) {
          e.preventDefault()
          onActivate?.()
        }
      }}
      className={cn(
        "group/card relative rounded-lg border bg-card px-6 pt-2 pb-5 text-card-foreground shadow-sm outline-none transition-[box-shadow,border-color] duration-200 ease-out",
        "focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50",
        !active && "cursor-pointer hover:border-ring/60",
        active &&
          "shadow-md before:absolute before:-inset-y-px before:-left-px before:w-1.5 before:rounded-l-lg before:bg-form-accent",
        isDragging && "opacity-50",
        isOver && "outline-2 outline-offset-4 outline-ring outline-dashed",
        className
      )}
    >
      {/* Grip: drag, or focus it and press Up / Down. */}
      <div className="flex justify-center">
        <button
          type="button"
          ref={dragHandleRef}
          aria-label={`Reorder ${noun}`}
          onClick={(e) => e.stopPropagation()}
          className="grid h-5 w-10 cursor-grab place-items-center rounded-sm text-muted-foreground opacity-0 outline-none group-hover/card:opacity-100 focus-visible:opacity-100 focus-visible:ring-[3px] focus-visible:ring-ring/50 active:cursor-grabbing data-[active=true]:opacity-100"
          data-active={active}
          {...dragHandleProps}
        >
          <GripHorizontalIcon aria-hidden="true" className="size-4" />
        </button>
      </div>

      {!active ? (
        <QuestionPreview question={q} quiz={quiz} />
      ) : (
        <div className="flex flex-col gap-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start">
            <div className="flex flex-1 flex-col gap-1">
              <InlineInput
                ref={titleRef}
                aria-label={q.type === "TITLE_BLOCK" ? "Title" : q.type === "IMAGE_BLOCK" ? "Image caption" : "Question"}
                placeholder={q.type === "TITLE_BLOCK" ? "Untitled title" : q.type === "IMAGE_BLOCK" ? "Image caption (optional)" : "Question"}
                value={q.title}
                onChange={(e) => onChange({ ...q, title: e.target.value })}
                className={cn(
                  "rounded-t-md bg-muted px-3 py-3 hover:border-input",
                  q.type === "TITLE_BLOCK" ? "text-lg font-semibold" : "text-base"
                )}
              />
              {q.showDescription || q.type === "TITLE_BLOCK" ? (
                <AutoGrowTextarea
                  aria-label="Description"
                  placeholder="Description (optional)"
                  value={q.description}
                  onChange={(e) => onChange({ ...q, description: e.target.value, showDescription: true })}
                  className="px-3 text-sm text-muted-foreground"
                />
              ) : null}
            </div>
            {!block ? <QuestionTypeSelect value={q.type} onValueChange={(t) => onChange(changeQuestionType(q, t))} /> : null}
          </div>

          <QuestionBody question={q} onChange={onChange} quiz={quiz} sections={sections} onUploadImage={onUploadImage} />
          {q.type === "SHORT_ANSWER" || q.type === "PARAGRAPH" ? <ValidationEditor question={q} onChange={onChange} /> : null}

          <div className="mt-1 flex flex-wrap items-center justify-end gap-1 border-t pt-3">
            {quiz && !block ? (
              <div className="mr-auto flex items-center gap-2">
                <Label htmlFor={`${id}-points`} className="font-normal text-muted-foreground">
                  Points
                </Label>
                <Input
                  id={`${id}-points`}
                  type="number"
                  min={0}
                  max={1000}
                  value={q.points}
                  onChange={(e) => onChange({ ...q, points: Math.min(1000, Math.max(0, Math.round(Number(e.target.value) || 0))) })}
                  className="h-8 w-20"
                />
              </div>
            ) : null}
            <IconButton label="Duplicate" onClick={() => onDuplicate?.(q)}>
              <CopyIcon />
            </IconButton>
            <IconButton label="Delete" onClick={() => onDelete?.(q)}>
              <Trash2Icon />
            </IconButton>
            {!block ? (
              <>
                <Separator orientation="vertical" className="mx-2 data-[orientation=vertical]:h-6" />
                <div className="flex items-center gap-2 pr-1">
                  <Label htmlFor={`${id}-required`} className="font-normal">
                    Required
                  </Label>
                  <Switch
                    id={`${id}-required`}
                    checked={q.required}
                    onCheckedChange={(required) => onChange({ ...q, required })}
                  />
                </div>
                <DropdownMenu modal={false}>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <DropdownMenuTrigger asChild>
                        <Button type="button" variant="ghost" size="icon" aria-label="More options">
                          <EllipsisVerticalIcon />
                        </Button>
                      </DropdownMenuTrigger>
                    </TooltipTrigger>
                    <TooltipContent>More options</TooltipContent>
                  </Tooltip>
                  <DropdownMenuContent align="end" className="w-64">
                    <DropdownMenuLabel className="text-xs font-normal text-muted-foreground">Show</DropdownMenuLabel>
                    <DropdownMenuGroup>
                      <DropdownMenuCheckboxItem
                        checked={q.showDescription}
                        onCheckedChange={(v) => onChange({ ...q, showDescription: v })}
                      >
                        Description
                      </DropdownMenuCheckboxItem>
                      {q.type === "SHORT_ANSWER" || q.type === "PARAGRAPH" ? (
                        <DropdownMenuCheckboxItem
                          checked={!!q.validation}
                          onCheckedChange={(v) => onChange({ ...q, validation: v ? { kind: "length", value: 100 } : null })}
                        >
                          Response validation
                        </DropdownMenuCheckboxItem>
                      ) : null}
                      {canGoToSection ? (
                        <DropdownMenuCheckboxItem
                          checked={q.goToSection}
                          onCheckedChange={(v) => onChange({ ...q, goToSection: v })}
                        >
                          Go to section based on answer
                        </DropdownMenuCheckboxItem>
                      ) : null}
                      {isChoiceType(q.type) ? (
                        <DropdownMenuCheckboxItem checked={q.shuffle} onCheckedChange={(v) => onChange({ ...q, shuffle: v })}>
                          Shuffle option order
                        </DropdownMenuCheckboxItem>
                      ) : null}
                    </DropdownMenuGroup>
                  </DropdownMenuContent>
                </DropdownMenu>
              </>
            ) : null}
          </div>
        </div>
      )}
    </div>
  )
}

export { QuestionCard, QuestionTypeSelect }
