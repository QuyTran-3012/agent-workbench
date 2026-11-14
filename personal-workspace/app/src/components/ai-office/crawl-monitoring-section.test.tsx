import React from "react"
import { renderToString } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"

import type { CrawlBatchSummaryItem } from "@/modules/prompts/jobs/queries"
import { loadAiOfficeCrawlMonitoring } from "./crawl-monitoring-loader"
import { CrawlMonitoringSection } from "./crawl-monitoring-section"

const mockBatchItem: CrawlBatchSummaryItem = {
  id: "batch-clx-1234567890",
  mode: "incremental_sync",
  triggerType: "manual",
  status: "succeeded",
  idempotencyKey: null,
  scheduledSlot: null,
  cancelRequestedAt: null,
  cancelRequestedById: null,
  discoveredCount: 50,
  processedCount: 45,
  createdCount: 30,
  updatedCount: 15,
  unchangedCount: 0,
  needsReviewCount: 0,
  mediaReadyCount: 10,
  mediaPendingCount: 0,
  mediaMissingCount: 0,
  mediaFailedCount: 0,
  errorCount: 2,
  restrictedCount: 0,
  startedAt: "2026-11-14T10:00:00.000Z",
  finishedAt: "2026-11-14T10:05:00.000Z",
  createdAt: "2026-11-14T09:59:00.000Z",
  updatedAt: "2026-11-14T10:05:00.000Z",
  triggeredBy: {
    id: "user-1",
    name: "Admin User",
    email: "admin@example.com",
  },
  sourceRuns: [
    {
      id: "run-1",
      sourceId: "src-meigen",
      sourceKey: "meigen",
      sourceDisplayName: "MeiGen",
      mode: "incremental_sync",
      status: "succeeded",
      phase: "discovery",
      scheduledSlot: null,
      discoveredCount: 50,
      processedCount: 45,
      createdCount: 30,
      updatedCount: 15,
      unchangedCount: 0,
      needsReviewCount: 0,
      mediaReadyCount: 10,
      mediaPendingCount: 0,
      mediaMissingCount: 0,
      mediaFailedCount: 0,
      errorCount: 2,
      restrictedCount: 0,
      errorCode: null,
      errorSummary: null,
      startedAt: "2026-11-14T10:00:00.000Z",
      finishedAt: "2026-11-14T10:05:00.000Z",
    },
  ],
}

describe("loadAiOfficeCrawlMonitoring server loader", () => {
  it("rejects unauthorized access without querying crawl data", async () => {
    const fetchBatchesMock = vi.fn()
    const checkAccessMock = vi.fn().mockReturnValue(false)

    const result = await loadAiOfficeCrawlMonitoring(
      { role: "user", banned: false, modules: [] },
      { checkAccess: checkAccessMock, fetchBatches: fetchBatchesMock }
    )

    expect(result).toEqual({ status: "forbidden" })
    expect(checkAccessMock).toHaveBeenCalled()
    expect(fetchBatchesMock).not.toHaveBeenCalled()
  })

  it("handles empty batch results gracefully", async () => {
    const fetchBatchesMock = vi.fn().mockResolvedValue({
      items: [],
      total: 0,
      page: 1,
      pageSize: 5,
      totalPages: 0,
    })
    const checkAccessMock = vi.fn().mockReturnValue(true)

    const result = await loadAiOfficeCrawlMonitoring(
      { role: "admin", banned: false, modules: ["resources"] },
      { checkAccess: checkAccessMock, fetchBatches: fetchBatchesMock }
    )

    expect(result).toEqual({
      status: "ready",
      batches: [],
      total: 0,
    })
    expect(fetchBatchesMock).toHaveBeenCalledTimes(1)
  })

  it("handles error during query without leaking sensitive database internals", async () => {
    const sensitiveError = new Error(
      "FATAL: password authentication failed for user 'postgres_superuser' at 10.0.0.5:5432"
    )
    const fetchBatchesMock = vi.fn().mockRejectedValue(sensitiveError)
    const checkAccessMock = vi.fn().mockReturnValue(true)

    const result = await loadAiOfficeCrawlMonitoring(
      { role: "admin", banned: false, modules: ["resources"] },
      { checkAccess: checkAccessMock, fetchBatches: fetchBatchesMock }
    )

    expect(result).toEqual({
      status: "error",
    })

    const serialized = JSON.stringify(result)
    expect(serialized).not.toContain("password")
    expect(serialized).not.toContain("postgres_superuser")
    expect(serialized).not.toContain("10.0.0.5")
    expect(serialized).not.toContain("FATAL")
    expect("error" in result).toBe(false)
  })

  it("maps crawl batches when authorized", async () => {
    const fetchBatchesMock = vi.fn().mockResolvedValue({
      items: [mockBatchItem],
      total: 1,
      page: 1,
      pageSize: 5,
      totalPages: 1,
    })
    const checkAccessMock = vi.fn().mockReturnValue(true)

    const result = await loadAiOfficeCrawlMonitoring(
      { role: "admin", banned: false, modules: ["resources"] },
      { checkAccess: checkAccessMock, fetchBatches: fetchBatchesMock }
    )

    expect(result).toEqual({
      status: "ready",
      batches: [mockBatchItem],
      total: 1,
    })
  })
})

