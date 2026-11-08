"use client"

import { useState, useTransition, type FormEvent } from "react"
import { useRouter } from "next/navigation"

import { Button } from "@/components/ui/button"
import {
  Field,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { dictionaries, type Locale } from "@/lib/i18n"
import { navItems } from "@/lib/nav"
import {
  banUser,
  setUserPassword,
  toggleModule,
  unbanUser,
  type ActionResult,
} from "@/modules/access/admin-actions"

export type AdminUserRow = {
  id: string
  name: string
  email: string
  role: string
  banned: boolean
  createdAt: string
  modules: string[]
}

type UserTableProps = {
  users: AdminUserRow[]
  moduleSlugs: readonly string[]
  locale: Locale
}

function UserRow({
  user,
  moduleSlugs,
  locale,
}: Omit<UserTableProps, "users"> & { user: AdminUserRow }) {
  const t = dictionaries[locale]
  const router = useRouter()
  const [pending, startTransition] = useTransition()
  const [password, setPassword] = useState("")
  const [passwordError, setPasswordError] = useState<string | null>(null)
  const [feedback, setFeedback] = useState<{
    error: boolean
    message: string
  } | null>(null)
  const isProtected = user.role === "admin"

  function messageFor(result: Extract<ActionResult, { ok: false }>) {
    switch (result.code) {
      case "FORBIDDEN":
        return t.admin.forbidden
      case "ADMIN_PROTECTED":
        return t.admin.adminProtected
      case "INVALID_MODULE":
        return t.admin.invalidModule
      default:
        return t.auth.genericError
    }
  }

  function runAction(
    action: () => Promise<ActionResult>,
    onSuccess?: () => void
  ) {
    setFeedback(null)
    startTransition(async () => {
      try {
        const result = await action()
        if (!result.ok) {
          setFeedback({ error: true, message: messageFor(result) })
          return
        }
        onSuccess?.()
        router.refresh()
      } catch {
        setFeedback({ error: true, message: t.auth.genericError })
      }
    })
  }

  function submitPassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setPasswordError(null)
    if (password.length < 8) {
      setPasswordError(t.admin.passwordTooShort)
      return
    }
    if (!window.confirm(t.admin.confirmPasswordReset)) return
    runAction(
      () => setUserPassword(user.id, password),
      () => {
        setPassword("")
        setFeedback({ error: false, message: t.admin.passwordUpdated })
      }
    )
  }

  return (
    <tr className="border-b align-top last:border-0" aria-busy={pending}>
      <th scope="row" className="p-4 text-left font-medium">
        <div className="max-w-56 break-words">{user.name}</div>
        <div className="mt-1 max-w-56 text-sm font-normal break-all text-muted-foreground">
          {user.email}
        </div>
      </th>
      <td className="p-4 text-sm">
        {isProtected ? t.admin.adminRole : t.admin.userRole}
      </td>
      <td className="p-4 text-sm">
        {user.banned ? t.admin.banned : t.admin.active}
      </td>
      <td className="p-4 text-sm whitespace-nowrap">
        <time dateTime={user.createdAt}>
          {new Intl.DateTimeFormat(locale === "vi" ? "vi-VN" : "en-US", {
            dateStyle: "medium",
            timeZone: "Asia/Ho_Chi_Minh",
          }).format(new Date(user.createdAt))}
        </time>
      </td>
      <td className="min-w-48 p-4">
        {isProtected ? (
          <p className="text-sm text-muted-foreground">
            {t.admin.adminProtected}
          </p>
        ) : (
          <fieldset disabled={pending} className="flex flex-col gap-1">
            <legend className="sr-only">
              {t.admin.modules}: {user.email}
            </legend>
            {moduleSlugs.map((slug) => {
              const item = navItems.find((entry) => entry.slug === slug)
              if (!item) return null
              return (
                <label
                  key={slug}
                  className="flex min-h-11 cursor-pointer items-center gap-2 text-sm has-disabled:cursor-default has-disabled:opacity-60"
                >
                  <input
                    type="checkbox"
                    checked={user.modules.includes(slug)}
                    className="size-4 accent-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                    onChange={(event) => {
                      const enabled = event.currentTarget.checked
                      runAction(() => toggleModule(user.id, slug, enabled))
                    }}
                  />
                  {t.nav[item.key]}
                </label>
              )
            })}
          </fieldset>
        )}
      </td>
      <td className="min-w-64 p-4">
        {!isProtected && (
          <div className="flex flex-col gap-4">
            <Button
              type="button"
              variant={user.banned ? "outline" : "destructive"}
              className="min-h-11 self-start"
              disabled={pending}
              onClick={() => {
                if (!user.banned && !window.confirm(t.admin.confirmBan)) return
                runAction(() =>
                  user.banned ? unbanUser(user.id) : banUser(user.id)
                )
              }}
            >
              {user.banned ? t.admin.unban : t.admin.ban}
            </Button>
            <form onSubmit={submitPassword} noValidate>
              <FieldGroup>
                <Field data-invalid={!!passwordError}>
                  <FieldLabel htmlFor={`password-${user.id}`}>
                    {t.admin.passwordLabel}
                  </FieldLabel>
                  <Input
                    id={`password-${user.id}`}
                    name="newPassword"
                    type="password"
                    autoComplete="new-password"
                    minLength={8}
                    maxLength={128}
                    value={password}
                    disabled={pending}
                    aria-invalid={!!passwordError}
                    aria-describedby={
                      passwordError ? `password-error-${user.id}` : undefined
                    }
                    onChange={(event) => {
                      setPassword(event.target.value)
                      setPasswordError(null)
                    }}
                  />
                  {passwordError && (
                    <FieldError id={`password-error-${user.id}`}>
                      {passwordError}
                    </FieldError>
                  )}
                </Field>
                <Button
                  type="submit"
                  variant="outline"
                  className="min-h-11 self-start"
                  disabled={pending || password.length === 0}
                >
                  {t.admin.setPassword}
                </Button>
              </FieldGroup>
            </form>
            {pending && (
              <p role="status" className="text-sm text-muted-foreground">
                {t.auth.pending}
              </p>
            )}
            {feedback && (
              <p
                role={feedback.error ? "alert" : "status"}
                className={
                  feedback.error
                    ? "text-sm text-destructive"
                    : "text-sm text-muted-foreground"
                }
              >
                {feedback.message}
              </p>
            )}
          </div>
        )}
      </td>
    </tr>
  )
}

