"use client"

import { Check, LoaderCircle } from "lucide-react"
import { useState, type FormEvent } from "react"

import { Button } from "@/components/ui/button"
import {
  Card,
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
  FieldLabel,
} from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import type { Locale } from "@/lib/i18n"
import { saveMuseSettings } from "@/modules/studio/ai-settings-actions"

export function MuseSettingsForm({
  locale,
  initialClipTimeoutSec,
}: {
  locale: Locale
  initialClipTimeoutSec: number
}) {
  const isVi = locale === "vi"
  const [timeout, setTimeoutValue] = useState(String(initialClipTimeoutSec))
  const [pending, setPending] = useState(false)
  const [saved, setSaved] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    setSaved(false)
    const value = Number(timeout)
    if (!Number.isInteger(value) || value < 60 || value > 900) {
      setError(
        isVi
          ? "Thời gian chờ phải là số nguyên từ 60 đến 900 giây."
          : "Timeout must be an integer between 60 and 900 seconds."
      )
      return
    }
    setError(null)
    setPending(true)
    try {
      const result = await saveMuseSettings({ clipTimeoutSec: value })
      if (result.ok) setSaved(true)
      else setError(isVi ? "Không thể lưu cài đặt." : "Could not save settings.")
    } finally {
      setPending(false)
    }
  }

  return (
    <Card className="max-w-2xl">
      <form onSubmit={handleSubmit}>
        <CardHeader className="border-b border-border/60 pb-4">
          <CardTitle>{isVi ? "Cài đặt Muse" : "Muse settings"}</CardTitle>
          <CardDescription className="mt-1">
            {isVi
              ? "Thông số khi tạo clip trên Muse."
              : "Options used when generating clips on Muse."}
          </CardDescription>
        </CardHeader>
        <CardContent className="pt-5 pb-6">
          <Field>
            <FieldLabel htmlFor="muse-clip-timeout">
              {isVi
                ? "Thời gian chờ tối đa mỗi clip (giây)"
                : "Max wait per clip (seconds)"}
            </FieldLabel>
            <Input
              id="muse-clip-timeout"
              type="number"
              inputMode="numeric"
              min={60}
              max={900}
              className="max-w-40"
              value={timeout}
              onChange={(e) => setTimeoutValue(e.target.value)}
            />
            <FieldDescription className="text-xs">
              {isVi
                ? "Từ 60 đến 900 giây, mặc định 180 giây."
                : "60 to 900 seconds, default 180."}
            </FieldDescription>
            {error && <FieldError>{error}</FieldError>}
          </Field>
        </CardContent>
        <CardFooter className="flex items-center justify-end gap-3 border-t bg-muted/20 px-4 py-3 sm:px-6">
          {saved && (
            <span className="flex items-center gap-1 text-sm text-emerald-600 dark:text-emerald-400">
              <Check className="size-4" />
              {isVi ? "Đã lưu" : "Saved"}
            </span>
          )}
          <Button type="submit" size="sm" disabled={pending}>
            {pending && <LoaderCircle className="size-4 animate-spin" />}
            {isVi ? "Lưu" : "Save"}
          </Button>
        </CardFooter>
      </form>
    </Card>
  )
}
