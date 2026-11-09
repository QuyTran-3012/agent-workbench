"use client"

import Link from "next/link"
import {
  AlertCircle,
  Check,
  KeyRound,
  LoaderCircle,
  Sparkles,
} from "lucide-react"
import { useState, type FormEvent } from "react"

import { PipelinePicker } from "@/components/studio/pipeline-picker"
import { Button, buttonVariants } from "@/components/ui/button"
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
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import type { Locale } from "@/lib/i18n"
import { cn } from "@/lib/utils"
import { createVideoAction } from "@/modules/studio/video-actions"
import type { PipelineId } from "@/modules/studio/videos"

export interface NewVideoFormProps {
  locale: Locale
  defaultLanguage: "vi" | "en"
  hasApiKey: boolean
}

export function NewVideoForm({
  locale,
  defaultLanguage,
  hasApiKey,
}: NewVideoFormProps) {
  const [pipeline, setPipeline] = useState<PipelineId>("ai_muse")
  const [idea, setIdea] = useState("")
  const [style, setStyle] = useState("")
  const [aspect, setAspect] = useState<"16:9" | "9:16">("16:9")
  const [language, setLanguage] = useState<"vi" | "en">(defaultLanguage)
  const [isPending, setIsPending] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [errorCode, setErrorCode] = useState<
    "FORBIDDEN" | "INVALID" | "NO_AI_KEY" | null
  >(null)

  const isVi = locale === "vi"

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setErrorMessage(null)
    setErrorCode(null)

    const trimmedIdea = idea.trim()
    if (!trimmedIdea) {
      setErrorMessage(
        isVi
          ? "Vui lòng nhập ý tưởng kịch bản video."
          : "Please enter a video script idea."
      )
      return
    }

    if (trimmedIdea.length > 4000) {
      setErrorMessage(
        isVi
          ? "Ý tưởng không được vượt quá 4000 ký tự."
          : "Idea must not exceed 4000 characters."
      )
      return
    }

    if (style.trim().length > 500) {
      setErrorMessage(
        isVi
          ? "Phong cách không được vượt quá 500 ký tự."
          : "Style must not exceed 500 characters."
      )
      return
    }

    setIsPending(true)
    try {
      const res = await createVideoAction({
        idea: trimmedIdea,
        style: style.trim(),
        aspect,
        language,
      })

      if (res && !res.ok) {
        setErrorCode(res.code)
        if (res.code === "NO_AI_KEY") {
          setErrorMessage(
            isVi
              ? "Chưa cấu hình API key AI. Vui lòng thiết lập key tại Cài đặt trước khi tạo video."
              : "No AI API key configured. Please set up your key in Settings before creating videos."
          )
        } else if (res.code === "FORBIDDEN") {
          setErrorMessage(
            isVi
              ? "Bạn không có quyền tạo video trong YouTube Studio."
              : "You do not have permission to create videos in YouTube Studio."
          )
        } else {
          setErrorMessage(
            isVi
              ? "Thông tin không hợp lệ. Vui lòng kiểm tra lại ý tưởng (1 - 4000 ký tự)."
              : "Invalid input. Please verify the idea length (1 - 4000 characters)."
          )
        }
        setIsPending(false)
      }
    } catch (err) {
      const digest = (err as { digest?: string })?.digest
      if (digest?.startsWith("NEXT_REDIRECT")) {
        throw err
      }
      setIsPending(false)
      setErrorMessage(
        isVi
          ? "Đã xảy ra lỗi không mong muốn khi tạo video. Vui lòng thử lại."
          : "An unexpected error occurred while creating the video. Please try again."
      )
    }
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-8 max-w-4xl">
      {/* Bước 1: Chọn Pipeline */}
      <section className="flex flex-col gap-3">
        <div>
          <h2 className="text-base font-semibold tracking-tight">
            {isVi ? "Bước 1: Chọn quy trình sản xuất" : "Step 1: Choose production pipeline"}
          </h2>
          <p className="text-xs text-muted-foreground">
            {isVi
              ? "Chọn mô hình sản xuất nội dung phù hợp với định dạng video bạn muốn làm."
              : "Select the content pipeline that fits the video format you want to produce."}
          </p>
        </div>

        <PipelinePicker
          locale={locale}
          value={pipeline}
          onChange={setPipeline}
          disabled={isPending}
        />
      </section>

      {/* Cảnh báo thiếu API Key */}
      {!hasApiKey && (
        <div className="flex items-start gap-3 rounded-lg border border-amber-500/30 bg-amber-500/10 p-4 text-sm text-amber-900 dark:text-amber-200">
          <KeyRound className="h-5 w-5 shrink-0 text-amber-600 dark:text-amber-400 mt-0.5" />
          <div className="flex-1">
            <p className="font-medium">
              {isVi
                ? "Chưa cấu hình API Key AI"
                : "AI API Key not configured"}
            </p>
            <p className="mt-1 text-xs opacity-90">
              {isVi
                ? "Bạn cần thiết lập OpenAI-compatible API key trong phần Cài đặt trước khi AI có thể bắt đầu viết kịch bản."
                : "You must configure an OpenAI-compatible API key in Settings before the AI can write scripts."}
            </p>
            <div className="mt-3">
              <Link
                href="/youtube/settings"
                className={cn(
                  buttonVariants({ variant: "outline", size: "sm" }),
                  "border-amber-500/40 hover:bg-amber-500/20"
                )}
              >
                {isVi ? "Đến trang Cài đặt AI" : "Go to AI Settings"}
              </Link>
            </div>
          </div>
        </div>
      )}

      {/* Thông báo lỗi server/client */}
      {errorMessage && (
        <div className="flex items-start gap-3 rounded-lg border border-destructive/30 bg-destructive/10 p-4 text-sm text-destructive">
          <AlertCircle className="h-5 w-5 shrink-0 mt-0.5" />
          <div className="flex-1">
            <p className="font-medium">{errorMessage}</p>
            {errorCode === "NO_AI_KEY" && (
              <div className="mt-2">
                <Link
                  href="/youtube/settings"
                  className={cn(
                    buttonVariants({ variant: "outline", size: "sm" }),
                    "border-destructive/30"
                  )}
                >
                  {isVi ? "Thiết lập API key ngay" : "Configure API key now"}
                </Link>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Bước 2: Thông tin video */}
      <Card>
        <CardHeader>
          <CardTitle>
            {isVi ? "Bước 2: Thông tin video & Kịch bản" : "Step 2: Video & Script details"}
          </CardTitle>
          <CardDescription>
            {isVi
              ? "Cung cấp ý tưởng cốt lõi và định dạng để AI Muse tự động phát triển kịch bản chi tiết."
              : "Provide your core idea and format preferences for AI Muse to write the full script."}
          </CardDescription>
        </CardHeader>

        <CardContent className="space-y-6">
          <FieldGroup>
            {/* Ý tưởng video */}
            <Field>
              <div className="flex items-center justify-between">
                <FieldLabel htmlFor="video-idea">
                  {isVi ? "Ý tưởng nội dung" : "Video idea"}{" "}
                  <span className="text-destructive">*</span>
                </FieldLabel>
                <span className="text-[11px] text-muted-foreground">
                  {idea.trim().length} / 4000
                </span>
              </div>
              <textarea
                id="video-idea"
                value={idea}
                onChange={(e) => setIdea(e.target.value)}
                disabled={isPending}
                rows={4}
                maxLength={4000}
                placeholder={
                  isVi
                    ? "Ví dụ: Kể câu chuyện một chú mèo robot làm việc trong quán cà phê tương lai ở Sài Gòn năm 2050..."
                    : "e.g. Tell a story of a robot cat working in a futuristic coffee shop in 2050..."
                }
                className="flex min-h-[120px] w-full rounded-md border border-input bg-transparent px-3 py-2 text-sm shadow-xs placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50"
              />
              <FieldDescription>
                {isVi
                  ? "Mô tả cốt truyện, chủ đề hoặc thông điệp chính mà bạn muốn truyền tải."
                  : "Describe the storyline, theme, or message you want to convey."}
              </FieldDescription>
            </Field>

            {/* Phong cách chung */}
            <Field>
              <div className="flex items-center justify-between">
                <FieldLabel htmlFor="video-style">
                  {isVi ? "Phong cách chung (tùy chọn)" : "Visual style & mood (optional)"}
                </FieldLabel>
                <span className="text-[11px] text-muted-foreground">
                  {style.trim().length} / 500
                </span>
              </div>
              <Input
                id="video-style"
                value={style}
                onChange={(e) => setStyle(e.target.value)}
                disabled={isPending}
                maxLength={500}
                placeholder={
                  isVi
                    ? "Ví dụ: Hoạt hình 3D phong cách Pixar, tông màu ấm, góc quay điện ảnh..."
                    : "e.g. 3D Pixar style animation, warm lighting, cinematic camera angles..."
                }
              />
              <FieldDescription>
                {isVi
                  ? "Định hướng nghệ thuật, ánh sáng, góc máy hoặc tông màu để AI áp dụng vào từng cảnh."
                  : "Artistic direction, lighting, mood, or color palette applied across scenes."}
              </FieldDescription>
            </Field>

            {/* Tỷ lệ khung hình & Ngôn ngữ thoại trên lưới 2 cột */}
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              <Field>
                <FieldLabel>
                  {isVi ? "Tỷ lệ khung hình" : "Aspect ratio"}
                </FieldLabel>
                <div className="grid grid-cols-2 gap-2.5 pt-1">
                  <button
                    type="button"
                    disabled={isPending}
                    onClick={() => setAspect("16:9")}
                    aria-pressed={aspect === "16:9"}
                    className={cn(
                      "flex items-center gap-2.5 rounded-lg border p-3 text-left transition-all",
                      aspect === "16:9"
                        ? "border-primary bg-primary/5 ring-1 ring-primary shadow-2xs"
                        : "border-border bg-card hover:border-foreground/30",
                      isPending && "pointer-events-none opacity-50"
                    )}
                  >
                    <div className="flex h-8 w-10 shrink-0 items-center justify-center rounded-md border border-border bg-muted">
                      <div className="h-3.5 w-6 rounded-xs border-2 border-current text-foreground" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between">
                        <span className="text-sm font-semibold">16:9</span>
                        {aspect === "16:9" && (
                          <Check className="h-3.5 w-3.5 text-primary" />
                        )}
                      </div>
                      <p className="truncate text-[11px] text-muted-foreground">
                        {isVi ? "Ngang (YouTube/PC)" : "Landscape (YouTube)"}
                      </p>
                    </div>
                  </button>

                  <button
                    type="button"
                    disabled={isPending}
                    onClick={() => setAspect("9:16")}
                    aria-pressed={aspect === "9:16"}
                    className={cn(
                      "flex items-center gap-2.5 rounded-lg border p-3 text-left transition-all",
                      aspect === "9:16"
                        ? "border-primary bg-primary/5 ring-1 ring-primary shadow-2xs"
                        : "border-border bg-card hover:border-foreground/30",
                      isPending && "pointer-events-none opacity-50"
                    )}
                  >
                    <div className="flex h-8 w-10 shrink-0 items-center justify-center rounded-md border border-border bg-muted">
                      <div className="h-5 w-3 rounded-xs border-2 border-current text-foreground" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between">
                        <span className="text-sm font-semibold">9:16</span>
                        {aspect === "9:16" && (
                          <Check className="h-3.5 w-3.5 text-primary" />
                        )}
                      </div>
                      <p className="truncate text-[11px] text-muted-foreground">
                        {isVi ? "Dọc (Shorts/TikTok)" : "Portrait (Shorts)"}
                      </p>
                    </div>
                  </button>
                </div>
              </Field>

              <Field>
                <FieldLabel>
                  {isVi ? "Ngôn ngữ thoại & Kịch bản" : "Dialogue & Script language"}
                </FieldLabel>
                <div className="grid grid-cols-2 gap-2.5 pt-1">
                  <button
                    type="button"
                    disabled={isPending}
                    onClick={() => setLanguage("vi")}
                    aria-pressed={language === "vi"}
                    className={cn(
                      "flex items-center justify-between rounded-lg border p-3 text-left transition-all",
                      language === "vi"
                        ? "border-primary bg-primary/5 ring-1 ring-primary shadow-2xs"
                        : "border-border bg-card hover:border-foreground/30",
                      isPending && "pointer-events-none opacity-50"
                    )}
                  >
                    <div>
                      <span className="text-sm font-semibold">Tiếng Việt</span>
                      <p className="text-[11px] text-muted-foreground">vi-VN</p>
                    </div>
                    {language === "vi" && (
                      <Check className="h-3.5 w-3.5 text-primary" />
                    )}
                  </button>

                  <button
                    type="button"
                    disabled={isPending}
                    onClick={() => setLanguage("en")}
                    aria-pressed={language === "en"}
                    className={cn(
                      "flex items-center justify-between rounded-lg border p-3 text-left transition-all",
                      language === "en"
                        ? "border-primary bg-primary/5 ring-1 ring-primary shadow-2xs"
                        : "border-border bg-card hover:border-foreground/30",
                      isPending && "pointer-events-none opacity-50"
                    )}
                  >
                    <div>
                      <span className="text-sm font-semibold">English</span>
                      <p className="text-[11px] text-muted-foreground">en-US</p>
                    </div>
                    {language === "en" && (
                      <Check className="h-3.5 w-3.5 text-primary" />
                    )}
                  </button>
                </div>
              </Field>
            </div>
          </FieldGroup>
        </CardContent>

        <CardFooter className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 border-t bg-muted/20 px-4 py-3 sm:px-6">
          <p className="text-xs text-muted-foreground">
            {isVi
              ? "Sau khi tạo, hệ thống sẽ kích hoạt AI để phân tích và viết kịch bản."
              : "Once created, the AI job will be enqueued to generate your script."}
          </p>

          <Button
            type="submit"
            disabled={isPending || !idea.trim()}
            className="sm:w-auto"
          >
            {isPending ? (
              <>
                <LoaderCircle className="mr-2 h-4 w-4 animate-spin" />
                {isVi ? "Đang tạo video..." : "Creating video..."}
              </>
            ) : (
              <>
                <Sparkles className="mr-2 h-4 w-4" />
                {isVi ? "Tạo và cho AI viết kịch bản" : "Create & Generate AI Script"}
              </>
            )}
          </Button>
        </CardFooter>
      </Card>
    </form>
  )
}
