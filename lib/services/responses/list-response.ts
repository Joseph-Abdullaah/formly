import { prisma } from "@/lib/prisma"
import { formatAnswer } from "@/lib/question-types"
import type { ListResponsesInput } from "@/lib/validations/response"
import { getResponseQuestions } from "./get-response-questions"

export async function listResponses(formId: string, input: ListResponsesInput) {
  const { page, pageSize } = input

  // 1. COLUMNS: visible questions + deleted ones that still have answers
  const questions = await getResponseQuestions(formId)

  // 2. ROWS: total count + one page of responses, newest first
  const [total, responses] = await prisma.$transaction([
    prisma.response.count({ where: { formId } }),
    prisma.response.findMany({
      where: { formId },
      orderBy: { submittedAt: "desc" },
      skip: (page - 1) * pageSize,
      take: pageSize,
      select: {
        id: true,
        submittedAt: true,
        respondentEmail: true,
        score: true,
        maxScore: true,
        respondent: { select: { name: true, email: true } }, // if they were signed in
        answers: { select: { questionId: true, value: true } },
      },
    }),
  ])

  // 3. SHAPE each response for the table
  const questionById = new Map(questions.map((q) => [q.id, q]))

  const items = responses.map((response) => ({
    id: response.id,
    submittedAt: response.submittedAt,
    email: response.respondentEmail ?? response.respondent?.email ?? null,
    name: response.respondent?.name ?? null,
    score: response.score,
    maxScore: response.maxScore,
    // { questionId: { value, text } } so the table can look up any cell quickly
    answers: Object.fromEntries(
      response.answers
        .filter((a) => questionById.has(a.questionId))
        .map((a) => [
          a.questionId,
          {
            value: a.value,
            text: formatAnswer(questionById.get(a.questionId)!, a.value),
          },
        ])
    ),
  }))

  return {
    total,
    page,
    pageSize,
    questions: questions.map((q) => ({
      id: q.id,
      title: q.title,
      type: q.type,
      deleted: q.deletedAt !== null,
    })),
    items,
  }
}
