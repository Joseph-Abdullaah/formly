"use client"

import * as React from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import {
  CopyIcon,
  EllipsisVerticalIcon,
  ExternalLinkIcon,
  LayoutGridIcon,
  ListIcon,
  PlusIcon,
  Trash2Icon,
} from "lucide-react"
import { toast } from "sonner"

import { AppHeader } from "@/components/formly/app-header"
import { ConfirmDialog } from "@/components/formly/confirm-dialog"
import { FormCard, FormThumb } from "@/components/formly/form-card"
import type { Accent } from "@/components/formly/form-data"
import type { FormlyUser } from "@/components/formly/user-menu"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Skeleton } from "@/components/ui/skeleton"
import { Spinner } from "@/components/ui/spinner"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { api, errorMessage } from "@/lib/api-client"

/** One row of GET /api/forms, shaped on the server for the dashboard. */
export interface DashboardForm {
  id: string
  title: string
  accent: Accent
  /** Pre-formatted on the server, e.g. "2 hours ago". */
  edited: string
  responses: number
  status?: "closed" | "quiz"
  role: "owner" | "editor"
  updatedAt: string
  lastOpenedAt: string | null
}

/** Template tiles: the server builds the starter questions (lib/templates.ts). */
const TEMPLATES: { key: string; name: string; accent: Accent }[] = [
  { key: "event-registration", name: "Event registration", accent: "blue" },
  { key: "feedback-survey", name: "Feedback survey", accent: "emerald" },
  { key: "quiz", name: "Quiz", accent: "amber" },
  { key: "contact-information", name: "Contact information", accent: "rose" },
  { key: "course-evaluation", name: "Course evaluation", accent: "slate" },
]

type Sort = "updated" | "opened" | "title"
type View = "grid" | "list"

/** POST /api/forms, then open the new form in the editor. */
function useCreateForm() {
  const router = useRouter()
  const [creating, setCreating] = React.useState<string | null>(null)
  /** Blank form, or one built from a template key. */
  const create = async (template?: string) => {
    if (creating) return
    setCreating(template ?? "blank")
    try {
      const form = await api<{ id: string }>("/api/forms", { method: "POST", body: template ? { template } : {} })
      router.push(`/forms/${form.id}/edit`)
    } catch (e) {
      setCreating(null)
      toast.error(errorMessage(e, "We couldn't create the form. Try again."))
    }
  }
  return { creating, create }
}

/* ------------------------------------------------------------------ */

function NewFormBand({ creating, create }: ReturnType<typeof useCreateForm>) {
  const tile =
    "group flex flex-col gap-2 rounded-xl text-left outline-none disabled:cursor-wait disabled:opacity-60"
  return (
    <section aria-labelledby="new-form" className="bg-muted px-4 pt-6 pb-8 sm:px-6">
      <div className="mx-auto flex max-w-dashboard flex-col gap-4">
        <h2 id="new-form" className="text-base font-semibold">
          Start a new form
        </h2>
        <div className="grid grid-cols-[repeat(auto-fill,minmax(140px,1fr))] gap-4 sm:grid-cols-[repeat(auto-fill,minmax(160px,1fr))]">
          <button type="button" className={tile} disabled={!!creating} onClick={() => create()}>
            <span className="grid h-33 place-items-center rounded-xl border-[1.5px] border-dashed bg-card text-muted-foreground transition-colors group-hover:border-ring group-focus-visible:ring-[3px] group-focus-visible:ring-ring/50">
              {creating === "blank" ? (
                <Spinner className="size-6" />
              ) : (
                <PlusIcon aria-hidden="true" className="size-8 stroke-[1.5]" />
              )}
            </span>
            <span className="text-sm font-medium">Blank form</span>
          </button>
          {TEMPLATES.map((t) => (
            <button
              key={t.name}
              type="button"
              data-accent={t.accent}
              className={tile}
              disabled={!!creating}
              onClick={() => create(t.key)}
            >
              <FormThumb className="w-full rounded-xl border transition-colors group-hover:border-ring group-focus-visible:ring-[3px] group-focus-visible:ring-ring/50" />
              <span className="flex items-center gap-2 text-sm font-medium">
                {creating === t.key ? <Spinner className="size-3.5" /> : null}
                {t.name}
              </span>
            </button>
          ))}
        </div>
      </div>
    </section>
  )
}

