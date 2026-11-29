import { prisma } from "@/lib/prisma"

// "For each question, how many people answered it?"
export function countAnsweredPerQuestion(formId: string) {
  return prisma.$queryRaw<{ questionId: string; count: number }[]>`
    SELECT a."questionId", COUNT(*)::int AS count
    FROM "Answer" a
    JOIN "Question" q ON q."id" = a."questionId"
    WHERE q."formId" = ${formId}
    GROUP BY a."questionId"
  `
}

// "For multiple choice and dropdown: how many picked each option?"
export function countSingleChoices(formId: string) {
  return prisma.$queryRaw<
    { questionId: string; optionId: string; count: number }[]
  >`
    SELECT a."questionId", a."value"->>'optionId' AS "optionId", COUNT(*)::int AS count
    FROM "Answer" a
    JOIN "Question" q ON q."id" = a."questionId"
    WHERE q."formId" = ${formId}
      AND q."type" IN ('MULTIPLE_CHOICE', 'DROPDOWN')
      AND a."value"->>'optionId' IS NOT NULL
    GROUP BY a."questionId", "optionId"
  `
}

// "For checkboxes: how many ticked each option?" (one answer can tick several)
export function countCheckboxChoices(formId: string) {
  return prisma.$queryRaw<
    { questionId: string; optionId: string; count: number }[]
  >`
    SELECT a."questionId", picked AS "optionId", COUNT(*)::int AS count
    FROM "Answer" a
    JOIN "Question" q ON q."id" = a."questionId"
    CROSS JOIN LATERAL jsonb_array_elements_text(a."value"->'optionIds') AS picked
    WHERE q."formId" = ${formId}
      AND q."type" = 'CHECKBOXES'
    GROUP BY a."questionId", picked
  `
}

// "How many wrote something in 'Other'?"
export function countOtherAnswers(formId: string) {
  return prisma.$queryRaw<{ questionId: string; count: number }[]>`
    SELECT a."questionId", COUNT(*)::int AS count
    FROM "Answer" a
    JOIN "Question" q ON q."id" = a."questionId"
    WHERE q."formId" = ${formId}
      AND COALESCE(a."value"->>'other', '') <> ''
    GROUP BY a."questionId"
  `
}

// "For linear scales: how many picked 1, how many picked 2…?"
export function countScaleValues(formId: string) {
  return prisma.$queryRaw<
    { questionId: string; value: number; count: number }[]
  >`
    SELECT a."questionId", (a."value" #>> '{}')::int AS value, COUNT(*)::int AS count
    FROM "Answer" a
    JOIN "Question" q ON q."id" = a."questionId"
    WHERE q."formId" = ${formId}
      AND q."type" = 'LINEAR_SCALE'
    GROUP BY a."questionId", value
  `
}

// "For text, date and time questions: the 10 newest answers each"
export function latestTextAnswers(formId: string) {
  return prisma.$queryRaw<{ questionId: string; text: string }[]>`
    SELECT "questionId", text
    FROM (
      SELECT a."questionId",
             a."value" #>> '{}' AS text,
             ROW_NUMBER() OVER (PARTITION BY a."questionId" ORDER BY r."submittedAt" DESC) AS rank
      FROM "Answer" a
      JOIN "Question" q ON q."id" = a."questionId"
      JOIN "Response" r ON r."id" = a."responseId"
      WHERE q."formId" = ${formId}
        AND q."type" IN ('SHORT_ANSWER', 'PARAGRAPH', 'DATE', 'TIME')
    ) ranked
    WHERE rank <= 10
    ORDER BY "questionId", rank
  `
}
