"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { AwardIcon, SendIcon } from "lucide-react"
import { toast } from "sonner"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Skeleton } from "@/components/ui/skeleton"
import { Spinner } from "@/components/ui/spinner"
import { api, errorMessage } from "@/lib/api-client"

/** GET /api/forms/[id]/responses/[rid], the fields grading needs. */
type ResponseDetail = {
  id: string
  score: number | null
  maxScore: number | null
  gradeReleased: boolean
  answers: { questionId: string; title: string; text: string | null; points: number; score: number | null }[]
}

/**
 * Quiz grading for one response: answers with an answer key are scored
 * automatically; the rest (text answers) get points here. Then release the
 * grade so the respondent can see it.
 */
function GradingPanel({ formId, responseId }: { formId: string; responseId: string }) {
  const router = useRouter()
  const [detail, setDetail] = React.useState<ResponseDetail | null>(null)
  const [scores, setScores] = React.useState<Record<string, string>>({})
  const [error, setError] = React.useState("")
  const [saving, setSaving] = React.useState<"scores" | "release" | null>(null)

  // The parent gives each response its own key, so this runs once per response.
  React.useEffect(() => {
    let stale = false
    api<ResponseDetail>(`/api/forms/${formId}/responses/${responseId}`)
      .then((d) => {
        if (stale) return
        setDetail(d)
        setScores(
          Object.fromEntries(d.answers.filter((a) => a.points > 0).map((a) => [a.questionId, a.score == null ? "" : String(a.score)]))
        )
      })
      .catch((e) => {
        if (!stale) setError(errorMessage(e, "We couldn't load this response's grades."))
      })
    return () => {
      stale = true
    }
  }, [formId, responseId])

  const graded = detail?.answers.filter((a) => a.points > 0) ?? []

  const send = async (release?: boolean) => {
    if (!detail) return
    const answered = new Set(detail.answers.filter((a) => a.text !== null).map((a) => a.questionId))
    const body: { scores: Record<string, number>; release?: boolean } = {
      scores: Object.fromEntries(
        Object.entries(scores)
          .filter(([qid, v]) => v !== "" && answered.has(qid))
          .map(([qid, v]) => [qid, Number(v)])
      ),
      ...(release !== undefined && { release }),
    }
    setSaving(release !== undefined ? "release" : "scores")
    try {
      const res = await api<{ score: number; maxScore: number; gradeReleased: boolean }>(
        `/api/forms/${formId}/responses/${responseId}/grade`,
        { method: "PATCH", body }
      )
      setDetail({ ...detail, score: res.score, maxScore: res.maxScore, gradeReleased: res.gradeReleased })
      toast(release ? "Grade released" : `Scores saved: ${res.score} / ${res.maxScore}`)
      router.refresh()
    } catch (e) {
      toast.error(errorMessage(e, "We couldn't save the grades. Try again."))
    } finally {
      setSaving(null)
    }
  }

  return (
    <section aria-labelledby="grading" className="rounded-lg border bg-card p-6 text-card-foreground shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="grading" className="flex items-center gap-2 text-lg font-semibold">
          <AwardIcon aria-hidden="true" className="size-5" />
          Grade
        </h2>
        {detail ? (
          <div className="flex items-center gap-2">
            <span className="text-lg font-semibold tabular-nums">
              {detail.score ?? 0} / {detail.maxScore ?? graded.reduce((t, a) => t + a.points, 0)}
            </span>
            <Badge variant={detail.gradeReleased ? "secondary" : "outline"}>
              {detail.gradeReleased ? "Released" : "Not released"}
            </Badge>
          </div>
        ) : null}
      </div>

      {error ? (
        <p className="mt-3 text-sm text-destructive">{error}</p>
      ) : !detail ? (
        <div className="mt-4 flex flex-col gap-2">
          <Skeleton className="h-10" />
          <Skeleton className="h-10" />
        </div>
      ) : graded.length === 0 ? (
        <p className="mt-3 text-sm text-muted-foreground">
          No question is worth points yet. Give questions points in the Questions tab.
        </p>
      ) : (
        <>
          <ul className="mt-4 flex flex-col divide-y">
            {graded.map((a) => (
              <li key={a.questionId} className="flex flex-wrap items-center gap-3 py-2.5">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{a.title || "Untitled question"}</p>
                  <p className="truncate text-xs text-muted-foreground">{a.text ?? "No answer"}</p>
                </div>
                <div className="flex items-center gap-1.5">
                  <Input
                    type="number"
                    min={0}
                    max={a.points}
                    step="0.5"
                    disabled={a.text === null}
                    aria-label={`Points for ${a.title || "question"}`}
                    value={scores[a.questionId] ?? ""}
                    placeholder="–"
                    onChange={(e) => setScores((s) => ({ ...s, [a.questionId]: e.target.value }))}
                    className="h-8 w-20 text-right"
                  />
                  <span className="w-12 text-sm text-muted-foreground tabular-nums">/ {a.points}</span>
                </div>
              </li>
            ))}
          </ul>
          <div className="mt-4 flex flex-wrap justify-end gap-2">
            <Button variant="outline" disabled={saving !== null} onClick={() => send()}>
              {saving === "scores" ? <Spinner data-icon="inline-start" /> : null}
              Save scores
            </Button>
            {!detail.gradeReleased ? (
              <Button disabled={saving !== null} onClick={() => send(true)}>
                {saving === "release" ? <Spinner data-icon="inline-start" /> : <SendIcon data-icon="inline-start" />}
                Save and release grade
              </Button>
            ) : null}
          </div>
        </>
      )}
    </section>
  )
}

export { GradingPanel }