function FormsListTable({
  forms,
  onDuplicate,
  onDelete,
}: {
  forms: DashboardForm[]
  onDuplicate: (f: DashboardForm) => void
  onDelete: (f: DashboardForm) => void
}) {
  const [deleting, setDeleting] = React.useState<DashboardForm | null>(null)
  return (
    <div className="overflow-hidden rounded-xl border bg-card">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead className="pl-5">Title</TableHead>
            <TableHead>Responses</TableHead>
            <TableHead className="hidden sm:table-cell">Last edited</TableHead>
            <TableHead className="hidden md:table-cell">Owner</TableHead>
            <TableHead className="w-14">
              <span className="sr-only">Actions</span>
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {forms.map((f) => (
            <TableRow key={f.id}>
              <TableCell className="pl-5">
                <Link
                  href={`/forms/${f.id}/edit`}
                  data-accent={f.accent}
                  className="inline-flex items-center gap-2.5 font-medium underline-offset-4 hover:underline"
                >
                  <span aria-hidden="true" className="size-2.5 rounded-[3px] bg-form-accent" />
                  {f.title}
                </Link>
              </TableCell>
              <TableCell className="tabular-nums">{f.responses || "–"}</TableCell>
              <TableCell className="hidden text-muted-foreground sm:table-cell">{f.edited}</TableCell>
              <TableCell className="hidden text-muted-foreground md:table-cell">
                {f.role === "owner" ? "me" : "shared with me"}
              </TableCell>
              <TableCell className="text-right">
                <DropdownMenu modal={false}>
                  <DropdownMenuTrigger asChild>
                    <Button variant="ghost" size="icon-sm" aria-label={`More actions for ${f.title}`}>
                      <EllipsisVerticalIcon />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="w-50">
                    <DropdownMenuGroup>
                      <DropdownMenuItem onSelect={() => onDuplicate(f)}>
                        <CopyIcon />
                        Duplicate
                      </DropdownMenuItem>
                      <DropdownMenuItem asChild>
                        <a href={`/forms/${f.id}/edit`} target="_blank" rel="noreferrer">
                          <ExternalLinkIcon />
                          Open in new tab
                        </a>
                      </DropdownMenuItem>
                    </DropdownMenuGroup>
                    {f.role === "owner" ? (
                      <>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem variant="destructive" onSelect={() => setDeleting(f)}>
                          <Trash2Icon />
                          Delete
                        </DropdownMenuItem>
                      </>
                    ) : null}
                  </DropdownMenuContent>
                </DropdownMenu>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(o) => !o && setDeleting(null)}
        title={`Delete “${deleting?.title ?? ""}”?`}
        description={`This removes the form${deleting?.responses ? ` and its ${deleting.responses} responses` : ""}. You can't undo this.`}
        confirmLabel="Delete form"
        onConfirm={() => deleting && onDelete(deleting)}
      />
    </div>
  )
}

/** Skeleton cards while the dashboard loads (also used by app/dashboard/loading.tsx). */
export function LoadingGrid() {
  return (
    <div
      aria-busy="true"
      aria-label="Loading your forms"
      className="grid grid-cols-[repeat(auto-fill,minmax(208px,1fr))] gap-5"
    >
      {Array.from({ length: 8 }, (_, i) => (
        <div key={i} className="overflow-hidden rounded-xl border bg-card">
          <Skeleton className="h-33 rounded-none" />
          <div className="flex flex-col gap-2.5 px-4 py-3.5">
            <Skeleton className="h-3.5 w-3/4" />
            <Skeleton className="h-3 w-2/5" />
          </div>
        </div>
      ))}
    </div>
  )
}

/** First-run dashboard: no forms yet. */
function DashboardEmpty({ creating, create }: ReturnType<typeof useCreateForm>) {
  return (
    <main className="grid flex-1 place-items-center px-4 py-12">
      <section aria-labelledby="empty-title" className="flex max-w-130 flex-col items-center gap-4 text-center">
        <div
          aria-hidden="true"
          className="flex w-44 flex-col items-start gap-2.5 rounded-xl border border-dashed border-input bg-muted px-5.5 py-6"
        >
          <span className="h-3.5 w-full rounded-full bg-input" />
          <span className="h-3.5 w-2/3 rounded-full bg-input" />
          <span className="size-3.5 rounded-full bg-input" />
        </div>
        <h1 id="empty-title" className="mt-2 text-2xl font-semibold">
          No forms yet
        </h1>
        <p className="text-[15px] leading-6 text-muted-foreground">
          Start from a blank form or a template. Everything you write saves automatically.
        </p>
        <div className="mt-2 flex flex-wrap justify-center gap-3">
          <Button size="lg" disabled={!!creating} onClick={() => create()}>
            {creating === "blank" ? <Spinner data-icon="inline-start" /> : <PlusIcon data-icon="inline-start" />}
            Blank form
          </Button>
          <Button size="lg" variant="outline" disabled={!!creating} onClick={() => create("event-registration")}>
            {creating === "event-registration" ? <Spinner data-icon="inline-start" /> : null}
            Event registration
          </Button>
        </div>
      </section>
    </main>
  )
}

export interface DashboardViewProps {
  user: FormlyUser
  forms: DashboardForm[]
}

/** The signed-in dashboard: new-form band, then the user's forms as a grid or list. */
function DashboardView({ user, forms: serverForms }: DashboardViewProps) {
  const router = useRouter()
  const creator = useCreateForm()
  const [forms, setForms] = React.useState(serverForms)
  const [q, setQ] = React.useState("")
  const [sort, setSort] = React.useState<Sort>("updated")
  const [view, setView] = React.useState<View>("grid")

  // Take fresh server data after router.refresh().
  const [lastServerForms, setLastServerForms] = React.useState(serverForms)
  if (serverForms !== lastServerForms) {
    setLastServerForms(serverForms)
    setForms(serverForms)
  }

  const query = q.trim().toLowerCase()
  const time = (s: string | null) => (s ? new Date(s).getTime() : 0)
  const shown = forms
    .filter((f) => !query || f.title.toLowerCase().includes(query))
    .sort((a, b) =>
      sort === "title"
        ? a.title.localeCompare(b.title)
        : sort === "opened"
          ? time(b.lastOpenedAt) - time(a.lastOpenedAt)
          : time(b.updatedAt) - time(a.updatedAt)
    )

  const rename = async (f: DashboardForm, title: string) => {
    setForms((list) => list.map((x) => (x.id === f.id ? { ...x, title } : x)))
    try {
      await api(`/api/forms/${f.id}`, { method: "PATCH", body: { title } })
      toast(`Renamed to “${title}”`)
      router.refresh()
    } catch (e) {
      setForms((list) => list.map((x) => (x.id === f.id ? { ...x, title: f.title } : x)))
      toast.error(errorMessage(e, "We couldn't rename the form. Try again."))
    }
  }

  const duplicate = async (f: DashboardForm) => {
    try {
      await api(`/api/forms/${f.id}/duplicate`, { method: "POST" })
      toast(`“${f.title}” duplicated`)
      router.refresh()
    } catch (e) {
      toast.error(errorMessage(e, "We couldn't duplicate the form. Try again."))
    }
  }

  const remove = async (f: DashboardForm) => {
    setForms((list) => list.filter((x) => x.id !== f.id))
    try {
      await api(`/api/forms/${f.id}`, { method: "DELETE" })
      toast(`“${f.title}” deleted`)
      router.refresh()
    } catch (e) {
      setForms(serverForms)
      toast.error(errorMessage(e, "We couldn't delete the form. Try again."))
    }
  }

  return (
    <div className="flex min-h-svh flex-col bg-background">
      <AppHeader user={user} searchValue={q} onSearchChange={setQ} />

      {forms.length === 0 ? (
        <DashboardEmpty {...creator} />
      ) : (
        <>
          <NewFormBand {...creator} />
          <main className="flex-1 px-4 pt-8 pb-12 sm:px-6">
            <div className="mx-auto flex max-w-dashboard flex-col gap-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h1 className="text-2xl font-semibold">
                  {query ? `Results for “${q.trim()}”` : "Recent forms"}
                </h1>
                <div className="flex items-center gap-2">
                  <Select value={sort} onValueChange={(v) => setSort(v as Sort)}>
                    <SelectTrigger aria-label="Sort forms" className="w-43">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent align="end">
                      <SelectItem value="updated">Last modified</SelectItem>
                      <SelectItem value="opened">Last opened</SelectItem>
                      <SelectItem value="title">Title A–Z</SelectItem>
                    </SelectContent>
                  </Select>
                  <ToggleGroup
                    type="single"
                    variant="outline"
                    value={view}
                    onValueChange={(v) => v && setView(v as View)}
                    aria-label="View"
                  >
                    <ToggleGroupItem value="grid" aria-label="Grid view">
                      <LayoutGridIcon />
                    </ToggleGroupItem>
                    <ToggleGroupItem value="list" aria-label="List view">
                      <ListIcon />
                    </ToggleGroupItem>
                  </ToggleGroup>
                </div>
              </div>

              {shown.length === 0 ? (
                <div className="rounded-xl border border-dashed px-4 py-12 text-center">
                  <p className="text-sm font-medium">No forms match “{q.trim()}”</p>
                  <p className="mt-1 text-sm text-muted-foreground">
                    Check the spelling or search for a different word.
                  </p>
                  <Button variant="outline" size="sm" className="mt-4" onClick={() => setQ("")}>
                    Clear search
                  </Button>
                </div>
              ) : view === "grid" ? (
                <div className="grid grid-cols-[repeat(auto-fill,minmax(208px,1fr))] gap-5">
                  {shown.map((f) => (
                    <FormCard
                      key={f.id}
                      title={f.title}
                      accent={f.accent}
                      edited={`Edited ${f.edited}`}
                      responses={f.responses}
                      status={f.status}
                      href={`/forms/${f.id}/edit`}
                      onRename={(title) => rename(f, title)}
                      onDuplicate={() => duplicate(f)}
                      onOpenInNewTab={() => window.open(`/forms/${f.id}/edit`, "_blank", "noopener")}
                      onDelete={f.role === "owner" ? () => remove(f) : undefined}
                    />
                  ))}
                </div>
              ) : (
                <FormsListTable forms={shown} onDuplicate={duplicate} onDelete={remove} />
              )}
            </div>
          </main>
        </>
      )}
    </div>
  )
}

export { DashboardView }
