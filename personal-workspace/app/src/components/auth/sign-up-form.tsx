"use client"

import { LoaderCircle } from "lucide-react"
import Link from "next/link"
import { useRouter } from "next/navigation"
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
  const router = useRouter()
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
      router.replace("/")
      router.refresh()
    } catch {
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
          <FieldLabel htmlFor="sign-up-name">{t.auth.name}</FieldLabel>
          <Input
            id="sign-up-name"
            autoComplete="name"
            required
            value={name}
            onChange={(event) => setName(event.target.value)}
            disabled={pending}
            aria-invalid={!!errors.name}
            aria-describedby={errors.name ? "sign-up-name-error" : undefined}
            className="min-h-11"
          />
          {errors.name && (
            <FieldError id="sign-up-name-error">{errors.name}</FieldError>
          )}
        </Field>
        <Field data-invalid={!!errors.email}>
          <FieldLabel htmlFor="sign-up-email">{t.auth.email}</FieldLabel>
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
            className="min-h-11"
          />
          {errors.email && (
            <FieldError id="sign-up-email-error">{errors.email}</FieldError>
          )}
        </Field>
        <Field data-invalid={!!errors.password}>
          <FieldLabel htmlFor="sign-up-password">{t.auth.password}</FieldLabel>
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
            className="min-h-11"
          />
          {errors.password && (
            <FieldError id="sign-up-password-error">
              {errors.password}
            </FieldError>
          )}
        </Field>
        <Field data-invalid={!!errors.confirmPassword}>
          <FieldLabel htmlFor="sign-up-confirm-password">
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
            className="min-h-11"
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
      <Button type="submit" disabled={pending} className="min-h-11 w-full">
        {pending && (
          <LoaderCircle data-icon="inline-start" className="animate-spin" />
        )}
        {pending ? t.auth.pending : t.auth.signUp}
      </Button>
      <p className="text-center text-sm text-muted-foreground">
        {t.auth.haveAccount}{" "}
        <Link
          href="/sign-in"
          className="font-medium text-primary underline-offset-4 hover:underline"
        >
          {t.auth.signIn}
        </Link>
      </p>
    </form>
  )
}
