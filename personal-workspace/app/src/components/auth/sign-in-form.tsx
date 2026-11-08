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

export function SignInForm({ locale }: { locale: Locale }) {
  const t = dictionaries[locale]
  const router = useRouter()
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [pending, setPending] = useState(false)
  const [errors, setErrors] = useState<{
    email?: string
    password?: string
    form?: string
  }>({})

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending) return
    const normalizedEmail = email.trim().toLowerCase()
    const nextErrors: typeof errors = {}
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail))
      nextErrors.email = t.auth.invalidEmail
    if (!password) nextErrors.password = t.auth.passwordRequired
    setErrors(nextErrors)
    if (Object.keys(nextErrors).length) return
    setPending(true)
    try {
      const result = await authClient.signIn.email({
        email: normalizedEmail,
        password,
      })
      if (result.error) {
        setErrors({
          password:
            result.error.status === 429
              ? t.auth.tooManyRequests
              : result.error.code === "BANNED_USER"
                ? t.auth.accountBanned
                : t.auth.invalidCredentials,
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
        <Field data-invalid={!!errors.email}>
          <FieldLabel htmlFor="sign-in-email">{t.auth.email}</FieldLabel>
          <Input
            id="sign-in-email"
            type="email"
            autoComplete="username"
            required
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            disabled={pending}
            aria-invalid={!!errors.email}
            aria-describedby={errors.email ? "sign-in-email-error" : undefined}
            className="min-h-11"
          />
          {errors.email && (
            <FieldError id="sign-in-email-error">{errors.email}</FieldError>
          )}
        </Field>
        <Field data-invalid={!!errors.password}>
          <FieldLabel htmlFor="sign-in-password">{t.auth.password}</FieldLabel>
          <Input
            id="sign-in-password"
            type="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            disabled={pending}
            aria-invalid={!!errors.password}
            aria-describedby={
              errors.password ? "sign-in-password-error" : undefined
            }
            className="min-h-11"
          />
          {errors.password && (
            <FieldError id="sign-in-password-error">
              {errors.password}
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
        {pending ? t.auth.pending : t.auth.signIn}
      </Button>
      <p className="text-center text-sm text-muted-foreground">
        {t.auth.noAccount}{" "}
        <Link
          href="/sign-up"
          className="font-medium text-primary underline-offset-4 hover:underline"
        >
          {t.auth.signUp}
        </Link>
      </p>
    </form>
  )
}
