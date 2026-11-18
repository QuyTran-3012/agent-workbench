"use client"

import { ChevronDown, Play } from "lucide-react"

import { previewVoice } from "@/components/studio/voice-settings"
import type { VoiceView } from "@/modules/studio/philosophy/voices"

/** ElevenLabs only accepts 0.7-1.2 (see elevenlabs-client); CIT accepts 0.5-2. */
export function speedRange(engine: string | undefined): { min: number; max: number } {
  return engine === "elevenlabs" ? { min: 0.7, max: 1.2 } : { min: 0.5, max: 2 }
}

const ENGINES = [
  { id: "vieneu", label: "CIT" },
  { id: "elevenlabs", label: "ElevenLabs" },
]
const GENDERS = [
  { id: "male", label: "Nam" },
  { id: "female", label: "Nữ" },
]

/** Show every enabled voice; mark incompatible languages instead of silently hiding them. */
export function VoicePicker({
  id,
  voices,
  value,
  fallbackLabel,
  disabled,
  placeholder,
  onChange,
  language,
  className = "h-8 appearance-none rounded-md border border-input bg-background px-2 py-1 pr-8 text-sm text-foreground dark:[color-scheme:dark] [color-scheme:light]",
}: {
  id: string
  voices: VoiceView[]
  value: string | null
  fallbackLabel?: string | null
  disabled?: boolean
  placeholder: string
  onChange: (voiceId: string) => void
  language?: string
  className?: string
}) {
  const known = voices.some((v) => v.id === value)
  return (
    <div className="flex items-center gap-1">
      <div className="relative">
        <select
          id={id}
          value={value ?? ""}
          disabled={disabled}
          onChange={(e) => e.target.value && onChange(e.target.value)}
          className={className}
        >
          {!value && <option value="">{placeholder}</option>}
          {value && !known && <option value={value} disabled hidden>{fallbackLabel ?? value} (đã tắt hoặc không có trong danh sách)</option>}
          {ENGINES.flatMap((e) =>
            GENDERS.map((g) => {
              const items = voices.filter((v) => v.engine === e.id && v.gender === g.id)
              return items.length ? (
                <optgroup key={`${e.id}-${g.id}`} label={`${e.label} · ${g.label}`}>
                  {items.map((v) => (
                    <option key={v.id} value={v.id} disabled={Boolean(language && v.language && v.language !== language)}>
                      {v.name} · {v.language.toUpperCase()}{language && v.language && v.language !== language ? " — khác ngôn ngữ video" : ""}
                    </option>
                  ))}
                </optgroup>
              ) : null
            })
          )}
        </select>
        <ChevronDown className="pointer-events-none absolute right-2 top-1/2 size-4 -translate-y-1/2" />
      </div>
      <button
        type="button"
        disabled={!value}
        onClick={() => value && previewVoice(value)}
        aria-label="Nghe thử giọng"
        className="flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-md border border-input text-muted-foreground hover:bg-muted hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50"
      >
        <Play className="size-4" />
      </button>
      {language && voices.length > 0 && !voices.some((v) => !v.language || v.language === language) && (
        <span className="text-xs text-muted-foreground">Giọng đã bật thuộc ngôn ngữ khác. Video này dùng {language.toUpperCase()}.</span>
      )}
    </div>
  )
}
