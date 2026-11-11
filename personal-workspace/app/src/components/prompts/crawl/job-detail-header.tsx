"use client"

import React, { useState, useTransition } from "react"
import {
  AlertCircle,
  Clock,
  Database,
  FileCheck2,
  FileText,
  ImageIcon,
  Loader2,
  PlusCircle,
  RefreshCw,
  StopCircle,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { StatusBadge } from "@/components/prompts/shared/prompt-badges"
import {
  formatDurationRange,
  formatPromptDateTime,
} from "@/components/prompts/shared/format-date"
import type { CrawlBatchDetailResult } from "@/modules/prompts/jobs/queries"
import { cancelCrawlBatchAction } from "./crawl-actions"
import { cn } from "@/lib/utils"

function formatDate(isoStr: string | null | undefined, locale: string): string {
  return formatPromptDateTime(isoStr, locale === "vi")
}

function calculateDuration(startedAt: string | null, finishedAt: string | null): string {
  return formatDurationRange(startedAt, finishedAt, false)
}

export function JobDetailHeader({
  batch,
  isAdmin,
  isVi,
}: {
  batch: CrawlBatchDetailResult
  isAdmin: boolean
  isVi: boolean
}) {
  const [isPending, startTransition] = useTransition()
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; message: string } | null>(
    null
  )

  const isCancelable =
    ["queued", "running", "waiting_for_user"].includes(batch.status) && isAdmin

  const handleCancel = () => {
    if (!confirm(isVi ? "Hủy đợt crawl này ngay lập tức?" : "Cancel this crawl batch now?")) {
      return
    }
    startTransition(async () => {
      const res = await cancelCrawlBatchAction(batch.id, "User requested cancellation from UI")
      if (res.ok) {
        setFeedback({
          type: "success",
          message: isVi ? "Đã gửi lệnh hủy đợt crawl!" : "Cancellation requested!",
        })
      } else {
        setFeedback({
          type: "error",
          message: res.error,
        })
      }
    })
  }

  const counters = batch.aggregatedCounters

  return (
    <div className="space-y-6">
      {/* Feedback banner */}
      {feedback && (
        <div
          className={cn(
            "p-3 rounded-md text-xs border flex items-center gap-2",
            feedback.type === "success"
              ? "bg-green-500/10 border-green-500/30 text-green-800 dark:text-green-200"
              : "bg-destructive/10 border-destructive/30 text-destructive"
          )}
        >
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{feedback.message}</span>
        </div>
      )}

      {/* Main Status & Actions Banner */}
      <Card className="border shadow-sm bg-card">
        <CardContent className="p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2.5">
                <StatusBadge status={batch.status} className="text-sm px-2.5 py-0.5" />
                <span className="font-semibold text-lg text-foreground uppercase tracking-wide">
                  {batch.mode.replace(/_/g, " ")}
                </span>
                <span className="text-xs text-muted-foreground bg-muted px-2 py-0.5 rounded">
                  {batch.triggerType}
                </span>
              </div>
              <p className="text-xs text-muted-foreground font-mono">ID: {batch.id}</p>
            </div>

            {isCancelable && (
              <Button
                variant="destructive"
                size="sm"
                disabled={isPending}
                onClick={handleCancel}
                className="shrink-0"
              >
                {isPending ? (
                  <Loader2 className="h-4 w-4 mr-1.5 animate-spin" />
                ) : (
                  <StopCircle className="h-4 w-4 mr-1.5" />
                )}
                {isVi ? "Hủy đợt chạy" : "Cancel Batch"}
              </Button>
            )}
          </div>

          {/* Timing details */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 border-t text-xs text-muted-foreground">
            <div>
              <span className="block text-[11px]">{isVi ? "Tạo lúc:" : "Created:"}</span>
              <strong className="text-foreground">{formatDate(batch.createdAt, isVi ? "vi" : "en")}</strong>
            </div>
            <div>
              <span className="block text-[11px]">{isVi ? "Bắt đầu:" : "Started:"}</span>
              <strong className="text-foreground">{formatDate(batch.startedAt, isVi ? "vi" : "en")}</strong>
            </div>
            <div>
              <span className="block text-[11px]">{isVi ? "Kết thúc:" : "Finished:"}</span>
              <strong className="text-foreground">{formatDate(batch.finishedAt, isVi ? "vi" : "en")}</strong>
            </div>
            <div>
              <span className="block text-[11px]">{isVi ? "Thời gian chạy:" : "Duration:"}</span>
              <strong className="text-foreground flex items-center gap-1">
                <Clock className="h-3.5 w-3.5" />
                {calculateDuration(batch.startedAt, batch.finishedAt)}
              </strong>
            </div>
          </div>

          {/* Progress bar */}
          <div className="space-y-1.5 pt-2">
            <div className="flex items-center justify-between text-xs">
              <span className="text-muted-foreground font-medium">
                {isVi ? "Tiến độ hoàn thành nguồn:" : "Source completion progress:"}
              </span>
              <span className="font-semibold text-foreground">
                {batch.progress.completedRuns} / {batch.progress.totalRuns}{" "}
                {isVi ? "nguồn" : "sources"} ({batch.progress.percent}%)
              </span>
            </div>
            <div className="h-2 w-full bg-secondary rounded-full overflow-hidden">
              <div
                className={cn(
                  "h-full transition-all duration-500 rounded-full",
                  batch.status === "failed"
                    ? "bg-destructive"
                    : batch.status === "succeeded"
                      ? "bg-green-500"
                      : "bg-primary"
                )}
                style={{ width: `${batch.progress.percent}%` }}
              />
            </div>
          </div>

          {/* Error summary if present */}
          {batch.errorSummary && (
            <div className="p-3 bg-destructive/10 border border-destructive/20 text-destructive text-xs rounded-md flex items-start gap-2">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <div>
                <span className="font-semibold">{isVi ? "Thông báo lỗi:" : "Error Summary:"}</span>{" "}
                {batch.errorSummary}
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Aggregated Counters Grid */}
      <div>
        <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-3">
          {isVi ? "Tổng hợp bộ đếm (Counters)" : "Aggregated Counters"}
        </h2>
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
          {/* Discovered */}
          <Card className="p-3 shadow-none border bg-muted/20">
            <div className="text-[11px] text-muted-foreground flex items-center gap-1">
              <Database className="h-3 w-3 text-blue-500" />
              {isVi ? "Đã phát hiện" : "Discovered"}
            </div>
            <div className="text-xl font-bold text-foreground mt-1">{counters.discoveredCount}</div>
          </Card>

          {/* Processed */}
          <Card className="p-3 shadow-none border bg-muted/20">
            <div className="text-[11px] text-muted-foreground flex items-center gap-1">
              <RefreshCw className="h-3 w-3 text-cyan-500" />
              {isVi ? "Đã xử lý" : "Processed"}
            </div>
            <div className="text-xl font-bold text-foreground mt-1">{counters.processedCount}</div>
          </Card>

          {/* Created */}
          <Card className="p-3 shadow-none border bg-green-500/5 border-green-500/20">
            <div className="text-[11px] text-green-700 dark:text-green-300 flex items-center gap-1 font-medium">
              <PlusCircle className="h-3 w-3" />
              {isVi ? "Tạo mới" : "Created"}
            </div>
            <div className="text-xl font-bold text-green-700 dark:text-green-300 mt-1">
              {counters.createdCount}
            </div>
          </Card>

          {/* Updated */}
          <Card className="p-3 shadow-none border bg-muted/20">
            <div className="text-[11px] text-muted-foreground flex items-center gap-1">
              <FileCheck2 className="h-3 w-3 text-amber-500" />
              {isVi ? "Cập nhật" : "Updated"}
            </div>
            <div className="text-xl font-bold text-foreground mt-1">{counters.updatedCount}</div>
          </Card>

          {/* Unchanged */}
          <Card className="p-3 shadow-none border bg-muted/20">
            <div className="text-[11px] text-muted-foreground flex items-center gap-1">
              <FileText className="h-3 w-3 text-muted-foreground" />
              {isVi ? "Không đổi" : "Unchanged"}
            </div>
            <div className="text-xl font-bold text-muted-foreground mt-1">{counters.unchangedCount}</div>
          </Card>

          {/* Media Ready */}
          <Card className="p-3 shadow-none border bg-purple-500/5 border-purple-500/20">
            <div className="text-[11px] text-purple-700 dark:text-purple-300 flex items-center gap-1 font-medium">
              <ImageIcon className="h-3 w-3" />
              {isVi ? "Media sẵn sàng" : "Media Ready"}
            </div>
            <div className="text-xl font-bold text-purple-700 dark:text-purple-300 mt-1">
              {counters.mediaReadyCount}
            </div>
          </Card>

          {/* Errors */}
          <Card
            className={cn(
              "p-3 shadow-none border",
              counters.errorCount > 0
                ? "bg-destructive/10 border-destructive/30"
                : "bg-muted/20"
            )}
          >
            <div
              className={cn(
                "text-[11px] flex items-center gap-1",
                counters.errorCount > 0 ? "text-destructive font-semibold" : "text-muted-foreground"
              )}
            >
              <AlertCircle className="h-3 w-3" />
              {isVi ? "Lỗi" : "Errors"}
            </div>
            <div
              className={cn(
                "text-xl font-bold mt-1",
                counters.errorCount > 0 ? "text-destructive" : "text-muted-foreground"
              )}
            >
              {counters.errorCount}
            </div>
          </Card>
        </div>
      </div>
    </div>
  )
}
