"use client"

import { useState, useTransition } from "react"
import Link from "next/link"
import {
  AlertCircle,
  AlertTriangle,
  ArrowUpRight,
  Bot,
  ImageIcon,
  Check,
  CheckCircle2,
  KeyRound,
  LoaderCircle,
  Sparkles,
} from "lucide-react"

import { AiProviderModelPicker, type AiProviderModelPickerValue } from "@/components/api-keys/ai-provider-model-picker"
import { Button, buttonVariants } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import type { Locale } from "@/lib/i18n"
import { cn } from "@/lib/utils"
import { saveStudioAiSelectionAction, saveStudioImageAiSelectionAction } from "@/modules/api-keys/actions"
import type { ApiProviderView } from "@/modules/api-keys/types"
import type { AiSettingsView } from "@/modules/studio/ai-settings"
import { startHelloTest, pollAiCheckJob } from "@/modules/studio/ai-settings-actions"

export function AiSettingsForm({
  locale,
  initialSettings,
  providers = [],
}: {
  locale: Locale
  initialSettings: AiSettingsView
  providers?: ApiProviderView[]
}) {
  const isVi = locale === "vi"

  const [selection, setSelection] = useState<AiProviderModelPickerValue>({
    providerId: initialSettings.selectedProviderId,
    modelId: initialSettings.selectedModelId,
  })

  const [imageSelection, setImageSelection] = useState<AiProviderModelPickerValue>({
    providerId: initialSettings.imageProviderId,
    modelId: initialSettings.imageModelId,
  })
  const [imageSaved, setImageSaved] = useState(false)
  const [imageError, setImageError] = useState<string | null>(null)
  const [imagePending, startImageTransition] = useTransition()

  function handleSaveImage(e: React.FormEvent) {
    e.preventDefault()
    setImageSaved(false)
    setImageError(null)
    startImageTransition(async () => {
      const res = await saveStudioImageAiSelectionAction({
        providerId: imageSelection.providerId,
        modelId: imageSelection.modelId,
      })
      if (res.ok) {
        setImageSaved(true)
        setTimeout(() => setImageSaved(false), 3000)
      } else {
        setImageError(res.message || (isVi ? "Không thể lưu. Vui lòng thử lại." : "Failed to save. Please try again."))
      }
    })
  }

  const [isPending, startTransition] = useTransition()
  const [savedNotice, setSavedNotice] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [testing, setTesting] = useState(false)
  const [testResult, setTestResult] = useState<string | null>(null)

  async function handleHelloTest() {
    setTesting(true)
    setTestResult(null)
    try {
      const started = await startHelloTest()
      if (!started.ok) throw new Error(started.code)
      for (let i = 0; i < 90; i++) {
        await new Promise((resolve) => setTimeout(resolve, 2000))
        const job = await pollAiCheckJob(started.jobId)
        if (!job.ok) throw new Error(job.code)
        if (job.status === "succeeded") {
          const result = job.result as { reply?: unknown; model?: unknown } | null
          if (typeof result?.reply !== "string") throw new Error("INVALID_RESPONSE")
          setTestResult(`${typeof result.model === "string" ? result.model + ": " : ""}${result.reply}`)
          return
        }
        if (job.status === "failed" || job.status === "cancelled") {
          const code = job.error?.match(/\b(?:AI_HTTP_\d{3}|AI_NETWORK_ERROR|AI_EMPTY_RESPONSE|NO_AI_KEY)\b/)?.[0]
          throw new Error(code || job.status.toUpperCase())
        }
      }
      throw new Error("TIMEOUT")
    } catch (error) {
      const code = error instanceof Error ? error.message : "UNKNOWN"
      setTestResult(`${isVi ? "Kiểm tra thất bại" : "Test failed"}: ${code}`)
    } finally {
      setTesting(false)
    }
  }

  const activeProvider = initialSettings.activeProvider
  const activeModel = initialSettings.activeModel

  function handleSaveSelection(e: React.FormEvent) {
    e.preventDefault()
    setSavedNotice(false)
    setErrorMessage(null)

    startTransition(async () => {
      const res = await saveStudioAiSelectionAction({
        providerId: selection.providerId,
        modelId: selection.modelId,
      })

      if (res.ok) {
        setSavedNotice(true)
        setTimeout(() => setSavedNotice(false), 3000)
      } else {
        setErrorMessage(
          res.message ||
            (isVi
              ? "Không thể lưu lựa chọn AI. Vui lòng thử lại."
              : "Failed to save AI selection. Please try again.")
        )
      }
    })
  }

  return (
    <div className="flex flex-col gap-6">
      {/* Cấu hình Provider & Model cho YouTube Scriptwriter */}
      <Card className="border-border/80 bg-card">
        <form onSubmit={handleSaveSelection}>
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="flex size-9 items-center justify-center rounded-lg bg-primary/10 text-primary">
                  <Sparkles className="size-5" />
                </div>
                <div>
                  <CardTitle className="text-base font-semibold">
                    {isVi
                      ? "Cấu hình AI viết kịch bản YouTube"
                      : "YouTube Scriptwriting AI Configuration"}
                  </CardTitle>
                  <CardDescription className="text-xs mt-0.5">
                    {isVi
                      ? "Chọn nhà cung cấp AI và mô hình riêng cho YouTube Studio."
                      : "Choose a dedicated AI provider and model for YouTube Studio."}
                  </CardDescription>
                </div>
              </div>

              <Link
                href="/settings/api-keys"
                className={cn(
                  buttonVariants({ variant: "outline", size: "sm" }),
                  "gap-1.5 text-xs h-8"
                )}
              >
                <KeyRound className="size-3.5 text-amber-500" />
                <span>{isVi ? "Quản lý API Keys" : "Manage API Keys"}</span>
                <ArrowUpRight className="size-3.5 opacity-70" />
              </Link>
            </div>
          </CardHeader>

          <CardContent className="space-y-4 pb-6">
            {errorMessage && (
              <div className="flex items-center gap-2 rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-xs text-destructive">
                <AlertCircle className="size-4 shrink-0" />
                <span>{errorMessage}</span>
              </div>
            )}

            {/* Component chọn Provider & Model dùng chung */}
            <AiProviderModelPicker
              value={selection}
              onChange={setSelection}
              providers={providers}
              purpose="youtube-scriptwriter"
              locale={locale}
              disabled={isPending}
            />
          </CardContent>

          <CardFooter className="flex items-center justify-between border-t bg-muted/20 px-4 py-3 sm:px-6">
            <div>
              {savedNotice && (
                <span className="flex items-center gap-1.5 text-xs text-emerald-600 dark:text-emerald-400 font-medium">
                  <Check className="size-3.5" />
                  {isVi ? "Đã lưu cài đặt AI cho YouTube" : "YouTube AI settings saved"}
                </span>
              )}
            </div>
            <Button
              type="submit"
              size="sm"
              className="h-8 px-3.5 text-xs font-medium"
              disabled={isPending}
            >
              {isPending && (
                <LoaderCircle className="size-3.5 animate-spin mr-1.5" />
              )}
              <span>
                {isPending
                  ? isVi
                    ? "Đang lưu…"
                    : "Saving…"
                  : isVi
                    ? "Lưu cài đặt AI"
                    : "Save AI Settings"}
              </span>
            </Button>
          </CardFooter>
        </form>
      </Card>

      {/* Cấu hình AI tạo ảnh */}
      <Card className="border-border/80 bg-card">
        <form onSubmit={handleSaveImage}>
          <CardHeader>
            <div className="flex items-center gap-2.5">
              <div className="flex size-9 items-center justify-center rounded-lg bg-primary/10 text-primary">
                <ImageIcon className="size-5" />
              </div>
              <div>
                <CardTitle className="text-base font-semibold">
                  {isVi ? "Cấu hình AI tạo ảnh" : "Image Generation AI Configuration"}
                </CardTitle>
                <CardDescription className="text-xs mt-0.5">
                  {isVi
                    ? "Chọn nhà cung cấp và mô hình tạo ảnh (ví dụ gpt-image-1, dall-e-3)."
                    : "Choose the provider and model for image generation (e.g. gpt-image-1, dall-e-3)."}
                </CardDescription>
              </div>
            </div>
          </CardHeader>
          <CardContent className="space-y-4 pb-6">
            {imageError && (
              <div className="flex items-center gap-2 rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-xs text-destructive">
                <AlertCircle className="size-4 shrink-0" />
                <span>{imageError}</span>
              </div>
            )}
            <AiProviderModelPicker
              value={imageSelection}
              onChange={setImageSelection}
              providers={providers}
              purpose="youtube-image"
              locale={locale}
              disabled={imagePending}
            />
          </CardContent>
          <CardFooter className="flex items-center justify-between border-t bg-muted/20 px-4 py-3 sm:px-6">
            <div>
              {imageSaved && (
                <span className="flex items-center gap-1.5 text-xs text-emerald-600 dark:text-emerald-400 font-medium">
                  <Check className="size-3.5" />
                  {isVi ? "Đã lưu cấu hình AI tạo ảnh" : "Image AI settings saved"}
                </span>
              )}
            </div>
            <Button type="submit" size="sm" className="h-8 px-3.5 text-xs font-medium" disabled={imagePending}>
              {imagePending && <LoaderCircle className="size-3.5 animate-spin mr-1.5" />}
              {isVi ? "Lưu" : "Save"}
            </Button>
          </CardFooter>
        </form>
      </Card>

      {/* Trạng thái hoạt động hiện tại của Scriptwriter */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-sm font-semibold">
            {isVi ? "Trạng thái hoạt động hiện tại" : "Current Active Status"}
          </CardTitle>
          <CardDescription className="text-xs">
            {isVi
              ? "Cấu hình đang được áp dụng trực tiếp khi sinh kịch bản video."
              : "Configuration currently used when generating video scripts."}
          </CardDescription>
        </CardHeader>

        <CardContent>
          <div className="mb-4 flex flex-col items-start gap-2">
            <Button type="button" variant="outline" size="sm" disabled={testing || !activeProvider} onClick={handleHelloTest}>
              {testing && <LoaderCircle className="size-4 animate-spin" />}
              {testing ? (isVi ? "Đang gửi Hello…" : "Sending Hello…") : (isVi ? "Gửi Hello kiểm tra" : "Send Hello test")}
            </Button>
            <p className="text-xs text-muted-foreground">{isVi ? "Dùng model đã lưu; yêu cầu có thể tính phí." : "Uses the saved model; the request may incur charges."}</p>
            {testResult && <p role="status" className="whitespace-pre-wrap break-words text-sm">{testResult}</p>}
          </div>
          {activeProvider ? (
            <div className="flex flex-col gap-3 rounded-lg border border-border/60 bg-muted/30 p-3.5 text-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Bot className="size-4 text-blue-500" />
                  <span className="font-semibold text-foreground">
                    {activeProvider.name}
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/10 px-2 py-0.5 text-xs font-medium text-emerald-700 dark:text-emerald-400">
                    <CheckCircle2 className="size-3" />
                    <span>
                      {isVi ? "Đang kết nối" : "Active"}
                    </span>
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-2 text-xs text-muted-foreground sm:grid-cols-2 pt-1 border-t border-border/40">
                <div>
                  <span className="font-medium text-foreground block mb-0.5">
                    {isVi ? "Mô hình (Model):" : "Model:"}
                  </span>
                  <span className="font-mono text-foreground/80">
                    {activeModel ? `${activeModel.name} (${activeModel.modelKey})` : activeProvider.model || "—"}
                  </span>
                </div>
                <div>
                  <span className="font-medium text-foreground block mb-0.5">
                    Base URL:
                  </span>
                  <span className="font-mono text-foreground/80 break-all">
                    {activeProvider.baseUrl}
                  </span>
                </div>
              </div>
            </div>
          ) : (
            <div className="flex items-start gap-3 rounded-lg border border-amber-500/30 bg-amber-500/10 p-4 text-sm text-amber-800 dark:text-amber-300">
              <AlertTriangle className="size-5 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <p className="font-medium">
                  {isVi
                    ? "Chưa chọn AI provider cho YouTube Scriptwriter."
                    : "No AI provider selected for YouTube Scriptwriter."}
                </p>
                <p className="text-xs text-amber-700/90 dark:text-amber-400/90">
                  {isVi
                    ? "YouTube Studio cần một AI provider có model hợp lệ để tự động viết kịch bản. Hãy chọn provider và model ở trên và bấm 'Lưu cài đặt AI'."
                    : "YouTube Studio requires an AI provider and model to write scripts. Select one above and click 'Save AI Settings'."}
                </p>
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
