"use client"

import { useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import {
  AlertCircle,
  AlertTriangle,
  Check,
  CheckCircle2,
  Film,
  Loader2,
  Play,
  RefreshCw,
  Sparkles,
} from "lucide-react"

import { PromptRecord } from "./prompt-record"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import type { Locale } from "@/lib/i18n"
import { cn } from "@/lib/utils"
import { regenerateScene, selectClip } from "@/modules/studio/clip-actions"
import type { ClipView, SceneClipStatus } from "@/modules/studio/clips"

export interface SceneClipsProps {
  sceneId: string
  videoId: string
  clips: ClipView[]
  selectedClipId: string | null
  clipState: SceneClipStatus
  videoAspect?: "16:9" | "9:16"
  locale: Locale
  disabled?: boolean
  isDirty?: boolean
}

function formatGenMs(genMs: number): string {
  const totalSecs = Math.max(0, Math.round(genMs / 1000))
  if (totalSecs < 60) {
    return `${totalSecs}s`
  }
  const mins = Math.floor(totalSecs / 60)
  const secs = totalSecs % 60
  return `${mins}p${secs < 10 ? "0" : ""}${secs}s`
}

export function SceneClips({
  sceneId,
  videoId,
  clips,
  selectedClipId,
  clipState,
  videoAspect = "16:9",
  locale,
  disabled = false,
  isDirty = false,
}: SceneClipsProps) {
  const router = useRouter()
  const isVi = locale === "vi"

  const [isSelecting, startSelectTransition] = useTransition()
  const [isRegenerating, startRegenTransition] = useTransition()
  const [showRegenConfirm, setShowRegenConfirm] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [successMessage, setSuccessMessage] = useState<string | null>(null)

  // Find the selected clip: prioritize selectedClipId, fallback to newest (first)
  const selectedClip =
    clips.find((c) => c.id === selectedClipId) ?? clips[0] ?? null

  const isBusy = isSelecting || isRegenerating || disabled
  const isActionDisabled = isBusy || isDirty

  // Handle selecting a clip version
  function handleSelectClip(clipId: string) {
    if (isActionDisabled || clipId === selectedClip?.id) return
    setErrorMessage(null)
    setSuccessMessage(null)

    startSelectTransition(async () => {
      const res = await selectClip(sceneId, clipId)
      if (!res.ok) {
        setErrorMessage(
          isVi ? "Không thể chọn clip này." : "Failed to select this clip."
        )
      } else {
        router.refresh()
      }
    })
  }

  // Handle regenerating this scene
  function handleConfirmRegenerate() {
    if (isActionDisabled) return
    setShowRegenConfirm(false)
    setErrorMessage(null)
    setSuccessMessage(null)

    startRegenTransition(async () => {
      const res = await regenerateScene(videoId, sceneId)
      if (!res.ok) {
        if (res.code === "NO_MUSE_ACCOUNT") {
          setErrorMessage(
            isVi
              ? "Chưa chọn tài khoản Muse cho video. Vui lòng chọn tài khoản ở phần trên trước."
              : "No Muse account configured for this video. Please select an account first."
          )
        } else if (res.code === "BUSY") {
          setErrorMessage(
            isVi
              ? "Video đang có tác vụ xử lý khác đang chạy. Vui lòng chờ."
              : "A background job is already running for this video. Please wait."
          )
        } else if (res.code === "INVALID_STATUS") {
          setErrorMessage(
            isVi
              ? "Trạng thái video không cho phép tạo clip."
              : "Current video status does not allow clip generation."
          )
        } else {
          setErrorMessage(
            isVi
              ? "Không thể khởi động tác vụ tạo clip."
              : "Failed to enqueue clip generation job."
          )
        }
      } else {
        setSuccessMessage(
          isVi
            ? "Đã xếp hàng tác vụ tạo lại clip cho cảnh này!"
            : "Clip regeneration job queued for this scene!"
        )
        router.refresh()
      }
    })
  }

  // Status badge config
  const statusConfig: Record<
    SceneClipStatus,
    { label: string; className: string; dotClass: string }
  > = {
    none: {
      label: isVi ? "Chưa có clip" : "No clips",
      className: "border-border bg-muted/60 text-muted-foreground",
      dotClass: "bg-muted-foreground/60",
    },
    ok: {
      label: isVi ? "Đã có clip" : "Clip ready",
      className:
        "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
      dotClass: "bg-emerald-500",
    },
    stale: {
      label: isVi
        ? "Đã sửa kịch bản, cần tạo lại clip"
        : "Script edited, regenerate needed",
      className:
        "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300",
      dotClass: "bg-amber-500",
    },
    needs_fix: {
      label: isVi
        ? "Muse 3 lần không ra video, hãy viết lại hành động"
        : "Muse failed 3 times, rewrite action",
      className: "border-destructive/30 bg-destructive/10 text-destructive",
      dotClass: "bg-destructive",
    },
  }

  const currentBadge = statusConfig[clipState] ?? statusConfig.none

  return (
    <div className="rounded-lg border border-border/80 bg-muted/15 p-3 sm:p-3.5 space-y-3">
      {/* Header bar: clipState badge + Regenerate scene button */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
            <Film className="h-4 w-4 shrink-0 text-primary" />
            <span className="text-xs font-semibold">
              {isVi ? "Clip Muse" : "Muse Clip"}
            </span>
          </span>

          <span
            className={cn(
              "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium",
              currentBadge.className
            )}
          >
            <span
              className={cn("size-1.5 shrink-0 rounded-full", currentBadge.dotClass)}
            />
            {currentBadge.label}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={isActionDisabled}
            onClick={() => setShowRegenConfirm(true)}
            className="h-8 text-xs px-2.5"
            title={
              isDirty
                ? isVi
                  ? "Lưu cảnh trước khi chọn phiên bản"
                  : "Save scenes before selecting a clip version"
                : isVi
                  ? "Tạo lại riêng clip cho cảnh này"
                  : "Regenerate clip for this scene only"
            }
          >
            {isRegenerating ? (
              <Loader2 className="mr-1 h-3.5 w-3.5 animate-spin" />
            ) : (
              <RefreshCw className="mr-1 h-3.5 w-3.5 text-primary" />
            )}
            {isVi ? "Tạo lại cảnh này" : "Regenerate scene"}
          </Button>
        </div>
      </div>

      {selectedClip && <PromptRecord locale={locale} label={isVi ? `Prompt thực tế — clip v${selectedClip.version}` : `Actual prompt — clip v${selectedClip.version}`} prompt={selectedClip.sentPrompt} />}
      {isDirty && (
        <p className="text-[11px] font-medium text-amber-700 dark:text-amber-300">
          {isVi
            ? "Lưu cảnh trước khi chọn phiên bản"
            : "Save scenes before selecting a clip version"}
        </p>
      )}

      {/* Notifications */}
      {errorMessage && (
        <div className="flex items-center gap-2 rounded-md p-2.5 text-xs font-medium border border-destructive/30 bg-destructive/10 text-destructive">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{errorMessage}</span>
        </div>
      )}

      {successMessage && (
        <div className="flex items-center gap-2 rounded-md p-2.5 text-xs font-medium border border-emerald-500/30 bg-emerald-500/10 text-emerald-800 dark:text-emerald-200">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
          <span>{successMessage}</span>
        </div>
      )}

      {/* Selected Clip Preview & Orientation Warning */}
      {selectedClip ? (
        <div className="space-y-2">
          {/* Orientation warning */}
          {selectedClip.orientationWarning && (
            <div className="rounded-md border border-amber-500/40 bg-amber-500/10 p-2.5 text-xs text-amber-900 dark:text-amber-200 flex items-start gap-2">
              <AlertTriangle className="h-4 w-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
              <div className="space-y-0.5">
                <p className="font-semibold">
                  {isVi
                    ? "Cảnh báo hướng khung hình clip"
                    : "Clip orientation warning"}
                </p>
                <p className="text-[11px] opacity-90">
                  {isVi
                    ? `Clip đã sinh có kích thước ${selectedClip.width}×${selectedClip.height}, có tỷ lệ khung hình ngược với video. Bạn có thể tạo lại cảnh để thử lấy đúng tỷ lệ.`
                    : `Generated clip resolution is ${selectedClip.width}×${selectedClip.height}, inverted relative to video aspect. Consider regenerating this scene.`}
                </p>
              </div>
            </div>
          )}

          {/* Video Player */}
          <div className="flex justify-center overflow-hidden rounded-md border border-border/80 bg-black">
            <video
              controls
              preload="metadata"
              src={`/api/studio/clips/${selectedClip.id}`}
              className={cn(
                "rounded-md bg-black object-contain",
                videoAspect === "9:16"
                  ? "aspect-[9/16] w-full max-w-[260px] max-h-80"
                  : "aspect-video w-full max-h-60"
              )}
            />
          </div>
        </div>
      ) : (
        <div className="rounded-md border border-dashed border-border/70 p-4 text-center text-xs text-muted-foreground flex flex-col items-center justify-center gap-1">
          <Play className="h-5 w-5 opacity-40" />
          <p>
            {isVi
              ? "Cảnh này chưa có video clip. Bấm 'Gửi Muse' hoặc 'Tạo lại cảnh này' để sinh clip."
              : "No video clip generated for this scene yet. Click 'Send to Muse' or 'Regenerate scene'."}
          </p>
        </div>
      )}

      {/* Version list (v1, v2...) */}
      {clips.length > 0 && (
        <div className="space-y-1.5 pt-1 border-t border-border/40">
          <div className="flex flex-wrap items-center justify-between gap-1 text-xs font-medium text-muted-foreground">
            <span>
              {isVi
                ? `Các phiên bản đã tạo (${clips.length}):`
                : `Generated versions (${clips.length}):`}
            </span>
            <span className="text-[11px]">
              {isVi
                ? "Click phiên bản để chọn làm clip hiển thị"
                : "Click version to select active clip"}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {clips.map((c) => {
              const isCurrentSelected = c.id === selectedClip?.id

              return (
                <button
                  key={c.id}
                  type="button"
                  disabled={isActionDisabled}
                  onClick={() => handleSelectClip(c.id)}
                  className={cn(
                    "flex items-center justify-between gap-2 rounded-lg border p-2 text-left text-xs transition-all",
                    isCurrentSelected
                      ? "border-primary bg-primary/10 ring-1 ring-primary shadow-2xs"
                      : "border-border/70 bg-card hover:border-foreground/30 hover:bg-muted/40",
                    isActionDisabled && "pointer-events-none opacity-60"
                  )}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="font-mono font-bold text-xs bg-muted/80 px-1.5 py-0.5 rounded text-foreground">
                      v{c.version}
                    </span>

                    <div className="min-w-0">
                      <p className="font-medium text-xs truncate text-foreground flex items-center gap-1.5">
                        <span>{c.accountName ?? "Muse"}</span>
                        {c.attempts > 1 && (
                          <span className="text-[10px] text-muted-foreground font-mono">
                            ({c.attempts} tries)
                          </span>
                        )}
                      </p>
                      <p className="text-[10px] text-muted-foreground font-mono">
                        {isVi ? "Thời gian tạo: " : "Gen time: "}
                        {formatGenMs(c.genMs)}
                      </p>
                    </div>
                  </div>

                  <div className="shrink-0">
                    {isCurrentSelected ? (
                      <span className="inline-flex items-center gap-1 rounded bg-emerald-500/10 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300">
                        <Check className="h-3 w-3" />
                        {isVi ? "Đang chọn" : "Active"}
                      </span>
                    ) : (
                      <span className="text-[11px] text-muted-foreground hover:text-foreground">
                        {isVi ? "Chọn" : "Select"}
                      </span>
                    )}
                  </div>
                </button>
              )
            })}
          </div>
        </div>
      )}

      {/* Confirmation Dialog for Scene Regeneration */}
      <Dialog open={showRegenConfirm} onOpenChange={setShowRegenConfirm}>
        <DialogContent className="max-w-[calc(100%-2rem)] sm:max-w-md p-4 sm:p-6">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Sparkles className="h-5 w-5 text-primary" />
              {isVi
                ? "Tạo lại clip cho cảnh này"
                : "Regenerate Clip for This Scene"}
            </DialogTitle>
            <DialogDescription className="text-sm pt-2 leading-relaxed">
              {isVi
                ? "Muse sẽ tạo một phiên bản clip mới cho riêng cảnh này dựa trên prompt hiện tại. Phiên bản cũ vẫn sẽ được giữ lại trong danh sách để bạn có thể đổi lại bất cứ lúc nào."
                : "Muse will generate a new clip version for this scene based on its current prompt. Previous versions will remain preserved so you can switch back anytime."}
            </DialogDescription>
          </DialogHeader>

          <DialogFooter className="gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setShowRegenConfirm(false)}
            >
              {isVi ? "Hủy" : "Cancel"}
            </Button>
            <Button
              type="button"
              variant="default"
              size="sm"
              onClick={handleConfirmRegenerate}
              disabled={isRegenerating}
            >
              {isRegenerating ? (
                <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
              ) : (
                <RefreshCw className="mr-1.5 h-3.5 w-3.5" />
              )}
              {isVi ? "Xác nhận tạo lại" : "Confirm regenerate"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
