"use client"

import * as React from "react"
import {
  closestCenter,
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from "@dnd-kit/core"
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable"
import { CSS } from "@dnd-kit/utilities"
import { EllipsisVerticalIcon, PlusIcon, Trash2Icon } from "lucide-react"
import { toast } from "sonner"

import { ImportQuestionsDialog } from "@/components/formly/editor/import-questions-dialog"
import type { QuestionSync } from "@/components/formly/editor/use-question-sync"
import { FloatingToolbar } from "@/components/formly/floating-toolbar"
import { FormHeaderCard } from "@/components/formly/form-header-card"
import {
  makeQuestion,
  newId,
  type Accent,
  type FormDraft,
  type Question,
  type QuestionType,
  type SectionDraft,
} from "@/components/formly/form-data"
import { AutoGrowTextarea, InlineInput } from "@/components/formly/inline-edit"
import { QuestionCard, type SectionChoice } from "@/components/formly/question-card"
import type { SaveState } from "@/components/formly/save-status"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { errorMessage } from "@/lib/api-client"
import { cn } from "@/lib/utils"

/* ------------------------------------------------------------------ */
/* Pieces                                                              */
/* ------------------------------------------------------------------ */

function SortableQuestion({
  question,
  index,
  onMove,
  ...cardProps
}: Omit<React.ComponentProps<typeof QuestionCard>, "ref" | "dragHandleProps" | "dragHandleRef" | "style" | "isDragging"> & {
  index: number
  onMove: (dir: -1 | 1) => void
}) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } =
    useSortable({ id: question.id })

  const handleProps: React.HTMLAttributes<HTMLButtonElement> = {
    ...attributes,
    ...listeners,
    // Grip + Up / Down moves the card one step without entering drag mode.
    onKeyDown: (e) => {
      if (e.key === "ArrowUp" || e.key === "ArrowDown") {
        e.preventDefault()
        onMove(e.key === "ArrowUp" ? -1 : 1)
        return
      }
      listeners?.onKeyDown?.(e)
    },
  }

  return (
    <QuestionCard
      {...cardProps}
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      question={question}
      index={index}
      dragHandleProps={handleProps}
      dragHandleRef={setActivatorNodeRef}
      isDragging={isDragging}
    />
  )
}

/** Header card of sections 2, 3, … (section 1 uses the form's own header). */
function SectionHeaderCard({
  section,
  index,
  total,
  questionCount,
  onChange,
  onDelete,
}: {
  section: SectionDraft
  index: number
  total: number
  questionCount: number
  onChange: (patch: Partial<SectionDraft>) => void
  onDelete: (mode: "merge" | "delete") => void
}) {
  const [confirm, setConfirm] = React.useState(false)
  return (
    <section
      aria-label={`Section ${index + 1} of ${total}`}
      className="relative mt-4 overflow-hidden rounded-lg border bg-card px-6 pt-8 pb-5 text-card-foreground shadow-sm before:absolute before:inset-x-0 before:top-0 before:h-2 before:bg-form-accent"
    >
      <div className="absolute top-3 left-6">
        <Badge className="bg-form-accent text-on-form-accent">
          Section {index + 1} of {total}
        </Badge>
      </div>
      <div className="absolute top-2 right-2">
        <DropdownMenu modal={false}>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon-sm" aria-label={`Section ${index + 1} options`}>
              <EllipsisVerticalIcon />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem variant="destructive" onSelect={() => (questionCount ? setConfirm(true) : onDelete("merge"))}>
              <Trash2Icon />
              Delete section
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
      <div className="mt-4 flex flex-col gap-2">
        <InlineInput
          aria-label={`Section ${index + 1} title`}
          placeholder="Untitled section"
          value={section.title}
          onChange={(e) => onChange({ title: e.target.value })}
          className="text-xl font-semibold"
        />
        <AutoGrowTextarea
          aria-label={`Section ${index + 1} description`}
          placeholder="Description (optional)"
          value={section.description}
          onChange={(e) => onChange({ description: e.target.value })}
          className="text-sm text-muted-foreground"
        />
      </div>
      <Dialog open={confirm} onOpenChange={setConfirm}>
        <DialogContent className="sm:max-w-110">
          <DialogHeader>
            <DialogTitle>Delete section {index + 1}?</DialogTitle>
            <DialogDescription>
              It has {questionCount} {questionCount === 1 ? "question" : "questions"}. Keep them in the section above,
              or delete them too.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2">
            <DialogClose asChild>
              <Button variant="outline">Cancel</Button>
            </DialogClose>
            <Button
              variant="outline"
              onClick={() => {
                setConfirm(false)
                onDelete("merge")
              }}
            >
              Keep questions
            </Button>
            <Button
              variant="destructive"
              onClick={() => {
                setConfirm(false)
                onDelete("delete")
              }}
            >
              Delete questions too
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  )
}

