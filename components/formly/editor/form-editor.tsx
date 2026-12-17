"use client"

import * as React from "react"
import Link from "next/link"
import { usePathname, useRouter } from "next/navigation"
import {
  ArrowLeftIcon,
  CopyIcon,
  EllipsisVerticalIcon,
  EyeIcon,
  FileTextIcon,
  ImageIcon,
  PaletteIcon,
  PrinterIcon,
  SendIcon,
  Trash2Icon,
} from "lucide-react"
import { toast } from "sonner"

import { ConfirmDialog } from "@/components/formly/confirm-dialog"
import type { Accent } from "@/components/formly/form-data"
import { SaveStatus, type SaveState } from "@/components/formly/save-status"
import { ShareDialog } from "@/components/formly/share-dialog"
import { ThemePicker } from "@/components/formly/theme-picker"
import { UserMenu, type FormlyUser } from "@/components/formly/user-menu"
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
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Spinner } from "@/components/ui/spinner"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { api, errorMessage } from "@/lib/api-client"
import type { FormFont } from "@/lib/form-theme"
import { cn } from "@/lib/utils"

export type { FormFont }

/** Form settings as GET /api/forms/[id] returns them. */
export interface FormSettings {
  acceptingResponses: boolean
  closedMessage: string | null
  collectEmails: boolean
  limitOneResponse: boolean
  allowEditAfterSubmit: boolean
  showProgressBar: boolean
  shuffleQuestions: boolean
  requiredByDefault: boolean
  confirmationMessage: string
  showSubmitAnother: boolean
  isQuiz: boolean
  quizSettings: {
    releaseGrade?: "immediate" | "manual"
    showMissed?: boolean
    showCorrect?: boolean
    showPoints?: boolean
  } | null
}

/** Everything the editor needs, loaded on the server by the editor layout. */
export interface EditorForm {
  id: string
  publicId: string
  title: string
  description: string
  accent: Accent
  font: FormFont
  headerImageUrl: string | null
  settings: FormSettings
  responseCount: number
  role: "owner" | "editor"
}

type FormPatch = {
  title?: string
  description?: string | null
  theme?: { color?: Accent; font?: FormFont; headerImageUrl?: string | null }
  settings?: Partial<FormSettings>
}

interface FormEditorState {
  formId: string
  publicId: string
  publicLink: string
  role: "owner" | "editor"
  user: FormlyUser
  name: string
  setName: (name: string) => void
  description: string
  setDescription: (description: string) => void
  accent: Accent
  setAccent: (accent: Accent) => void
  font: FormFont
  setFont: (font: FormFont) => void
  headerImageUrl: string | null
  setHeaderImageUrl: (url: string | null) => void
  /** Upload an image for this form (POST /api/forms/[id]/images); returns its URL. */
  uploadImage: (file: File) => Promise<string>
  settings: FormSettings
  updateSettings: (patch: Partial<FormSettings>) => void
  responseCount: number
  setQuestionStatus: (status: SaveState) => void
  openShare: () => void
}

const FormEditorContext = React.createContext<FormEditorState | null>(null)

export function useFormEditor() {
  const ctx = React.useContext(FormEditorContext)
  if (!ctx) throw new Error("useFormEditor must be used inside <FormEditorProvider>")
  return ctx
}

/** Merge two PATCH bodies, deeply for theme and settings. */
function mergePatch(a: FormPatch, b: FormPatch): FormPatch {
  return {
    ...a,
    ...b,
    ...((a.theme || b.theme) && { theme: { ...a.theme, ...b.theme } }),
    ...((a.settings || b.settings) && { settings: { ...a.settings, ...b.settings } }),
  }
}

/**
 * Saves form-level changes with PATCH /api/forms/[id]. Typing is debounced;
 * switches and pickers save at once. Changes made while a save is running are
 * merged and sent right after it.
 */
