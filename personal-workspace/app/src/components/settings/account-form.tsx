"use client"

import { Check, ImageUp, LoaderCircle, Trash2 } from "lucide-react"
import { useRouter } from "next/navigation"
import { useRef, useState, type ChangeEvent, type FormEvent } from "react"

import { UserAvatar } from "@/components/user-avatar"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Separator } from "@/components/ui/separator"
import { Switch } from "@/components/ui/switch"
import { authClient } from "@/lib/auth-client"
import { dictionaries, type Locale } from "@/lib/i18n"
import { AVATAR_SIZE, isValidAvatar } from "@/modules/account/avatar"
import { setAvatar } from "@/modules/account/avatar-actions"

async function resizeToDataUrl(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file)
  const side = Math.min(bitmap.width, bitmap.height)
  const canvas = document.createElement("canvas")
  canvas.width = AVATAR_SIZE
  canvas.height = AVATAR_SIZE
  const context = canvas.getContext("2d")
  if (!context) throw new Error("NO_CANVAS")
  // Center-crop to a square, then scale down.
  context.drawImage(
    bitmap,
    (bitmap.width - side) / 2,
    (bitmap.height - side) / 2,
    side,
    side,
    0,
    0,
    AVATAR_SIZE,
    AVATAR_SIZE
  )
  bitmap.close()
  return canvas.toDataURL("image/webp", 0.85)
}

type PasswordErrors = {
  current?: string
  password?: string
  confirm?: string
  form?: string
}

