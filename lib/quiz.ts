import type { OptionKind, QuestionType } from "@/generated/prisma/client"

type GradableQuestion = {
  type: QuestionType
  points: number
  options: { id: string; kind: OptionKind; isCorrect: boolean }[]
}

// Does this question count towards the quiz score?
export function isGraded(question: { type: QuestionType; points: number }) {
  return (
    question.points > 0 &&
    question.type !== "TITLE_BLOCK" &&
    question.type !== "IMAGE_BLOCK"
  )
}

// Score one answer automatically.
// Returns the points earned, or null when a person must grade it (no answer key).
export function autoGrade(
  question: GradableQuestion,
  value: unknown
): number | null {
  if (!isGraded(question)) return null

  const correct = new Set(
    question.options
      .filter((o) => o.kind === "CHOICE" && o.isCorrect)
      .map((o) => o.id)
  )
  if (correct.size === 0) return null // no answer key set → manual grading

  const answer = (value ?? {}) as {
    optionId?: string
    optionIds?: string[]
    other?: string
  }

  switch (question.type) {
    case "MULTIPLE_CHOICE":
    case "DROPDOWN":
      // Right if the picked option is one of the correct ones ("Other" is never right)
      return answer.optionId && correct.has(answer.optionId)
        ? question.points
        : 0

    case "CHECKBOXES": {
      // Right only if they ticked exactly the correct options, no more, no fewer
      const picked = new Set(answer.optionIds ?? [])
      const exact =
        picked.size === correct.size &&
        [...picked].every((id) => correct.has(id)) &&
        !answer.other
      return exact ? question.points : 0
    }

    default:
      return null // text, scale, date… are graded by hand
  }
}

// The best possible score for a form
export function maxScoreOf(
  questions: { type: QuestionType; points: number }[]
) {
  return questions.filter(isGraded).reduce((total, q) => total + q.points, 0)
}

// Is the grade shown straight after submitting? (Settings → Release grade)
export function releasesImmediately(quizSettings: unknown) {
  const settings = (quizSettings ?? {}) as { releaseGrade?: string }
  return (settings.releaseGrade ?? "immediate") === "immediate"
}
