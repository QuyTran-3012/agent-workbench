"use client"

import Link from "next/link"
import {
  AlertCircle,
  Check,
  ChevronDown,
  KeyRound,
  LoaderCircle,
  Play,
  Plus,
  Sparkles,
} from "lucide-react"
import { useMemo, useState, type FormEvent } from "react"

import {
  CharacterPickerDialog,
  LibraryAvatar,
  LibraryItemDetailDialog,
  SettingPickerDialog,
} from "@/components/studio/library-picker-dialog"
import { PipelinePicker } from "@/components/studio/pipeline-picker"
import { ScriptPromptEditor } from "@/components/studio/script-prompt-editor"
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
import { previewVoice } from "@/components/studio/voice-settings"
import { Input } from "@/components/ui/input"
import type { Locale } from "@/lib/i18n"
import { cn } from "@/lib/utils"
import {
  formatTargetDuration,
  parseTargetDuration,
} from "@/modules/studio/duration"
import type { LibraryItemView } from "@/modules/studio/library"
import type { MuseAccountView } from "@/modules/studio/muse-accounts"
import {
  buildScriptPrompt,
  SCRIPT_PROMPT_MAX_CHARS,
} from "@/modules/studio/script-prompt"
import type { ScriptPrompts } from "@/modules/studio/script-prompt-store"
import { createVideoAction } from "@/modules/studio/video-actions"
import { buildPhiloPromptText } from "@/modules/studio/philosophy/prompt"
import type { VoicePreference, VoiceView } from "@/modules/studio/philosophy/voices"
import type { PipelineId } from "@/modules/studio/pipelines"
import { isDraftStale, resolveSubmitPrompt, type PromptDrafts } from "./prompt-drafts"

export interface NewVideoFormProps {
  locale: Locale
  defaultLanguage: "vi" | "en"
  hasApiKey: boolean
  characters?: LibraryItemView[]
  settings?: LibraryItemView[]
  accounts?: MuseAccountView[]
  voices?: VoiceView[]
  voicePreference?: VoicePreference
  /** Prompt admin đã lưu; thiếu thì dùng bản mặc định trong code. */
  prompts: ScriptPrompts
}