export function AccountForm({
  locale,
  user,
}: {
  locale: Locale
  user: { name: string; email: string; image: string | null }
}) {
  const t = dictionaries[locale]
  const router = useRouter()
  const [name, setName] = useState(user.name)
  const [namePending, setNamePending] = useState(false)
  const [nameError, setNameError] = useState("")
  const [nameSaved, setNameSaved] = useState(false)
  const [currentPassword, setCurrentPassword] = useState("")
  const [newPassword, setNewPassword] = useState("")
  const [confirmPassword, setConfirmPassword] = useState("")
  const [passwordPending, setPasswordPending] = useState(false)
  const [passwordErrors, setPasswordErrors] = useState<PasswordErrors>({})
  const [passwordSaved, setPasswordSaved] = useState(false)
  const [showPasswordChange, setShowPasswordChange] = useState(false)
  const fileInput = useRef<HTMLInputElement>(null)
  const [avatarPending, setAvatarPending] = useState(false)
  const [avatarError, setAvatarError] = useState("")
  const [avatarSaved, setAvatarSaved] = useState(false)

  async function saveAvatar(image: string | null) {
    setAvatarPending(true)
    setAvatarSaved(false)
    setAvatarError("")
    try {
      const result = await setAvatar(image)
      if (!result.ok) {
        setAvatarError(
          result.code === "INVALID"
            ? t.account.avatarInvalid
            : t.auth.genericError
        )
        return
      }
      setAvatarSaved(true)
      router.refresh()
    } catch {
      setAvatarError(t.auth.genericError)
    } finally {
      setAvatarPending(false)
    }
  }

  async function pickAvatar(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.target.value = ""
    if (!file || avatarPending) return
    let image: string
    try {
      image = await resizeToDataUrl(file)
    } catch {
      setAvatarSaved(false)
      setAvatarError(t.account.avatarInvalid)
      return
    }
    if (!isValidAvatar(image)) {
      setAvatarSaved(false)
      setAvatarError(t.account.avatarInvalid)
      return
    }
    await saveAvatar(image)
  }

  async function saveName(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (namePending) return
    setNameSaved(false)
    setNameError("")
    if (!name.trim()) {
      setNameError(t.auth.nameRequired)
      return
    }
    setNamePending(true)
    try {
      const result = await authClient.updateUser({ name: name.trim() })
      if (result.error) {
        setNameError(t.auth.genericError)
        return
      }
      setNameSaved(true)
      router.refresh()
    } catch {
      setNameError(t.auth.genericError)
    } finally {
      setNamePending(false)
    }
  }

  async function changePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (passwordPending) return
    setPasswordSaved(false)
    const nextErrors: PasswordErrors = {}
    if (!currentPassword) nextErrors.current = t.auth.passwordRequired
    if (newPassword.length < 8) nextErrors.password = t.auth.passwordTooShort
    else if (newPassword.length > 128)
      nextErrors.password = t.auth.passwordTooLong
    if (newPassword !== confirmPassword)
      nextErrors.confirm = t.auth.passwordMismatch
    setPasswordErrors(nextErrors)
    if (Object.keys(nextErrors).length) return
    setPasswordPending(true)
    try {
      const result = await authClient.changePassword({
        currentPassword,
        newPassword,
        revokeOtherSessions: true,
      })
      if (result.error) {
        if (
          result.error.code === "INVALID_PASSWORD" ||
          result.error.code === "INVALID_CURRENT_PASSWORD"
        ) {
          setPasswordErrors({ current: t.account.wrongCurrentPassword })
        } else if (result.error.code === "PASSWORD_TOO_SHORT") {
          setPasswordErrors({ password: t.auth.passwordTooShort })
        } else if (result.error.code === "PASSWORD_TOO_LONG") {
          setPasswordErrors({ password: t.auth.passwordTooLong })
        } else {
          setPasswordErrors({
            form:
              result.error.status === 429
                ? t.auth.tooManyRequests
                : t.auth.genericError,
          })
        }
        return
      }
      setCurrentPassword("")
      setNewPassword("")
      setConfirmPassword("")
      setPasswordSaved(true)
      router.refresh()
    } catch {
      setPasswordErrors({ form: t.auth.genericError })
    } finally {
      setPasswordPending(false)
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <Card>
        <CardHeader>
          <CardTitle>
            <h3>{t.account.profileTitle}</h3>
          </CardTitle>
          <CardDescription>{t.account.profileDescription}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          <div
            className="flex items-center gap-4"
            aria-busy={avatarPending}
          >
            <UserAvatar
              name={user.name}
              image={user.image}
              className="size-16 shrink-0 text-xl ring-2 ring-border/50"
            />
            <div className="flex flex-1 flex-col gap-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <input
                  ref={fileInput}
                  id="account-avatar"
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  className="sr-only"
                  aria-describedby="account-avatar-description"
                  onChange={pickAvatar}
                  disabled={avatarPending}
                />
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={avatarPending}
                  onClick={() => fileInput.current?.click()}
                >
                  {avatarPending ? (
                    <LoaderCircle
                      data-icon="inline-start"
                      className="size-3.5 animate-spin"
                    />
                  ) : (
                    <ImageUp data-icon="inline-start" className="size-3.5" />
                  )}
                  {avatarPending ? t.auth.pending : t.account.chooseAvatar}
                </Button>
                {user.image && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="text-muted-foreground hover:text-destructive"
                    disabled={avatarPending}
                    onClick={() => saveAvatar(null)}
                  >
                    <Trash2 data-icon="inline-start" className="size-3.5" />
                    {t.account.removeAvatar}
                  </Button>
                )}
              </div>
              <p
                id="account-avatar-description"
                className="text-xs text-muted-foreground"
              >
                {t.account.avatarDescription}
              </p>
              {avatarError && (
                <p role="alert" className="text-xs text-destructive">
                  {avatarError}
                </p>
              )}
              {avatarSaved && (
                <p
                  role="status"
                  className="flex items-center gap-1.5 text-xs font-medium text-emerald-600 dark:text-emerald-400"
                >
                  <Check className="size-3.5" />
                  {t.account.avatarSaved}
                </p>
              )}
            </div>
          </div>
        </CardContent>
        <Separator />
        <form
          onSubmit={saveName}
          noValidate
          aria-busy={namePending}
          className="flex flex-col"
        >
          <CardContent className="space-y-4 pt-4 pb-6">
            <FieldGroup className="gap-4">
              <Field data-invalid={!!nameError}>
                <FieldLabel htmlFor="account-name">{t.auth.name}</FieldLabel>
                <Input
                  id="account-name"
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  autoComplete="name"
                  required
                  disabled={namePending}
                  aria-invalid={!!nameError}
                  aria-describedby={
                    nameError ? "account-name-error" : undefined
                  }
                  className="h-9 max-w-md"
                />
                {nameError && (
                  <FieldError id="account-name-error">{nameError}</FieldError>
                )}
              </Field>
              <Field>
                <FieldLabel htmlFor="account-email">{t.auth.email}</FieldLabel>
                <Input
                  id="account-email"
                  value={user.email}
                  readOnly
                  type="email"
                  autoComplete="username"
                  aria-describedby="account-email-description"
                  className="h-9 max-w-md bg-muted/40 text-muted-foreground"
                />
                <FieldDescription
                  id="account-email-description"
                  className="text-xs"
                >
                  {t.account.emailDescription}
                </FieldDescription>
              </Field>
            </FieldGroup>
          </CardContent>
          <CardFooter className="flex items-center justify-between border-t bg-muted/20 px-4 py-3 sm:px-6">
            <div>
              {nameSaved && (
                <p
                  role="status"
                  className="flex items-center gap-1.5 text-xs font-medium text-emerald-600 dark:text-emerald-400"
                >
                  <Check className="size-3.5" />
                  {t.account.saved}
                </p>
              )}
            </div>
            <Button type="submit" size="sm" disabled={namePending}>
              {namePending && (
                <LoaderCircle
                  data-icon="inline-start"
                  className="size-3.5 animate-spin"
                />
              )}
              {namePending ? t.auth.pending : t.account.saveName}
            </Button>
          </CardFooter>
        </form>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>
            <h3>{t.account.changePassword}</h3>
          </CardTitle>
          <CardDescription>{t.account.passwordDescription}</CardDescription>
          <CardAction>
            <Switch
              id="toggle-change-password"
              checked={showPasswordChange}
              onCheckedChange={setShowPasswordChange}
              aria-label={t.account.changePassword}
            />
          </CardAction>
        </CardHeader>
        {showPasswordChange && (
          <form
            onSubmit={changePassword}
            noValidate
            aria-busy={passwordPending}
            className="flex flex-col"
          >
            <CardContent className="space-y-4 pb-6">
              <FieldGroup className="gap-4">
                <Field data-invalid={!!passwordErrors.current}>
                  <FieldLabel htmlFor="account-current-password">
                    {t.account.currentPassword}
                  </FieldLabel>
                  <Input
                    id="account-current-password"
                    type="password"
                    autoComplete="current-password"
                    required
                    value={currentPassword}
                    onChange={(event) => setCurrentPassword(event.target.value)}
                    disabled={passwordPending}
                    aria-invalid={!!passwordErrors.current}
                    aria-describedby={
                      passwordErrors.current
                        ? "account-current-password-error"
                        : undefined
                    }
                    className="h-9 max-w-md"
                  />
                  {passwordErrors.current && (
                    <FieldError id="account-current-password-error">
                      {passwordErrors.current}
                    </FieldError>
                  )}
                </Field>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <Field data-invalid={!!passwordErrors.password}>
                    <FieldLabel htmlFor="account-new-password">
                      {t.account.newPassword}
                    </FieldLabel>
                    <Input
                      id="account-new-password"
                      type="password"
                      autoComplete="new-password"
                      required
                      value={newPassword}
                      onChange={(event) => setNewPassword(event.target.value)}
                      disabled={passwordPending}
                      aria-invalid={!!passwordErrors.password}
                      aria-describedby={
                        passwordErrors.password
                          ? "account-new-password-error"
                          : undefined
                      }
                      className="h-9"
                    />
                    {passwordErrors.password && (
                      <FieldError id="account-new-password-error">
                        {passwordErrors.password}
                      </FieldError>
                    )}
                  </Field>
                  <Field data-invalid={!!passwordErrors.confirm}>
                    <FieldLabel htmlFor="account-confirm-password">
                      {t.auth.confirmPassword}
                    </FieldLabel>
                    <Input
                      id="account-confirm-password"
                      type="password"
                      autoComplete="new-password"
                      required
                      value={confirmPassword}
                      onChange={(event) => setConfirmPassword(event.target.value)}
                      disabled={passwordPending}
                      aria-invalid={!!passwordErrors.confirm}
                      aria-describedby={
                        passwordErrors.confirm
                          ? "account-confirm-password-error"
                          : undefined
                      }
                      className="h-9"
                    />
                    {passwordErrors.confirm && (
                      <FieldError id="account-confirm-password-error">
                        {passwordErrors.confirm}
                      </FieldError>
                    )}
                  </Field>
                </div>
              </FieldGroup>
              {passwordErrors.form && (
                <p role="alert" className="text-xs text-destructive">
                  {passwordErrors.form}
                </p>
              )}
            </CardContent>
            <CardFooter className="flex items-center justify-between border-t bg-muted/20 px-4 py-3 sm:px-6">
              <div>
                {passwordSaved && (
                  <p
                    role="status"
                    className="flex items-center gap-1.5 text-xs font-medium text-emerald-600 dark:text-emerald-400"
                  >
                    <Check className="size-3.5" />
                    {t.account.passwordUpdated}
                  </p>
                )}
              </div>
              <Button type="submit" size="sm" disabled={passwordPending}>
                {passwordPending && (
                  <LoaderCircle
                    data-icon="inline-start"
                    className="size-3.5 animate-spin"
                  />
                )}
                {passwordPending ? t.auth.pending : t.account.changePassword}
              </Button>
            </CardFooter>
          </form>
        )}
      </Card>
    </div>
  )
}
