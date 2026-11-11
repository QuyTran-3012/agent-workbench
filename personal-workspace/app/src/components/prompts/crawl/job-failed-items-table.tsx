"use client"

import React, { useState, useTransition } from "react"
import {
  AlertCircle,
  CheckCircle2,
  ExternalLink,
  Loader2,
  RefreshCw,
  RotateCcw,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { SourceBadge } from "@/components/prompts/shared/prompt-badges"
import {
  retryAllBatchErrorsAction,
  retryFailedWorkItemsAction,
} from "./crawl-actions"
import { cn } from "@/lib/utils"

export type FailedWorkItemDTO = {
  id: string
  sourceRunId: string
  sourceName: string
  sourceKey: string
  itemKey: string
  sourceIdentity: string | null
  targetUrl: string | null
  operation: string
  status: string
  attempt: number
  maxAttempts: number
  errorCode: string | null
  errorMessage: string | null
  updatedAt: string
}

export function JobFailedItemsTable({
  batchId,
  failedItems,
  isAdmin,
  isVi,
}: {
  batchId: string
  failedItems: FailedWorkItemDTO[]
  isAdmin: boolean
  isVi: boolean
}) {
  const [isPending, startTransition] = useTransition()
  const [retryingItemId, setRetryingItemId] = useState<string | null>(null)
  const [feedback, setFeedback] = useState<{
    type: "success" | "error"
    message: string
  } | null>(null)

  const handleRetryItem = (item: FailedWorkItemDTO) => {
    setRetryingItemId(item.id)
    startTransition(async () => {
      const res = await retryFailedWorkItemsAction(item.sourceRunId, [item.id], batchId)
      setRetryingItemId(null)
      if (res.ok) {
        setFeedback({
          type: "success",
          message: isVi
            ? `Đã xếp hàng thử lại mục: ${item.itemKey}`
            : `Queued item for retry: ${item.itemKey}`,
        })
      } else {
        setFeedback({
          type: "error",
          message: res.error,
        })
      }
    })
  }

  const handleRetryAll = () => {
    startTransition(async () => {
      const res = await retryAllBatchErrorsAction(batchId)
      if (res.ok) {
        setFeedback({
          type: "success",
          message: isVi
            ? `Đã xếp hàng thử lại toàn bộ ${res.data?.totalRetried ?? 0} mục lỗi!`
            : `Queued all ${res.data?.totalRetried ?? 0} failed item(s) for retry!`,
        })
      } else {
        setFeedback({
          type: "error",
          message: res.error,
        })
      }
    })
  }

  if (failedItems.length === 0) {
    return (
      <Card className="border shadow-sm bg-muted/10">
        <CardContent className="p-6 text-center space-y-2">
          <CheckCircle2 className="h-6 w-6 text-green-500 mx-auto" />
          <p className="text-sm font-semibold text-foreground">
            {isVi ? "Không có mục crawl nào bị lỗi" : "No failed work items"}
          </p>
          <p className="text-xs text-muted-foreground">
            {isVi
              ? "Tất cả công việc đã xử lý thành công hoặc chưa phát sinh lỗi."
              : "All items were processed successfully without errors."}
          </p>
        </CardContent>
      </Card>
    )
  }

  return (
    <Card className="border-destructive/30 shadow-sm border">
      <CardHeader className="pb-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b bg-destructive/5">
        <div className="space-y-1">
          <CardTitle className="text-sm font-semibold text-destructive flex items-center gap-2">
            <AlertCircle className="h-4 w-4" />
            {isVi
              ? `Các mục crawl gặp lỗi (${failedItems.length})`
              : `Failed Work Items (${failedItems.length})`}
          </CardTitle>
          <p className="text-xs text-muted-foreground">
            {isVi
              ? "Chi tiết các mục xử lý thất bại và cơ chế phục hồi retry có chọn lọc"
              : "Item-level failure reasons and selective retry controls"}
          </p>
        </div>

        {isAdmin && (
          <Button
            size="sm"
            variant="outline"
            className="border-destructive/30 text-destructive hover:bg-destructive hover:text-destructive-foreground text-xs h-8 shrink-0"
            disabled={isPending}
            onClick={handleRetryAll}
          >
            {isPending && !retryingItemId ? (
              <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />
            ) : (
              <RotateCcw className="h-3.5 w-3.5 mr-1.5" />
            )}
            {isVi ? "Thử lại tất cả lỗi" : "Retry All Failed"}
          </Button>
        )}
      </CardHeader>

      <CardContent className="p-0">
        {feedback && (
          <div
            className={cn(
              "p-3 text-xs border-b flex items-center gap-2",
              feedback.type === "success"
                ? "bg-green-500/10 text-green-800 dark:text-green-200"
                : "bg-destructive/10 text-destructive"
            )}
          >
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{feedback.message}</span>
          </div>
        )}

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b bg-muted/30 font-semibold text-muted-foreground">
                <th className="p-3">{isVi ? "Khóa mục / URL" : "Item Key / URL"}</th>
                <th className="p-3">{isVi ? "Nguồn" : "Source"}</th>
                <th className="p-3">{isVi ? "Thao tác" : "Operation"}</th>
                <th className="p-3">{isVi ? "Lần thử" : "Attempts"}</th>
                <th className="p-3">{isVi ? "Lý do lỗi" : "Error Reason"}</th>
                <th className="p-3 text-right">{isVi ? "Thao tác" : "Action"}</th>
              </tr>
            </thead>
            <tbody className="divide-y text-muted-foreground">
              {failedItems.map((item) => (
                <tr key={item.id} className="hover:bg-muted/20 transition-colors">
                  {/* Key & URL */}
                  <td className="p-3 max-w-xs">
                    <span className="font-mono text-foreground font-medium truncate block">
                      {item.itemKey}
                    </span>
                    {item.targetUrl && (
                      <a
                        href={item.targetUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="text-[11px] text-primary hover:underline truncate inline-flex items-center gap-0.5 mt-0.5"
                      >
                        {item.targetUrl}
                        <ExternalLink className="h-2.5 w-2.5" />
                      </a>
                    )}
                  </td>

                  {/* Source */}
                  <td className="p-3">
                    <SourceBadge source={item.sourceKey} className="text-[10px]" />
                  </td>

                  {/* Operation */}
                  <td className="p-3">
                    <code className="text-[11px] bg-secondary px-1.5 py-0.5 rounded text-secondary-foreground">
                      {item.operation}
                    </code>
                  </td>

                  {/* Attempts */}
                  <td className="p-3 text-foreground font-mono">
                    {item.attempt}/{item.maxAttempts}
                  </td>

                  {/* Error Reason */}
                  <td className="p-3 max-w-sm">
                    {item.errorCode && (
                      <span className="inline-block text-[10px] font-semibold text-destructive uppercase tracking-wider bg-destructive/10 px-1.5 py-0.5 rounded mr-1">
                        {item.errorCode}
                      </span>
                    )}
                    <span className="text-destructive text-[11px] font-medium break-words">
                      {item.errorMessage || (isVi ? "Lỗi không xác định" : "Unknown error")}
                    </span>
                  </td>

                  {/* Action Button */}
                  <td className="p-3 text-right whitespace-nowrap">
                    {isAdmin && (
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-7 px-2 text-xs"
                        disabled={isPending}
                        onClick={() => handleRetryItem(item)}
                      >
                        {retryingItemId === item.id ? (
                          <Loader2 className="h-3 w-3 animate-spin mr-1" />
                        ) : (
                          <RefreshCw className="h-3 w-3 mr-1 text-primary" />
                        )}
                        {isVi ? "Thử lại mục này" : "Retry this"}
                      </Button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </CardContent>
    </Card>
  )
}
