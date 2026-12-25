"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import {
  ChevronLeftIcon,
  ChevronRightIcon,
  DownloadIcon,
  EllipsisVerticalIcon,
  InboxIcon,
  SendIcon,
  Trash2Icon,
} from "lucide-react"
import { toast } from "sonner"

import { ConfirmDialog } from "@/components/formly/confirm-dialog"
import { useFormEditor } from "@/components/formly/editor/form-editor"
import { GradingPanel } from "@/components/formly/editor/grading-panel"
import { ResponseSummaryCard } from "@/components/formly/response-summary-card"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty"
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Spinner } from "@/components/ui/spinner"
import { Switch } from "@/components/ui/switch"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Textarea } from "@/components/ui/textarea"
import { api, errorMessage } from "@/lib/api-client"
import { formatDateTime } from "@/lib/format"

/* ------------------------------------------------------------------ */
/* Shapes from GET /responses/summary and GET /responses              */
/* ------------------------------------------------------------------ */

export interface SummaryCard {
  questionId: string
  type: string
  title: string
  answered: number
  options?: { optionId: string; label: string; count: number }[]
  buckets?: { value: number; count: number }[]
  average?: number | null
  latest?: string[]
}

export interface ResponseColumn {
  id: string
  title: string
  type: string
  deleted: boolean
}

/** One response, with every answer as readable text keyed by question id. */
export interface ResponseRow {
  id: string
  submitted: string
  email: string | null
  name: string | null
  /** Quiz forms: "7 / 10", or null when not graded. */
  score?: string | null
  answers: Record<string, string>
}

type ListReply = {
  total: number
  items: {
    id: string
    submittedAt: string
    email: string | null
    name: string | null
    score: number | null
    maxScore: number | null
    answers: Record<string, { text: string }>
  }[]
}

type View = "summary" | "question" | "individual" | "table"

/* ------------------------------------------------------------------ */

function Card({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <section className={`rounded-lg border bg-card text-card-foreground shadow-sm ${className ?? ""}`}>
      {children}
    </section>
  )
}

/** Pick the chart for a question type, as the design system describes. */
function SummaryView({ cards, total }: { cards: SummaryCard[]; total: number }) {
  return (
    <div className="flex flex-col gap-3">
      {cards.map((c) => {
        if (c.options) {
          return (
            <ResponseSummaryCard
              key={c.questionId}
              title={c.title}
              total={c.type === "CHECKBOXES" ? total : c.answered}
              answered={c.answered}
              kind={c.type === "CHECKBOXES" ? "bars" : "pie"}
              note={c.type === "CHECKBOXES" ? "People could pick more than one" : undefined}
              data={c.options.map((o) => ({ label: o.label, count: o.count }))}
            />
          )
        }
        if (c.buckets) {
          return (
            <ResponseSummaryCard
              key={c.questionId}
              title={c.title}
              total={c.answered}
              kind="scale"
              average={c.average ?? undefined}
              data={c.buckets.map((b) => ({ label: String(b.value), count: b.count }))}
            />
          )
        }
        if (c.latest) {
          return (
            <ResponseSummaryCard
              key={c.questionId}
              title={c.title}
              total={c.answered}
              kind="list"
              data={c.latest.map((text) => ({ label: text, count: 1 }))}
            />
          )
        }
        return (
          <Card key={c.questionId} className="p-6">
            <h3 className="text-lg font-semibold">{c.title}</h3>
            <p className="text-xs text-muted-foreground">
              {c.answered} {c.answered === 1 ? "response" : "responses"}. See them in the Table view.
            </p>
          </Card>
        )
      })}
    </div>
  )
}

