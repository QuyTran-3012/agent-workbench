"use client"

import React, { useState, useTransition } from "react"
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle,
  CheckCircle2,
  Compass,
  FileText,
  Globe,
  ImageIcon,
  Loader2,
  Play,
} from "lucide-react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { formatPromptTime } from "@/components/prompts/shared/format-date"
import {
  SourceBadge,
  StatusBadge,
} from "@/components/prompts/shared/prompt-badges"
import type { CrawlBatchDetailResult } from "@/modules/prompts/jobs/queries"
import {
  openCrawlerBrowserForRunAction,
  resumeCrawlRunAction,
} from "./crawl-actions"
import { cn } from "@/lib/utils"

function PhaseBadge({ phase, isVi }: { phase: string; isVi: boolean }) {
  const phaseMap: Record<
    string,
    { label: string; icon: React.ElementType; color: string }
  > = {
    discovery: {
      label: isVi ? "Khám phá" : "Discovery",
      icon: Compass,
      color: "bg-blue-500/10 text-blue-700 dark:text-blue-300 border-blue-500/30",
    },
    extraction: {
      label: isVi ? "Trích xuất" : "Extraction",
      icon: FileText,
      color: "bg-cyan-500/10 text-cyan-700 dark:text-cyan-300 border-cyan-500/30",
    },
    normalization: {
      label: isVi ? "Chuẩn hóa" : "Normalization",
      icon: FileText,
      color: "bg-indigo-500/10 text-indigo-700 dark:text-indigo-300 border-indigo-500/30",
    },
    media: {
      label: "Media",
      icon: ImageIcon,
      color: "bg-purple-500/10 text-purple-700 dark:text-purple-300 border-purple-500/30",
    },
    reconciliation: {
      label: isVi ? "Đối soát" : "Reconciliation",
      icon: CheckCircle,
      color: "bg-green-500/10 text-green-700 dark:text-green-300 border-green-500/30",
    },
    detail: {
      label: isVi ? "Trích xuất" : "Detail",
      icon: FileText,
      color: "bg-cyan-500/10 text-cyan-700 dark:text-cyan-300 border-cyan-500/30",
    },
    complete: {
      label: isVi ? "Hoàn thành" : "Complete",
      icon: CheckCircle,
      color: "bg-green-500/10 text-green-700 dark:text-green-300 border-green-500/30",
    },
  }

  const conf = phaseMap[phase] ?? {
    label: phase,
    icon: Compass,
    color: "bg-muted text-muted-foreground border-border",
  }

  const Icon = conf.icon

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium border",
        conf.color
      )}
    >
      <Icon className="h-3 w-3" />
      {conf.label}
    </span>
  )
}

