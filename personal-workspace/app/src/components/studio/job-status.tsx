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
import type { Locale } from "@/lib/i18n"
import { cn } from "@/lib/utils"
import { cancelJob, rewriteScript } from "@/modules/studio/scene-actions"

export interface JobStatusProps {
  videoId: string
  videoStatus: string
  latestJob: {
    id: string
    status: string
    error?: string | null
    log?: unknown
    attempts?: number
    createdAt?: Date | string
  } | null
  locale: Locale
}

function formatJobError(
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

  return { text: error, showSettingsLink: false }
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
  const [showLogs, setShowLogs] = useState(false)
  const [actionError, setActionError] = useState<string | null>(null)

  const isWritingScript = videoStatus === "writing_script"
  const isJobActive =
    latestJob?.status === "queued" || latestJob?.status === "running"
  const isFailed = latestJob?.status === "failed" || videoStatus === "failed"

  const shouldPoll = isWritingScript || isJobActive

  useEffect(() => {
    if (!shouldPoll) return
    const timer = setInterval(() => {
      router.refresh()
    }, 2000)
    return () => clearInterval(timer)
  }, [shouldPoll, router])

  if (!isWritingScript && !isJobActive && !isFailed) {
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

  const logs = Array.isArray(latestJob?.log)
    ? (latestJob.log as Array<{ at?: string; msg?: string } | string>)
    : []

  const errorInfo = isFailed
    ? formatJobError(latestJob?.error, locale)
    : null

  return (
    <Card
      className={cn(
        "border",
        isWritingScript || isJobActive
          ? "border-amber-500/30 bg-amber-500/5 dark:bg-amber-950/10"
          : "border-destructive/30 bg-destructive/5 dark:bg-destructive/10"
      )}
    >
      <CardHeader className="pb-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            {isWritingScript || isJobActive ? (
              <>
                <Loader2 className="h-5 w-5 animate-spin text-amber-600 dark:text-amber-400" />
                <CardTitle className="text-base font-semibold text-amber-900 dark:text-amber-100">
                  {latestJob?.status === "queued"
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
                  {isVi
                    ? "Tạo kịch bản không thành công"
                    : "Script generation failed"}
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

            {isFailed && (
              <Button
                variant="default"
                size="sm"
                onClick={handleRetry}
                disabled={isPending}
                className="h-8"
              >
                {isPending ? (
                  <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                ) : (
                  <RefreshCw className="mr-1.5 h-3.5 w-3.5" />
                )}
                {isVi ? "Thử lại kịch bản" : "Retry script"}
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
                  {isVi ? "Đi tới Cài đặt AI →" : "Go to AI Settings →"}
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

        {logs.length > 0 && (
          <div className="space-y-1.5">
            <button
              type="button"
              onClick={() => setShowLogs((prev) => !prev)}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground transition-colors"
            >
              <Terminal className="h-3.5 w-3.5" />
              {showLogs
                ? isVi
                  ? "Ẩn nhật ký tiến trình"
                  : "Hide progress logs"
                : isVi
                  ? `Xem nhật ký tiến trình (${logs.length})`
                  : `View progress logs (${logs.length})`}
            </button>

            {showLogs && (
              <div className="max-h-48 overflow-y-auto rounded-md bg-muted/60 p-2.5 font-mono text-xs text-muted-foreground">
                {logs.map((log, idx) => {
                  const text = typeof log === "string" ? log : log.msg ?? ""
                  const time =
                    typeof log === "object" && log.at
                      ? new Date(log.at).toLocaleTimeString()
                      : ""
                  return (
                    <div key={idx} className="leading-relaxed">
                      {time && <span className="opacity-60">[{time}] </span>}
                      <span>{text}</span>
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  )
}
