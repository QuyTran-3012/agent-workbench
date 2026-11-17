"use client"

import React from "react"
import { useSearchParams } from "next/navigation"
import {
  CheckCircle2,
  RefreshCw,
  WifiOff,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { usePipelineRealtime } from "@/modules/realtime/use-pipeline-realtime"
import type {
  CrawlBatchDetailResult,
  CrawlEventItem,
} from "@/modules/prompts/jobs/queries"
import { JobDetailHeader } from "./job-detail-header"
import { JobSourceRunsTable } from "./job-source-runs-table"
import {
  JobFailedItemsTable,
  type FailedWorkItemDTO,
} from "./job-failed-items-table"
import { JobEventsLog } from "./job-events-log"

export type JobDetailRealtimePayload = {
  batch: CrawlBatchDetailResult
  failedItems: FailedWorkItemDTO[]
  eventsResult?: {
    items: CrawlEventItem[]
    total: number
    page: number
    pageSize: number
  }
  timestamp?: string
}

export function JobDetailRealtimeView({
  initialBatch,
  initialFailedItems,
  eventsResult,
  isAdmin,
  isVi,
}: {
  initialBatch: CrawlBatchDetailResult
  initialFailedItems: FailedWorkItemDTO[]
  eventsResult: {
    items: CrawlEventItem[]
    total: number
    page: number
    pageSize: number
  }
  isAdmin: boolean
  isVi: boolean
}) {
  const searchParams = useSearchParams()
  const eventPage = searchParams.get("eventPage") || "1"
  const eventLevel = searchParams.get("eventLevel") || ""

  const endpoint = React.useMemo(() => {
    const params = new URLSearchParams()
    if (eventPage && eventPage !== "1") {
      params.set("eventPage", eventPage)
    }
    if (eventLevel) {
      params.set("eventLevel", eventLevel)
    }
    const qs = params.toString()
    return `/api/resources/crawling-data/jobs/${initialBatch.id}/events${qs ? `?${qs}` : ""}`
  }, [initialBatch.id, eventPage, eventLevel])

  const isTerminal = React.useCallback(
    (payload: JobDetailRealtimePayload) => payload.batch.progress.isTerminal,
    []
  )

  const initialData = React.useMemo<JobDetailRealtimePayload>(
    () => ({
      batch: initialBatch,
      failedItems: initialFailedItems,
      eventsResult,
    }),
    [initialBatch, initialFailedItems, eventsResult]
  )

  const { data, status, reconnect } = usePipelineRealtime<JobDetailRealtimePayload>({
    endpoint,
    initialData,
    isTerminal,
    enabled: true,
  })

  const batch = data.batch
  const failedItems = data.failedItems
  const currentEvents = data.eventsResult ?? eventsResult

  return (
    <div className="space-y-8">
      {/* Real-time Connection Indicator Banner */}
      <div className="flex items-center justify-between px-3 py-1.5 rounded-lg border text-xs bg-muted/40 transition-colors">
        <div className="flex items-center gap-2">
          {status === "connected" && (
            <>
              <span className="relative flex h-2 w-2">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500" />
              </span>
              <span className="font-medium text-emerald-700 dark:text-emerald-400">
                {isVi ? "Cập nhật realtime đang hoạt động" : "Live realtime updates active"}
              </span>
            </>
          )}

          {status === "connecting" && (
            <>
              <RefreshCw className="h-3 w-3 animate-spin text-amber-500" />
              <span className="font-medium text-amber-700 dark:text-amber-400">
                {isVi ? "Đang đồng bộ kết nối realtime…" : "Connecting realtime stream…"}
              </span>
            </>
          )}

          {status === "completed" && (
            <>
              <CheckCircle2 className="h-3.5 w-3.5 text-muted-foreground" />
              <span className="text-muted-foreground">
                {isVi ? "Đợt crawl đã kết thúc • Trạng thái hoàn tất" : "Batch execution finished • State finalized"}
              </span>
            </>
          )}

          {(status === "disconnected" || status === "error") && (
            <>
              <WifiOff className="h-3.5 w-3.5 text-destructive" />
              <span className="text-destructive font-medium">
                {isVi
                  ? "Mất kết nối realtime — dữ liệu hiển thị có thể chưa mới nhất"
                  : "Realtime stream disconnected — data may be outdated"}
              </span>
            </>
          )}
        </div>

        <div className="flex items-center gap-2">
          {(status === "disconnected" || status === "error" || status === "completed") && (
            <Button
              variant="ghost"
              size="sm"
              onClick={reconnect}
              className="h-6 px-2 text-xs text-foreground hover:bg-muted"
            >
              <RefreshCw className="h-3 w-3 mr-1" />
              {isVi ? "Kết nối lại" : "Reconnect"}
            </Button>
          )}
        </div>
      </div>

      {/* Header & Aggregated Counters */}
      <JobDetailHeader
        batch={batch}
        isAdmin={isAdmin}
        isVi={isVi}
      />

      {/* Source Runs Breakdown Table */}
      <JobSourceRunsTable
        runs={batch.sourceRuns}
        isVi={isVi}
        isAdmin={isAdmin}
      />

      {/* Failed Work Items & Selective Retry */}
      <JobFailedItemsTable
        batchId={batch.id}
        failedItems={failedItems}
        isAdmin={isAdmin}
        isVi={isVi}
      />

      {/* Events Log with Redacted Secrets & JSON Viewer (maintains filter & page) */}
      <JobEventsLog
        events={currentEvents.items}
        totalEvents={currentEvents.total}
        currentPage={currentEvents.page}
        pageSize={currentEvents.pageSize}
        batchId={batch.id}
        isVi={isVi}
      />
    </div>
  )
}
