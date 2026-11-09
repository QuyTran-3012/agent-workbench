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
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { dictionaries, type Locale } from "@/lib/i18n"
import type { AiSettingsView } from "@/modules/studio/ai-settings"
import { saveAiSettings } from "@/modules/studio/ai-settings-actions"

export function AiSettingsForm({
  locale,
  initialSettings,
}: {
  locale: Locale
  initialSettings: AiSettingsView
}) {
  const dict = dictionaries[locale] as unknown as {
    studio?: {
      aiSettings?: {
        cardTitle?: string
        cardDescription?: string
        baseUrlLabel?: string
        baseUrlDescription?: string
        modelLabel?: string
        modelDescription?: string
        apiKeyLabel?: string
        apiKeyDescription?: string
        apiKeyPlaceholder?: string
        languageLabel?: string
        languageDescription?: string
        timeoutLabel?: string
        timeoutDescription?: string
        saveButton?: string
        savedNotice?: string
        savingNotice?: string
        errorGeneric?: string
        errorForbidden?: string
        invalidTimeout?: string
      }
    }
  }

  const s = {
    cardTitle:
      dict?.studio?.aiSettings?.cardTitle ??
      (locale === "vi" ? "Cấu hình AI" : "AI Configuration"),
    cardDescription:
      dict?.studio?.aiSettings?.cardDescription ??
      (locale === "vi"
        ? "Cấu hình endpoint OpenAI-compatible để tự động tạo kịch bản và phân cảnh."
        : "Configure an OpenAI-compatible endpoint for script and scene generation."),
    baseUrlLabel:
      dict?.studio?.aiSettings?.baseUrlLabel ??
      (locale === "vi" ? "Base URL" : "Base URL"),
    baseUrlDescription:
      dict?.studio?.aiSettings?.baseUrlDescription ??
      (locale === "vi"
        ? "URL endpoint tương thích OpenAI (hỗ trợ HTTPS hoặc HTTP localhost/127.0.0.1)."
        : "OpenAI-compatible API endpoint (HTTPS or HTTP localhost/127.0.0.1)."),
    modelLabel:
      dict?.studio?.aiSettings?.modelLabel ??
      (locale === "vi" ? "Mô hình (Model)" : "Model"),
    modelDescription:
      dict?.studio?.aiSettings?.modelDescription ??
      (locale === "vi"
        ? "Tên mô hình AI dùng để viết kịch bản (ví dụ: gpt-5, gpt-4o, claude-3-5-sonnet)."
        : "AI model identifier for scriptwriting (e.g. gpt-5, gpt-4o)."),
    apiKeyLabel:
      dict?.studio?.aiSettings?.apiKeyLabel ??
      (locale === "vi" ? "API Key" : "API Key"),
    apiKeyDescription:
      dict?.studio?.aiSettings?.apiKeyDescription ??
      (locale === "vi"
        ? "Để trống nếu muốn giữ nguyên khóa hiện tại. Khóa được mã hóa AES-256-GCM an toàn."
        : "Leave blank to keep existing key. Stored securely with AES-256-GCM encryption."),
    apiKeyPlaceholder:
      dict?.studio?.aiSettings?.apiKeyPlaceholder ??
      (locale === "vi"
        ? "Nhập API key mới (sk-...)"
        : "Enter new API key (sk-...)"),
    languageLabel:
      dict?.studio?.aiSettings?.languageLabel ??
      (locale === "vi" ? "Ngôn ngữ thoại mặc định" : "Default Language"),
    languageDescription:
      dict?.studio?.aiSettings?.languageDescription ??
      (locale === "vi"
        ? "Ngôn ngữ ưu tiên cho kịch bản và lời thoại khi tạo video mới."
        : "Preferred language for video scripts and spoken dialogues."),
    timeoutLabel:
      dict?.studio?.aiSettings?.timeoutLabel ??
      (locale === "vi"
        ? "Thời gian chờ tối đa mỗi clip (giây)"
        : "Max clip timeout (seconds)"),
    timeoutDescription:
      dict?.studio?.aiSettings?.timeoutDescription ??
      (locale === "vi"
        ? "Giới hạn thời gian tạo mỗi đoạn clip (từ 60 đến 900 giây, mặc định 180s)."
        : "Maximum generation timeout per clip (60 to 900 seconds, default 180s)."),
    saveButton:
      dict?.studio?.aiSettings?.saveButton ??
      (locale === "vi" ? "Lưu cài đặt" : "Save settings"),
    savedNotice:
      dict?.studio?.aiSettings?.savedNotice ??
      (locale === "vi"
        ? "Đã lưu cài đặt AI thành công"
        : "AI settings saved successfully"),
    savingNotice:
      dict?.studio?.aiSettings?.savingNotice ??
      (locale === "vi" ? "Đang lưu…" : "Saving…"),
    errorGeneric:
      dict?.studio?.aiSettings?.errorGeneric ??
      (locale === "vi"
        ? "Không thể lưu cài đặt. Vui lòng kiểm tra lại thông tin."
        : "Failed to save settings. Please verify input fields."),
    errorForbidden:
      dict?.studio?.aiSettings?.errorForbidden ??
      (locale === "vi"
        ? "Bạn không có quyền thực hiện thao tác này."
        : "You do not have permission to perform this action."),
    invalidTimeout:
      dict?.studio?.aiSettings?.invalidTimeout ??
      (locale === "vi"
        ? "Thời gian chờ phải là số nguyên từ 60 đến 900 giây."
        : "Timeout must be an integer between 60 and 900 seconds."),
  }

  const [baseUrl, setBaseUrl] = useState(initialSettings.baseUrl)
  const [model, setModel] = useState(initialSettings.model)
  const [apiKey, setApiKey] = useState("")
  const [keyLast4, setKeyLast4] = useState<string | null>(
    initialSettings.keyLast4
  )
  const [defaultLanguage, setDefaultLanguage] = useState<"vi" | "en">(
    initialSettings.defaultLanguage
  )
  const [clipTimeoutSec, setClipTimeoutSec] = useState<number | string>(
    initialSettings.clipTimeoutSec
  )
  const [pending, setPending] = useState(false)
  const [saved, setSaved] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setErrorMessage(null)
    setSaved(false)

    const numTimeout = Number(clipTimeoutSec)
    if (!Number.isInteger(numTimeout) || numTimeout < 60 || numTimeout > 900) {
      setErrorMessage(s.invalidTimeout)
      return
    }

    setPending(true)
    try {
      const res = await saveAiSettings({
        baseUrl: baseUrl.trim(),
        model: model.trim(),
        apiKey: apiKey.trim() || undefined,
        defaultLanguage,
        clipTimeoutSec: numTimeout,
      })

      if (!res.ok) {
        if (res.code === "FORBIDDEN") {
          setErrorMessage(s.errorForbidden)
        } else {
          setErrorMessage(s.errorGeneric)
        }
        return
      }

      if (apiKey.trim()) {
        setKeyLast4(apiKey.trim().slice(-4))
        setApiKey("")
      }
      setSaved(true)
      setTimeout(() => setSaved(false), 3000)
    } catch {
      setErrorMessage(s.errorGeneric)
    } finally {
      setPending(false)
    }
  }

  const keyPlaceholder = keyLast4
    ? `••••••••••••${keyLast4}`
    : s.apiKeyPlaceholder

  return (
    <Card className="max-w-2xl">
      <form onSubmit={handleSubmit}>
        <CardHeader>
          <CardTitle>{s.cardTitle}</CardTitle>
          <CardDescription>{s.cardDescription}</CardDescription>
        </CardHeader>
        <CardContent>
          <FieldGroup>
            <Field>
              <FieldLabel htmlFor="ai-base-url">{s.baseUrlLabel}</FieldLabel>
              <Input
                id="ai-base-url"
                type="text"
                required
                value={baseUrl}
                onChange={(e) => setBaseUrl(e.target.value)}
                placeholder="https://api.shopaikey.com/v1"
                disabled={pending}
              />
              <FieldDescription>{s.baseUrlDescription}</FieldDescription>
            </Field>

            <Field>
              <FieldLabel htmlFor="ai-model">{s.modelLabel}</FieldLabel>
              <Input
                id="ai-model"
                type="text"
                required
                value={model}
                onChange={(e) => setModel(e.target.value)}
                placeholder="gpt-5"
                disabled={pending}
              />
              <FieldDescription>{s.modelDescription}</FieldDescription>
            </Field>

            <Field>
              <FieldLabel htmlFor="ai-api-key">{s.apiKeyLabel}</FieldLabel>
              <Input
                id="ai-api-key"
                type="password"
                value={apiKey}
                onChange={(e) => setApiKey(e.target.value)}
                placeholder={keyPlaceholder}
                autoComplete="off"
                disabled={pending}
              />
              <FieldDescription>{s.apiKeyDescription}</FieldDescription>
            </Field>

            <Field>
              <FieldLabel htmlFor="ai-default-lang">
                {s.languageLabel}
              </FieldLabel>
              <select
                id="ai-default-lang"
                value={defaultLanguage}
                onChange={(e) =>
                  setDefaultLanguage(e.target.value as "vi" | "en")
                }
                disabled={pending}
                className="h-8 w-full min-w-0 rounded-lg border border-input bg-transparent px-2.5 py-1 text-base transition-colors outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:pointer-events-none disabled:cursor-not-allowed md:text-sm dark:bg-input/30"
              >
                <option
                  value="vi"
                  className="bg-popover text-popover-foreground"
                >
                  Tiếng Việt
                </option>
                <option
                  value="en"
                  className="bg-popover text-popover-foreground"
                >
                  English
                </option>
              </select>
              <FieldDescription>{s.languageDescription}</FieldDescription>
            </Field>

            <Field>
              <FieldLabel htmlFor="ai-clip-timeout">
                {s.timeoutLabel}
              </FieldLabel>
              <Input
                id="ai-clip-timeout"
                type="number"
                min={60}
                max={900}
                step={1}
                required
                value={clipTimeoutSec}
                onChange={(e) => setClipTimeoutSec(e.target.value)}
                disabled={pending}
              />
              <FieldDescription>{s.timeoutDescription}</FieldDescription>
            </Field>

            {errorMessage && <FieldError>{errorMessage}</FieldError>}
          </FieldGroup>
        </CardContent>
        <CardFooter className="flex items-center gap-3 border-t pt-4">
          <Button type="submit" disabled={pending}>
            {pending ? (
              <>
                <LoaderCircle className="size-4 animate-spin" />
                {s.savingNotice}
              </>
            ) : (
              s.saveButton
            )}
          </Button>

          {saved && (
            <p className="flex items-center gap-1.5 text-sm text-emerald-600 dark:text-emerald-400">
              <Check className="size-4" />
              <span>{s.savedNotice}</span>
            </p>
          )}
        </CardFooter>
      </form>
    </Card>
  )
}
