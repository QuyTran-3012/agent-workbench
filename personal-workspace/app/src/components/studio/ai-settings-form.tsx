"use client"

import { AlertCircle, AlertTriangle, Check, LoaderCircle } from "lucide-react"
import { useEffect, useRef, useState, type FormEvent } from "react"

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
import {
  checkAiConnection,
  pollAiCheckJob,
  saveAiSettings,
} from "@/modules/studio/ai-settings-actions"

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
        checkConnectionButton?: string
        checkingConnection?: string
        checkSuccessModelFound?: string
        checkSuccessModelNotFound?: string
        checkFailed?: string
        checkCancelled?: string
        checkNoKey?: string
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
    checkConnectionButton:
      dict?.studio?.aiSettings?.checkConnectionButton ??
      (locale === "vi" ? "Kiểm tra kết nối" : "Check connection"),
    checkingConnection:
      dict?.studio?.aiSettings?.checkingConnection ??
      (locale === "vi" ? "Đang kiểm tra kết nối…" : "Checking connection…"),
    checkSuccessModelFound:
      dict?.studio?.aiSettings?.checkSuccessModelFound ??
      (locale === "vi"
        ? "Kết nối thành công! Đã tìm thấy model trong danh sách."
        : "Connection successful! Model found in list."),
    checkSuccessModelNotFound:
      dict?.studio?.aiSettings?.checkSuccessModelNotFound ??
      (locale === "vi"
        ? "Kết nối thành công tới endpoint nhưng không tìm thấy model đã cấu hình."
        : "Connected to endpoint, but configured model was not found."),
    checkFailed:
      dict?.studio?.aiSettings?.checkFailed ??
      (locale === "vi"
        ? "Kiểm tra kết nối thất bại: "
        : "Connection check failed: "),
    checkCancelled:
      dict?.studio?.aiSettings?.checkCancelled ??
      (locale === "vi"
        ? "Đã hủy kiểm tra kết nối."
        : "Connection check cancelled."),
    checkNoKey:
      dict?.studio?.aiSettings?.checkNoKey ??
      (locale === "vi"
        ? "Chưa có API key. Vui lòng nhập và lưu cài đặt trước khi kiểm tra."
        : "No API key configured. Please enter and save settings before checking."),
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

  const [checkPending, setCheckPending] = useState(false)
  const [checkResult, setCheckResult] = useState<{
    type: "success" | "warning" | "error" | "info"
    message: string
  } | null>(null)
  const pollTimerRef = useRef<NodeJS.Timeout | null>(null)

  useEffect(() => {
    return () => {
      if (pollTimerRef.current) {
        clearInterval(pollTimerRef.current)
      }
    }
  }, [])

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

  function applyCheckOutcome(
    status: string,
    result: unknown,
    error: string | null
  ): boolean {
    if (status === "succeeded") {
      const resultData = result as
        | { modelFound?: boolean; models?: number }
        | null
      if (resultData?.modelFound) {
        setCheckResult({
          type: "success",
          message: `${s.checkSuccessModelFound} (${resultData.models ?? 0} models)`,
        })
      } else {
        setCheckResult({
          type: "warning",
          message: `${s.checkSuccessModelNotFound} (${resultData?.models ?? 0} models)`,
        })
      }
      return true
    }
    if (status === "failed") {
      setCheckResult({
        type: "error",
        message: `${s.checkFailed}${error || "UNKNOWN"}`,
      })
      return true
    }
    if (status === "cancelled") {
      setCheckResult({
        type: "info",
        message: s.checkCancelled,
      })
      return true
    }
    return false
  }

  async function handleCheckConnection() {
    setCheckResult(null)
    setErrorMessage(null)

    if (pollTimerRef.current) {
      clearInterval(pollTimerRef.current)
      pollTimerRef.current = null
    }

    const trimmedKey = apiKey.trim()
    if (!keyLast4 && !trimmedKey) {
      setCheckResult({ type: "error", message: s.checkNoKey })
      return
    }

    const numTimeout = Number(clipTimeoutSec)
    if (!Number.isInteger(numTimeout) || numTimeout < 60 || numTimeout > 900) {
      setCheckResult({ type: "error", message: s.invalidTimeout })
      return
    }

    setCheckPending(true)
    try {
      const res = await checkAiConnection({
        baseUrl: baseUrl.trim(),
        model: model.trim(),
        apiKey: trimmedKey || undefined,
        defaultLanguage,
        clipTimeoutSec: numTimeout,
      })
      if (!res.ok) {
        setCheckPending(false)
        if (res.code === "NO_AI_KEY") {
          setCheckResult({ type: "error", message: s.checkNoKey })
        } else if (res.code === "INVALID") {
          setCheckResult({ type: "error", message: s.errorGeneric })
        } else {
          setCheckResult({ type: "error", message: s.errorForbidden })
        }
        return
      }

      if (trimmedKey) {
        setKeyLast4(trimmedKey.slice(-4))
        setApiKey("")
      }

      if (applyCheckOutcome(res.status, res.result, res.error)) {
        setCheckPending(false)
        return
      }

      const jobId = res.jobId
      let attempts = 0
      const maxPollAttempts = 15

      pollTimerRef.current = setInterval(async () => {
        attempts += 1
        try {
          const pollRes = await pollAiCheckJob(jobId)
          if (!pollRes.ok) {
            if (pollTimerRef.current) clearInterval(pollTimerRef.current)
            pollTimerRef.current = null
            setCheckPending(false)
            setCheckResult({
              type: "error",
              message: `${s.checkFailed}${pollRes.code}`,
            })
            return
          }

          if (
            applyCheckOutcome(pollRes.status, pollRes.result, pollRes.error)
          ) {
            if (pollTimerRef.current) clearInterval(pollTimerRef.current)
            pollTimerRef.current = null
            setCheckPending(false)
            return
          }

          if (attempts >= maxPollAttempts) {
            if (pollTimerRef.current) clearInterval(pollTimerRef.current)
            pollTimerRef.current = null
            setCheckPending(false)
            setCheckResult({
              type: "error",
              message: `${s.checkFailed}TIMEOUT`,
            })
          }
        } catch {
          if (pollTimerRef.current) clearInterval(pollTimerRef.current)
          pollTimerRef.current = null
          setCheckPending(false)
          setCheckResult({
            type: "error",
            message: `${s.checkFailed}Network error`,
          })
        }
      }, 2000)
    } catch {
      setCheckPending(false)
      setCheckResult({
        type: "error",
        message: `${s.checkFailed}Network error`,
      })
    }
  }

  const keyPlaceholder = keyLast4
    ? `••••••••••••${keyLast4}`
    : s.apiKeyPlaceholder

  return (
    <Card className="max-w-2xl">
      <form onSubmit={handleSubmit} className="flex flex-col">
        <CardHeader className="border-b border-border/60 pb-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle>{s.cardTitle}</CardTitle>
              <CardDescription className="mt-1">
                {s.cardDescription}
              </CardDescription>
            </div>
            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium ${
                keyLast4
                  ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                  : "border-border bg-muted/60 text-muted-foreground"
              }`}
            >
              <span
                className={`size-1.5 rounded-full ${
                  keyLast4 ? "bg-emerald-500" : "bg-muted-foreground/60"
                }`}
              />
              {keyLast4
                ? locale === "vi"
                  ? `Đã lưu key (••••${keyLast4})`
                  : `Key saved (••••${keyLast4})`
                : locale === "vi"
                  ? "Chưa lưu API key"
                  : "No API key saved"}
            </span>
          </div>
        </CardHeader>
        <CardContent className="space-y-5 pt-5 pb-6">
          <FieldGroup className="gap-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <Field className="sm:col-span-2">
                <FieldLabel htmlFor="ai-base-url">{s.baseUrlLabel}</FieldLabel>
                <Input
                  id="ai-base-url"
                  type="text"
                  required
                  value={baseUrl}
                  onChange={(e) => setBaseUrl(e.target.value)}
                  placeholder="https://api.shopaikey.com/v1"
                  disabled={pending || checkPending}
                  className="h-9"
                />
                <FieldDescription className="text-xs">
                  {s.baseUrlDescription}
                </FieldDescription>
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
                  disabled={pending || checkPending}
                  className="h-9 font-mono"
                />
                <FieldDescription className="text-xs">
                  {s.modelDescription}
                </FieldDescription>
              </Field>
            </div>

            <Field>
              <FieldLabel htmlFor="ai-api-key">{s.apiKeyLabel}</FieldLabel>
              <Input
                id="ai-api-key"
                type="password"
                value={apiKey}
                onChange={(e) => setApiKey(e.target.value)}
                placeholder={keyPlaceholder}
                autoComplete="off"
                disabled={pending || checkPending}
                className="h-9 font-mono"
              />
              <FieldDescription className="text-xs">
                {s.apiKeyDescription}
              </FieldDescription>
            </Field>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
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
                  disabled={pending || checkPending}
                  className="h-9 w-full min-w-0 rounded-lg border border-input bg-transparent px-2.5 py-1 text-base transition-colors outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:pointer-events-none disabled:cursor-not-allowed md:text-sm dark:bg-input/30"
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
                <FieldDescription className="text-xs">
                  {s.languageDescription}
                </FieldDescription>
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
                  disabled={pending || checkPending}
                  className="h-9 tabular-nums"
                />
                <FieldDescription className="text-xs">
                  {s.timeoutDescription}
                </FieldDescription>
              </Field>
            </div>

            {errorMessage && <FieldError>{errorMessage}</FieldError>}
          </FieldGroup>

          {checkResult && (
            <div
              className={`flex items-center gap-2 rounded-lg border p-3 text-xs font-medium ${
                checkResult.type === "success"
                  ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                  : checkResult.type === "warning"
                    ? "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300"
                    : checkResult.type === "error"
                      ? "border-destructive/30 bg-destructive/10 text-destructive"
                      : "border-border bg-muted text-muted-foreground"
              }`}
            >
              {checkResult.type === "success" && (
                <Check className="size-4 shrink-0" />
              )}
              {checkResult.type === "warning" && (
                <AlertTriangle className="size-4 shrink-0" />
              )}
              {checkResult.type === "error" && (
                <AlertCircle className="size-4 shrink-0" />
              )}
              <span>{checkResult.message}</span>
            </div>
          )}
        </CardContent>
        <CardFooter className="flex flex-wrap items-center justify-between gap-3 border-t bg-muted/20 px-4 py-3 sm:px-6">
          <div>
            {saved ? (
              <p className="flex items-center gap-1.5 text-xs font-medium text-emerald-600 dark:text-emerald-400">
                <Check className="size-3.5" />
                <span>{s.savedNotice}</span>
              </p>
            ) : (
              <span className="text-xs text-muted-foreground">
                {locale === "vi"
                  ? "Mọi khóa API đều được mã hóa trước khi ghi vào cơ sở dữ liệu."
                  : "All API keys are encrypted before database storage."}
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleCheckConnection}
              disabled={pending || checkPending}
            >
              {checkPending ? (
                <>
                  <LoaderCircle className="size-3.5 animate-spin" />
                  {s.checkingConnection}
                </>
              ) : (
                s.checkConnectionButton
              )}
            </Button>

            <Button type="submit" size="sm" disabled={pending || checkPending}>
              {pending ? (
                <>
                  <LoaderCircle className="size-3.5 animate-spin" />
                  {s.savingNotice}
                </>
              ) : (
                s.saveButton
              )}
            </Button>
          </div>
        </CardFooter>
      </form>
    </Card>
  )
}
