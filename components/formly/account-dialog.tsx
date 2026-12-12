"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"

import { ConfirmDialog } from "@/components/formly/confirm-dialog"
import type { FormlyUser } from "@/components/formly/user-menu"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Spinner } from "@/components/ui/spinner"
import { authClient } from "@/lib/auth-client"

interface AccountDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  user: FormlyUser
}

/** Account settings, opened from the UserMenu: name, password reset, delete account. */
function AccountDialog({ open, onOpenChange, user }: AccountDialogProps) {
  const router = useRouter()
  const [name, setName] = React.useState(user.name)
  const [nameError, setNameError] = React.useState("")
  const [saving, setSaving] = React.useState(false)
  const [sendingReset, setSendingReset] = React.useState(false)

  // Start from the current name each time the dialog opens.
  const [lastOpen, setLastOpen] = React.useState(open)
  if (open !== lastOpen) {
    setLastOpen(open)
    if (open) {
      setName(user.name)
      setNameError("")
    }
  }

  const save = async (e: React.FormEvent) => {
    e.preventDefault()
    const trimmed = name.trim()
    if (!trimmed) return setNameError("Enter your name")
    if (trimmed === user.name) return onOpenChange(false)
    setSaving(true)
    const { error } = await authClient.updateUser({ name: trimmed })
    setSaving(false)
    if (error) return toast.error("We couldn't save your name. Try again.")
    onOpenChange(false)
    toast("Account saved")
    router.refresh()
  }

  const sendReset = async () => {
    setSendingReset(true)
    const { error } = await authClient.requestPasswordReset({ email: user.email, redirectTo: "/reset-password" })
    setSendingReset(false)
    if (error) return toast.error("We couldn't send the link. Try again in a moment.")
    toast(`We sent a password reset link to ${user.email}`)
  }

  const deleteAccount = async () => {
    const { error } = await authClient.deleteUser({ callbackURL: "/" })
    if (error) {
      // better-auth only deletes from a recent sign-in.
      return toast.error(
        error.code === "SESSION_EXPIRED"
          ? "For your security, sign in again, then delete your account."
          : "We couldn't delete your account. Try again in a moment."
      )
    }
    toast("Your account was deleted")
    router.replace("/")
    router.refresh()
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-120">
        <form noValidate className="flex flex-col gap-5" onSubmit={save}>
          <DialogHeader>
            <DialogTitle>Account settings</DialogTitle>
            <DialogDescription>
              Your name and email show on forms you share with collaborators.
            </DialogDescription>
          </DialogHeader>
          <FieldGroup className="gap-4">
            <Field data-invalid={!!nameError || undefined}>
              <FieldLabel htmlFor="acct-name">Name</FieldLabel>
              <Input
                id="acct-name"
                autoComplete="name"
                value={name}
                aria-invalid={!!nameError}
                onChange={(e) => {
                  setName(e.target.value)
                  setNameError("")
                }}
              />
              {nameError ? <FieldError>{nameError}</FieldError> : null}
            </Field>
            <Field>
              <FieldLabel htmlFor="acct-email">Email</FieldLabel>
              <Input id="acct-email" type="email" value={user.email} readOnly className="bg-muted" />
              <FieldDescription>Used to sign in.</FieldDescription>
            </Field>
            <div className="flex items-center justify-between gap-3 rounded-lg border px-3.5 py-3">
              <span>
                <span className="block text-sm font-medium">Password</span>
                <span className="text-xs text-muted-foreground">We email you a link to choose a new one.</span>
              </span>
              <Button type="button" variant="outline" size="sm" disabled={sendingReset} onClick={sendReset}>
                {sendingReset ? <Spinner data-icon="inline-start" /> : null}
                Change password
              </Button>
            </div>
          </FieldGroup>
          <DialogFooter className="sm:justify-between">
            <ConfirmDialog
              trigger={
                <Button type="button" variant="ghost" className="text-destructive hover:text-destructive">
                  Delete account
                </Button>
              }
              title="Delete your account?"
              description="This removes your account, every form you own and all their responses. You can't undo this."
              confirmLabel="Delete account"
              onConfirm={deleteAccount}
            />
            <div className="flex flex-col-reverse gap-2 sm:flex-row">
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={saving}>
                {saving ? <Spinner data-icon="inline-start" /> : null}
                Save changes
              </Button>
            </div>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

export { AccountDialog }
