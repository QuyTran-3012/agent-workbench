import React from "react"
import { renderToString } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: vi.fn(),
    refresh: vi.fn(),
  }),
  usePathname: () => "/resources/crawling-data/jobs/batch-test",
  useSearchParams: () => new URLSearchParams({ eventPage: "2", eventLevel: "warn" }),
}))

vi.mock("./crawl-actions", () => ({
  cancelCrawlBatchAction: vi.fn(),
  retryFailedWorkItemsAction: vi.fn(),
  retryAllBatchErrorsAction: vi.fn(),
}))

import { JobDetailRealtimeView } from "./job-detail-realtime-view"
import type {
  CrawlBatchDetailResult,
  CrawlEventItem,
} from "@/modules/prompts/jobs/queries"
import type { CrawlMode } from "@/modules/prompts/data/types"

const baseBatch: CrawlBatchDetailResult = {
  id: "batch-test-12345678",
  mode: "discover_new" as unknown as CrawlMode,
  triggerType: "manual",
  status: "running",
  idempotencyKey: null,
  scheduledSlot: null,
  cancelRequestedAt: null,
  cancelRequestedById: null,
  errorSummary: null,
  requestJson: null,
  startedAt: "2026-11-13T10:00:00.000Z",
  finishedAt: null,
  createdAt: "2026-11-13T10:00:00.000Z",
  updatedAt: "2026-11-13T10:05:00.000Z",
  triggeredBy: {
    id: "admin-1",
    name: "Admin User",
    email: "admin@example.com",
  },
  cancelRequestedBy: null,
  sourceRuns: [
    {
      id: "run-1",
      sourceId: "src-1",
      sourceKey: "meigen",
      sourceDisplayName: "MeiGen",
      mode: "discover_new" as unknown as CrawlMode,
      status: "running",
      phase: "extraction",
      scheduledSlot: null,
      discoveredCount: 15,
      processedCount: 7,
      createdCount: 7,
      updatedCount: 0,
      unchangedCount: 0,
      needsReviewCount: 0,
      mediaReadyCount: 4,
      mediaPendingCount: 3,
      mediaMissingCount: 0,
      mediaFailedCount: 0,
      errorCount: 0,
      restrictedCount: 0,
      errorCode: null,
      errorSummary: null,
      startedAt: "2026-11-13T10:00:01.000Z",
      finishedAt: null,
      heartbeatAt: "2026-11-13T10:04:50.000Z",
      createdAt: "2026-11-13T10:00:00.000Z",
      updatedAt: "2026-11-13T10:04:50.000Z",
    },
  ],
  progress: {
    totalRuns: 1,
    completedRuns: 0,
    activeRuns: 1,
    percent: 50,
    isTerminal: false,
  },
  aggregatedCounters: {
    discoveredCount: 15,
    processedCount: 7,
    createdCount: 7,
    updatedCount: 0,
    unchangedCount: 0,
    needsReviewCount: 0,
    mediaReadyCount: 4,
    mediaPendingCount: 3,
    mediaMissingCount: 0,
    mediaFailedCount: 0,
    errorCount: 0,
    restrictedCount: 0,
  },
}

describe("JobDetailRealtimeView Component", () => {
  it("renders connecting indicator when batch is active during initial render", () => {
    const htmlVi = renderToString(
      <JobDetailRealtimeView
        initialBatch={baseBatch}
        initialFailedItems={[]}
        eventsResult={{
          items: [],
          total: 0,
          page: 1,
          pageSize: 25,
        }}
        isAdmin={true}
        isVi={true}
      />
    )

    expect(htmlVi).toContain("Đang đồng bộ kết nối realtime…")
    expect(htmlVi).toContain("discover new")
    expect(htmlVi).toContain("MeiGen")
    expect(htmlVi).toContain("Trích xuất")

    const htmlEn = renderToString(
      <JobDetailRealtimeView
        initialBatch={baseBatch}
        initialFailedItems={[]}
        eventsResult={{
          items: [],
          total: 0,
          page: 1,
          pageSize: 25,
        }}
        isAdmin={false}
        isVi={false}
      />
    )

    expect(htmlEn).toContain("Connecting realtime stream…")
  })

  it("renders completed banner when batch has already terminated", () => {
    const completedBatch: CrawlBatchDetailResult = {
      ...baseBatch,
      status: "succeeded",
      progress: {
        totalRuns: 1,
        completedRuns: 1,
        activeRuns: 0,
        percent: 100,
        isTerminal: true,
      },
    }

    const html = renderToString(
      <JobDetailRealtimeView
        initialBatch={completedBatch}
        initialFailedItems={[]}
        eventsResult={{
          items: [],
          total: 0,
          page: 1,
          pageSize: 25,
        }}
        isAdmin={true}
        isVi={true}
      />
    )

    expect(html).toContain("Đợt crawl đã kết thúc • Trạng thái hoàn tất")
    expect(html).toContain("Kết nối lại")
  })

  it("renders reconnect button in English when locale is en", () => {
    const completedBatch: CrawlBatchDetailResult = {
      ...baseBatch,
      status: "succeeded",
      progress: {
        totalRuns: 1,
        completedRuns: 1,
        activeRuns: 0,
        percent: 100,
        isTerminal: true,
      },
    }

    const html = renderToString(
      <JobDetailRealtimeView
        initialBatch={completedBatch}
        initialFailedItems={[]}
        eventsResult={{
          items: [],
          total: 0,
          page: 1,
          pageSize: 25,
        }}
        isAdmin={true}
        isVi={false}
      />
    )

    expect(html).toContain("Batch execution finished • State finalized")
    expect(html).toContain("Reconnect")
  })

  it("preserves URL query pagination and level filters on the events log", () => {
    const html = renderToString(
      <JobDetailRealtimeView
        initialBatch={baseBatch}
        initialFailedItems={[]}
        eventsResult={{
          items: [
            {
              id: "ev-1",
              batchId: baseBatch.id,
              sourceRunId: "run-1",
              sourceId: "src-1",
              sourceKey: "meigen",
              sourceDisplayName: "MeiGen",
              level: "warn",
              eventCode: "RATE_LIMITED",
              message: "Rate limit backed off",
              detailsJson: null,
              createdAt: "2026-11-13T10:02:00.000Z",
            } as unknown as CrawlEventItem,
          ],
          total: 30,
          page: 2,
          pageSize: 25,
        }}
        isAdmin={true}
        isVi={true}
      />
    )

    expect(html).toContain("RATE_LIMITED")
    expect(html).toContain("Rate limit backed off")
    expect(html).toContain("2 / 2")
  })
})
