"use client"

import { LoaderCircle } from "lucide-react"
import Link from "next/link"
import { useState, type FormEvent } from "react"

import { Button } from "@/components/ui/button"
import {
  Field,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { authClient } from "@/lib/auth-client"
import { dictionaries, type Locale } from "@/lib/i18n"

type SignUpErrors = {
  name?: string
  email?: string
  password?: string
  confirmPassword?: string
  form?: string
}

export function SignUpForm({ locale }: { locale: Locale }) {
  const t = dictionaries[locale]
  const [name, setName] = useState("")
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [confirmPassword, setConfirmPassword] = useState("")
  const [pending, setPending] = useState(false)
  const [errors, setErrors] = useState<SignUpErrors>({})

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending) return
    const normalizedEmail = email.trim().toLowerCase()
    const nextErrors: SignUpErrors = {}
    if (!name.trim()) nextErrors.name = t.auth.nameRequired
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail))
      nextErrors.email = t.auth.invalidEmail
    if (password.length < 8) nextErrors.password = t.auth.passwordTooShort
    else if (password.length > 128) nextErrors.password = t.auth.passwordTooLong
    if (password !== confirmPassword)
      nextErrors.confirmPassword = t.auth.passwordMismatch
    setErrors(nextErrors)
    if (Object.keys(nextErrors).length) return
    setPending(true)
    try {
      const result = await authClient.signUp.email({
        name: name.trim(),
        email: normalizedEmail,
        password,
      })
      if (result.error) {
        const code = result.error.code ?? ""
        if (
          code === "USER_ALREADY_EXISTS" ||
          code === "USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL"
        )
          setErrors({ email: t.auth.emailTaken })
        else if (code === "INVALID_EMAIL")
          setErrors({ email: t.auth.invalidEmail })
        else if (code === "PASSWORD_TOO_SHORT")
          setErrors({ password: t.auth.passwordTooShort })
        else if (code === "PASSWORD_TOO_LONG")
          setErrors({ password: t.auth.passwordTooLong })
        else
          setErrors({
            form:
              result.error.status === 429
                ? t.auth.tooManyRequests
                : t.auth.genericError,
          })
        return
      }
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination
      window.location.href = "/"
    } catch (err) {
      console.error("Sign-up exception:", err)
      setErrors({ form: t.auth.genericError })
    } finally {
      setPending(false)
    }
  }

  return (
    <form
      onSubmit={submit}
      noValidate
      aria-busy={pending}
      className="flex flex-col gap-6"
    >
      <FieldGroup>
        <Field data-invalid={!!errors.name}>
          <FieldLabel htmlFor="sign-up-name" className="text-foreground dark:text-slate-200">
            {t.auth.name}
          </FieldLabel>
          <Input
            id="sign-up-name"
            autoComplete="name"
            required
            value={name}
            onChange={(event) => setName(event.target.value)}
            disabled={pending}
            aria-invalid={!!errors.name}
            aria-describedby={errors.name ? "sign-up-name-error" : undefined}
            className="min-h-11 border-input bg-background text-foreground placeholder:text-muted-foreground focus-visible:border-primary dark:border-slate-700 dark:bg-[#070B14] dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus-visible:border-teal-400 dark:focus-visible:ring-teal-400/25"
          />
          {errors.name && (
            <FieldError id="sign-up-name-error">{errors.name}</FieldError>
          )}
        </Field>
        <Field data-invalid={!!errors.email}>
          <FieldLabel htmlFor="sign-up-email" className="text-foreground dark:text-slate-200">
            {t.auth.email}
          </FieldLabel>
          <Input
            id="sign-up-email"
            type="email"
            autoComplete="username"
            required
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            disabled={pending}
            aria-invalid={!!errors.email}
            aria-describedby={errors.email ? "sign-up-email-error" : undefined}
            className="min-h-11 border-input bg-background text-foreground placeholder:text-muted-foreground focus-visible:border-primary dark:border-slate-700 dark:bg-[#070B14] dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus-visible:border-teal-400 dark:focus-visible:ring-teal-400/25"
          />
          {errors.email && (
            <FieldError id="sign-up-email-error">{errors.email}</FieldError>
          )}
        </Field>
        <Field data-invalid={!!errors.password}>
          <FieldLabel htmlFor="sign-up-password" className="text-foreground dark:text-slate-200">
            {t.auth.password}
          </FieldLabel>
          <Input
            id="sign-up-password"
            type="password"
            autoComplete="new-password"
            required
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            disabled={pending}
            aria-invalid={!!errors.password}
            aria-describedby={
              errors.password ? "sign-up-password-error" : undefined
            }
            className="min-h-11 border-input bg-background text-foreground placeholder:text-muted-foreground focus-visible:border-primary dark:border-slate-700 dark:bg-[#070B14] dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus-visible:border-teal-400 dark:focus-visible:ring-teal-400/25"
          />
          {errors.password && (
            <FieldError id="sign-up-password-error">
              {errors.password}
            </FieldError>
          )}
        </Field>
        <Field data-invalid={!!errors.confirmPassword}>
          <FieldLabel htmlFor="sign-up-confirm-password" className="text-foreground dark:text-slate-200">
            {t.auth.confirmPassword}
          </FieldLabel>
          <Input
            id="sign-up-confirm-password"
            type="password"
            autoComplete="new-password"
            required
            value={confirmPassword}
            onChange={(event) => setConfirmPassword(event.target.value)}
            disabled={pending}
            aria-invalid={!!errors.confirmPassword}
            aria-describedby={
              errors.confirmPassword ? "sign-up-confirm-error" : undefined
            }
            className="min-h-11 border-input bg-background text-foreground placeholder:text-muted-foreground focus-visible:border-primary dark:border-slate-700 dark:bg-[#070B14] dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus-visible:border-teal-400 dark:focus-visible:ring-teal-400/25"
          />
          {errors.confirmPassword && (
            <FieldError id="sign-up-confirm-error">
              {errors.confirmPassword}
            </FieldError>
          )}
        </Field>
      </FieldGroup>
      {errors.form && (
        <p role="alert" className="text-sm text-destructive">
          {errors.form}
        </p>
      )}
      <Button
        type="submit"
        disabled={pending}
        className="min-h-11 w-full font-semibold bg-primary text-primary-foreground hover:bg-primary/90 dark:bg-teal-500 dark:text-slate-950 dark:hover:bg-teal-400 shadow-md shadow-primary/20 dark:shadow-teal-500/25 transition-all active:scale-[0.99]"
      >
        {pending && (
          <LoaderCircle data-icon="inline-start" className="animate-spin" />
        )}
        {pending ? t.auth.pending : t.auth.signUp}
      </Button>
      <p className="text-center text-sm text-muted-foreground dark:text-slate-400">
        {t.auth.haveAccount}{" "}
        <Link
          href="/sign-in"
          className="font-medium text-primary underline-offset-4 hover:underline dark:text-teal-400 dark:hover:text-teal-300"
        >
          {t.auth.signIn}
        </Link>
      </p>
    </form>
  )
}