function useFormPatcher(formId: string, onStatus: (s: SaveState) => void) {
  const pending = React.useRef<FormPatch>({})
  const timer = React.useRef<ReturnType<typeof setTimeout>>(undefined)
  const inFlight = React.useRef<Promise<void> | null>(null)

  const send = React.useCallback(async () => {
    clearTimeout(timer.current)
    timer.current = undefined
    if (inFlight.current) await inFlight.current
    const body = pending.current
    if (!Object.keys(body).length) return
    pending.current = {}
    onStatus("saving")
    inFlight.current = api(`/api/forms/${formId}`, { method: "PATCH", body })
      .then(() => {
        if (!timer.current && !Object.keys(pending.current).length) onStatus("saved")
      })
      .catch((e) => {
        onStatus("error")
        toast.error(errorMessage(e, "Changes didn't save. Check your connection."))
      })
      .finally(() => {
        inFlight.current = null
      })
    await inFlight.current
  }, [formId, onStatus])

  const patch = React.useCallback(
    (body: FormPatch, debounce = false) => {
      pending.current = mergePatch(pending.current, body)
      onStatus("saving")
      clearTimeout(timer.current)
      if (debounce) timer.current = setTimeout(send, 700)
      else void send()
    },
    [onStatus, send]
  )

  return patch
}

/* ------------------------------------------------------------------ */
/* Header pieces                                                       */
/* ------------------------------------------------------------------ */

function HeaderIconButton({
  label,
  children,
  ...props
}: React.ComponentProps<typeof Button> & { label: string }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button variant="ghost" size="icon" aria-label={label} {...props}>
          {children}
        </Button>
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  )
}

function ThemeDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const { accent, setAccent, headerImageUrl, setHeaderImageUrl, uploadImage } = useFormEditor()
  const input = React.useRef<HTMLInputElement>(null)
  const [uploading, setUploading] = React.useState(false)

  const pick = async (file: File | undefined) => {
    if (!file) return
    setUploading(true)
    try {
      setHeaderImageUrl(await uploadImage(file))
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "The image didn't upload. Try again.")
    } finally {
      setUploading(false)
      if (input.current) input.current.value = ""
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-110">
        <DialogHeader>
          <DialogTitle>Theme</DialogTitle>
          <DialogDescription>
            The colour shows on this form&apos;s header, active question and Submit button.
          </DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-2">
          <span className="text-sm font-medium">Colour</span>
          <ThemePicker value={accent} onValueChange={setAccent} />
        </div>
        <div className="flex flex-col gap-2">
          <span className="text-sm font-medium">Header image</span>
          <input
            ref={input}
            type="file"
            accept="image/png,image/jpeg,image/gif,image/webp"
            className="sr-only"
            tabIndex={-1}
            aria-hidden="true"
            onChange={(e) => pick(e.target.files?.[0])}
          />
          {headerImageUrl ? (
            // eslint-disable-next-line @next/next/no-img-element -- owner-uploaded image on the Blob host
            <img src={headerImageUrl} alt="" className="h-28 w-full rounded-md border object-cover" />
          ) : null}
          <div className="flex gap-2">
            <Button variant="outline" size="sm" disabled={uploading} onClick={() => input.current?.click()}>
              {uploading ? <Spinner data-icon="inline-start" /> : <ImageIcon data-icon="inline-start" />}
              {headerImageUrl ? "Replace image" : "Choose image"}
            </Button>
            {headerImageUrl ? (
              <Button variant="ghost" size="sm" onClick={() => setHeaderImageUrl(null)}>
                Remove
              </Button>
            ) : null}
          </div>
          <p className="text-xs text-muted-foreground">PNG, JPG, GIF or WebP, up to 5 MB. Wide images work best.</p>
        </div>
        <DialogFooter>
          <DialogClose asChild>
            <Button>Done</Button>
          </DialogClose>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

const TABS = [
  { seg: "edit", label: "Questions" },
  { seg: "responses", label: "Responses" },
  { seg: "settings", label: "Settings" },
] as const

function EditorHeader({
  status,
  shareOpen,
  setShareOpen,
}: {
  status: SaveState
  shareOpen: boolean
  setShareOpen: (o: boolean) => void
}) {
  const { formId, publicLink, role, user, name, setName, responseCount } = useFormEditor()
  const pathname = usePathname()
  const router = useRouter()
  const [themeOpen, setThemeOpen] = React.useState(false)
  const [deleteOpen, setDeleteOpen] = React.useState(false)
  const onQuestions = pathname.endsWith("/edit")

  const makeCopy = async () => {
    try {
      const copy = await api<{ id: string; title: string }>(`/api/forms/${formId}/duplicate`, { method: "POST" })
      toast(`“${copy.title}” created`)
      router.push(`/forms/${copy.id}/edit`)
    } catch (e) {
      toast.error(errorMessage(e, "We couldn't copy the form. Try again."))
    }
  }

  const deleteForm = async () => {
    try {
      await api(`/api/forms/${formId}`, { method: "DELETE" })
      toast(`“${name}” deleted`)
      router.replace("/dashboard")
      router.refresh()
    } catch (e) {
      toast.error(errorMessage(e, "We couldn't delete the form. Try again."))
    }
  }

  return (
    <header className="sticky top-0 z-40 border-b bg-background print:hidden">
      <div className="flex min-h-header flex-wrap items-center gap-3 px-3 py-2">
        <HeaderIconButton label="Back to dashboard" asChild>
          <Link href="/dashboard">
            <ArrowLeftIcon />
          </Link>
        </HeaderIconButton>
        <span
          aria-hidden="true"
          className="grid size-8 flex-none place-items-center rounded-lg bg-form-accent text-on-form-accent"
        >
          <FileTextIcon className="size-4" />
        </span>
        <div className="flex min-w-0 flex-[1_1_200px] flex-col">
          <label htmlFor="form-name" className="sr-only">
            Form name
          </label>
          <input
            id="form-name"
            value={name}
            placeholder="Untitled form"
            onChange={(e) => setName(e.target.value)}
            className="w-full max-w-90 rounded-sm border-b border-transparent bg-transparent text-base leading-[22px] font-semibold outline-none hover:border-border focus:border-form-accent"
          />
          <SaveStatus status={status} />
        </div>
        <div className="flex items-center gap-1">
          {onQuestions ? (
            <HeaderIconButton label="Customize theme" onClick={() => setThemeOpen(true)}>
              <PaletteIcon />
            </HeaderIconButton>
          ) : null}
          <HeaderIconButton label="Preview" asChild>
            <Link href={`/forms/${formId}/preview`}>
              <EyeIcon />
            </Link>
          </HeaderIconButton>
          <Button className="ml-1" onClick={() => setShareOpen(true)}>
            <SendIcon data-icon="inline-start" />
            Send
          </Button>
          <DropdownMenu modal={false}>
            <Tooltip>
              <TooltipTrigger asChild>
                <DropdownMenuTrigger asChild>
                  <Button variant="ghost" size="icon" aria-label="More form actions">
                    <EllipsisVerticalIcon />
                  </Button>
                </DropdownMenuTrigger>
              </TooltipTrigger>
              <TooltipContent>More</TooltipContent>
            </Tooltip>
            <DropdownMenuContent align="end" className="w-55">
              <DropdownMenuGroup>
                <DropdownMenuItem onSelect={makeCopy}>
                  <CopyIcon />
                  Make a copy
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={() => window.print()}>
                  <PrinterIcon />
                  Print
                </DropdownMenuItem>
              </DropdownMenuGroup>
              {role === "owner" ? (
                <>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem variant="destructive" onSelect={() => setDeleteOpen(true)}>
                    <Trash2Icon />
                    Delete form
                  </DropdownMenuItem>
                </>
              ) : null}
            </DropdownMenuContent>
          </DropdownMenu>
          <UserMenu user={user} />
        </div>
      </div>

      <nav aria-label="Form views" className="flex justify-center pb-2.5">
        <div className="inline-flex h-9 items-center rounded-lg bg-muted p-[3px] text-muted-foreground">
          {TABS.map((t) => {
            const href = `/forms/${formId}/${t.seg}`
            const current = pathname === href
            return (
              <Link
                key={t.seg}
                href={href}
                aria-current={current ? "page" : undefined}
                className={cn(
                  "inline-flex h-full items-center gap-1.5 rounded-md px-3 text-sm font-medium transition-[color,box-shadow] outline-none hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50",
                  current && "bg-background text-foreground shadow-sm dark:bg-input/30"
                )}
              >
                {t.label}
                {t.seg === "responses" && responseCount ? (
                  <Badge variant="secondary" className="px-1.5 tabular-nums">
                    {responseCount}
                  </Badge>
                ) : null}
              </Link>
            )
          })}
        </div>
      </nav>

      <ThemeDialog open={themeOpen} onOpenChange={setThemeOpen} />
      <ShareDialog
        open={shareOpen}
        onOpenChange={setShareOpen}
        formId={formId}
        link={publicLink}
        currentUser={user}
        canManage={role === "owner"}
      />
      <ConfirmDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        title={`Delete “${name}”?`}
        description={`This removes the form${responseCount ? ` and its ${responseCount} responses` : ""}. You can't undo this.`}
        confirmLabel="Delete form"
        onConfirm={deleteForm}
      />
    </header>
  )
}

/* ------------------------------------------------------------------ */

const RANK: Record<SaveState, number> = { saved: 0, saving: 1, offline: 2, error: 3 }

/** Wraps the Questions, Responses and Settings tabs with the shared editor header. */
function FormEditorProvider({
  form,
  user,
  children,
}: {
  form: EditorForm
  user: FormlyUser
  children: React.ReactNode
}) {
  const [name, setNameState] = React.useState(form.title)
  const [description, setDescriptionState] = React.useState(form.description)
  const [accent, setAccentState] = React.useState<Accent>(form.accent)
  const [font, setFontState] = React.useState<FormFont>(form.font)
  const [headerImageUrl, setHeaderImageState] = React.useState(form.headerImageUrl)
  const [settings, setSettings] = React.useState(form.settings)
  const [formStatus, setFormStatus] = React.useState<SaveState>("saved")
  const [questionStatus, setQuestionStatus] = React.useState<SaveState>("saved")
  const [online, setOnline] = React.useState(true)
  const [shareOpen, setShareOpen] = React.useState(false)
  const [origin, setOrigin] = React.useState("")
  const patch = useFormPatcher(form.id, setFormStatus)

  React.useEffect(() => {
    // The public link needs the browser's origin; read it after mount.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setOrigin(window.location.origin)
    const off = () => setOnline(false)
    const on = () => setOnline(true)
    window.addEventListener("offline", off)
    window.addEventListener("online", on)
    return () => {
      window.removeEventListener("offline", off)
      window.removeEventListener("online", on)
    }
  }, [])

  const status: SaveState = !online
    ? "offline"
    : RANK[formStatus] >= RANK[questionStatus]
      ? formStatus
      : questionStatus

  const value: FormEditorState = {
    formId: form.id,
    publicId: form.publicId,
    publicLink: `${origin}/f/${form.publicId}`,
    role: form.role,
    user,
    name,
    setName: (title) => {
      setNameState(title)
      patch({ title: title.trim() || "Untitled form" }, true)
    },
    description,
    setDescription: (d) => {
      setDescriptionState(d)
      patch({ description: d || null }, true)
    },
    accent,
    setAccent: (a) => {
      setAccentState(a)
      patch({ theme: { color: a } })
    },
    font,
    setFont: (f) => {
      setFontState(f)
      patch({ theme: { font: f } })
    },
    settings,
    updateSettings: (s) => {
      setSettings((prev) => ({ ...prev, ...s }))
      const textOnly = Object.keys(s).every((k) => k === "confirmationMessage" || k === "closedMessage")
      patch({ settings: s }, textOnly)
    },
    responseCount: form.responseCount,
    setQuestionStatus,
    openShare: () => setShareOpen(true),
    headerImageUrl,
    setHeaderImageUrl: (url) => {
      setHeaderImageState(url)
      patch({ theme: { headerImageUrl: url } })
    },
    uploadImage: async (file) => {
      const data = new FormData()
      data.set("file", file)
      const res = await fetch(`/api/forms/${form.id}/images`, { method: "POST", body: data }).catch(() => null)
      const json = await res?.json().catch(() => null)
      if (!res?.ok) throw new Error(json?.error?.message ?? "The image didn't upload. Try again.")
      return json.url as string
    },
  }

  return (
    <FormEditorContext.Provider value={value}>
      <div data-accent={accent} className="flex min-h-svh flex-col bg-background">
        <EditorHeader status={status} shareOpen={shareOpen} setShareOpen={setShareOpen} />
        <main className="flex-1 bg-muted px-4 pt-6 pb-24">{children}</main>
      </div>
    </FormEditorContext.Provider>
  )
}

export { FormEditorProvider }