function QuestionView({ cards, rows }: { cards: SummaryCard[]; rows: ResponseRow[] }) {
  const [i, setI] = React.useState(0)
  const n = cards.length
  const c = cards[Math.min(i, n - 1)]
  if (!c) return null

  const pct = (count: number) => (c.answered ? `${count} (${Math.round((count / c.answered) * 100)}%)` : String(count))
  const items: { label: string; meta: string }[] = c.options
    ? [...c.options].sort((a, b) => b.count - a.count).map((o) => ({ label: o.label, meta: pct(o.count) }))
    : c.buckets
      ? [...c.buckets].sort((a, b) => b.count - a.count).map((b) => ({ label: String(b.value), meta: String(b.count) }))
      : rows.filter((r) => r.answers[c.questionId]).map((r) => ({ label: r.answers[c.questionId], meta: r.submitted }))

  return (
    <Card className="p-6">
      <div className="flex flex-wrap items-center gap-2">
        <Select value={String(i)} onValueChange={(v) => setI(Number(v))}>
          <SelectTrigger aria-label="Question" className="w-full sm:w-85">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {cards.map((q, idx) => (
              <SelectItem key={q.questionId} value={String(idx)}>
                {q.title || "Untitled question"}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <span className="flex-1" />
        <Button variant="outline" size="icon-sm" aria-label="Previous question" onClick={() => setI((i + n - 1) % n)}>
          <ChevronLeftIcon />
        </Button>
        <span className="min-w-12 text-center text-xs text-muted-foreground tabular-nums">
          {i + 1} of {n}
        </span>
        <Button variant="outline" size="icon-sm" aria-label="Next question" onClick={() => setI((i + 1) % n)}>
          <ChevronRightIcon />
        </Button>
      </div>
      <p className="mt-4 text-xs text-muted-foreground">
        {c.answered} {c.answered === 1 ? "response" : "responses"}
        {c.options || c.buckets ? ", grouped by answer" : ", latest first"}
      </p>
      {items.length ? (
        <ul className="mt-2 flex flex-col gap-1.5">
          {items.map((a, idx) => (
            <li key={idx} className="flex items-center justify-between gap-3 rounded-md bg-muted px-3 py-2.5 text-sm">
              <span className="min-w-0 break-words">{a.label}</span>
              <span className="flex-none text-xs text-muted-foreground tabular-nums">{a.meta}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-2 text-sm text-muted-foreground">No answers yet.</p>
      )}
    </Card>
  )
}

function IndividualView({
  rows,
  columns,
  total,
  canDelete,
  onDelete,
  quizFormId,
}: {
  rows: ResponseRow[]
  columns: ResponseColumn[]
  total: number
  canDelete: boolean
  onDelete: (r: ResponseRow) => Promise<void>
  /** Set for quiz forms: shows the grading panel. */
  quizFormId?: string
}) {
  const [i, setI] = React.useState(0)
  const [confirm, setConfirm] = React.useState(false)
  const idx = Math.min(i, rows.length - 1)
  const cur = rows[idx]
  if (!cur) return null
  const who = cur.name ?? cur.email ?? "Anonymous respondent"

  return (
    <div className="flex flex-col gap-3">
      <Card className="flex flex-wrap items-center gap-2 px-4 py-3.5">
        <Button variant="outline" size="icon-sm" aria-label="Previous response" disabled={idx === 0} onClick={() => setI(idx - 1)}>
          <ChevronLeftIcon />
        </Button>
        <span className="text-sm font-medium tabular-nums" aria-live="polite">
          {idx + 1} of {total}
        </span>
        <Button
          variant="outline"
          size="icon-sm"
          aria-label="Next response"
          disabled={idx >= rows.length - 1}
          onClick={() => setI(idx + 1)}
        >
          <ChevronRightIcon />
        </Button>
        <span className="flex-1" />
        {canDelete ? (
          <Button variant="ghost" size="sm" className="text-destructive hover:text-destructive" onClick={() => setConfirm(true)}>
            <Trash2Icon data-icon="inline-start" />
            Delete response
          </Button>
        ) : null}
      </Card>
      <section className="relative overflow-hidden rounded-lg border bg-card px-6 pt-7 pb-5 shadow-sm before:absolute before:inset-x-0 before:top-0 before:h-2 before:bg-form-accent">
        <p className="text-xs text-muted-foreground">Submitted {cur.submitted}</p>
        <p className="mt-1 text-lg font-semibold">{who}</p>
        {cur.name && cur.email ? <p className="text-sm text-muted-foreground">{cur.email}</p> : null}
      </section>
      {quizFormId ? <GradingPanel key={cur.id} formId={quizFormId} responseId={cur.id} /> : null}
      {columns.map((q) => (
        <Card key={q.id} className="px-6 py-5">
          <p className="text-base">
            {q.title || "Untitled question"}
            {q.deleted ? <span className="text-xs text-muted-foreground"> (deleted question)</span> : null}
          </p>
          <p className="mt-2.5 rounded-r-md border-l-[3px] border-form-accent bg-muted px-3 py-2 text-sm whitespace-pre-line">
            {cur.answers[q.id] || <span className="text-muted-foreground">No answer</span>}
          </p>
        </Card>
      ))}
      <ConfirmDialog
        open={confirm}
        onOpenChange={setConfirm}
        title="Delete this response?"
        description={`This removes ${who}'s response. You can't undo this.`}
        confirmLabel="Delete response"
        onConfirm={() => onDelete(cur)}
      />
    </div>
  )
}

function TableView({
  formId,
  columns,
  firstPage,
  total,
  pageSize,
}: {
  formId: string
  columns: ResponseColumn[]
  firstPage: ResponseRow[]
  total: number
  pageSize: number
}) {
  const [page, setPage] = React.useState(1)
  const [rows, setRows] = React.useState(firstPage)
  const [loading, setLoading] = React.useState(false)
  const pages = Math.max(1, Math.ceil(total / pageSize))
  const showScore = rows.some((r) => r.score)

  const go = async (p: number) => {
    if (p === 1) {
      setRows(firstPage)
      return setPage(1)
    }
    setLoading(true)
    try {
      const data = await api<ListReply>(`/api/forms/${formId}/responses?page=${p}&pageSize=${pageSize}`)
      setRows(
        data.items.map((r) => ({
          id: r.id,
          submitted: formatDateTime(r.submittedAt),
          email: r.email,
          name: r.name,
          score: r.score != null && r.maxScore != null ? `${r.score} / ${r.maxScore}` : null,
          answers: Object.fromEntries(Object.entries(r.answers).map(([k, a]) => [k, a.text])),
        }))
      )
      setPage(p)
    } catch (e) {
      toast.error(errorMessage(e, "We couldn't load that page. Try again."))
    } finally {
      setLoading(false)
    }
  }

  const from = (page - 1) * pageSize + 1
  return (
    <Card className="overflow-hidden">
      <Table className="min-w-max" aria-busy={loading}>
        <TableHeader>
          <TableRow>
            <TableHead className="pl-5">Submitted</TableHead>
            <TableHead>Email</TableHead>
            {showScore ? <TableHead>Score</TableHead> : null}
            {columns.map((q) => (
              <TableHead key={q.id} className="max-w-60 truncate">
                {q.title || "Untitled question"}
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((r) => (
            <TableRow key={r.id}>
              <TableCell className="pl-5 text-muted-foreground tabular-nums">{r.submitted}</TableCell>
              <TableCell>{r.email ?? "–"}</TableCell>
              {showScore ? <TableCell className="tabular-nums">{r.score ?? "–"}</TableCell> : null}
              {columns.map((q) => (
                <TableCell key={q.id} className="max-w-65 truncate" title={r.answers[q.id]}>
                  {r.answers[q.id] || "–"}
                </TableCell>
              ))}
            </TableRow>
          ))}
        </TableBody>
      </Table>
      <div className="flex items-center justify-between gap-3 border-t px-5 py-3">
        <span className="text-xs text-muted-foreground">
          Showing {from}–{from + rows.length - 1} of {total}
        </span>
        <div className="flex items-center gap-2">
          {loading ? <Spinner className="size-4" /> : null}
          <Button variant="outline" size="sm" disabled={page <= 1 || loading} onClick={() => go(page - 1)}>
            Previous
          </Button>
          <Button variant="outline" size="sm" disabled={page >= pages || loading} onClick={() => go(page + 1)}>
            Next
          </Button>
        </div>
      </div>
    </Card>
  )
}

/* ------------------------------------------------------------------ */

export interface ResponsesViewProps {
  canDelete: boolean
  total: number
  cards: SummaryCard[]
  columns: ResponseColumn[]
  firstPage: ResponseRow[]
  pageSize: number
}

/** Editor → Responses tab. */
function ResponsesView({ canDelete, total, cards, columns, firstPage, pageSize }: ResponsesViewProps) {
  const router = useRouter()
  const { formId, settings, updateSettings, openShare } = useFormEditor()
  const [view, setView] = React.useState<View>("summary")
  const [deleteAll, setDeleteAll] = React.useState(false)

  const accepting = settings.acceptingResponses

  const removeAll = async () => {
    try {
      await api(`/api/forms/${formId}/responses`, { method: "DELETE", body: { confirm: true } })
      toast("All responses deleted")
      router.refresh()
    } catch (e) {
      toast.error(errorMessage(e, "We couldn't delete the responses. Try again."))
    }
  }

  const removeOne = async (r: ResponseRow) => {
    try {
      await api(`/api/forms/${formId}/responses/${r.id}`, { method: "DELETE" })
      toast("Response deleted")
      router.refresh()
    } catch (e) {
      toast.error(errorMessage(e, "We couldn't delete the response. Try again."))
    }
  }

  return (
    <div className="mx-auto flex w-full max-w-200 flex-col gap-3">
      <Card className="px-6 pt-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-2xl font-semibold">
            <span className="tabular-nums">{total}</span> {total === 1 ? "response" : "responses"}
          </h1>
          <div className="flex items-center gap-2">
            {total ? (
              <Button asChild variant="outline" size="sm">
                <a href={`/api/forms/${formId}/responses/export`} download>
                  <DownloadIcon data-icon="inline-start" />
                  Export CSV
                </a>
              </Button>
            ) : (
              <Button variant="outline" size="sm" disabled>
                <DownloadIcon data-icon="inline-start" />
                Export CSV
              </Button>
            )}
            {canDelete ? (
              <DropdownMenu modal={false}>
                <DropdownMenuTrigger asChild>
                  <Button variant="ghost" size="icon-sm" aria-label="More response actions">
                    <EllipsisVerticalIcon />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-56">
                  <DropdownMenuItem variant="destructive" disabled={!total} onSelect={() => setDeleteAll(true)}>
                    <Trash2Icon />
                    Delete all responses
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            ) : null}
          </div>
        </div>

        <div className="mt-4 rounded-lg bg-muted px-4 py-3">
          <div className="flex items-center justify-between gap-6">
            <div className="flex flex-col gap-0.5">
              <Label htmlFor="accepting">Accepting responses</Label>
              <p id="accepting-d" className="text-sm text-muted-foreground">
                {accepting
                  ? "Anyone with the link can respond."
                  : "The form is closed. Visitors see your message instead of the questions."}
              </p>
            </div>
            <Switch
              id="accepting"
              aria-describedby="accepting-d"
              checked={accepting}
              onCheckedChange={(v) => {
                updateSettings({ acceptingResponses: v })
                toast(v ? "Accepting responses" : "No longer accepting responses")
              }}
            />
          </div>
          {!accepting ? (
            <Field className="mt-3">
              <FieldLabel htmlFor="closed-msg">Message for respondents</FieldLabel>
              <Textarea
                id="closed-msg"
                rows={2}
                maxLength={1000}
                className="bg-background"
                placeholder="This form is no longer accepting responses."
                value={settings.closedMessage ?? ""}
                onChange={(e) => updateSettings({ closedMessage: e.target.value || null })}
              />
              <FieldDescription>Shown on the closed form page.</FieldDescription>
            </Field>
          ) : null}
        </div>

        <Tabs value={view} onValueChange={(v) => setView(v as View)} className="mt-2">
          <TabsList variant="line" aria-label="Response views">
            <TabsTrigger value="summary">Summary</TabsTrigger>
            <TabsTrigger value="question">Question</TabsTrigger>
            <TabsTrigger value="individual">Individual</TabsTrigger>
            <TabsTrigger value="table">Table</TabsTrigger>
          </TabsList>
        </Tabs>
      </Card>

      {total === 0 ? (
        <Empty className="rounded-lg border bg-card py-12 shadow-sm">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <InboxIcon />
            </EmptyMedia>
            <EmptyTitle>Waiting for responses</EmptyTitle>
            <EmptyDescription>
              Send the form link to people. Their answers show up here as charts and a table the moment they submit.
            </EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <Button onClick={openShare}>
              <SendIcon data-icon="inline-start" />
              Send form
            </Button>
          </EmptyContent>
        </Empty>
      ) : view === "summary" ? (
        <SummaryView cards={cards} total={total} />
      ) : view === "question" ? (
        <QuestionView cards={cards} rows={firstPage} />
      ) : view === "individual" ? (
        <IndividualView
          rows={firstPage}
          columns={columns}
          total={total}
          canDelete={canDelete}
          onDelete={removeOne}
          quizFormId={settings.isQuiz ? formId : undefined}
        />
      ) : (
        <TableView formId={formId} columns={columns} firstPage={firstPage} total={total} pageSize={pageSize} />
      )}

      <ConfirmDialog
        open={deleteAll}
        onOpenChange={setDeleteAll}
        title="Delete all responses?"
        description={`This removes all ${total} responses to this form. You can't undo this.`}
        confirmLabel="Delete all responses"
        onConfirm={removeAll}
      />
    </div>
  )
}

export { ResponsesView }
