import { ACCENTS, type Accent } from "@/components/formly/form-data"

export type FormFont = "default" | "serif" | "mono"

export interface FormTheme {
  accent: Accent
  font: FormFont
  headerImageUrl: string | null
}

/** Read Form.theme (JSON) safely, falling back to the defaults. */
export function parseTheme(theme: unknown): FormTheme {
  const t = (theme && typeof theme === "object" ? theme : {}) as Record<string, unknown>
  const accent = ACCENTS.includes(t.color as Accent) ? (t.color as Accent) : "violet"
  const font: FormFont = t.font === "serif" || t.font === "mono" ? t.font : "default"
  const headerImageUrl = typeof t.headerImageUrl === "string" ? t.headerImageUrl : null
  return { accent, font, headerImageUrl }
}
