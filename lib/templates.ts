import type { QuestionType } from "@/generated/prisma/client"

export type TemplateQuestion = {
  type: QuestionType
  title: string
  required?: boolean
  config?: Record<string, unknown>
  points?: number
  options?: { label: string; kind?: "CHOICE" | "ROW" | "COLUMN"; isCorrect?: boolean; isOther?: boolean }[]
}

export type FormTemplate = {
  title: string
  description: string
  color: string
  collectEmails?: boolean
  isQuiz?: boolean
  questions: TemplateQuestion[]
}

/** Starter forms for the dashboard's "Start a new form" row. */
const TEMPLATE_DATA = {
  "event-registration": {
    title: "Event registration",
    description: "Tell us you're coming. It takes about two minutes.",
    color: "blue",
    collectEmails: true,
    questions: [
      { type: "SHORT_ANSWER", title: "Full name", required: true },
      {
        type: "MULTIPLE_CHOICE",
        title: "Will you attend in person?",
        required: true,
        options: [{ label: "Yes, in person" }, { label: "Online" }, { label: "Not sure yet" }],
      },
      {
        type: "CHECKBOXES",
        title: "Which sessions will you join?",
        options: [{ label: "Morning talks" }, { label: "Workshop" }, { label: "Evening social" }],
      },
      { type: "PARAGRAPH", title: "Dietary needs or accessibility requests" },
    ],
  },
  "feedback-survey": {
    title: "Feedback survey",
    description: "Two minutes, and every answer helps us improve.",
    color: "emerald",
    questions: [
      {
        type: "LINEAR_SCALE",
        title: "How satisfied are you overall?",
        required: true,
        config: { min: 1, max: 5, minLabel: "Not at all", maxLabel: "Very" },
      },
      { type: "PARAGRAPH", title: "What did you like most?" },
      { type: "PARAGRAPH", title: "What should we change?" },
      {
        type: "MULTIPLE_CHOICE",
        title: "Would you recommend us to a friend?",
        options: [{ label: "Yes" }, { label: "Maybe" }, { label: "No" }],
      },
    ],
  },
  quiz: {
    title: "Quiz",
    description: "Answer each question. Your score shows when you submit.",
    color: "amber",
    isQuiz: true,
    collectEmails: true,
    questions: [
      {
        type: "MULTIPLE_CHOICE",
        title: "What is 7 × 8?",
        required: true,
        points: 1,
        options: [{ label: "54" }, { label: "56", isCorrect: true }, { label: "64" }],
      },
      {
        type: "CHECKBOXES",
        title: "Which of these are prime numbers?",
        required: true,
        points: 2,
        options: [{ label: "2", isCorrect: true }, { label: "9" }, { label: "11", isCorrect: true }, { label: "15" }],
      },
      { type: "SHORT_ANSWER", title: "Explain your answer to the last question", points: 2 },
    ],
  },
  "contact-information": {
    title: "Contact information",
    description: "Leave your details and we'll get back to you.",
    color: "rose",
    questions: [
      { type: "SHORT_ANSWER", title: "Name", required: true },
      {
        type: "SHORT_ANSWER",
        title: "Email",
        required: true,
        config: { validation: { kind: "email" } },
      },
      { type: "SHORT_ANSWER", title: "Phone number" },
      { type: "PARAGRAPH", title: "How can we help?" },
    ],
  },
  "course-evaluation": {
    title: "Course evaluation",
    description: "Your answers are anonymous and help shape next term.",
    color: "slate",
    questions: [
      {
        type: "LINEAR_SCALE",
        title: "How clear were the lessons?",
        required: true,
        config: { min: 1, max: 5, minLabel: "Unclear", maxLabel: "Very clear" },
      },
      {
        type: "MC_GRID",
        title: "Rate each part of the course",
        options: [
          ...["Lectures", "Assignments", "Labs"].map((label) => ({ label, kind: "ROW" as const })),
          ...["Poor", "Fair", "Good", "Excellent"].map((label) => ({ label, kind: "COLUMN" as const })),
        ],
      },
      { type: "PARAGRAPH", title: "What would you improve?" },
    ],
  },
} satisfies Record<string, FormTemplate>

export type TemplateKey = keyof typeof TEMPLATE_DATA
export const TEMPLATES: Record<TemplateKey, FormTemplate> = TEMPLATE_DATA
export const TEMPLATE_KEYS = Object.keys(TEMPLATES) as [TemplateKey, ...TemplateKey[]]