export function NewVideoForm({
  locale,
  defaultLanguage,
  hasApiKey,
  characters = [],
  settings = [],
  accounts = [],
  voices = [],
  voicePreference = { defaultVoiceId: null, defaultSpeed: 1, favorites: [] },
  prompts,
}: NewVideoFormProps) {
  const [pipeline, setPipeline] = useState<PipelineId>("ai_muse")
  const [voiceId, setVoiceId] = useState(() => voices.some((v) => v.id === voicePreference.defaultVoiceId) ? voicePreference.defaultVoiceId! : "")
  const [sourceKind, setSourceKind] = useState<"idea" | "script">("idea")
  const [idea, setIdea] = useState("")
  const [durationText, setDurationText] = useState("")
  const [style, setStyle] = useState("")
  const [aspect, setAspect] = useState<"16:9" | "9:16">("16:9")
  const [language, setLanguage] = useState<"vi" | "en">(defaultLanguage)
  const [selectedMuseAccountId, setSelectedMuseAccountId] = useState<string>(
    () => {
      const def = accounts.find((a) => a.isDefault) ?? accounts[0]
      return def ? def.id : ""
    }
  )
  const [selectedCharIds, setSelectedCharIds] = useState<string[]>([])
  const [selectedSettingId, setSelectedSettingId] = useState<string | null>(null)
  const [showCharPicker, setShowCharPicker] = useState(false)
  const [showSettingPicker, setShowSettingPicker] = useState(false)
  const [detailItem, setDetailItem] = useState<LibraryItemView | null>(null)
  // Bản prompt sửa tay (null: dùng bản tự dựng) và bản tự dựng tại thời điểm sửa, để biết form có đổi sau đó không.
  const [drafts, setDrafts] = useState<PromptDrafts>({})
  const [isPending, setIsPending] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [errorCode, setErrorCode] = useState<
    "FORBIDDEN" | "INVALID" | "NO_AI_KEY" | null
  >(null)

  const charMap = useMemo(
    () => new Map(characters.map((c) => [c.id, c])),
    [characters]
  )
  const settingMap = useMemo(
    () => new Map(settings.map((s) => [s.id, s])),
    [settings]
  )

  const selectedCharacters = useMemo(
    () => selectedCharIds.map((id) => charMap.get(id)).filter(Boolean) as LibraryItemView[],
    [selectedCharIds, charMap]
  )
  const currentSetting = selectedSettingId
    ? settingMap.get(selectedSettingId)
    : null

  const langVoices = voices.filter((v) => v.language === language)
  const favoriteVoices = voicePreference.favorites
    .map((f) => langVoices.find((v) => v.id === f.voiceId))
    .filter(Boolean) as VoiceView[]
  const otherVoices = langVoices.filter(
    (v) => !voicePreference.favorites.some((f) => f.voiceId === v.id)
  )
  const voiceSpeed =
    voicePreference.favorites.find((f) => f.voiceId === voiceId)?.speed ??
    voicePreference.defaultSpeed

  const isVi = locale === "vi"
  const isPhilo = pipeline === "philosophy"

  const parsedDuration = useMemo(() => {
    const trimmed = durationText.trim()
    if (!trimmed) return { valid: true, seconds: null }
    const s = parseTargetDuration(trimmed)
    if (s === null) return { valid: false, seconds: null }
    return { valid: true, seconds: s }
  }, [durationText])

  const generatedPrompt = useMemo(
    () =>
      buildScriptPrompt(
        {
          content: idea,
          sourceKind,
          style,
          targetSeconds: parsedDuration.seconds,
          aspect,
          language,
          characters: selectedCharacters,
          settings: currentSetting ? [currentSetting] : [],
        },
        prompts.muse
      ),
    [idea, sourceKind, style, parsedDuration.seconds, aspect, language, selectedCharacters, currentSetting, prompts.muse]
  )
  // Philosophy dùng prompt riêng (system + yêu cầu), Muse dùng mẫu chung.
  const philoPrompt = useMemo(
    () =>
      buildPhiloPromptText(
        {
          idea,
          sourceKind,
          targetSeconds: null,
          language,
          aspect,
        },
        prompts.philoSystem
      ),
    [idea, sourceKind, language, aspect, prompts.philoSystem]
  )
  const activePrompt = isPhilo ? philoPrompt : generatedPrompt
  const promptStale = isDraftStale(drafts[pipeline], activePrompt)

  function handleSavePrompt(value: string | null) {
    setDrafts((prev) => {
      const next = { ...prev }
      if (value === null) delete next[pipeline]
      else next[pipeline] = { text: value, basis: activePrompt }
      return next
    })
  }

  function changeLanguage(next: "vi" | "en") {
    setLanguage(next)
    // Giọng cũ khác ngôn ngữ thì bỏ chọn, tránh đọc sai tiếng.
    if (voices.find((v) => v.id === voiceId)?.language !== next) setVoiceId("")
  }

  function changePipeline(next: PipelineId) {
    setPipeline(next)
    if (next === "philosophy") setAspect("9:16")
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setErrorMessage(null)
    setErrorCode(null)

    const trimmedIdea = idea.trim()
    if (!trimmedIdea) {
      setErrorMessage(
        isVi
          ? sourceKind === "script"
            ? "Vui lòng nhập kịch bản chi tiết."
            : "Vui lòng nhập ý tưởng kịch bản video."
          : sourceKind === "script"
            ? "Please enter your detailed script."
            : "Please enter a video script idea."
      )
      return
    }

    const maxLen = sourceKind === "script" ? 20000 : 4000
    if (trimmedIdea.length > maxLen) {
      setErrorMessage(
        isVi
          ? `Nội dung không được vượt quá ${maxLen} ký tự.`
          : `Content must not exceed ${maxLen} characters.`
      )
      return
    }

    if (!isPhilo && durationText.trim() && !parsedDuration.valid) {
      setErrorMessage(
        isVi
          ? "Định dạng thời lượng không hợp lệ (ví dụ: 30s, 1p45s, 1:45; tối thiểu 5s, tối đa 30p)."
          : "Invalid video duration format (e.g. 30s, 1m45s, 1:45; min 5s, max 30m)."
      )
      return
    }

    if (!isPhilo && style.trim().length > 500) {
      setErrorMessage(
        isVi
          ? "Phong cách không được vượt quá 500 ký tự."
          : "Style must not exceed 500 characters."
      )
      return
    }

    const resolved = resolveSubmitPrompt(drafts, pipeline, activePrompt)
    if (!resolved.ok) {
      setErrorMessage(
        isVi
          ? "Prompt đã sửa tay không còn khớp form. Hãy giữ bản đã sửa hoặc dựng lại trước khi tạo."
          : "Your edited prompt no longer matches the form. Keep it or rebuild it before creating."
      )
      return
    }
    const scriptPrompt = resolved.prompt
    if (scriptPrompt.length > SCRIPT_PROMPT_MAX_CHARS) {
      setErrorMessage(
        isVi
          ? `Prompt gửi AI vượt quá ${SCRIPT_PROMPT_MAX_CHARS} ký tự. Hãy rút gọn nội dung hoặc sửa prompt.`
          : `The AI prompt exceeds ${SCRIPT_PROMPT_MAX_CHARS} characters. Shorten the content or edit the prompt.`
      )
      return
    }

    setIsPending(true)
    try {
      const res = await createVideoAction({
        idea: trimmedIdea,
        style: isPhilo ? "" : style.trim(),
        pipeline,
        voiceId: isPhilo ? voiceId || undefined : undefined,
        voiceSpeed: isPhilo && voiceId ? voiceSpeed : undefined,
        aspect,
        language,
        characterIds: isPhilo ? [] : selectedCharIds,
        settingIds: !isPhilo && selectedSettingId ? [selectedSettingId] : [],
        targetSeconds: isPhilo ? null : parsedDuration.seconds,
        sourceKind,
        museAccountId: isPhilo ? null : selectedMuseAccountId || null,
        scriptPrompt,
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
              ? `Thông tin không hợp lệ. Vui lòng kiểm tra lại (tối đa ${maxLen} ký tự).`
              : `Invalid input. Please verify the content length (max ${maxLen} characters).`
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
    <form onSubmit={handleSubmit} className="flex w-full flex-col gap-8">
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
          onChange={changePipeline}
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
              ? "Cung cấp ý tưởng cốt lõi hoặc kịch bản chi tiết để AI Muse tự động sản xuất các phân cảnh."
              : "Provide your core idea or detailed script for AI Muse to produce all scenes."}
          </CardDescription>
        </CardHeader>

        <CardContent className="space-y-6">
          <FieldGroup>
            {/* Chế độ nhập & Ý tưởng / Kịch bản chi tiết */}
            <Field>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-3">
                  <FieldLabel htmlFor="video-idea">
                    {sourceKind === "idea"
                      ? isVi
                        ? "Ý tưởng nội dung"
                        : "Video idea"
                      : isVi
                        ? "Kịch bản chi tiết"
                        : "Detailed script"}{" "}
                    <span className="text-destructive">*</span>
                  </FieldLabel>

                  {/* Nút chuyển chế độ Ý tưởng / Kịch bản chi tiết */}
                  <div className="inline-flex rounded-lg border border-border bg-muted/40 p-0.5">
                    <button
                      type="button"
                      disabled={isPending}
                      onClick={() => setSourceKind("idea")}
                      className={cn(
                        "rounded-md px-2.5 py-1 text-xs font-medium transition-colors",
                        sourceKind === "idea"
                          ? "bg-background text-foreground shadow-xs font-semibold"
                          : "text-muted-foreground hover:text-foreground"
                      )}
                    >
                      {isVi ? "Ý tưởng" : "Idea"}
                    </button>
                    <button
                      type="button"
                      disabled={isPending}
                      onClick={() => setSourceKind("script")}
                      className={cn(
                        "rounded-md px-2.5 py-1 text-xs font-medium transition-colors",
                        sourceKind === "script"
                          ? "bg-background text-foreground shadow-xs font-semibold"
                          : "text-muted-foreground hover:text-foreground"
                      )}
                    >
                      {isVi ? "Kịch bản chi tiết" : "Detailed script"}
                    </button>
                  </div>
                </div>

                <span className="text-[11px] text-muted-foreground font-mono">
                  {idea.trim().length} / {sourceKind === "script" ? 20000 : 4000}
                </span>
              </div>

              <textarea
                id="video-idea"
                value={idea}
                onChange={(e) => setIdea(e.target.value)}
                disabled={isPending}
                rows={sourceKind === "script" ? 8 : 4}
                maxLength={sourceKind === "script" ? 20000 : 4000}
                placeholder={
                  sourceKind === "script"
                    ? isVi
                      ? "Dán kịch bản chi tiết của bạn vào đây (bao gồm các cảnh, hành động và lời thoại)..."
                      : "Paste your detailed script here (including scenes, actions, and dialogues)..."
                    : isVi
                      ? "Ví dụ: Kể câu chuyện một chú mèo robot làm việc trong quán cà phê tương lai ở Sài Gòn năm 2050..."
                      : "e.g. Tell a story of a robot cat working in a futuristic coffee shop in 2050..."
                }
                className={cn(
                  "flex w-full rounded-md border border-input bg-transparent px-3 py-2 text-sm shadow-xs placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50",
                  sourceKind === "script" ? "min-h-[200px]" : "min-h-[120px]"
                )}
              />

              <FieldDescription>
                {sourceKind === "script"
                  ? isVi
                    ? "AI giữ nguyên nội dung, chỉ chia cảnh thành JSON."
                    : "AI keeps content intact, splitting it into scene JSON."
                  : isVi
                    ? "Mô tả cốt truyện, chủ đề hoặc thông điệp chính mà bạn muốn truyền tải."
                    : "Describe the storyline, theme, or message you want to convey."}
              </FieldDescription>
            </Field>

            {/* Thời lượng video (tùy chọn) */}
{!isPhilo && (
            <Field>
              <div className="flex items-center justify-between">
                <FieldLabel htmlFor="video-duration">
                  {isVi ? "Thời lượng video (tùy chọn)" : "Video length (optional)"}
                </FieldLabel>
                {durationText.trim() !== "" &&
                  parsedDuration.valid &&
                  parsedDuration.seconds !== null && (
                    <span className="text-xs font-medium text-emerald-600 dark:text-emerald-400 font-mono">
                      = {parsedDuration.seconds} {isVi ? "giây" : "seconds"} (
                      {formatTargetDuration(parsedDuration.seconds)})
                    </span>
                  )}
              </div>
              <Input
                id="video-duration"
                value={durationText}
                onChange={(e) => setDurationText(e.target.value)}
                disabled={isPending}
                placeholder={isVi ? "Ví dụ: 30s, 1p45s" : "e.g. 30s, 1m45s"}
              />
              {durationText.trim() !== "" && !parsedDuration.valid && (
                <p className="text-xs text-destructive font-medium">
                  {isVi
                    ? "Định dạng thời lượng không hợp lệ (ví dụ: 30s, 1p45s, 1:45; tối thiểu 5s, tối đa 30p)."
                    : "Invalid duration format (e.g. 30s, 1m45s, 1:45; min 5s, max 30m)."}
                </p>
              )}
              <FieldDescription>
                {isVi
                  ? "AI sẽ cân đối số lượng cảnh và độ dài câu thoại cho khớp với thời lượng bạn mong muốn."
                  : "AI will balance the scene count and dialogue length to match your target duration."}
              </FieldDescription>
            </Field>
)}

            {/* Phong cách chung */}
{!isPhilo && (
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
)}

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
                    onClick={() => changeLanguage("vi")}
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
                    onClick={() => changeLanguage("en")}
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

            {isPhilo ? (
              <Field>
                <FieldLabel htmlFor="video-voice">
                  {isVi ? "Giọng đọc (tùy chọn)" : "Voice (optional)"}
                </FieldLabel>
                <div className="flex items-center gap-2">
                  <div className="relative flex-1">
                    <select
                      id="video-voice"
                      value={voiceId}
                      onChange={(e) => setVoiceId(e.target.value)}
                      disabled={isPending}
                      className="flex h-10 w-full appearance-none rounded-md border border-input bg-background px-3 py-2 pr-10 text-sm shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring dark:[color-scheme:dark] [color-scheme:light]"
                    >
                      <option value="">{isVi ? "-- Giọng mặc định --" : "-- Default voice --"}</option>
                      {favoriteVoices.length > 0 && (
                        <optgroup label={isVi ? "Yêu thích" : "Favorites"}>
                          {favoriteVoices.map((v) => (
                            <option key={v.id} value={v.id}>{v.name}</option>
                          ))}
                        </optgroup>
                      )}
                      {[
                        { label: isVi ? "Nam" : "Male", items: otherVoices.filter((v) => v.gender === "male") },
                        { label: isVi ? "Nữ" : "Female", items: otherVoices.filter((v) => v.gender === "female") },
                        { label: isVi ? "Khác" : "Other", items: otherVoices.filter((v) => v.gender !== "male" && v.gender !== "female") },
                      ]
                        .filter((g) => g.items.length)
                        .map((g) => (
                          <optgroup key={g.label} label={g.label}>
                            {g.items.map((v) => (
                              <option key={v.id} value={v.id}>{v.name}</option>
                            ))}
                          </optgroup>
                        ))}
                    </select>
                    <ChevronDown className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    disabled={!voiceId}
                    onClick={() => previewVoice(voiceId)}
                    aria-label={isVi ? "Nghe thử giọng" : "Preview voice"}
                  >
                    <Play className="size-4" />
                  </Button>
                </div>
                <FieldDescription>
                  {isVi
                    ? "Để trống để dùng giọng mặc định. Chọn giọng đúng ngôn ngữ thoại."
                    : "Leave empty for the default voice. Pick a voice matching the dialogue language."}
                </FieldDescription>
              </Field>
            ) : (
              <>

            {/* Dàn nhân vật & Bối cảnh chính (Tùy chọn) */}
            <div className="rounded-xl border border-border bg-muted/10 p-4 space-y-3">
              <div>
                <FieldLabel className="text-sm font-semibold">
                  {isVi
                    ? "Dàn nhân vật & Bối cảnh chính (Tùy chọn)"
                    : "Main Cast & Settings (Optional)"}
                </FieldLabel>
                <FieldDescription className="text-xs">
                  {isVi
                    ? "Chọn trước các nhân vật và bối cảnh sẽ xuất hiện trong video để AI viết kịch bản khớp và giữ hình ảnh nhất quán."
                    : "Pre-select characters and settings to ensure consistent AI script writing and character appearances."}
                </FieldDescription>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-1">
                {/* Characters selection */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-muted-foreground">
                      {isVi ? "Nhân vật chính:" : "Main cast:"}
                    </span>
                    <span className="font-mono text-[11px] text-muted-foreground">
                      {selectedCharacters.length} / 6
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 min-h-[44px]">
                    {selectedCharacters.map((c) => (
                      <LibraryAvatar
                        key={c.id}
                        item={c}
                        showLabel
                        onClick={() => setDetailItem(c)}
                      />
                    ))}
                    {selectedCharacters.length < 6 && (
                      <button
                        type="button"
                        onClick={() => setShowCharPicker(true)}
                        title={isVi ? "Chọn nhân vật chính" : "Pick cast"}
                        aria-label={isVi ? "Chọn nhân vật chính" : "Pick cast"}
                        className="flex h-10 w-10 items-center justify-center rounded-full border border-dashed border-border text-muted-foreground hover:border-primary hover:text-primary transition-colors"
                      >
                        <Plus className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                </div>

                {/* Setting selection */}
                <div className="space-y-2">
                  <span className="text-xs font-medium text-muted-foreground">
                    {isVi ? "Bối cảnh chủ đạo:" : "Primary setting:"}
                  </span>

                  <div className="flex flex-wrap items-center gap-2 min-h-[44px]">
                    {currentSetting ? (
                      <>
                        <LibraryAvatar
                          item={currentSetting}
                          showLabel
                          onClick={() => setDetailItem(currentSetting)}
                        />
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => setShowSettingPicker(true)}
                          className="h-8 px-2.5 text-xs text-muted-foreground hover:text-foreground"
                        >
                          {isVi ? "Đổi" : "Change"}
                        </Button>
                      </>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setShowSettingPicker(true)}
                        title={isVi ? "Chọn bối cảnh chính" : "Pick setting"}
                        aria-label={isVi ? "Chọn bối cảnh chính" : "Pick setting"}
                        className="flex h-10 w-16 items-center justify-center rounded-md border border-dashed border-border text-muted-foreground hover:border-primary hover:text-primary transition-colors"
                      >
                        <Plus className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* Tài khoản Muse */}
            <Field>
              <div className="flex items-center justify-between">
                <FieldLabel htmlFor="video-muse-account">
                  {isVi ? "Tài khoản Muse" : "Muse Account"}
                </FieldLabel>
                {accounts.length > 0 && (
                  <Link
                    href="/youtube/settings"
                    className="text-xs text-primary hover:underline inline-flex items-center gap-1"
                  >
                    {isVi ? "Quản lý tài khoản" : "Manage accounts"}
                  </Link>
                )}
              </div>

              {accounts.length > 0 ? (
                <div className="space-y-1.5">
                  <select
                    id="video-muse-account"
                    value={selectedMuseAccountId}
                    onChange={(e) => setSelectedMuseAccountId(e.target.value)}
                    disabled={isPending}
                    className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <option value="">
                      {isVi
                        ? "-- Không chọn (có thể gán sau) --"
                        : "-- None (can assign later) --"}
                    </option>
                    {accounts.map((acc) => (
                      <option key={acc.id} value={acc.id}>
                        {acc.name}
                        {acc.isDefault
                          ? isVi
                            ? " (Mặc định)"
                            : " (Default)"
                          : ""}
                        {acc.sessionState === "ok"
                          ? isVi
                            ? " [Đã đăng nhập]"
                            : " [Logged in]"
                          : acc.sessionState === "expired"
                          ? isVi
                            ? " [Hết phiên]"
                            : " [Expired]"
                          : ""}
                      </option>
                    ))}
                  </select>
                  <FieldDescription>
                    {isVi
                      ? "Tài khoản Meta/Muse sẽ dùng để sinh các đoạn video cho kịch bản này."
                      : "The Meta/Muse account used to generate video clips for this script."}
                  </FieldDescription>
                </div>
              ) : (
                <div className="rounded-lg border border-border/80 bg-muted/30 p-3.5 space-y-1.5">
                  <p className="text-xs text-muted-foreground leading-relaxed">
                    {isVi
                      ? "Bạn chưa có tài khoản Muse nào. Bạn vẫn có thể tạo kịch bản ngay bây giờ và gán tài khoản Muse sau khi sẵn sàng sinh clip."
                      : "You don't have any Muse accounts yet. You can still create the script now and assign a Muse account later when ready to generate clips."}
                  </p>
                  <div>
                    <Link
                      href="/youtube/settings"
                      className="text-xs font-medium text-primary hover:underline inline-flex items-center gap-1"
                    >
                      {isVi
                        ? "→ Đến Cài đặt để thêm tài khoản Muse"
                        : "→ Go to Settings to add a Muse account"}
                    </Link>
                  </div>
                </div>
              )}
            </Field>
              </>
            )}

            {(
              <ScriptPromptEditor
                locale={locale}
                pipeline={pipeline}
                generated={activePrompt}
                custom={drafts[pipeline]?.text ?? null}
                stale={promptStale}
                disabled={isPending}
                onSave={handleSavePrompt}
              />
            )}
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

      {/* Character Picker Dialog */}
      <CharacterPickerDialog
        open={showCharPicker}
        onOpenChange={setShowCharPicker}
        characters={characters}
        selectedIds={selectedCharIds}
        maxSelectable={6}
        onConfirm={setSelectedCharIds}
        title={isVi ? "Chọn nhân vật cho video" : "Select characters for video"}
        description={
          isVi
            ? "Chọn tối đa 6 nhân vật chính sẽ xuất hiện trong kịch bản."
            : "Choose up to 6 main characters for your script."
        }
        locale={locale}
      />

      {/* Setting Picker Dialog */}
      <SettingPickerDialog
        open={showSettingPicker}
        onOpenChange={setShowSettingPicker}
        settings={settings}
        selectedId={selectedSettingId}
        onConfirm={setSelectedSettingId}
        title={isVi ? "Chọn bối cảnh cho video" : "Select setting for video"}
        description={
          isVi
            ? "Chọn bối cảnh chủ đạo cho video."
            : "Choose the primary setting for your video."
        }
        locale={locale}
      />

      {/* Detail Dialog */}
      <LibraryItemDetailDialog
        item={detailItem}
        onOpenChange={(open) => !open && setDetailItem(null)}
        onRemove={
          detailItem
            ? () => {
                const id = detailItem.id
                if (detailItem.kind === "setting") {
                  setSelectedSettingId(null)
                } else {
                  setSelectedCharIds((ids) => ids.filter((x) => x !== id))
                }
              }
            : undefined
        }
        onChange={
          detailItem?.kind === "setting"
            ? () => setShowSettingPicker(true)
            : () => setShowCharPicker(true)
        }
        locale={locale}
      />
    </form>
  )
}
