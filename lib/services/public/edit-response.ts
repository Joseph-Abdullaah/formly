import { Prisma } from "@/generated/prisma/client"
import { prisma } from "@/lib/prisma"
import { maxScoreOf, releasesImmediately } from "@/lib/quiz"
import { deleteBlobs } from "@/lib/services/uploads/delete-files"
import type { SubmitResponseInput } from "@/lib/validations/response"
import { getPublicForm } from "./get-public-form"
import { formForAnswersSelect, validateAnswers } from "./validate-answers"

// ---------- GET /api/public/responses/:editToken ----------

type LoadResult =
  | {
      status: "ok"
      form: unknown
      email: string | null
      answers: { questionId: string; value: unknown }[]
    }
  | { status: "not_found" | "editing_off" | "closed" }

export async function getResponseForEdit(
  editToken: string
): Promise<LoadResult> {
  // 1. FIND the response by its secret token
  const response = await prisma.response.findUnique({
    where: { editToken },
    select: {
      respondentEmail: true,
      answers: { select: { questionId: true, value: true } },
      form: {
        select: {
          publicId: true,
          allowEditAfterSubmit: true,
          acceptingResponses: true,
        },
      },
    },
  })
  if (!response) return { status: "not_found" }

  // 2. CHECK editing is still allowed
  if (!response.form.allowEditAfterSubmit) return { status: "editing_off" }
  if (!response.form.acceptingResponses) return { status: "closed" }

  // 3. The form, exactly as respondents see it (no answer keys)
  const form = await getPublicForm(response.form.publicId, null)
  if (!form) return { status: "not_found" }

  return {
    status: "ok",
    form,
    email: response.respondentEmail,
    answers: response.answers,
  }
}

// ---------- PUT /api/public/responses/:editToken ----------

type UpdateResult =
  | {
      status: "ok"
      responseId: string
      confirmationMessage: string
      editUrl: string
      score: number | null
      maxScore: number | null
    }
  | { status: "not_found" | "editing_off" | "closed" }
  | { status: "invalid"; details: Record<string, string> }

export async function updateResponse(
  editToken: string,
  input: SubmitResponseInput
): Promise<UpdateResult> {
  // 1. FIND the response and its form
  const response = await prisma.response.findUnique({
    where: { editToken },
    select: { id: true, formId: true },
  })
  if (!response) return { status: "not_found" }

  const form = await prisma.form.findUnique({
    where: { id: response.formId },
    select: formForAnswersSelect,
  })
  if (!form) return { status: "not_found" }

  // 2. CHECK editing is allowed
  if (!form.allowEditAfterSubmit) return { status: "editing_off" }
  if (!form.acceptingResponses) return { status: "closed" }

  // 3. CHECK the new answers with the same rules as a new submission
  const { details, toSave, fileIds, questions } = await validateAnswers(
    form,
    input,
    response.id
  )
  if (Object.keys(details).length > 0) return { status: "invalid", details }

  const maxScore = form.isQuiz ? maxScoreOf(questions) : null
  const score = form.isQuiz
    ? toSave.reduce((total, a) => total + (a.score ?? 0), 0)
    : null
  const released = form.isQuiz && releasesImmediately(form.quizSettings)

  // 4. REPLACE the answers, all together
  const removedFileUrls = await prisma.$transaction(async (tx) => {
    await tx.answer.deleteMany({ where: { responseId: response.id } })
    await tx.answer.createMany({
      data: toSave.map((a) => ({
        responseId: response.id,
        questionId: a.questionId,
        value: a.value as Prisma.InputJsonValue,
        score: a.score,
      })),
    })

    await tx.response.update({
      where: { id: response.id },
      data: {
        respondentEmail: form.collectEmails ? (input.email ?? null) : null,
        score,
        maxScore,
        gradeReleased: released,
      },
    })

    // Files: attach the new ones, delete the ones they removed
    const removed = await tx.fileAsset.findMany({
      where: { responseId: response.id, id: { notIn: fileIds } },
      select: { url: true },
    })
    await tx.fileAsset.deleteMany({
      where: { responseId: response.id, id: { notIn: fileIds } },
    })
    if (fileIds.length > 0) {
      await tx.fileAsset.updateMany({
        where: { id: { in: fileIds } },
        data: { responseId: response.id },
      })
    }
    return removed.map((f) => f.url)
  })

  // 5. CLEAN UP removed files in Vercel Blob (after the database is saved)
  await deleteBlobs(removedFileUrls)

  return {
    status: "ok",
    responseId: response.id,
    confirmationMessage: form.confirmationMessage,
    editUrl: `/r/${editToken}`,
    score: released ? score : null,
    maxScore: released ? maxScore : null,
  }
}