export function UserTable({ users, moduleSlugs, locale }: UserTableProps) {
  const t = dictionaries[locale]
  if (users.length === 0)
    return <p className="text-muted-foreground">{t.admin.noUsers}</p>
  return (
    <div
      className="relative max-w-full min-w-0 overflow-x-auto rounded-xl border"
      role="region"
      aria-label={t.admin.title}
      tabIndex={0}
    >
      <table className="w-full text-left">
        <caption className="sr-only">{t.admin.description}</caption>
        <thead className="border-b bg-muted text-sm">
          <tr>
            <th scope="col" className="p-4 font-medium">
              {t.auth.name} / {t.auth.email}
            </th>
            <th scope="col" className="p-4 font-medium">
              {t.admin.role}
            </th>
            <th scope="col" className="p-4 font-medium">
              {t.admin.status}
            </th>
            <th scope="col" className="p-4 font-medium">
              {t.admin.createdAt}
            </th>
            <th scope="col" className="p-4 font-medium">
              {t.admin.modules}
            </th>
            <th scope="col" className="p-4 font-medium">
              {t.admin.actions}
            </th>
          </tr>
        </thead>
        <tbody>
          {users.map((user) => (
            <UserRow
              key={user.id}
              user={user}
              locale={locale}
              moduleSlugs={moduleSlugs}
            />
          ))}
        </tbody>
      </table>
    </div>
  )
}
