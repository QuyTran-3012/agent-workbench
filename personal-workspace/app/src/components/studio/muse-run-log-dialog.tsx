"use client"

import { useEffect, useMemo, useState, useTransition } from "react"
import { AlertCircle, CheckCircle2, Download, Loader2, Terminal, XCircle } from "lucide-react"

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
import { parseMuseProgress } from "@/modules/studio/muse/progress"
import { listMuseRunLogs, type MuseRunLogItem } from "@/modules/studio/muse/run-log-actions"

export interface MuseRunLogDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  videoId: string
  jobType?: string
  latestJobLog?: unknown
  locale: Locale
}

function formatStatusText(status: string, isVi: boolean): string {
  switch (status) {
    case "succeeded":
      return isVi ? "Hoàn thành" : "Succeeded"
    case "failed":
      return isVi ? "Thất bại" : "Failed"
    case "running":
      return isVi ? "Đang chạy" : "Running"
    case "queued":
      return isVi ? "Đang chờ" : "Queued"
    case "cancelled":
      return isVi ? "Đã hủy" : "Cancelled"
    default:
      return status
  }
}

export function MuseRunLogDialog({
  open,
  onOpenChange,
  videoId,
  jobType,
  latestJobLog,
  locale,
}: MuseRunLogDialogProps) {
  const isVi = locale === "vi"
  const isMuseClips = jobType === "muse_clips"

  const [runs, setRuns] = useState<MuseRunLogItem[]>([])
  const [selectedRunId, setSelectedRunId] = useState<string | null>(null)
  const [isPending, startTransition] = useTransition()
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!open || !isMuseClips || !videoId) return

    let cancelled = false
    startTransition(async () => {
      setError(null)
      try {
        const res = await listMuseRunLogs(videoId)
        if (cancelled) return
        if (res.ok) {
          setRuns(res.runs)
          setSelectedRunId(res.runs[0]?.id ?? null)
        } else {
          setError(res.code)
        }
      } catch (err) {
        if (cancelled) return
        setError(err instanceof Error ? err.message : "LOAD_ERROR")
      }
    })

    return () => {
      cancelled = true
    }
  }, [open, isMuseClips, videoId])

  const selectedRun = useMemo(() => {
    if (!isMuseClips) return null
    return runs.find((r) => r.id === selectedRunId) ?? runs[0] ?? null
  }, [isMuseClips, runs, selectedRunId])

  const activeLogData = useMemo(() => {
    if (isMuseClips) {
      return selectedRun?.log ?? []
    }
    return latestJobLog ?? []
  }, [isMuseClips, selectedRun, latestJobLog])

  const logEntries = useMemo(() => {
    if (!activeLogData) return []
    if (Array.isArray(activeLogData)) {
      return activeLogData.map((item) => {
        if (typeof item === "string") {
          return { at: "", msg: item }
        }
        if (item && typeof item === "object") {
          const at = "at" in item && typeof item.at === "string" ? item.at : ""
          const msg =
            "msg" in item && typeof item.msg === "string"
              ? item.msg
              : JSON.stringify(item)
          return { at, msg }
        }
        return { at: "", msg: String(item) }
      })
    }
    if (typeof activeLogData === "string") {
      return [{ at: "", msg: activeLogData }]
    }
    return []
  }, [activeLogData])

  const currentProgress = useMemo(() => {
    return parseMuseProgress(activeLogData)
  }, [activeLogData])

  function handleDownload() {
    const lines = logEntries.map((e) => {
      const timestamp = e.at ? `[${e.at}] ` : ""
      return `${timestamp}${e.msg}`
    })
    const content = lines.join("\n")
    const blob = new Blob([content], { type: "text/plain;charset=utf-8" })
    const url = URL.createObjectURL(blob)

    let runTimeStr = ""
    if (selectedRun?.createdAt) {
      runTimeStr = new Date(selectedRun.createdAt)
        .toISOString()
        .replace(/[:.]/g, "-")
    } else {
      runTimeStr = new Date().toISOString().replace(/[:.]/g, "-")
    }

    const filename = `muse-log-${videoId}-${runTimeStr}.txt`
    const a = document.createElement("a")
    a.href = url
    a.download = filename
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
    URL.revokeObjectURL(url)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[90vh] max-w-[calc(100%-2rem)] flex-col p-4 sm:max-w-2xl sm:p-6">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 pr-6 text-base md:text-lg">
            <Terminal className="h-5 w-5 shrink-0 text-primary" />
            {isVi ? "Nhật ký tác vụ" : "Job execution log"}
          </DialogTitle>
          <DialogDescription className="text-xs text-muted-foreground">
            {isVi
              ? "Xem chi tiết nhật ký và lịch sử các lần chạy của video."
              : "View detailed execution logs and past runs for this video."}
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-col gap-3 overflow-hidden py-1">
          {/* Run selector for muse_clips */}
          {isMuseClips && (
            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="muse-run-selector"
                className="text-xs font-medium text-muted-foreground"
              >
                {isVi ? "Lựa chọn lượt chạy:" : "Select run:"}
              </label>

              {isPending ? (
                <div className="flex items-center gap-2 text-xs text-muted-foreground py-2">
                  <Loader2 className="h-4 w-4 animate-spin text-primary" />
                  <span>
                    {isVi ? "Đang tải danh sách lượt chạy..." : "Loading runs..."}
                  </span>
                </div>
              ) : error ? (
                <div className="flex items-center gap-2 rounded-md border border-destructive/20 bg-destructive/10 p-2 text-xs text-destructive">
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  <span>
                    {isVi
                      ? `Lỗi khi tải lịch sử chạy: ${error}`
                      : `Failed to load run history: ${error}`}
                  </span>
                </div>
              ) : runs.length === 0 ? (
                <div className="text-xs text-muted-foreground italic py-1">
                  {isVi ? "Chưa có lượt chạy nào." : "No runs recorded yet."}
                </div>
              ) : (
                <div className="relative">
                  <select
                    id="muse-run-selector"
                    value={selectedRun?.id ?? ""}
                    onChange={(e) => setSelectedRunId(e.target.value)}
                    className="w-full rounded-md border border-input bg-background px-3 py-2 text-xs font-medium ring-offset-background focus:outline-none focus:ring-2 focus:ring-ring dark:[color-scheme:dark] [color-scheme:light]"
                  >
                    {runs.map((run) => {
                      const prog = parseMuseProgress(run.log)
                      const timeStr = new Date(run.createdAt).toLocaleString(
                        isVi ? "vi-VN" : "en-US"
                      )
                      const statusStr = formatStatusText(run.status, isVi)
                      const progStr = prog
                        ? ` · ${prog.done}/${prog.total} (${isVi ? "lỗi" : "failed"} ${prog.failed})`
                        : ""
                      return (
                        <option key={run.id} value={run.id}>
                          {timeStr} [{statusStr}]{progStr}
                        </option>
                      )
                    })}
                  </select>
                </div>
              )}

              {/* Selected Run Summary */}
              {selectedRun && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-md bg-muted/40 px-3 py-2 text-xs">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-foreground">
                      {isVi ? "Trạng thái:" : "Status:"}
                    </span>
                    <span
                      className={cn(
                        "inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-medium text-[11px]",
                        selectedRun.status === "succeeded" &&
                          "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400",
                        selectedRun.status === "failed" &&
                          "bg-destructive/10 text-destructive",
                        (selectedRun.status === "running" ||
                          selectedRun.status === "queued") &&
                          "bg-amber-500/10 text-amber-700 dark:text-amber-400",
                        selectedRun.status === "cancelled" &&
                          "bg-muted text-muted-foreground"
                      )}
                    >
                      {selectedRun.status === "succeeded" && (
                        <CheckCircle2 className="h-3 w-3" />
                      )}
                      {selectedRun.status === "failed" && (
                        <XCircle className="h-3 w-3" />
                      )}
                      {(selectedRun.status === "running" ||
                        selectedRun.status === "queued") && (
                        <Loader2 className="h-3 w-3 animate-spin" />
                      )}
                      {formatStatusText(selectedRun.status, isVi)}
                    </span>
                  </div>

                  {currentProgress && (
                    <div className="flex items-center gap-1.5 text-muted-foreground">
                      <span>
                        {isVi
                          ? `Xong ${currentProgress.done}/${currentProgress.total}`
                          : `Done ${currentProgress.done}/${currentProgress.total}`}
                      </span>
                      <span>·</span>
                      <span>
                        {isVi ? "Lỗi " : "Failed "}
                        <span
                          className={cn(
                            currentProgress.failed > 0
                              ? "font-semibold text-destructive"
                              : "text-destructive"
                          )}
                        >
                          {currentProgress.failed}
                        </span>
                      </span>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Monospace Log Viewer */}
          <div
            tabIndex={0}
            role="region"
            aria-label={isVi ? "Nội dung nhật ký" : "Log content"}
            className="max-h-72 min-h-36 overflow-y-auto rounded-md border border-border bg-muted/60 p-3 font-mono text-xs leading-relaxed text-muted-foreground select-text focus:outline-none focus:ring-1 focus:ring-ring"
          >
            {logEntries.length === 0 ? (
              <div className="py-8 text-center italic text-muted-foreground">
                {isVi ? "Chưa có log ghi nhận." : "No logs available."}
              </div>
            ) : (
              logEntries.map((entry, idx) => {
                const time = entry.at
                  ? new Date(entry.at).toLocaleTimeString(
                      isVi ? "vi-VN" : "en-US"
                    )
                  : ""
                return (
                  <div key={idx} className="leading-relaxed">
                    {time && (
                      <span className="mr-1.5 opacity-60">[{time}]</span>
                    )}
                    <span className="text-foreground">{entry.msg}</span>
                  </div>
                )
              })
            )}
          </div>
        </div>

        <DialogFooter className="flex flex-wrap items-center justify-between gap-2 pt-2 sm:justify-between">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleDownload}
            disabled={logEntries.length === 0}
            className="min-h-[40px] px-4 text-xs"
          >
            <Download className="mr-1.5 h-4 w-4" />
            {isVi ? "Tải log" : "Download log"}
          </Button>

          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => onOpenChange(false)}
            className="min-h-[40px] px-4 text-xs"
          >
            {isVi ? "Đóng" : "Close"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