/** "After section N": continue, jump to a section, or submit. */
function AfterSection({
  section,
  index,
  choices,
  onChange,
}: {
  section: SectionDraft
  index: number
  choices: SectionChoice[]
  onChange: (patch: Partial<SectionDraft>) => void
}) {
  const value =
    section.afterAction === "GO_TO_SECTION" && section.targetSectionId
      ? `S:${section.targetSectionId}`
      : section.afterAction === "SUBMIT"
        ? "SUBMIT"
        : "NEXT"
  return (
    <div className="flex flex-wrap items-center gap-2 px-1 text-sm text-muted-foreground">
      <span>After section {index + 1}</span>
      <Select
        value={value}
        onValueChange={(v) =>
          onChange(
            v === "NEXT" || v === "SUBMIT"
              ? { afterAction: v, targetSectionId: null }
              : { afterAction: "GO_TO_SECTION", targetSectionId: v.slice(2) }
          )
        }
      >
        <SelectTrigger aria-label={`After section ${index + 1}`} size="sm" className="w-56 bg-card">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="NEXT">Continue to next section</SelectItem>
          {choices
            .filter((c) => c.id !== section.id)
            .map((c) => (
              <SelectItem key={c.id} value={`S:${c.id}`}>
                Go to {c.label}
              </SelectItem>
            ))}
          <SelectItem value="SUBMIT">Submit form</SelectItem>
        </SelectContent>
      </Select>
    </div>
  )
}

/* ------------------------------------------------------------------ */

export interface FormBuilderProps {
  form: FormDraft
  accent?: Accent
  defaultActive?: number
  onChange?: (form: FormDraft) => void
  onStatusChange?: (status: SaveState) => void
  showToolbar?: boolean
  /** px from the viewport top where the desktop toolbar sticks (below your header). */
  stickyTop?: number
  className?: string
  /** Persist through the API (the editor). Without it, everything stays local (showcase). */
  sync?: QuestionSync
  /** The form being edited: enables "Import questions". */
  formId?: string
  /** Quiz forms: points and answer keys on each question. */
  quiz?: boolean
  /** Uploads an image (image blocks) and returns its URL. */
  onUploadImage?: (file: File) => Promise<string>
  /** Controlled form title/description (the editor shares them with its header). */
  header?: {
    title: string
    description: string
    onChange: (patch: { title?: string; description?: string }) => void
  }
  headerImageUrl?: string | null
}

const LOCAL_SECTION: SectionDraft = { id: "section-1", title: "", description: "", afterAction: "NEXT", targetSectionId: null }

/**
 * The Questions tab: editable header card, sections with their questions, one
 * active card, drag-to-reorder, the floating toolbar, autosave and Undo.
 */
