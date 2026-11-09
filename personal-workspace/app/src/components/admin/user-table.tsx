"use client"

import { useState, useTransition, type FormEvent } from "react"
import { useRouter } from "next/navigation"
import {
  KeyRound,
  LoaderCircle,
  MoreHorizontal,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
} from "lucide-react"

import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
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

  // Dialog states
  const [modulesDialogOpen, setModulesDialogOpen] = useState(false)
  const [banDialogOpen, setBanDialogOpen] = useState(false)
  const [passwordDialogOpen, setPasswordDialogOpen] = useState(false)

  // Password state
  const [password, setPassword] = useState("")
  const [passwordError, setPasswordError] = useState<string | null>(null)

  // Feedback state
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
    runAction(
      () => setUserPassword(user.id, password),
      () => {
        setPassword("")
        setPasswordDialogOpen(false)
        setFeedback({ error: false, message: t.admin.passwordUpdated })
      }
    )
  }

  return (
    <>
      <tr className="border-b align-top transition-colors hover:bg-muted/30 last:border-0" aria-busy={pending}>
        <th scope="row" className="p-4 text-left font-medium">
          <div className="max-w-56 break-words text-foreground font-semibold">
            {user.name}
          </div>
          <div className="mt-1 max-w-56 text-sm font-normal break-all text-muted-foreground">
            {user.email}
          </div>
          {feedback && (
            <p
              role={feedback.error ? "alert" : "status"}
              className={`mt-1.5 text-xs ${
                feedback.error ? "text-destructive font-medium" : "text-emerald-600 dark:text-emerald-400"
              }`}
            >
              {feedback.message}
            </p>
          )}
        </th>

        <td className="p-4 text-sm">
          <span
            className={`inline-flex items-center rounded-md px-2 py-0.5 text-xs font-medium ${
              isProtected
                ? "border border-teal-500/30 bg-teal-500/10 text-teal-700 dark:text-teal-300"
                : "border border-border bg-muted/60 text-muted-foreground"
            }`}
          >
            {isProtected ? t.admin.adminRole : t.admin.userRole}
          </span>
        </td>

        <td className="p-4 text-sm">
          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium ${
              user.banned
                ? "border border-destructive/30 bg-destructive/10 text-destructive"
                : "border border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
            }`}
          >
            <span
              className={`size-1.5 rounded-full ${
                user.banned ? "bg-destructive" : "bg-emerald-500"
              }`}
            />
            {user.banned ? t.admin.banned : t.admin.active}
          </span>
        </td>

        <td className="p-4 text-sm whitespace-nowrap text-muted-foreground">
          <time dateTime={user.createdAt}>
            {new Intl.DateTimeFormat(locale === "vi" ? "vi-VN" : "en-US", {
              dateStyle: "medium",
              timeZone: "Asia/Ho_Chi_Minh",
            }).format(new Date(user.createdAt))}
          </time>
        </td>

        {/* Enabled Modules Column */}
        <td className="p-4">
          {isProtected ? (
            <span className="text-xs text-muted-foreground italic">
              {t.admin.adminProtected}
            </span>
          ) : (
            <div className="flex flex-col items-start gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                {user.modules.length === 0 ? (
                  <span className="text-xs text-muted-foreground italic">
                    {t.admin.noModulesEnabled}
                  </span>
                ) : (
                  user.modules.map((slug) => {
                    const item = navItems.find((entry) => entry.slug === slug)
                    if (!item) return null
                    return (
                      <span
                        key={slug}
                        className="inline-flex items-center gap-1 rounded-md border border-border bg-background px-2 py-0.5 text-xs font-medium text-foreground"
                      >
                        <item.icon className="size-3 text-primary" />
                        {t.nav[item.key]}
                      </span>
                    )
                  })
                )}
              </div>
              <Button
                type="button"
                variant="outline"
                size="xs"
                className="h-7 gap-1.5 rounded-md px-2.5 text-xs font-medium"
                disabled={pending}
                onClick={() => setModulesDialogOpen(true)}
              >
                <SlidersHorizontal className="size-3 text-muted-foreground" />
                {t.admin.editModules}
              </Button>
            </div>
          )}
        </td>

        {/* Action Column with Horizontal 3-Dots */}
        <td className="p-4 text-right">
          {isProtected ? (
            <span className="text-xs text-muted-foreground italic">—</span>
          ) : (
            <DropdownMenu>
              <DropdownMenuTrigger
                render={
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    className="size-8 rounded-lg hover:bg-muted"
                    aria-label={t.admin.actions}
                    disabled={pending}
                  />
                }
              >
                <MoreHorizontal className="size-4" />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-48">
                <DropdownMenuItem
                  variant={user.banned ? "default" : "destructive"}
                  onClick={() => setBanDialogOpen(true)}
                >
                  {user.banned ? (
                    <ShieldCheck className="size-4" />
                  ) : (
                    <ShieldAlert className="size-4" />
                  )}
                  <span>{user.banned ? t.admin.unban : t.admin.ban}</span>
                </DropdownMenuItem>

                <DropdownMenuSeparator />

                <DropdownMenuItem
                  onClick={() => {
                    setPassword("")
                    setPasswordError(null)
                    setPasswordDialogOpen(true)
                  }}
                >
                  <KeyRound className="size-4" />
                  <span>{t.admin.setPassword}</span>
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        </td>
      </tr>

      {/* Dialog 1: Manage Modules */}
      {!isProtected && (
        <Dialog open={modulesDialogOpen} onOpenChange={setModulesDialogOpen}>
          <DialogContent className="sm:max-w-md">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <SlidersHorizontal className="size-5 text-primary" />
                <span>{t.admin.manageModules}</span>
              </DialogTitle>
              <DialogDescription>
                {t.admin.manageModulesDescription} ({user.name} · {user.email})
              </DialogDescription>
            </DialogHeader>

            <fieldset disabled={pending} className="my-2 flex flex-col gap-2">
              <legend className="sr-only">
                {t.admin.modules}: {user.email}
              </legend>
              {moduleSlugs.map((slug) => {
                const item = navItems.find((entry) => entry.slug === slug)
                if (!item) return null
                const isChecked = user.modules.includes(slug)
                return (
                  <label
                    key={slug}
                    className="flex min-h-12 cursor-pointer items-center justify-between rounded-lg border border-border bg-card p-3 transition-colors hover:bg-accent/40"
                  >
                    <div className="flex items-center gap-3">
                      <div className="flex size-8 items-center justify-center rounded-md border border-border bg-muted/60 text-primary">
                        <item.icon className="size-4" />
                      </div>
                      <span className="text-sm font-medium text-foreground">
                        {t.nav[item.key]}
                      </span>
                    </div>
                    <input
                      type="checkbox"
                      checked={isChecked}
                      disabled={pending}
                      className="size-4.5 rounded accent-primary cursor-pointer"
                      onChange={(event) => {
                        const enabled = event.currentTarget.checked
                        runAction(() => toggleModule(user.id, slug, enabled))
                      }}
                    />
                  </label>
                )
              })}
            </fieldset>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                className="min-h-10"
                onClick={() => setModulesDialogOpen(false)}
              >
                {t.admin.close}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}

      {/* Dialog 2: Suspend / Unban Confirmation */}
      {!isProtected && (
        <Dialog open={banDialogOpen} onOpenChange={setBanDialogOpen}>
          <DialogContent className="sm:max-w-md">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                {user.banned ? (
                  <ShieldCheck className="size-5 text-emerald-600" />
                ) : (
                  <ShieldAlert className="size-5 text-destructive" />
                )}
                <span>{user.banned ? t.admin.unban : t.admin.ban}</span>
              </DialogTitle>
              <DialogDescription>
                {user.banned ? t.admin.confirmUnban : t.admin.confirmBan}
              </DialogDescription>
            </DialogHeader>

            <div className="my-2 rounded-lg border border-border bg-muted/30 p-3 text-sm">
              <div className="font-semibold text-foreground">{user.name}</div>
              <div className="text-muted-foreground">{user.email}</div>
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                disabled={pending}
                onClick={() => setBanDialogOpen(false)}
              >
                {t.admin.cancel}
              </Button>
              <Button
                type="button"
                variant={user.banned ? "default" : "destructive"}
                disabled={pending}
                onClick={() => {
                  runAction(
                    () => (user.banned ? unbanUser(user.id) : banUser(user.id)),
                    () => setBanDialogOpen(false)
                  )
                }}
              >
                {pending && (
                  <LoaderCircle className="size-4 animate-spin mr-1.5" />
                )}
                {user.banned ? t.admin.unban : t.admin.ban}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}

      {/* Dialog 3: Set New Password */}
      {!isProtected && (
        <Dialog open={passwordDialogOpen} onOpenChange={setPasswordDialogOpen}>
          <DialogContent className="sm:max-w-md">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <KeyRound className="size-5 text-primary" />
                <span>{t.admin.setPassword}</span>
              </DialogTitle>
              <DialogDescription>
                {t.admin.resetPasswordDescription}
              </DialogDescription>
            </DialogHeader>

            <div className="my-1 rounded-lg border border-border bg-muted/30 p-3 text-sm">
              <div className="font-semibold text-foreground">{user.name}</div>
              <div className="text-muted-foreground">{user.email}</div>
            </div>

            <form onSubmit={submitPassword} noValidate className="flex flex-col gap-4">
              <FieldGroup>
                <Field data-invalid={!!passwordError}>
                  <FieldLabel htmlFor={`dialog-pwd-${user.id}`}>
                    {t.admin.passwordLabel}
                  </FieldLabel>
                  <Input
                    id={`dialog-pwd-${user.id}`}
                    name="newPassword"
                    type="password"
                    autoComplete="new-password"
                    minLength={8}
                    maxLength={128}
                    required
                    placeholder="••••••••"
                    value={password}
                    disabled={pending}
                    aria-invalid={!!passwordError}
                    aria-describedby={
                      passwordError ? `dialog-pwd-error-${user.id}` : undefined
                    }
                    onChange={(event) => {
                      setPassword(event.target.value)
                      setPasswordError(null)
                    }}
                    className="min-h-11"
                  />
                  {passwordError && (
                    <FieldError id={`dialog-pwd-error-${user.id}`}>
                      {passwordError}
                    </FieldError>
                  )}
                </Field>
              </FieldGroup>

              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  disabled={pending}
                  onClick={() => setPasswordDialogOpen(false)}
                >
                  {t.admin.cancel}
                </Button>
                <Button
                  type="submit"
                  disabled={pending || password.length === 0}
                >
                  {pending && (
                    <LoaderCircle className="size-4 animate-spin mr-1.5" />
                  )}
                  {t.admin.save}
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      )}
    </>
  )
}

export function UserTable({ users, moduleSlugs, locale }: UserTableProps) {
  const t = dictionaries[locale]
  if (users.length === 0)
    return <p className="text-muted-foreground">{t.admin.noUsers}</p>
  return (
    <div
      className="relative max-w-full min-w-0 overflow-x-auto rounded-xl border border-border bg-card shadow-xs"
      role="region"
      aria-label={t.admin.title}
      tabIndex={0}
    >
      <table className="w-full text-left">
        <caption className="sr-only">{t.admin.description}</caption>
        <thead className="border-b border-border bg-muted/60 text-sm text-muted-foreground">
          <tr>
            <th scope="col" className="p-4 font-semibold text-foreground">
              {t.auth.name} / {t.auth.email}
            </th>
            <th scope="col" className="p-4 font-semibold text-foreground">
              {t.admin.role}
            </th>
            <th scope="col" className="p-4 font-semibold text-foreground">
              {t.admin.status}
            </th>
            <th scope="col" className="p-4 font-semibold text-foreground">
              {t.admin.createdAt}
            </th>
            <th scope="col" className="p-4 font-semibold text-foreground">
              {t.admin.modules}
            </th>
            <th scope="col" className="p-4 font-semibold text-foreground text-right">
              {t.admin.actions}
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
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
