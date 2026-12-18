import Link from "next/link"
import { EyeIcon, PencilIcon } from "lucide-react"

import type { Accent, FormDraft } from "@/components/formly/form-data"
import { RespondentForm } from "@/components/formly/respondent-form"
import { Button } from "@/components/ui/button"
import type { FormFont } from "@/lib/form-theme"

interface PreviewViewProps {
  formId: string
  form: FormDraft
  accent: Accent
  font: FormFont
  collectEmail: boolean
}

/** Creator's preview: the public form with a banner; nothing is recorded. */
function PreviewView({ formId, form, accent, font, collectEmail }: PreviewViewProps) {
  return (
    <div className="min-h-svh bg-background">
      <div className="sticky top-0 z-40 flex h-14 items-center gap-3 bg-primary px-4 text-primary-foreground">
        <EyeIcon aria-hidden="true" className="size-4 flex-none" />
        <span className="min-w-0 truncate font-medium">Previewing “{form.title}”</span>
        <Button asChild size="sm" variant="secondary" className="ml-auto">
          <Link href={`/forms/${formId}/edit`}>
            <PencilIcon data-icon="inline-start" />
            Back to editing
          </Link>
        </Button>
      </div>
      <RespondentForm form={form} accent={accent} font={font} preview collectEmail={collectEmail} />
    </div>
  )
}

export { PreviewView }
