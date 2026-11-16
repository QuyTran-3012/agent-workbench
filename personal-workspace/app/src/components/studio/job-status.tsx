"use client"

import { useEffect, useState, useTransition } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import {
  Loader2,
  RefreshCw,
  Terminal,
  XCircle,
} from "lucide-react"

import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { MuseRunLogDialog } from "@/components/studio/muse-run-log-dialog"
import type { Locale } from "@/lib/i18n"
import { cn } from "@/lib/utils"
import { sendToMuse, type SendToMuseResult } from "@/modules/studio/clip-actions"
import { formatSendToMuseError } from "@/modules/studio/clips"
import { parseMuseProgress } from "@/modules/studio/muse/progress"
import { cancelJob, rewriteScript } from "@/modules/studio/scene-actions"

const RELOGIN_MUSE_ERRORS = new Set([
  "SESSION_EXPIRED",
  "EXPIRED",
  "ALL_ACCOUNTS_FAILED",
])

/**
 * Thực thi gửi lại Muse cho job clip lỗi và chuẩn hóa thông báo kết quả.
 */
export async function resendMuseForJob(
  videoId: string,
  locale: Locale,
  sendAction: (id: string) => Promise<SendToMuseResult> = sendToMuse
): Promise<{ ok: true } | { ok: false; error: string }> {
  const res = await sendAction(videoId)
  if (res.ok) {
    return { ok: true }
  }
  return {
    ok: false,
    error: formatSendToMuseError(res.code, locale === "en" ? "en" : "vi"),
  }
}

export interface JobStatusProps {
  videoId: string
  videoStatus: string
  latestJob: {
    id: string
    type?: string
    status: string
    error?: string | null
    log?: unknown
    payload?: unknown
    attempts?: number
    createdAt?: Date | string
  } | null
  locale: Locale
}

export function formatJobError(
  error: string | null | undefined,
  locale: Locale
): { text: string; showSettingsLink: boolean } {
  if (!error) {
    return {
      text:
        locale === "vi"
          ? "Đã xảy ra lỗi không xác định."
          : "An unknown error occurred.",
      showSettingsLink: false,
    }
  }

  if (error === "DELIVERY_NOT_CONFIRMED") {
    return {
      text:
        locale === "vi"
          ? "Muse báo 'Delivery not confirmed' (tài khoản đã bị tạm hạn chế)."
          : "Muse reported 'Delivery not confirmed' (account temporarily restricted).",
      showSettingsLink: true,
    }
  }

  if (error === "ALL_ACCOUNTS_FAILED") {
    return {
      text:
        locale === "vi"
          ? "Tất cả tài khoản Muse đều thất bại hoặc hết phiên đăng nhập."
          : "All Muse accounts failed or their sessions expired.",
      showSettingsLink: true,
    }
  }

  if (error === "SESSION_EXPIRED" || error === "EXPIRED") {
    return {
      text:
        locale === "vi"
          ? "Phiên đăng nhập Muse đã hết hạn. Vui lòng vào Cài đặt để đăng nhập lại."
          : "Muse session expired. Please visit Settings to log in again.",
      showSettingsLink: true,
    }
  }

  if (error === "NO_MUSE_ACCOUNT") {
    return {
      text:
        locale === "vi"
          ? "Chưa có tài khoản Muse khả dụng. Vui lòng vào Cài đặt để thêm hoặc kích hoạt tài khoản."
          : "No active Muse account available. Please visit Settings to add or enable an account.",
      showSettingsLink: true,
    }
  }

  if (error === "PROFILE_BUSY") {
    return {
      text:
        locale === "vi"
          ? "Tài khoản Muse đang bận ở tác vụ khác. Vui lòng thử lại sau."
          : "Muse profile is busy with another job. Please try again later.",
      showSettingsLink: false,
    }
  }

  if (error === "NOT_SENT") {
    return {
      text:
        locale === "vi"
          ? "Không thể gửi prompt đến Muse (chữ vẫn nằm trong ô nhập)."
          : "Could not send prompt to Muse (text remained in input box).",
      showSettingsLink: false,
    }
  }

  if (error === "STALE") {
    return {
      text:
        locale === "vi"
          ? "Tác vụ bị gián đoạn quá lâu do worker mất kết nối."
          : "Job became stale because worker connection was lost.",
      showSettingsLink: false,
    }
  }

  if (error === "INTERNAL") {
    return {
      text:
        locale === "vi"
          ? "Lỗi hệ thống nội bộ khi xử lý tác vụ."
          : "Internal system error while processing job.",
      showSettingsLink: false,
    }
  }

  if (error === "NO_AI_KEY") {
    return {
      text:
        locale === "vi"
          ? "Chưa có API key, vui lòng vào Cài đặt để thêm key."
          : "No API key configured. Please visit Settings to set up your key.",
      showSettingsLink: true,
    }
  }

  if (error === "AI_BAD_JSON") {
    return {
      text:
        locale === "vi"
          ? "AI trả dữ liệu kịch bản không hợp lệ."
          : "AI returned invalid script format.",
      showSettingsLink: false,
    }
  }

  if (error === "AI_HTTP_401") {
    return {
      text:
        locale === "vi"
          ? "API key sai hoặc đã hết hạn (HTTP 401)."
          : "API key is invalid or expired (HTTP 401).",
      showSettingsLink: true,
    }
  }

  if (error === "AI_HTTP_429") {
    return {
      text:
        locale === "vi"
          ? "Vượt giới hạn tốc độ gọi AI (HTTP 429). Vui lòng thử lại sau."
          : "Rate limit exceeded (HTTP 429). Please retry later.",
      showSettingsLink: false,
    }
  }

  if (error.startsWith("AI_HTTP_")) {
    return {
      text:
        locale === "vi"
          ? `Lỗi kết nối dịch vụ AI (${error}).`
          : `AI service error (${error}).`,
      showSettingsLink: false,
    }
  }

  return {
    text:
      locale === "vi"
        ? `Đã xảy ra lỗi: ${error}`
        : `An error occurred: ${error}`,
    showSettingsLink: false,
  }
}

