import { prisma } from "@/lib/prisma"
import { formatAnswer } from "@/lib/question-types"
import { getResponseQuestions } from "./get-response-questions"

export async function getResponse(formId: string, responseId: string) {
  // 1. LOAD the response, only if it belongs to this form
  const response = await prisma.response.findFirst({
    where: { id: responseId, formId },
    select: {
      id: true,
      submittedAt: true,
      respondentEmail: true,
      score: true,
      maxScore: true,
      respondent: { select: { name: true, email: true } },
      answers: { select: { questionId: true, value: true } },
    },
  })
  if (!response) return null

  // 2. LOAD the questions in form order
  const questions = await getResponseQuestions(formId)
  const answerFor = new Map(
    response.answers.map((a) => [a.questionId, a.value])
  )

  // 3. ONE ENTRY PER QUESTION, answered or not
  const answers = questions.map((q) => {
    const value = answerFor.get(q.id)
    return {
      questionId: q.id,
      title: q.title,
      type: q.type,
      deleted: q.deletedAt !== null,
      value: value ?? null,
      text: value === undefined ? null : formatAnswer(q, value), // null = "No answer"
    }
  })

  return {
    id: response.id,
    submittedAt: response.submittedAt,
    email: response.respondentEmail ?? response.respondent?.email ?? null,
    name: response.respondent?.name ?? null,
    score: response.score,
    maxScore: response.maxScore,
    answers,
  }
}