function SourceRunWaitingActionRow({
  run,
  isVi,
  isAdmin,
}: {
  run: CrawlBatchDetailResult["sourceRuns"][number]
  isVi: boolean
  isAdmin: boolean
}) {
  const [isPending, startTransition] = useTransition()
  const [feedback, setFeedback] = useState<{
    type: "success" | "error"
    message: string
  } | null>(null)

  const isBrowserSupported = run.sourceKey === "prompthero"

  const handleOpenBrowser = () => {
    startTransition(async () => {
      setFeedback(null)
      const res = await openCrawlerBrowserForRunAction(run.id)
      if (res.ok) {
        setFeedback({
          type: "success",
          message:
            res.data?.message ||
            (isVi
              ? "Đã mở trình duyệt Chrome trên máy chủ. Vui lòng tự giải quyết thử thách, sau đó đóng trình duyệt và bấm 'Tiếp tục chạy'."
              : "Chrome launched on host with crawler profile. Please solve the challenge manually, then close Chrome and click 'Resume run'."),
        })
      } else {
        setFeedback({
          type: "error",
          message: res.error,
        })
      }
    })
  }

  const handleResume = () => {
    startTransition(async () => {
      setFeedback(null)
      const res = await resumeCrawlRunAction(run.id)
      if (res.ok) {
        setFeedback({
          type: "success",
          message:
            res.data?.message ||
            (isVi
              ? "Đã đưa tiến trình crawl trở lại hàng đợi để worker tiếp tục xử lý."
              : "Crawl run re-queued for the worker to continue execution."),
        })
      } else {
        setFeedback({
          type: "error",
          message: res.error,
        })
      }
    })
  }

  return (
    <tr className="bg-amber-500/10 border-b border-amber-500/25">
      <td colSpan={8} className="p-3.5 space-y-2.5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="size-4 text-amber-500 shrink-0 mt-0.5" />
            <div>
              <h4 className="text-xs font-semibold text-amber-900 dark:text-amber-200">
                {isVi
                  ? `Nguồn ${run.sourceDisplayName}: Đang chờ xử lý thử thách Cloudflare Turnstile / CAPTCHA`
                  : `Source ${run.sourceDisplayName}: Awaiting Cloudflare Turnstile / CAPTCHA resolution`}
              </h4>
              <p className="text-[11px] text-amber-800/80 dark:text-amber-300/80 mt-0.5">
                {isBrowserSupported
                  ? isVi
                    ? "Nguồn này hỗ trợ lưu phiên trình duyệt. Mở trình duyệt để người quản trị tự giải quyết thử thách hoặc đăng nhập, sau đó đóng trình duyệt để tiếp tục chạy."
                    : "This source supports persistent browser profiles. Open browser to solve the challenge manually, close it, and resume."
                  : isVi
                  ? "Nguồn này sử dụng HTTP client độc lập (in-memory session), không chia sẻ phiên với browser profile của trình duyệt. Không hỗ trợ mở profile tương tác."
                  : "This source uses an independent HTTP client (in-memory session) and does not share sessions with browser profiles. Interactive browser launch is not supported."}
              </p>
            </div>
          </div>

          {isAdmin && isBrowserSupported && (
            <div className="flex items-center gap-2 shrink-0">
              <Button
                variant="outline"
                size="sm"
                disabled={isPending}
                onClick={handleOpenBrowser}
                className="h-7 text-xs border-amber-500/40 hover:bg-amber-500/10"
              >
                {isPending ? (
                  <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />
                ) : (
                  <Globe className="h-3.5 w-3.5 mr-1.5 text-amber-500" />
                )}
                {isVi ? "Mở trình duyệt" : "Open Browser"}
              </Button>
              <Button
                size="sm"
                disabled={isPending}
                onClick={handleResume}
                className="h-7 text-xs bg-amber-600 hover:bg-amber-700 text-white"
              >
                {isPending ? (
                  <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />
                ) : (
                  <Play className="h-3.5 w-3.5 mr-1.5" />
                )}
                {isVi ? "Tiếp tục chạy" : "Resume Run"}
              </Button>
            </div>
          )}
        </div>

        {feedback && (
          <div
            className={cn(
              "flex items-center gap-2 rounded px-2.5 py-1.5 text-[11px] border",
              feedback.type === "success"
                ? "bg-green-500/10 border-green-500/30 text-green-800 dark:text-green-200"
                : "bg-destructive/10 border-destructive/30 text-destructive font-medium"
            )}
          >
            {feedback.type === "success" ? (
              <CheckCircle2 className="size-3.5 shrink-0" />
            ) : (
              <AlertCircle className="size-3.5 shrink-0" />
            )}
            <span>{feedback.message}</span>
          </div>
        )}
      </td>
    </tr>
  )
}