export function JobStatus({
  videoId,
  videoStatus,
  latestJob,
  locale,
}: JobStatusProps) {
  const router = useRouter()
  const isVi = locale === "vi"
  const [isPending, startTransition] = useTransition()
  const [isLogDialogOpen, setIsLogDialogOpen] = useState(false)
  const [actionError, setActionError] = useState<string | null>(null)

  const isScriptJob = latestJob?.type === "ai_script"
  const isMuseClipsJob = latestJob?.type === "muse_clips"

  const isFailed = latestJob?.status === "failed" || videoStatus === "failed"
  const isJobActive =
    latestJob?.status === "queued" || latestJob?.status === "running"
  const isWritingScript =
    videoStatus === "writing_script" || (isScriptJob && isJobActive)
  const isGeneratingClips =
    videoStatus === "generating_clips" || (isMuseClipsJob && isJobActive)

  const isRunning =
    (isWritingScript || isGeneratingClips || (isJobActive && (isScriptJob || isMuseClipsJob))) && !isFailed
  const shouldPoll = isRunning

  useEffect(() => {
    if (!shouldPoll) return
    const timer = setInterval(() => {
      router.refresh()
    }, 2000)
    return () => clearInterval(timer)
  }, [shouldPoll, router])

  // Lỗi và trạng thái render demo được hiển thị riêng tại khu vực Bản dựng & Render Demo
  if (latestJob?.type === "muse_demo_render") {
    return null
  }

  if (!isRunning && !isFailed) {
    return null
  }

  async function handleCancel() {
    if (!latestJob?.id) return
    setActionError(null)
    startTransition(async () => {
      const res = await cancelJob(latestJob.id)
      if (!res.ok) {
        setActionError(
          isVi ? "Không thể hủy tác vụ." : "Failed to cancel job."
        )
      } else {
        router.refresh()
      }
    })
  }

  async function handleRetry() {
    setActionError(null)
    startTransition(async () => {
      const res = await rewriteScript(videoId)
      if (!res.ok) {
        if (res.code === "NO_AI_KEY") {
          setActionError(
            isVi
              ? "Chưa có API key, hãy vào Cài đặt để thêm key."
              : "No API key configured. Please visit Settings."
          )
        } else if (res.code === "BUSY") {
          setActionError(
            isVi
              ? "Đang có tác vụ viết kịch bản đang chạy."
              : "A script generation job is already active."
          )
        } else {
          setActionError(
            isVi ? "Không thể khởi động lại AI." : "Failed to restart AI."
          )
        }
      } else {
        router.refresh()
      }
    })
  }

  async function handleResendMuse() {
    setActionError(null)
    startTransition(async () => {
      const res = await resendMuseForJob(videoId, locale)
      if (!res.ok) {
        setActionError(res.error)
      } else {
        router.refresh()
      }
    })
  }

  const needsRelogin =
    isMuseClipsJob &&
    Boolean(latestJob?.error && RELOGIN_MUSE_ERRORS.has(latestJob.error))

  const progress = isMuseClipsJob ? parseMuseProgress(latestJob?.log) : null
  const progressPercent =
    progress && progress.total > 0
      ? Math.min(
          100,
          Math.max(0, Math.round((progress.done / progress.total) * 100))
        )
      : 0

  const errorInfo = isFailed
    ? formatJobError(latestJob?.error, locale)
    : null

  return (
    <Card
      className={cn(
        "border",
        isRunning
          ? "border-amber-500/30 bg-amber-500/5 dark:bg-amber-950/10"
          : "border-destructive/30 bg-destructive/5 dark:bg-destructive/10"
      )}
    >
      <CardHeader className="pb-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            {isRunning ? (
              <>
                <Loader2 className="h-5 w-5 animate-spin text-amber-600 dark:text-amber-400" />
                <CardTitle className="text-base font-semibold text-amber-900 dark:text-amber-100">
                  {isGeneratingClips
                    ? latestJob?.status === "queued"
                      ? isVi
                        ? "Đang xếp hàng chờ Muse tạo clip..."
                        : "Queued, waiting for Muse clip worker..."
                      : isVi
                        ? "Muse đang tạo video clip các cảnh..."
                        : "Muse is generating video clips..."
                    : latestJob?.status === "queued"
                      ? isVi
                        ? "Đang xếp hàng chờ AI..."
                        : "Job queued, waiting for AI worker..."
                      : isVi
                        ? "AI đang viết kịch bản..."
                        : "AI is writing script..."}
                </CardTitle>
              </>
            ) : (
              <>
                <XCircle className="h-5 w-5 text-destructive" />
                <CardTitle className="text-base font-semibold text-destructive">
                  {isMuseClipsJob
                    ? isVi
                      ? "Tạo clip Muse không thành công"
                      : "Muse clip generation failed"
                    : isScriptJob
                      ? isVi
                        ? "Tạo kịch bản không thành công"
                        : "Script generation failed"
                      : isVi
                        ? "Tác vụ không thành công"
                        : "Job execution failed"}
                </CardTitle>
              </>
            )}
          </div>

          <div className="flex items-center gap-2">
            {shouldPoll && latestJob?.id && (
              <Button
                variant="outline"
                size="sm"
                onClick={handleCancel}
                disabled={isPending}
                className="h-8 border-amber-500/30 text-amber-800 hover:bg-amber-500/10 dark:text-amber-200"
              >
                {isPending ? (
                  <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                ) : null}
                {isVi ? "Hủy tác vụ" : "Cancel job"}
              </Button>
            )}

            {isFailed && !needsRelogin && (isMuseClipsJob || isScriptJob) && (
              <Button
                variant="default"
                size="sm"
                onClick={isMuseClipsJob ? handleResendMuse : handleRetry}
                disabled={isPending}
                className="h-8"
              >
                {isPending ? (
                  <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                ) : (
                  <RefreshCw className="mr-1.5 h-3.5 w-3.5" />
                )}
                {isMuseClipsJob
                  ? isVi
                    ? "Gửi lại Muse"
                    : "Resend to Muse"
                  : isVi
                    ? "Thử lại kịch bản"
                    : "Retry script"}
              </Button>
            )}
          </div>
        </div>
      </CardHeader>

      <CardContent className="space-y-3 pt-0">
        {errorInfo && (
          <div className="rounded-md border border-destructive/20 bg-background/80 p-3 text-sm text-destructive">
            <p className="font-medium">{errorInfo.text}</p>
            {errorInfo.showSettingsLink && (
              <div className="mt-2">
                <Link
                  href="/youtube/settings"
                  className="font-semibold underline underline-offset-2 hover:opacity-80"
                >
                  {isVi ? "Đi tới Cài đặt →" : "Go to Settings →"}
                </Link>
              </div>
            )}
          </div>
        )}

        {actionError && (
          <div className="text-sm font-medium text-destructive">
            {actionError}
          </div>
        )}

        {isMuseClipsJob && progress && (
          <div className="space-y-1.5 pt-0.5">
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>
                {isVi
                  ? `Xong ${progress.done}/${progress.total} · Lỗi `
                  : `Done ${progress.done}/${progress.total} · Failed `}
                <span
                  className={cn(
                    "text-destructive",
                    progress.failed > 0 ? "font-semibold" : "font-normal"
                  )}
                >
                  {progress.failed}
                </span>
              </span>
              <span className="tabular-nums font-medium">
                {progressPercent}%
              </span>
            </div>
            <div
              role="progressbar"
              aria-valuenow={progressPercent}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label={
                isVi
                  ? `Tiến độ ${progress.done}/${progress.total}`
                  : `Progress ${progress.done}/${progress.total}`
              }
              className="h-2 w-full overflow-hidden rounded-full bg-secondary"
            >
              <div
                className="h-full bg-primary transition-all duration-300"
                style={{ width: `${progressPercent}%` }}
              />
            </div>
          </div>
        )}

        <div className="pt-0.5">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => setIsLogDialogOpen(true)}
            className="h-8 gap-1.5 px-2 text-xs text-muted-foreground hover:text-foreground"
          >
            <Terminal className="h-3.5 w-3.5" />
            {isVi ? "Xem log" : "View log"}
          </Button>
        </div>
      </CardContent>

      <MuseRunLogDialog
        open={isLogDialogOpen}
        onOpenChange={setIsLogDialogOpen}
        videoId={videoId}
        jobType={latestJob?.type}
        latestJobLog={latestJob?.log}
        locale={locale}
      />
    </Card>
  )
}
