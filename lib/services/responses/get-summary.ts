import { prisma } from "@/lib/prisma"
import {
  countAnsweredPerQuestion,
  countCheckboxChoices,
  countOtherAnswers,
  countScaleValues,
  countSingleChoices,
  latestTextAnswers,
} from "./summary-queries"

export async function getResponseSummary(formId: string) {
  // 1. RUN everything in parallel: the questions and all the counts
  const [
    total,
    questions,
    answered,
    singles,
    checkboxes,
    others,
    scales,
    texts,
  ] = await Promise.all([
    prisma.response.count({ where: { formId } }),
    prisma.question.findMany({
      where: {
        formId,
        deletedAt: null,
        type: { notIn: ["TITLE_BLOCK", "IMAGE_BLOCK"] },
      },
      orderBy: [{ section: { position: "asc" } }, { position: "asc" }],
      select: {
        id: true,
        type: true,
        title: true,
        config: true,
        options: {
          where: { kind: "CHOICE" },
          orderBy: { position: "asc" },
          select: { id: true, label: true, isOther: true },
        },
      },
    }),
    countAnsweredPerQuestion(formId),
    countSingleChoices(formId),
    countCheckboxChoices(formId),
    countOtherAnswers(formId),
    countScaleValues(formId),
    latestTextAnswers(formId),
  ])

  // 2. Small lookups so each card can find its numbers quickly
  const answeredBy = new Map(answered.map((row) => [row.questionId, row.count]))
  const otherBy = new Map(others.map((row) => [row.questionId, row.count]))
  const choiceCount = new Map(
    [...singles, ...checkboxes].map((row) => [
      `${row.questionId}:${row.optionId}`,
      row.count,
    ])
  )

  // 3. BUILD one summary card per question
  const cards = questions.map((q) => {
    const base = {
      questionId: q.id,
      type: q.type,
      title: q.title,
      answered: answeredBy.get(q.id) ?? 0,
    }

    // Choice questions: a count for every option (0 if nobody picked it)
    if (
      q.type === "MULTIPLE_CHOICE" ||
      q.type === "CHECKBOXES" ||
      q.type === "DROPDOWN"
    ) {
      const options = q.options
        .filter((o) => !o.isOther)
        .map((o) => ({
          optionId: o.id,
          label: o.label,
          count: choiceCount.get(`${q.id}:${o.id}`) ?? 0,
        }))

      if (q.options.some((o) => o.isOther)) {
        options.push({
          optionId: "other",
          label: "Other",
          count: otherBy.get(q.id) ?? 0,
        })
      }
      return { ...base, options }
    }

    // Linear scale: a bar for every number from min to max, plus the average
    if (q.type === "LINEAR_SCALE") {
      const config = (q.config ?? {}) as { min?: number; max?: number }
      const min = config.min ?? 1
      const max = config.max ?? 5

      const counted = new Map(
        scales
          .filter((row) => row.questionId === q.id)
          .map((row) => [row.value, row.count])
      )

      const buckets = []
      for (let value = min; value <= max; value++) {
        buckets.push({ value, count: counted.get(value) ?? 0 })
      }

      const sum = buckets.reduce((total, b) => total + b.value * b.count, 0)
      const people = buckets.reduce((total, b) => total + b.count, 0)
      const average = people > 0 ? Math.round((sum / people) * 10) / 10 : null

      return { ...base, buckets, average }
    }

    // Text, date, time: the newest answers
    if (["SHORT_ANSWER", "PARAGRAPH", "DATE", "TIME"].includes(q.type)) {
      const latest = texts
        .filter((row) => row.questionId === q.id)
        .map((row) => row.text)
      return { ...base, latest }
    }

    // Grids and file uploads: just the count for now
    return base
  })

  return { total, questions: cards }
}
