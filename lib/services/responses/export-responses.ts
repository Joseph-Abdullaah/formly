import { prisma } from "@/lib/prisma"
import { formatAnswer } from "@/lib/question-types"
import { toCsv } from "@/lib/utils/csv"
import { getResponseQuestions } from "./get-response-questions"

export async function exportResponses(formId: string) {
  // 1. LOAD the form title (for the file name) and the question columns
  const form = await prisma.form.findUnique({
    where: { id: formId },
    select: { title: true, collectEmails: true, isQuiz: true },
  })
  if (!form) return null

  const questions = await getResponseQuestions(formId)

  // 2. LOAD every response, oldest first (like Google Forms' spreadsheet)
  const responses = await prisma.response.findMany({
    where: { formId },
    orderBy: { submittedAt: "asc" },
    select: {
      submittedAt: true,
      respondentEmail: true,
      score: true,
      maxScore: true,
      respondent: { select: { email: true } },
      answers: { select: { questionId: true, value: true } },
    },
  })

  // 3. HEADER ROW: fixed columns + one column per question
  const header = [
    "Timestamp",
    ...(form.collectEmails ? ["Email"] : []),
    ...(form.isQuiz ? ["Score"] : []),
    ...questions.map((q) => (q.deletedAt ? `${q.title} (deleted)` : q.title)),
  ]

  // 4. ONE ROW PER RESPONSE, in the same column order as the header
  const rows = responses.map((r) => {
    const answerFor = new Map(r.answers.map((a) => [a.questionId, a.value]))

    return [
      r.submittedAt.toISOString(),
      ...(form.collectEmails
        ? [r.respondentEmail ?? r.respondent?.email ?? ""]
        : []),
      ...(form.isQuiz
        ? [r.score === null ? "" : `${r.score} / ${r.maxScore ?? ""}`]
        : []),
      ...questions.map((q) => {
        const value = answerFor.get(q.id)
        return value === undefined ? "" : formatAnswer(q, value)
      }),
    ]
  })

  // 5. FILE NAME: "Meetup Registration!" → "meetup-registration-responses-2026-11-24.csv"
  const slug =
    form.title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "") || "form"
  const date = new Date().toISOString().slice(0, 10)

  return {
    filename: `${slug}-responses-${date}.csv`,
    csv: toCsv([header, ...rows]),
  }
}
