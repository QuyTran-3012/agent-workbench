"use client"

import React, { useState, useTransition } from "react"
import Link from "next/link"
import {
  AlertCircle,
  ArrowRight,
  Clock,
  Loader2,
  StopCircle,
  User,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  SourceBadge,
  StatusBadge,
} from "@/components/prompts/shared/prompt-badges"
import {
  formatDurationRange,
  formatPromptShortDateTime,
} from "@/components/prompts/shared/format-date"
import type { CrawlBatchSummaryItem } from "@/modules/prompts/jobs/queries"
import { cancelCrawlBatchAction } from "./crawl-actions"
import { cn } from "@/lib/utils"

function formatDate(isoStr: string | null | undefined, locale: string): string {
  return formatPromptShortDateTime(isoStr, locale === "vi")
}

function calculateDuration(
  startedAt: string | null,
  finishedAt: string | null
): string {
  return formatDurationRange(startedAt, finishedAt, false)
}

export function JobsTable({
  batches,
  isAdmin,
  isVi,
}: {
  batches: CrawlBatchSummaryItem[]
  isAdmin: boolean
  isVi: boolean
}) {
  const [isPending, startTransition] = useTransition()
  const [cancellingId, setCancellingId] = useState<string | null>(null)
  const [feedback, setFeedback] = useState<{
    type: "success" | "error"
    message: string
  } | null>(null)

  const handleCancel = (batchId: string) => {
    if (!confirm(isVi ? "Bạn có chắc chắn muốn hủy đợt crawl này?" : "Are you sure you want to cancel this batch?")) {
      return
    }
    setCancellingId(batchId)
    startTransition(async () => {
      const res = await cancelCrawlBatchAction(batchId, "Cancelled by user from web UI")
      setCancellingId(null)
      if (res.ok) {
        setFeedback({
          type: "success",
          message: isVi
            ? `Đã gửi yêu cầu hủy batch ${batchId.slice(0, 8)}...`
            : `Cancelled batch ${batchId.slice(0, 8)}...`,
        })
      } else {
        setFeedback({
          type: "error",
          message: res.error,
        })
      }
    })
  }

  if (batches.length === 0) {
    return (
      <div className="text-center py-12 border rounded-lg bg-muted/10 space-y-3">
        <Clock className="h-8 w-8 mx-auto text-muted-foreground/60" />
        <p className="text-base font-medium text-foreground">
          {isVi ? "Chưa có đợt crawl nào" : "No crawl batches found"}
        </p>
        <p className="text-sm text-muted-foreground max-w-sm mx-auto">
          {isVi
            ? "Các đợt chạy crawler tự động hoặc thủ công sẽ xuất hiện tại đây."
            : "Automated or manually triggered crawl batches will appear here."}
        </p>
      </div>
    )
  }

  return (
    <div className="space-y-4">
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

      {/* Desktop / Tablet Table */}
      <div className="overflow-x-auto rounded-lg border bg-card">
        <table className="w-full text-left text-xs border-collapse">
          <thead>
            <tr className="border-b bg-muted/40 font-semibold text-muted-foreground">
              <th className="p-3">{isVi ? "Mã Batch" : "Batch ID"}</th>
              <th className="p-3">{isVi ? "Chế độ & Nguồn" : "Mode & Sources"}</th>
              <th className="p-3">{isVi ? "Trạng thái" : "Status"}</th>
              <th className="p-3">{isVi ? "Thời gian" : "Timing"}</th>
              <th className="p-3 text-right">{isVi ? "Bộ đếm" : "Counters"}</th>
              <th className="p-3 text-right">{isVi ? "Thao tác" : "Actions"}</th>
            </tr>
          </thead>
          <tbody className="divide-y text-muted-foreground">
            {batches.map((batch) => {
              const isCancelable =
                ["queued", "running", "waiting_for_user"].includes(batch.status) && isAdmin
              const isCurrentlyCancelling = cancellingId === batch.id

              return (
                <tr
                  key={batch.id}
                  className="hover:bg-muted/30 transition-colors group"
                >
                  {/* ID & Trigger */}
                  <td className="p-3 font-mono">
                    <Link
                      href={`/resources/crawling-data/jobs/${batch.id}`}
                      className="font-semibold text-foreground hover:text-primary transition-colors hover:underline block"
                    >
                      {batch.id.slice(0, 13)}…
                    </Link>
                    <span className="text-[10px] text-muted-foreground/80 flex items-center gap-1 mt-0.5">
                      <User className="h-2.5 w-2.5" />
                      {batch.triggerType}
                    </span>
                  </td>

                  {/* Mode & Sources */}
                  <td className="p-3 space-y-1">
                    <span className="inline-block px-1.5 py-0.5 rounded bg-secondary text-secondary-foreground text-[11px] font-medium capitalize">
                      {batch.mode.replace(/_/g, " ")}
                    </span>
                    <div className="flex flex-wrap gap-1">
                      {batch.sourceRuns.map((r) => (
                        <SourceBadge
                          key={r.id}
                          source={r.sourceKey}
                          className="text-[10px] px-1 py-0"
                        />
                      ))}
                    </div>
                  </td>

                  {/* Status */}
                  <td className="p-3">
                    <StatusBadge status={batch.status} />
                  </td>

                  {/* Timing */}
                  <td className="p-3 space-y-0.5">
                    <div className="text-foreground font-medium">
                      {formatDate(batch.createdAt, isVi ? "vi" : "en")}
                    </div>
                    <div className="text-[11px] text-muted-foreground flex items-center gap-1">
                      <Clock className="h-3 w-3" />
                      {calculateDuration(batch.startedAt, batch.finishedAt)}
                    </div>
                  </td>

                  {/* Counters */}
                  <td className="p-3 text-right">
                    <div className="flex flex-col items-end gap-0.5 font-medium">
                      <span className="text-foreground">
                        {isVi ? "Xử lý:" : "Proc:"}{" "}
                        <strong className="text-foreground">
                          {batch.processedCount}/{batch.discoveredCount}
                        </strong>
                      </span>
                      <span className="text-[11px] text-muted-foreground">
                        +{batch.createdCount} {isVi ? "mới" : "new"} · {batch.mediaReadyCount}{" "}
                        media
                      </span>
                      {batch.errorCount > 0 && (
                        <span className="text-[11px] text-destructive font-semibold">
                          {batch.errorCount} {isVi ? "lỗi" : "err"}
                        </span>
                      )}
                    </div>
                  </td>

                  {/* Actions */}
                  <td className="p-3 text-right space-x-2 whitespace-nowrap">
                    {isCancelable && (
                      <Button
                        size="sm"
                        variant="destructive"
                        className="h-7 text-xs px-2"
                        disabled={isPending}
                        onClick={() => handleCancel(batch.id)}
                      >
                        {isCurrentlyCancelling ? (
                          <Loader2 className="h-3 w-3 animate-spin mr-1" />
                        ) : (
                          <StopCircle className="h-3 w-3 mr-1" />
                        )}
                        {isVi ? "Hủy" : "Cancel"}
                      </Button>
                    )}

                    <Link
                      href={`/resources/crawling-data/jobs/${batch.id}`}
                      className="inline-flex items-center text-xs font-medium text-primary hover:underline group-hover:text-primary"
                    >
                      <span>{isVi ? "Chi tiết" : "Details"}</span>
                      <ArrowRight className="h-3 w-3 ml-1" />
                    </Link>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </div>
  )
}