function FormBuilder({
  form,
  accent = "violet",
  defaultActive = 0,
  onChange,
  onStatusChange,
  showToolbar = true,
  stickyTop = 80,
  className,
  sync,
  formId,
  quiz = false,
  onUploadImage,
  header,
  headerImageUrl,
}: FormBuilderProps) {
  const [localTitle, setLocalTitle] = React.useState(form.title)
  const [localDescription, setLocalDescription] = React.useState(form.description)
  const title = header?.title ?? localTitle
  const description = header?.description ?? localDescription
  const setTitle = (v: string) => (header ? header.onChange({ title: v }) : setLocalTitle(v))
  const setDescription = (v: string) => (header ? header.onChange({ description: v }) : setLocalDescription(v))

  const [sections, setSections] = React.useState<SectionDraft[]>(
    form.sections?.length ? form.sections : [LOCAL_SECTION]
  )
  const [questions, setQuestions] = React.useState<Question[]>(() =>
    form.questions.map((q) => (q.sectionId ? q : { ...q, sectionId: (form.sections?.[0] ?? LOCAL_SECTION).id }))
  )
  const [activeId, setActiveId] = React.useState<string | null>(form.questions[defaultActive]?.id ?? null)
  const [dragId, setDragId] = React.useState<string | null>(null)
  const [busy, setBusy] = React.useState(false)
  const [importOpen, setImportOpen] = React.useState(false)
  const focusTitleOf = React.useRef<string | null>(null)
  const titleInput = React.useRef<HTMLInputElement>(null)
  // Stable id so dnd-kit's aria-describedby matches between server and client.
  const dndId = React.useId()

  // Local mode only: fake an autosave signal ("saving", then "saved" after 800ms).
  const mounted = React.useRef(false)
  React.useEffect(() => {
    if (sync) return
    if (!mounted.current) {
      mounted.current = true
      return
    }
    onStatusChange?.("saving")
    onChange?.({ title, description, questions, sections })
    const t = setTimeout(() => onStatusChange?.("saved"), 800)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [title, description, questions, sections])

  React.useEffect(() => {
    if (focusTitleOf.current && focusTitleOf.current === activeId) {
      titleInput.current?.focus({ preventScroll: true })
      focusTitleOf.current = null
    }
  }, [activeId, questions])

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  )

  const sectionChoices: SectionChoice[] =
    sections.length > 1
      ? sections.map((s, i) => ({ id: s.id, label: `section ${i + 1}${s.title ? ` (${s.title})` : ""}` }))
      : []

  /** Keep the flat list grouped by section, in section order. */
  const grouped = (list: Question[], secs = sections) =>
    secs.flatMap((s) => list.filter((q) => q.sectionId === s.id))

  /** Run an API step; on failure show the error and leave the list as it was. */
  const withBusy = async (fn: () => Promise<void>, failMessage: string) => {
    if (busy) return
    setBusy(true)
    try {
      await fn()
    } catch (e) {
      toast.error(errorMessage(e, failMessage))
    } finally {
      setBusy(false)
    }
  }

  const insertAfter = (afterId: string | null, q: Question) => {
    setQuestions((list) => {
      const next = list.slice()
      const at = afterId ? next.findIndex((x) => x.id === afterId) + 1 : next.length
      next.splice(at, 0, q)
      return grouped(next)
    })
    focusTitleOf.current = q.id
    setActiveId(q.id)
  }

  /** Add after the active card, or at the end of `sectionId`. */
  const addItem = (type: QuestionType = "MULTIPLE_CHOICE", sectionId?: string) => {
    const active = questions.find((q) => q.id === activeId)
    const targetSection = sectionId ?? active?.sectionId ?? sections[sections.length - 1].id
    const inSection = questions.filter((q) => q.sectionId === targetSection)
    const after = !sectionId && active ? active : (inSection[inSection.length - 1] ?? null)
    if (!sync) {
      return insertAfter(after?.id ?? null, makeQuestion(type, { sectionId: targetSection }))
    }
    withBusy(async () => {
      const q = await sync.create(targetSection, after?.id ?? null, type)
      // An empty section has no question to follow: put it after the previous sections' questions.
      const anchor =
        after?.id ?? grouped(questions).filter((x) => sections.findIndex((s) => s.id === x.sectionId) < sections.findIndex((s) => s.id === targetSection)).at(-1)?.id ?? null
      insertAfter(anchor, q)
    }, "We couldn't add that. Try again.")
  }

  const duplicate = (q: Question) => {
    if (!sync) return insertAfter(q.id, { ...q, id: newId(), options: q.options.map((o) => ({ ...o, id: newId() })) })
    withBusy(async () => insertAfter(q.id, await sync.duplicate(q)), "We couldn't duplicate the question. Try again.")
  }

  const remove = (q: Question) => {
    const index = questions.findIndex((x) => x.id === q.id)
    const prev = questions[index - 1]
    const prevId = prev && prev.sectionId === q.sectionId ? prev.id : null
    setQuestions((list) => list.filter((x) => x.id !== q.id))
    setActiveId(questions[index + 1]?.id ?? questions[index - 1]?.id ?? null)

    const putBack = (restored: Question) => {
      setQuestions((list) => {
        const next = list.slice()
        const at = prevId ? next.findIndex((x) => x.id === prevId) + 1 : next.findIndex((x) => x.sectionId === q.sectionId)
        next.splice(at < 0 ? next.length : at, 0, restored)
        return grouped(next)
      })
      setActiveId(restored.id)
    }

    if (sync) {
      sync.remove(q).catch((e) => {
        putBack(q)
        toast.error(errorMessage(e, "We couldn't delete that. Try again."))
      })
    }
    toast(`${q.type === "TITLE_BLOCK" ? "Title" : q.type === "IMAGE_BLOCK" ? "Image" : "Question"} deleted`, {
      action: {
        label: "Undo",
        onClick: () => {
          if (!sync) return putBack(q)
          sync
            .restore(q, prevId)
            .then(putBack)
            .catch((e) => toast.error(errorMessage(e, "We couldn't restore it.")))
        },
      },
    })
  }

  /** Apply a new order; the moved card joins `sectionId`. */
  const reorderTo = (next: Question[], movedId: string, sectionId: string | undefined) => {
    const withSection = grouped(next.map((q) => (q.id === movedId && sectionId ? { ...q, sectionId } : q)))
    setQuestions(withSection)
    sync?.reorder(withSection)
  }

  const move = (id: string, dir: -1 | 1) => {
    const from = questions.findIndex((x) => x.id === id)
    const to = from + dir
    if (to < 0 || to >= questions.length) return
    reorderTo(arrayMove(questions, from, to), id, questions[to].sectionId)
  }

  const onDragStart = ({ active }: DragStartEvent) => setDragId(String(active.id))
  const onDragEnd = ({ active, over }: DragEndEvent) => {
    setDragId(null)
    if (!over || active.id === over.id) return
    const overQ = questions.find((x) => x.id === over.id)
    reorderTo(
      arrayMove(
        questions,
        questions.findIndex((x) => x.id === active.id),
        questions.findIndex((x) => x.id === over.id)
      ),
      String(active.id),
      overQ?.sectionId
    )
  }

  /* ---------------- Sections ---------------- */

  const updateSection = (id: string, patch: Partial<SectionDraft>) => {
    setSections((list) => list.map((s) => (s.id === id ? { ...s, ...patch } : s)))
    if (!sync) return
    const textOnly = Object.keys(patch).every((k) => k === "title" || k === "description")
    const body: Record<string, unknown> = { ...patch }
    if ("title" in patch) body.title = patch.title || null
    if ("description" in patch) body.description = patch.description || null
    sync.updateSection(id, body, textOnly)
  }

  /** Google Forms style: the new section starts below the active question. */
  const addSection = () => {
    const active = questions.find((q) => q.id === activeId)
    const after = active ? sections.find((s) => s.id === active.sectionId)! : sections[sections.length - 1]
    const inSection = questions.filter((q) => q.sectionId === after.id)
    const splitAt = active ? (inSection[inSection.findIndex((q) => q.id === active.id) + 1] ?? null) : null
    const moved = splitAt ? inSection.slice(inSection.findIndex((q) => q.id === splitAt.id)).map((q) => q.id) : []

    const place = (section: SectionDraft, movedIds: string[]) => {
      const nextSections = sections.slice()
      nextSections.splice(sections.findIndex((s) => s.id === after.id) + 1, 0, section)
      setSections(nextSections)
      setQuestions((list) =>
        grouped(
          list.map((q) => (movedIds.includes(q.id) ? { ...q, sectionId: section.id } : q)),
          nextSections
        )
      )
    }

    if (!sync) {
      return place({ id: newId(), title: "", description: "", afterAction: "NEXT", targetSectionId: null }, moved)
    }
    withBusy(async () => {
      const s = await sync.createSection(after.id, splitAt?.id ?? null)
      place(
        {
          id: s.id,
          title: s.title ?? "",
          description: s.description ?? "",
          afterAction: s.afterAction,
          targetSectionId: s.targetSectionId,
        },
        s.questions.map((q) => q.id)
      )
      toast("Section added")
    }, "We couldn't add a section. Try again.")
  }

  const deleteSection = (section: SectionDraft, mode: "merge" | "delete") => {
    const index = sections.findIndex((s) => s.id === section.id)
    const neighbour = sections[index - 1] ?? sections[index + 1]
    const apply = () => {
      const nextSections = sections
        .filter((s) => s.id !== section.id)
        // Anything that jumped to the deleted section now just continues.
        .map((s) => (s.targetSectionId === section.id ? { ...s, afterAction: "NEXT" as const, targetSectionId: null } : s))
      setSections(nextSections)
      setQuestions((list) =>
        grouped(
          list
            .filter((q) => mode === "merge" || q.sectionId !== section.id)
            .map((q) => ({
              ...q,
              sectionId: q.sectionId === section.id ? neighbour.id : q.sectionId,
              optionNav: Object.fromEntries(
                Object.entries(q.optionNav).filter(([, nav]) => nav.targetSectionId !== section.id)
              ),
            })),
          nextSections
        )
      )
    }
    if (!sync) return apply()
    withBusy(async () => {
      await sync.deleteSection(section.id, mode)
      apply()
      toast(mode === "merge" ? "Section deleted. Its questions moved up." : "Section and its questions deleted")
    }, "We couldn't delete the section. Try again.")
  }

  const dragged = questions.find((q) => q.id === dragId)
  const total = sections.length

  const cardProps = (q: Question, i: number) => ({
    question: q,
    index: i,
    active: q.id === activeId,
    accent,
    quiz,
    sections: sectionChoices,
    onUploadImage,
    onActivate: () => setActiveId(q.id),
    onChange: (next: Question) => {
      setQuestions((list) => list.map((x) => (x.id === q.id ? next : x)))
      sync?.queue(next)
    },
    onDuplicate: () => duplicate(q),
    onDelete: () => remove(q),
    onMove: (dir: -1 | 1) => move(q.id, dir),
    titleRef: q.id === activeId ? titleInput : undefined,
  })

  return (
    <div data-accent={accent} className={cn("relative mx-auto w-full max-w-editor", className)}>
      <div className="flex flex-col gap-3">
        <FormHeaderCard
          title={title}
          description={description}
          accent={accent}
          imageUrl={headerImageUrl}
          badge={total > 1 ? `Section 1 of ${total}` : undefined}
          onChange={(patch) => {
            if (patch.title !== undefined) setTitle(patch.title)
            if (patch.description !== undefined) setDescription(patch.description)
          }}
        />

        <DndContext
          id={dndId}
          sensors={sensors}
          collisionDetection={closestCenter}
          onDragStart={onDragStart}
          onDragEnd={onDragEnd}
          onDragCancel={() => setDragId(null)}
        >
          <SortableContext items={questions.map((q) => q.id)} strategy={verticalListSortingStrategy}>
            {sections.map((s, si) => {
              const inSection = questions.filter((q) => q.sectionId === s.id)
              return (
                <React.Fragment key={s.id}>
                  {si > 0 ? (
                    <SectionHeaderCard
                      section={s}
                      index={si}
                      total={total}
                      questionCount={inSection.length}
                      onChange={(patch) => updateSection(s.id, patch)}
                      onDelete={(mode) => deleteSection(s, mode)}
                    />
                  ) : null}
                  {inSection.map((q) => (
                    <SortableQuestion key={q.id} {...cardProps(q, questions.indexOf(q))} />
                  ))}
                  {inSection.length === 0 ? (
                    <div className="flex flex-col items-center gap-2 rounded-lg border border-dashed bg-card px-6 py-8 text-center text-sm text-muted-foreground">
                      {total > 1 ? "This section has no questions yet." : "No questions yet."}
                      <Button variant="outline" size="sm" disabled={busy} onClick={() => addItem("MULTIPLE_CHOICE", s.id)}>
                        <PlusIcon data-icon="inline-start" />
                        Add question
                      </Button>
                    </div>
                  ) : null}
                  {total > 1 ? (
                    <AfterSection
                      section={s}
                      index={si}
                      choices={sectionChoices}
                      onChange={(patch) => updateSection(s.id, patch)}
                    />
                  ) : null}
                </React.Fragment>
              )
            })}
          </SortableContext>
          <DragOverlay dropAnimation={{ duration: 250 }}>
            {dragged ? (
              <QuestionCard question={dragged} onChange={() => {}} accent={accent} quiz={quiz} className="shadow-md" />
            ) : null}
          </DragOverlay>
        </DndContext>
      </div>

      {showToolbar ? (
        <>
          {/* Desktop: sticks beside the cards. Phone: fixed to the bottom. */}
          <div className="absolute top-0 -right-16 hidden h-full lg:block">
            <FloatingToolbar
              className="sticky"
              style={{ top: stickyTop }}
              onAddQuestion={() => addItem()}
              onImport={sync && formId ? () => setImportOpen(true) : undefined}
              onAddTitle={() => addItem("TITLE_BLOCK")}
              onAddImage={() => addItem("IMAGE_BLOCK")}
              onAddSection={addSection}
            />
          </div>
          <div className="fixed inset-x-0 bottom-4 z-30 flex justify-center lg:hidden">
            <FloatingToolbar
              orientation="horizontal"
              onAddQuestion={() => addItem()}
              onImport={sync && formId ? () => setImportOpen(true) : undefined}
              onAddTitle={() => addItem("TITLE_BLOCK")}
              onAddImage={() => addItem("IMAGE_BLOCK")}
              onAddSection={addSection}
            />
          </div>
        </>
      ) : null}

      {sync && formId ? (
        <ImportQuestionsDialog
          open={importOpen}
          onOpenChange={setImportOpen}
          formId={formId}
          onImport={async (sourceFormId, ids) => {
            const active = questions.find((q) => q.id === activeId)
            const sectionId = active?.sectionId ?? sections[sections.length - 1].id
            const imported = await sync.importQuestions(sourceFormId, ids, sectionId)
            setQuestions((list) => grouped([...list, ...imported]))
            toast(`${imported.length} ${imported.length === 1 ? "question" : "questions"} imported`)
          }}
        />
      ) : null}
    </div>
  )
}

export { FormBuilder }
