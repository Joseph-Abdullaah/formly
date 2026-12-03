import type { NavAction, QuestionType } from "@/generated/prisma/client"

type SectionForPath = {
  id: string
  afterAction: NavAction
  targetSectionId: string | null
  questions: {
    id: string
    type: QuestionType
    config: unknown
    options: {
      id: string
      navAction: NavAction
      targetSectionId: string | null
    }[]
  }[]
}

export function getVisitedSectionIds(
  sections: SectionForPath[],
  answers: Map<string, unknown>
): Set<string> {
  const visited = new Set<string>()
  let index = 0 // start at the first section

  while (
    index >= 0 &&
    index < sections.length &&
    !visited.has(sections[index].id)
  ) {
    const section = sections[index]
    visited.add(section.id)

    // Default: what the section says to do next
    let action = section.afterAction
    let target = section.targetSectionId

    // An answer can override it ("go to section based on answer")
    for (const q of section.questions) {
      const config = (q.config ?? {}) as Record<string, unknown>
      if (!config.goToSectionByAnswer) continue

      const answer = answers.get(q.id) as { optionId?: string } | undefined
      const picked = q.options.find((o) => o.id === answer?.optionId)
      if (picked && picked.navAction !== "NEXT") {
        action = picked.navAction
        target = picked.targetSectionId
      }
    }

    if (action === "SUBMIT") break // form ends here
    if (action === "GO_TO_SECTION")
      index = sections.findIndex((s) => s.id === target)
    else index++ // NEXT
  }

  return visited
}
