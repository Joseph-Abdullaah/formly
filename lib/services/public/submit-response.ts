import { Prisma } from "@/generated/prisma/client"
import { nanoid } from "nanoid"
import { prisma } from "@/lib/prisma"
import { maxScoreOf, releasesImmediately } from "@/lib/quiz"
import type { SubmitResponseInput } from "@/lib/validations/response"
import { formForAnswersSelect, validateAnswers } from "./validate-answers"

type SubmitResult =
  | {
      status: "ok"
      responseId: string
      confirmationMessage: string
      editUrl: string | null
      score: number | null
      maxScore: number | null
    }
  | {
      status: "not_found" | "closed" | "sign_in_required" | "already_responded"
    }
  | { status: "invalid"; details: Record<string, string> }

export async function submitResponse(
  publicId: string,
  userId: string | null,
  input: SubmitResponseInput
): Promise<SubmitResult> {
  // LOAD the form with what we need to check answers (shared with editing)
  const form = await prisma.form.findUnique({
    where: { publicId },
    select: formForAnswersSelect,
  })

  // CHECK: exists and open
  if (!form) return { status: "not_found" }
  if (!form.acceptingResponses) return { status: "closed" }

  // CHECK: limit to one response
  if (form.limitOneResponse) {
    if (!userId) return { status: "sign_in_required" }
    const previous = await prisma.response.count({
      where: { formId: form.id, respondentId: userId },
    })
    if (previous > 0) return { status: "already_responded" }
  }

  // CHECK: email, every answer, required questions, uploaded files.
  // Also scores quiz answers that have an answer key.
  const { details, toSave, fileIds, questions } = await validateAnswers(form, input, null)
  if (Object.keys(details).length > 0) return { status: "invalid", details }

  const maxScore = form.isQuiz ? maxScoreOf(questions) : null
  const score = form.isQuiz ? toSave.reduce((total, a) => total + (a.score ?? 0), 0) : null
  const released = form.isQuiz && releasesImmediately(form.quizSettings)

  // SAVE the response, its answers and its files, together
  const response = await prisma.$transaction(
    async (tx) => {
      const created = await tx.response.create({
        data: {
          formId: form.id,
          respondentId: userId,
          respondentEmail: form.collectEmails ? (input.email ?? null) : null,
          editToken: form.allowEditAfterSubmit ? nanoid(32) : null,
          score,
          maxScore,
          gradeReleased: released,
        },
      })

      await tx.answer.createMany({
        data: toSave.map((a) => ({
          responseId: created.id,
          questionId: a.questionId,
          value: a.value as Prisma.InputJsonValue,
          score: a.score,
        })),
      })

      // Uploaded files were saved without a response; attach them now
      if (fileIds.length > 0) {
        await tx.fileAsset.updateMany({
          where: { id: { in: fileIds } },
          data: { responseId: created.id },
        })
      }

      return created
    },
    { timeout: 15000 }
  )

  return {
    status: "ok",
    responseId: response.id,
    confirmationMessage: form.confirmationMessage,
    editUrl: response.editToken ? `/r/${response.editToken}` : null,
    // The score is shown only when the quiz releases grades straight away
    score: released ? score : null,
    maxScore: released ? maxScore : null,
  }
}