export function JobSourceRunsTable({
  runs,
  isVi,
  isAdmin = false,
}: {
  runs: CrawlBatchDetailResult["sourceRuns"]
  isVi: boolean
  isAdmin?: boolean
}) {
  return (
    <Card className="border shadow-sm">
      <CardHeader className="pb-3">
        <CardTitle className="text-sm font-semibold tracking-wide uppercase text-muted-foreground">
          {isVi ? "Tiến độ & Giai đoạn từng nguồn" : "Source Runs & Phase Breakdown"}
        </CardTitle>
      </CardHeader>
      <CardContent className="p-0">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-t border-b bg-muted/40 font-semibold text-muted-foreground">
                <th className="p-3">{isVi ? "Nguồn" : "Source"}</th>
                <th className="p-3">{isVi ? "Giai đoạn" : "Phase"}</th>
                <th className="p-3">{isVi ? "Trạng thái" : "Status"}</th>
                <th className="p-3">{isVi ? "Thời gian" : "Timing"}</th>
                <th className="p-3 text-right">{isVi ? "Khám phá/Xử lý" : "Disc/Proc"}</th>
                <th className="p-3 text-right">{isVi ? "Mới/Sửa" : "Created/Upd"}</th>
                <th className="p-3 text-right">{isVi ? "Media" : "Media"}</th>
                <th className="p-3 text-right">{isVi ? "Lỗi" : "Errors"}</th>
              </tr>
            </thead>
            <tbody className="divide-y text-muted-foreground">
              {runs.map((run) => (
                <React.Fragment key={run.id}>
                  <tr className="hover:bg-muted/20 transition-colors">
                    {/* Source */}
                    <td className="p-3">
                      <div className="flex items-center gap-2">
                        <SourceBadge source={run.sourceKey} />
                        <span className="font-semibold text-foreground">
                          {run.sourceDisplayName}
                        </span>
                      </div>
                      <span className="text-[10px] text-muted-foreground/80 font-mono block mt-0.5">
                        {run.id.slice(0, 8)}…
                      </span>
                    </td>

                    {/* Phase */}
                    <td className="p-3">
                      <PhaseBadge phase={run.phase} isVi={isVi} />
                    </td>

                    {/* Status */}
                    <td className="p-3">
                      <StatusBadge status={run.status} />
                    </td>

                    {/* Timing */}
                    <td className="p-3 text-[11px] space-y-0.5">
                      <div>
                        {isVi ? "Bắt đầu:" : "Start:"}{" "}
                        <span className="text-foreground font-mono">
                          {formatPromptTime(run.startedAt)}
                        </span>
                      </div>
                      {run.finishedAt && (
                        <div>
                          {isVi ? "Xong:" : "End:"}{" "}
                          <span className="text-foreground font-mono">
                            {formatPromptTime(run.finishedAt)}
                          </span>
                        </div>
                      )}
                      {run.heartbeatAt && (
                        <div className="text-[10px] text-muted-foreground">
                          HB: {formatPromptTime(run.heartbeatAt)}
                        </div>
                      )}
                    </td>

                    {/* Discovered / Processed */}
                    <td className="p-3 text-right font-medium">
                      <span className="text-foreground">
                        {run.processedCount} / {run.discoveredCount}
                      </span>
                    </td>

                    {/* Created / Updated / Unchanged */}
                    <td className="p-3 text-right">
                      <span className="text-green-600 dark:text-green-400 font-medium">
                        +{run.createdCount}
                      </span>
                      <span className="text-muted-foreground mx-1">/</span>
                      <span className="text-foreground">{run.updatedCount}</span>
                    </td>

                    {/* Media */}
                    <td className="p-3 text-right">
                      <span className="text-purple-600 dark:text-purple-400 font-medium">
                        {run.mediaReadyCount}
                      </span>
                      {run.mediaFailedCount > 0 && (
                        <span className="text-destructive text-[11px] ml-1">
                          ({run.mediaFailedCount} err)
                        </span>
                      )}
                    </td>

                    {/* Errors */}
                    <td className="p-3 text-right">
                      {run.errorCount > 0 ? (
                        <span className="font-bold text-destructive">
                          {run.errorCount}
                        </span>
                      ) : (
                        <span>0</span>
                      )}
                    </td>
                  </tr>

                  {/* Waiting for user resolution subrow */}
                  {run.status === "waiting_for_user" && (
                    <SourceRunWaitingActionRow
                      run={run}
                      isVi={isVi}
                      isAdmin={isAdmin}
                    />
                  )}
                </React.Fragment>
              ))}
            </tbody>
          </table>
        </div>
      </CardContent>
    </Card>
  )
}
