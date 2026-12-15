"use client"

import * as React from "react"
import { toast } from "sonner"

import type { Question } from "@/components/formly/form-data"
import {
  fromApi,
  hasOptions,
  optionsChanged,
  optionsPayload,
  questionPatch,
  type ApiQuestion,
} from "@/components/formly/editor/question-mapping"
import type { SaveState } from "@/components/formly/save-status"
import { api, ApiError, errorMessage } from "@/lib/api-client"

const SAVE_DELAY = 700

/** A section as POST /sections returns it. */
export interface ApiSection {
  id: string
  title: string | null
  description: string | null
  afterAction: "NEXT" | "GO_TO_SECTION" | "SUBMIT"
  targetSectionId: string | null
  questions: { id: string }[]
}

/**
 * Keeps the editor's questions in step with the API.
 *
 * - Edits are debounced per question, then sent as a PATCH of the changed
 *   fields plus, for choice questions, a PUT of the whole option list.
 * - Every write for the form goes through one queue, one request at a time.
 *   Each write touches the same form row ("last modified"), so running them in
 *   parallel makes their transactions wait on each other and time out.
 * - The editor keeps its own option ids (so inputs keep focus); this hook maps
 *   them to the server's ids after each save.
 */
export function useQuestionSync(
  formId: string,
  initial: ApiQuestion[],
  setStatus: (s: SaveState) => void
) {
  const base = `/api/forms/${formId}/questions`

  // Seed once from the server's questions: what's saved, and the option ids.
  const [seed] = React.useState(() => {
    const saved = new Map<string, Question>()
    const optionIds = new Map<string, string>()
    const otherIds = new Map<string, string>()
    for (const apiQ of initial) {
      const q = fromApi(apiQ)
      saved.set(q.id, q)
      for (const o of [...q.options, ...q.rows, ...q.columns]) optionIds.set(o.id, o.id)
      const other = apiQ.options.find((o) => o.isOther)
      if (other) otherIds.set(q.id, other.id)
    }
    return { saved, optionIds, otherIds }
  })
  const saved = React.useRef(seed.saved)
  const optionIds = React.useRef(seed.optionIds)
  const otherIds = React.useRef(seed.otherIds)
  const latest = React.useRef(new Map<string, Question>())
  const timers = React.useRef(new Map<string, ReturnType<typeof setTimeout>>())
  const chain = React.useRef<Promise<unknown>>(Promise.resolve())
  const waiting = React.useRef(0)

  const refresh = React.useCallback(
    (failed = false) => {
      if (failed) return setStatus("error")
      setStatus(timers.current.size + waiting.current > 0 ? "saving" : "saved")
    },
    [setStatus]
  )

  /** Run `fn` after every earlier write for this form has finished. */
  const run = React.useCallback(
    <T,>(fn: () => Promise<T>): Promise<T> => {
      waiting.current++
      refresh()
      const p = chain.current.then(fn)
      const settle = () => {
        waiting.current--
        refresh()
      }
      // Keep the queue going after a failure; the caller handles the error.
      chain.current = p.then(settle, () => {
        waiting.current--
        refresh(true)
      })
      return p
    },
    [refresh]
  )

  /** Remember a question the server just returned (create, duplicate). */
  const register = React.useCallback((apiQ: ApiQuestion) => {
    const q = fromApi(apiQ)
    saved.current.set(q.id, q)
    for (const o of [...q.options, ...q.rows, ...q.columns]) optionIds.current.set(o.id, o.id)
    const other = apiQ.options.find((o) => o.isOther)
    if (other) otherIds.current.set(q.id, other.id)
    return q
  }, [])

  const save = React.useCallback(
    async (q: Question) => {
      const prev = saved.current.get(q.id)
      const patch = questionPatch(prev, q)
      if (Object.keys(patch).length) {
        const res = await api<ApiQuestion>(`${base}/${q.id}`, { method: "PATCH", body: patch })
        // A type change can drop or create options on the server.
        if (patch.type) {
          const other = res.options.find((o) => o.isOther)
          if (other) otherIds.current.set(q.id, other.id)
          else otherIds.current.delete(q.id)
          const valid = new Set(res.options.map((o) => o.id))
          for (const [local, server] of optionIds.current) if (!valid.has(server)) optionIds.current.delete(local)
        }
      }

      if (hasOptions(q.type) && optionsChanged(prev, q)) {
        const payload = optionsPayload(q, (id) => optionIds.current.get(id), otherIds.current.get(q.id))
        const res = await api<{ options: ApiQuestion["options"] }>(`${base}/${q.id}/options`, {
          method: "PUT",
          body: { options: payload },
        })
        // Match the saved options back to the editor's, kind by kind, in order.
        const ofKind = (kind: string) =>
          res.options.filter((o) => o.kind === kind).sort((a, b) => a.position - b.position)
        const choices = ofKind("CHOICE")
        const plain = choices.filter((o) => !o.isOther)
        const rows = ofKind("ROW")
        const columns = ofKind("COLUMN")
        q.options.forEach((o, i) => plain[i] && optionIds.current.set(o.id, plain[i].id))
        q.rows.forEach((o, i) => rows[i] && optionIds.current.set(o.id, rows[i].id))
        q.columns.forEach((o, i) => columns[i] && optionIds.current.set(o.id, columns[i].id))
        const other = choices.find((o) => o.isOther)
        if (other) otherIds.current.set(q.id, other.id)
        else otherIds.current.delete(q.id)
      }
      saved.current.set(q.id, q)
    },
    [base]
  )

  /** Queue a save of the latest version of question `id`. */
  const enqueue = React.useCallback(
    (id: string) =>
      run(async () => {
        const q = latest.current.get(id)
        if (q) await save(q)
      }).catch((e) => {
        toast.error(errorMessage(e, "Changes didn't save. Check your connection."))
      }),
    [run, save]
  )

  /** Call on every edit; saves shortly after the last one. */
  const queue = React.useCallback(
    (q: Question) => {
      latest.current.set(q.id, q)
      clearTimeout(timers.current.get(q.id))
      timers.current.set(
        q.id,
        setTimeout(() => {
          timers.current.delete(q.id)
          void enqueue(q.id)
        }, SAVE_DELAY)
      )
      refresh()
    },
    [enqueue, refresh]
  )

  /** Queue question `id`'s pending edits now instead of after the pause. */
  const flushOne = React.useCallback(
    (id: string) => {
      if (!timers.current.has(id)) return
      clearTimeout(timers.current.get(id))
      timers.current.delete(id)
      void enqueue(id)
    },
    [enqueue]
  )

  const create = React.useCallback(
    (sectionId: string, afterId: string | null, type: Question["type"] = "MULTIPLE_CHOICE") => {
      // Save the question we insert after first, so positions are current.
      if (afterId) flushOne(afterId)
      return run(async () => {
        const res = await api<ApiQuestion>(base, {
          method: "POST",
          body: { sectionId, type, ...(afterId && { afterQuestionId: afterId }) },
        })
        return register(res)
      })
    },
    [base, flushOne, register, run]
  )

  const duplicate = React.useCallback(
    (q: Question) => {
      flushOne(q.id) // the copy should include the latest edits
      return run(async () => {
        const res = await api<ApiQuestion>(`${base}/${q.id}/duplicate`, { method: "POST" })
        return register(res)
      })
    },
    [base, flushOne, register, run]
  )

  const remove = React.useCallback(
    (q: Question) => {
      clearTimeout(timers.current.get(q.id))
      timers.current.delete(q.id)
      latest.current.delete(q.id)
      return run(async () => {
        await api(`${base}/${q.id}`, { method: "DELETE" })
        saved.current.delete(q.id)
      })
    },
    [base, run]
  )

  /** Undo a delete: create a new question after `afterId` and copy the content onto it. */
  const restore = React.useCallback(
    async (q: Question, afterId: string | null) => {
      const fresh = await create(q.sectionId ?? "", afterId, q.type)
      const copy: Question = { ...q, id: fresh.id, sectionId: fresh.sectionId }
      latest.current.set(copy.id, copy)
      await enqueue(copy.id)
      return copy
    },
    [create, enqueue]
  )

  /** Save a new order. Each question keeps its section; positions count per section. */
  const reorder = React.useCallback(
    (list: Question[]) => {
      const counters = new Map<string, number>()
      const items = list
        .filter((q) => q.sectionId)
        .map((q) => {
          const position = counters.get(q.sectionId!) ?? 0
          counters.set(q.sectionId!, position + 1)
          return { id: q.id, sectionId: q.sectionId!, position }
        })
      if (!items.length) return Promise.resolve()
      return run(() => api(`${base}/order`, { method: "PUT", body: { items } })).catch((e) => {
        toast.error(
          e instanceof ApiError && e.status === 409
            ? "The form changed while you were editing. Reload the page and try again."
            : errorMessage(e, "The new order didn't save. Try again.")
        )
      })
    },
    [base, run]
  )

  // Warn before closing the tab while edits are still unsaved.
  React.useEffect(() => {
    const t = timers.current
    const w = waiting
    const onLeave = (e: BeforeUnloadEvent) => {
      if (t.size + w.current > 0) e.preventDefault()
    }
    window.addEventListener("beforeunload", onLeave)
    return () => window.removeEventListener("beforeunload", onLeave)
  }, [])

  /* ---------------- Sections ---------------- */

  const sectionBase = `/api/forms/${formId}/sections`
  const sectionPatches = React.useRef(new Map<string, Record<string, unknown>>())

  /** Add a section after afterSectionId; with splitAt, that question and the ones below it move into it. */
  const createSection = React.useCallback(
    (afterSectionId: string, splitAt: string | null) =>
      run(() =>
        api<ApiSection>(sectionBase, {
          method: "POST",
          body: { afterSectionId, ...(splitAt && { splitAtQuestionId: splitAt }) },
        })
      ),
    [run, sectionBase]
  )

  /** Title, description and "after this section"; text is debounced like questions. */
  const updateSection = React.useCallback(
    (id: string, patch: Record<string, unknown>, debounce = false) => {
      const key = `section:${id}`
      sectionPatches.current.set(id, { ...sectionPatches.current.get(id), ...patch })
      clearTimeout(timers.current.get(key))
      const send = () => {
        timers.current.delete(key)
        const body = sectionPatches.current.get(id)
        sectionPatches.current.delete(id)
        if (!body) return
        void run(() => api(`${sectionBase}/${id}`, { method: "PATCH", body })).catch((e) =>
          toast.error(errorMessage(e, "The section didn't save. Try again."))
        )
      }
      if (debounce) timers.current.set(key, setTimeout(send, SAVE_DELAY))
      else send()
      refresh()
    },
    [refresh, run, sectionBase]
  )

  /** merge = its questions join the neighbouring section; delete = they are removed too. */
  const deleteSection = React.useCallback(
    (id: string, mode: "merge" | "delete") =>
      run(() => api(`${sectionBase}/${id}`, { method: "DELETE", body: { mode } })),
    [run, sectionBase]
  )

  /** Copy questions from another form to the end of sectionId. */
  const importQuestions = React.useCallback(
    (sourceFormId: string, questionIds: string[], sectionId: string) =>
      run(async () => {
        const { items } = await api<{ items: ApiQuestion[] }>(`${base}/import`, {
          method: "POST",
          body: { sourceFormId, questionIds, sectionId },
        })
        return items.map(register)
      }),
    [base, register, run]
  )

  return {
    queue,
    create,
    duplicate,
    remove,
    restore,
    reorder,
    createSection,
    updateSection,
    deleteSection,
    importQuestions,
  }
}

export type QuestionSync = ReturnType<typeof useQuestionSync>
