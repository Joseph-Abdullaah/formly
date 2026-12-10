import { Prisma } from "@/generated/prisma/client"
import { prisma } from "@/lib/prisma"
import { checkAnswer, isEmptyAnswer } from "@/lib/question-types"
import { autoGrade } from "@/lib/quiz"
import { getVisitedSectionIds } from "@/lib/sections"
import type { SubmitResponseInput } from "@/lib/validations/response"

// What we load about a form to check answers (shared by submit and edit)
export const formForAnswersSelect = {
  id: true,
  publicId: true,
  acceptingResponses: true,
  collectEmails: true,
  limitOneResponse: true,
  allowEditAfterSubmit: true,
  confirmationMessage: true,
  isQuiz: true,
  quizSettings: true,
  sections: {
    orderBy: { position: "asc" },
    select: {
      id: true,
      afterAction: true,
      targetSectionId: true,
      questions: {
        where: { deletedAt: null },
        orderBy: { position: "asc" },
        select: {
          id: true,
          type: true,
          required: true,
          config: true,
          points: true,
          options: {
            select: {
              id: true,
              kind: true,
              isOther: true,
              isCorrect: true,
              navAction: true,
              targetSectionId: true,
            },
          },
        },
      },
    },
  },
} satisfies Prisma.FormSelect

export type FormForAnswers = Prisma.FormGetPayload<{
  select: typeof formForAnswersSelect
}>

export type CheckedAnswer = {
  questionId: string
  value: unknown
  score: number | null
}

// Checks email, every answer, required questions and uploaded files.
// responseId = the response being edited (null for a new submission).
export async function validateAnswers(
  form: FormForAnswers,
  input: SubmitResponseInput,
  responseId: string | null
) {
  const details: Record<string, string> = {}

  // Email
  if (form.collectEmails && !input.email)
    details.email = "Enter your email address"

  const answers = new Map(input.answers.map((a) => [a.questionId, a.value]))
  const questions = form.sections.flatMap((section) =>
    section.questions.map((q) => ({ ...q, sectionId: section.id }))
  )
  const questionIds = new Set(questions.map((q) => q.id))

  // Every answer must belong to a question of this form
  for (const questionId of answers.keys()) {
    if (!questionIds.has(questionId))
      details[questionId] = "This question isn't in the form"
  }

  const visited = getVisitedSectionIds(form.sections, answers)
  const toSave: CheckedAnswer[] = []
  const fileIds: string[] = []

  for (const q of questions) {
    if (q.type === "TITLE_BLOCK" || q.type === "IMAGE_BLOCK") continue
    if (!visited.has(q.sectionId)) continue

    const value = answers.get(q.id)
    if (isEmptyAnswer(value)) {
      if (q.required) details[q.id] = "This is a required question"
      continue
    }

    const error = checkAnswer(q, value)
    if (error) {
      details[q.id] = error
      continue
    }

    // File uploads: the files must exist, belong to this question, and not be used by another response
    if (q.type === "FILE_UPLOAD") {
      const ids = (value as { fileIds: string[] }).fileIds
      const config = (q.config ?? {}) as { maxFiles?: number }
      if (ids.length > (config.maxFiles ?? 1)) {
        details[q.id] = `Upload at most ${config.maxFiles ?? 1} file(s)`
        continue
      }
      const found = await prisma.fileAsset.count({
        where: {
          id: { in: ids },
          questionId: q.id,
          OR: [{ responseId: null }, ...(responseId ? [{ responseId }] : [])],
        },
      })
      if (found !== ids.length) {
        details[q.id] = "Upload the file again"
        continue
      }
      fileIds.push(...ids)
    }

    toSave.push({
      questionId: q.id,
      value,
      score: form.isQuiz ? autoGrade(q, value) : null,
    })
  }

  return { details, toSave, fileIds, questions }
}
