"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { CheckIcon, CodeIcon, CopyIcon, LinkIcon, UsersIcon } from "lucide-react"
import { toast } from "sonner"

import { UserAvatar, type FormlyUser } from "@/components/formly/user-menu"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Skeleton } from "@/components/ui/skeleton"
import { Spinner } from "@/components/ui/spinner"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Textarea } from "@/components/ui/textarea"
import { api, errorMessage } from "@/lib/api-client"

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

/** One row of GET /api/forms/[id]/collaborators. */
export interface Collaborator {
  userId: string
  name: string
  email: string
  image?: string | null
  role: "owner" | "editor"
}

export interface ShareDialogProps {
  open?: boolean
  onOpenChange?: (open: boolean) => void
  trigger?: React.ReactElement
  /** Full public URL, e.g. https://formly.app/f/k3Jd9aQ2xP7z */
  link: string
  /** Load and change collaborators through the API. Omit for a local demo. */
  formId?: string
  currentUser: FormlyUser
  /** Only the owner can invite and remove people. */
  canManage?: boolean
  /** Demo list used when there is no formId. */
  collaborators?: Collaborator[]
  defaultTab?: "link" | "embed" | "people"
}

function useCopied() {
  const [copied, setCopied] = React.useState(false)
  const copy = async (text: string, message: string) => {
    try {
      await navigator.clipboard.writeText(text)
    } catch {
      // Clipboard can be blocked; the field is still selectable.
    }
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
    toast.success(message)
  }
  return [copied, copy] as const
}

