import { Prisma } from "@/generated/prisma/client"
import { nanoid } from "nanoid"
import { prisma } from "@/lib/prisma"
import { checkAnswer, isEmptyAnswer } from "@/lib/question-types"
import { getVisitedSectionIds } from "@/lib/sections"
import type { SubmitResponseInput } from "@/lib/validations/response"

type SubmitResult =
  | {
      status: "ok"
      responseId: string
      confirmationMessage: string
      editUrl: string | null
      score: null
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
  // LOAD the form with what we need to check answers
  const form = await prisma.form.findUnique({
    where: { publicId },
    select: {
      id: true,
      acceptingResponses: true,
      collectEmails: true,
      limitOneResponse: true,
      allowEditAfterSubmit: true,
      confirmationMessage: true,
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
              options: {
                select: {
                  id: true,
                  kind: true,
                  isOther: true,
                  navAction: true,
                  targetSectionId: true,
                },
              },
            },
          },
        },
      },
    },
  })

  // CHECK 2 and 3: exists and open
  if (!form) return { status: "not_found" }
  if (!form.acceptingResponses) return { status: "closed" }

  // CHECK 4: limit to one response
  if (form.limitOneResponse) {
    if (!userId) return { status: "sign_in_required" }
    const previous = await prisma.response.count({
      where: { formId: form.id, respondentId: userId },
    })
    if (previous > 0) return { status: "already_responded" }
  }

  // CHECK 5: email
  const details: Record<string, string> = {}
  if (form.collectEmails && !input.email)
    details.email = "Enter your email address"

  // Put answers in a Map: questionId → value
  const answers = new Map(input.answers.map((a) => [a.questionId, a.value]))

  // A list of all questions, each remembering its section
  const questions = form.sections.flatMap((section) =>
    section.questions.map((q) => ({ ...q, sectionId: section.id }))
  )
  const questionIds = new Set(questions.map((q) => q.id))

  // CHECK 6a: every answer belongs to a question of this form
  for (const questionId of answers.keys()) {
    if (!questionIds.has(questionId))
      details[questionId] = "This question isn't in the form"
  }

  // Which sections did the person actually go through?
  const visited = getVisitedSectionIds(form.sections, answers)

  // CHECK 6b and 7: each question's answer, and required ones
  const toSave: { questionId: string; value: unknown }[] = []

  for (const q of questions) {
    if (q.type === "TITLE_BLOCK" || q.type === "IMAGE_BLOCK") continue // not questions
    if (!visited.has(q.sectionId)) continue // skipped section: ignore

    const value = answers.get(q.id)

    if (isEmptyAnswer(value)) {
      if (q.required) details[q.id] = "This is a required question"
      continue // blank answers aren't saved
    }

    const error = checkAnswer(q, value)
    if (error) details[q.id] = error
    else toSave.push({ questionId: q.id, value })
  }

  if (Object.keys(details).length > 0) return { status: "invalid", details }

  // SAVE: the response and all its answers, together
  const response = await prisma.$transaction(async (tx) => {
    const created = await tx.response.create({
      data: {
        formId: form.id,
        respondentId: userId,
        respondentEmail: form.collectEmails ? (input.email ?? null) : null,
        editToken: form.allowEditAfterSubmit ? nanoid(32) : null,
      },
    })

    await tx.answer.createMany({
      data: toSave.map((a) => ({
        responseId: created.id,
        questionId: a.questionId,
        value: a.value as Prisma.InputJsonValue,
      })),
    })

    return created
  })

  return {
    status: "ok",
    responseId: response.id,
    confirmationMessage: form.confirmationMessage,
    editUrl: response.editToken ? `/r/${response.editToken}` : null,
    score: null, // quiz grading comes in a later step
  }
}
