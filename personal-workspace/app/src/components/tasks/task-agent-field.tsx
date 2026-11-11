"use client"

import { useId } from "react"
import type { Locale } from "@/lib/i18n"
import { Input } from "@/components/ui/input"

export function TaskAgentField({
  locale,
  value,
  onChange,
  disabled,
}: {
  locale: Locale
  value: string
  onChange: (value: string) => void
  disabled?: boolean
}) {
  const id = useId()
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <label htmlFor={id} className="text-sm font-medium">
        {locale === "vi" ? "Giao cho agent" : "Assigned agent"}
      </label>
      <Input
        id={id}
        value={value}
        onChange={(event) => onChange(event.target.value.toLowerCase())}
        disabled={disabled}
        list={`${id}-agents`}
        maxLength={64}
        pattern="[a-z][a-z0-9-]*"
        aria-describedby={`${id}-help`}
        placeholder={locale === "vi" ? "Chưa giao" : "Unassigned"}
        className="min-h-11 md:min-h-9"
      />
      <datalist id={`${id}-agents`}>
        <option value="antigravity">Antigravity</option>
        <option value="codex">Codex</option>
        <option value="claude">Claude</option>
      </datalist>
      <p id={`${id}-help`} className="text-xs text-muted-foreground">
        {locale === "vi"
          ? "Chọn gợi ý hoặc nhập agent khác bằng chữ thường, số và dấu gạch nối. Để trống nếu chưa giao."
          : "Choose a suggestion or enter another agent using lowercase letters, numbers and hyphens. Leave empty to unassign."}
      </p>
    </div>
  )
}