/** The Send dialog: Link, Embed and Collaborators tabs. */
function ShareDialog({
  open,
  onOpenChange,
  trigger,
  link,
  formId,
  currentUser,
  canManage = true,
  collaborators: demoPeople,
  defaultTab = "link",
}: ShareDialogProps) {
  const router = useRouter()
  const [linkCopied, copyLink] = useCopied()
  const [embedCopied, copyEmbed] = useCopied()
  const [width, setWidth] = React.useState("640")
  const [height, setHeight] = React.useState("800")
  const [people, setPeople] = React.useState<Collaborator[] | null>(
    formId
      ? null
      : [{ userId: "me", name: currentUser.name, email: currentUser.email, role: "owner" }, ...(demoPeople ?? [])]
  )
  const [loadError, setLoadError] = React.useState("")
  const [invite, setInvite] = React.useState("")
  const [inviteError, setInviteError] = React.useState("")
  const [inviting, setInviting] = React.useState(false)
  const [removing, setRemoving] = React.useState<string | null>(null)

  const base = formId ? `/api/forms/${formId}/collaborators` : null

  const load = React.useCallback(async () => {
    if (!base) return
    try {
      const { items } = await api<{ items: Collaborator[] }>(base)
      setPeople(items)
      setLoadError("")
    } catch (e) {
      setLoadError(errorMessage(e, "We couldn't load collaborators."))
    }
  }, [base])

  // Load (or refresh) the list each time the dialog opens.
  React.useEffect(() => {
    // State changes only after the request finishes.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (open) void load()
  }, [open, load])

  const embed = `<iframe src="${link}?embed=1" width="${width}" height="${height}" frameborder="0">Loading…</iframe>`

  const addPerson = async () => {
    const email = invite.trim().toLowerCase()
    if (!EMAIL_RE.test(email)) return setInviteError("Enter an email address like name@example.com")
    if (people?.some((p) => p.email.toLowerCase() === email)) return setInviteError("That person already has access")
    if (!base) {
      setPeople((list) => [...(list ?? []), { userId: email, name: email.split("@")[0], email, role: "editor" }])
      setInvite("")
      return toast.success(`Invited ${email}`)
    }
    setInviting(true)
    try {
      const added = await api<Collaborator>(base, { method: "POST", body: { email } })
      setPeople((list) => [...(list ?? []), { ...added, role: "editor" }])
      setInvite("")
      setInviteError("")
      toast.success(`Invited ${email}`)
    } catch (e) {
      setInviteError(errorMessage(e, "We couldn't invite that person. Try again."))
    } finally {
      setInviting(false)
    }
  }

  const removePerson = async (p: Collaborator) => {
    if (base) {
      setRemoving(p.userId)
      try {
        await api(`${base}/${p.userId}`, { method: "DELETE" })
      } catch (e) {
        setRemoving(null)
        return toast.error(errorMessage(e, "We couldn't remove that person. Try again."))
      }
      setRemoving(null)
    }
    if (base && p.email === currentUser.email) {
      // Leaving a form you don't own: you no longer have access to it.
      toast("You left the form")
      router.replace("/dashboard")
      router.refresh()
      return
    }
    setPeople((list) => (list ?? []).filter((x) => x.userId !== p.userId))
    toast(`Removed ${p.email}`)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {trigger ? <DialogTrigger asChild>{trigger}</DialogTrigger> : null}
      <DialogContent className="sm:max-w-135">
        <DialogHeader>
          <DialogTitle>Send form</DialogTitle>
          <DialogDescription>
            Anyone with the link can respond while the form is accepting responses.
          </DialogDescription>
        </DialogHeader>

        <Tabs defaultValue={defaultTab} className="min-w-0 gap-5">
          <TabsList aria-label="Ways to send">
            <TabsTrigger value="link">
              <LinkIcon />
              Link
            </TabsTrigger>
            <TabsTrigger value="embed">
              <CodeIcon />
              Embed
            </TabsTrigger>
            <TabsTrigger value="people">
              <UsersIcon />
              Collaborators
            </TabsTrigger>
          </TabsList>

          <TabsContent value="link">
            <Field>
              <FieldLabel htmlFor="share-link">Form link</FieldLabel>
              <div className="flex gap-2">
                <Input
                  id="share-link"
                  readOnly
                  value={link}
                  onFocus={(e) => e.target.select()}
                  className="bg-muted font-mono text-[13px] md:text-[13px]"
                />
                <Button className="flex-none" onClick={() => copyLink(link, "Link copied")}>
                  {linkCopied ? <CheckIcon data-icon="inline-start" /> : <CopyIcon data-icon="inline-start" />}
                  {linkCopied ? "Copied" : "Copy link"}
                </Button>
              </div>
            </Field>
          </TabsContent>

          <TabsContent value="embed">
            <FieldGroup className="gap-4">
              <div className="grid grid-cols-2 gap-3">
                <Field>
                  <FieldLabel htmlFor="embed-w">Width (px)</FieldLabel>
                  <Input id="embed-w" type="number" min={200} value={width} onChange={(e) => setWidth(e.target.value)} />
                </Field>
                <Field>
                  <FieldLabel htmlFor="embed-h">Height (px)</FieldLabel>
                  <Input id="embed-h" type="number" min={200} value={height} onChange={(e) => setHeight(e.target.value)} />
                </Field>
              </div>
              <Field>
                <FieldLabel htmlFor="embed-code">Embed code</FieldLabel>
                <Textarea id="embed-code" readOnly rows={3} value={embed} className="font-mono text-xs md:text-xs" />
              </Field>
              <Button variant="outline" className="self-start" onClick={() => copyEmbed(embed, "Embed code copied")}>
                {embedCopied ? <CheckIcon data-icon="inline-start" /> : <CopyIcon data-icon="inline-start" />}
                {embedCopied ? "Copied" : "Copy code"}
              </Button>
            </FieldGroup>
          </TabsContent>

          <TabsContent value="people" className="flex flex-col gap-4">
            {canManage ? (
              <form
                noValidate
                className="flex items-start gap-2"
                onSubmit={(e) => {
                  e.preventDefault()
                  void addPerson()
                }}
              >
                <Field data-invalid={!!inviteError || undefined} className="flex-1">
                  <FieldLabel htmlFor="invite-email">Add an editor</FieldLabel>
                  <Input
                    id="invite-email"
                    type="email"
                    placeholder="name@example.com"
                    value={invite}
                    aria-invalid={!!inviteError}
                    onChange={(e) => {
                      setInvite(e.target.value)
                      setInviteError("")
                    }}
                  />
                  {inviteError ? <FieldError>{inviteError}</FieldError> : null}
                </Field>
                <Button type="submit" className="mt-[22px] flex-none" disabled={inviting}>
                  {inviting ? <Spinner data-icon="inline-start" /> : null}
                  Invite
                </Button>
              </form>
            ) : (
              <p className="text-sm text-muted-foreground">Only the owner can add or remove editors.</p>
            )}

            {loadError ? (
              <p className="text-sm text-destructive">
                {loadError}{" "}
                <Button variant="link" size="sm" className="h-auto p-0" onClick={load}>
                  Try again
                </Button>
              </p>
            ) : !people ? (
              <div className="flex flex-col gap-2" aria-label="Loading collaborators">
                <Skeleton className="h-13" />
                <Skeleton className="h-13" />
              </div>
            ) : (
              <ul className="flex flex-col divide-y rounded-lg border">
                {people.map((p) => {
                  const isMe = p.email === currentUser.email
                  return (
                    <li key={p.userId} className="flex items-center gap-3 px-3 py-2.5">
                      <UserAvatar user={p} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium">
                          {p.name}
                          {isMe ? " (you)" : ""}
                        </span>
                        <span className="block truncate text-xs text-muted-foreground">{p.email}</span>
                      </span>
                      {p.role === "owner" ? (
                        <span className="text-xs text-muted-foreground">Owner</span>
                      ) : canManage || isMe ? (
                        <Button
                          variant="ghost"
                          size="sm"
                          disabled={removing === p.userId}
                          onClick={() => removePerson(p)}
                        >
                          {removing === p.userId ? <Spinner data-icon="inline-start" /> : null}
                          {isMe ? "Leave" : "Remove"}
                        </Button>
                      ) : (
                        <span className="text-xs text-muted-foreground">Editor</span>
                      )}
                    </li>
                  )
                })}
              </ul>
            )}
          </TabsContent>
        </Tabs>

        <DialogFooter>
          <DialogClose asChild>
            <Button variant="outline">Done</Button>
          </DialogClose>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

export { ShareDialog }
