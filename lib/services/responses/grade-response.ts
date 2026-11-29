import { prisma } from "@/lib/prisma"
import { isGraded, maxScoreOf } from "@/lib/quiz"
import type { GradeResponseInput } from "@/lib/validations/response"

type GradeResult =
  | {
      status: "ok"
      responseId: string
      score: number
      maxScore: number
      gradeReleased: boolean
    }
  | { status: "not_found" | "not_quiz" }
  | { status: "invalid"; details: Record<string, string> }

export async function gradeResponse(
  formId: string,
  responseId: string,
  input: GradeResponseInput
): Promise<GradeResult> {
  // 1. LOAD the response (must be in this form) and the form's questions
  const response = await prisma.response.findFirst({
    where: { id: responseId, formId },
    select: {
      id: true,
      gradeReleased: true,
      answers: { select: { questionId: true } },
    },
  })
  if (!response) return { status: "not_found" }

  const form = await prisma.form.findUnique({
    where: { id: formId },
    select: {
      isQuiz: true,
      questions: {
        where: { deletedAt: null },
        select: { id: true, type: true, points: true },
      },
    },
  })
  if (!form?.isQuiz) return { status: "not_quiz" }

  // 2. CHECK every score: answered question, worth points, not more than its points
  const pointsOf = new Map(
    form.questions.filter(isGraded).map((q) => [q.id, q.points])
  )
  const answered = new Set(response.answers.map((a) => a.questionId))
  const details: Record<string, string> = {}

  for (const [questionId, score] of Object.entries(input.scores)) {
    const max = pointsOf.get(questionId)
    if (max === undefined) details[questionId] = "This question isn't graded"
    else if (!answered.has(questionId))
      details[questionId] = "This question wasn't answered"
    else if (score > max)
      details[questionId] = `Score can't be more than ${max}`
  }
  if (Object.keys(details).length > 0) return { status: "invalid", details }

  return prisma.$transaction(async (tx) => {
    // 3. SAVE each question's score
    for (const [questionId, score] of Object.entries(input.scores)) {
      await tx.answer.update({
        where: { responseId_questionId: { responseId, questionId } },
        data: { score },
      })
    }

    // 4. RECALCULATE the total from all answers
    const answers = await tx.answer.findMany({
      where: { responseId },
      select: { questionId: true, score: true },
    })
    const score = answers
      .filter((a) => pointsOf.has(a.questionId))
      .reduce((total, a) => total + (a.score ?? 0), 0)
    const maxScore = maxScoreOf(form.questions)
    const gradeReleased = input.release ?? response.gradeReleased

    await tx.response.update({
      where: { id: responseId },
      data: { score, maxScore, gradeReleased },
    })

    return { status: "ok" as const, responseId, score, maxScore, gradeReleased }
  })
}