describe("CrawlMonitoringSection UI component", () => {
  it("renders forbidden / unavailable state in Vietnamese", () => {
    const html = renderToString(
      <CrawlMonitoringSection monitoring={{ status: "forbidden" }} vi={true} />
    )

    expect(html).toContain("Theo dõi crawl không khả dụng")
    expect(html).toContain("cần quyền truy cập module Tài nguyên")
    expect(html).not.toContain("<table")
  })

  it("renders forbidden / unavailable state in English", () => {
    const html = renderToString(
      <CrawlMonitoringSection monitoring={{ status: "forbidden" }} vi={false} />
    )

    expect(html).toContain("Crawl monitoring unavailable")
    expect(html).toContain("Resources module required")
    expect(html).not.toContain("<table")
  })

  it("renders error state when query failed without leaking sensitive internals", () => {
    const html = renderToString(
      <CrawlMonitoringSection
        monitoring={{ status: "error" }}
        vi={true}
      />
    )

    expect(html).toContain("Không thể tải danh sách batch crawl")
    expect(html).toContain("Đã xảy ra lỗi khi truy vấn dữ liệu đợt crawl")
    expect(html).not.toContain("FATAL")
    expect(html).not.toContain("password")
    expect(html).not.toContain("<table")
  })

  it("renders empty state when there are 0 crawl batches", () => {
    const html = renderToString(
      <CrawlMonitoringSection
        monitoring={{ status: "ready", batches: [], total: 0 }}
        vi={true}
      />
    )

    expect(html).toContain("Chưa có đợt crawl nào")
    expect(html).toContain("/resources/crawling-data/jobs")
    expect(html).not.toContain("<table")
  })

  it("renders read-only crawl batch list with status, progress and detail links", () => {
    const html = renderToString(
      <CrawlMonitoringSection
        monitoring={{
          status: "ready",
          batches: [
            mockBatchItem,
            {
              ...mockBatchItem,
              id: "batch-running-999",
              status: "running",
              discoveredCount: 100,
              processedCount: 50,
              createdCount: 20,
              errorCount: 0,
            },
            {
              ...mockBatchItem,
              id: "batch-waiting-888",
              status: "waiting_for_user",
              discoveredCount: 20,
              processedCount: 5,
              createdCount: 5,
              errorCount: 1,
            },
          ],
          total: 3,
        }}
        vi={true}
      />
    )

    // Table elements
    expect(html).toContain("<table")
    expect(html).toContain("batch-clx-123…")
    expect(html).toContain("batch-running")
    expect(html).toContain("batch-waiting")

    // Link to detail page
    expect(html).toContain('href="/resources/crawling-data/jobs/batch-clx-1234567890"')
    expect(html).toContain('href="/resources/crawling-data/jobs/batch-running-999"')
    expect(html).toContain('href="/resources/crawling-data/jobs/batch-waiting-888"')

    // Status badges
    expect(html).toContain("Thành công")
    expect(html).toContain("Đang chạy")
    expect(html).toContain("Chờ duyệt")
    expect(html).toContain("Xử lý thử thách")

    // Progress and counters
    expect(html).toContain("45 / 50")
    expect(html).toContain("50 / 100")
    expect(html).toContain("+30 mới")
    expect(html).toContain("2 lỗi")

    // Sources and mode
    expect(html).toContain("MeiGen")
    expect(html).toContain("Đồng bộ tăng dần")

    // Read-only verification: NO cancel or retry buttons
    expect(html).not.toContain("Hủy")
    expect(html).not.toContain("Cancel")
    expect(html).not.toContain("Thử lại")
    expect(html).not.toContain("Retry")
    expect(html).not.toContain("<button")

    // Honest snapshot footnotes and labels (no false live/monitor claims)
    expect(html).toContain("Snapshot khi tải trang · Chỉ đọc")
    expect(html).toContain("Dữ liệu đợt crawl tại thời điểm tải trang")
    expect(html).toContain("trang chi tiết để theo dõi tiến độ qua SSE")
    expect(html).toContain("Lưu ý: Bảng trên là snapshot dữ liệu tại thời điểm tải trang")
    expect(html).not.toContain("Live data")
    expect(html).not.toContain("monitor live execution")
  })

  it("renders in English properly with honest snapshot labels", () => {
    const html = renderToString(
      <CrawlMonitoringSection
        monitoring={{
          status: "ready",
          batches: [
            mockBatchItem,
            {
              ...mockBatchItem,
              id: "batch-waiting-777",
              status: "waiting_for_user",
            },
          ],
          total: 2,
        }}
        vi={false}
      />
    )

    expect(html).toContain("Crawl batch monitoring (Recent batches)")
    expect(html).toContain("Page load snapshot · Read-only")
    expect(html).toContain("Crawl batch snapshot captured at page load")
    expect(html).toContain("monitor live progress via SSE")
    expect(html).toContain("Succeeded")
    expect(html).toContain("Incremental")
    expect(html).toContain("+30 new")
    expect(html).toContain("2 err")
    expect(html).toContain("Awaiting action")
    expect(html).toContain("Handle challenge")
    expect(html).toContain("Details")
  })
})
