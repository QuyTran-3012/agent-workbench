import React from "react"
import { renderToString } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: vi.fn(),
    refresh: vi.fn(),
  }),
  usePathname: () => "/resources/crawling-data/jobs",
  useSearchParams: () => new URLSearchParams(),
}))

vi.mock("./crawl-actions", () => ({
  triggerCrawlAction: vi.fn(),
  cancelCrawlBatchAction: vi.fn(),
  retryFailedWorkItemsAction: vi.fn(),
  retryAllBatchErrorsAction: vi.fn(),
  togglePromptSourceAction: vi.fn(),
  updatePromptSourceScheduleAction: vi.fn(),
  runLegacyImportDryRunAction: vi.fn(),
  executeLegacyImportAction: vi.fn(),
  confirmLegacyImportAction: vi.fn(),
  launchSourceLoginAction: vi.fn(),
  checkSourceUrlAction: vi.fn(),
}))

import { WorkerStatusCard } from "./worker-status-card"
import { SourceOverviewCards } from "./source-overview-cards"
import { JobsTable } from "./jobs-table"
import { JobDetailHeader } from "./job-detail-header"
import { JobSourceRunsTable } from "./job-source-runs-table"
import { JobFailedItemsTable } from "./job-failed-items-table"
import { JobEventsLog } from "./job-events-log"
import { SourcesTable } from "./sources-table"
import {
  LegacyImportClient,
  buildConfirmLegacyImportInput,
  submitLegacyImportPreviewConfirmation,
} from "./legacy-import-client"
import { executeLegacyImportAction } from "./crawl-actions"
import type { PromptSourceDTO } from "@/modules/prompts/data/sources"
import type { LegacyImportPreviewDTO } from "@/modules/prompts/import/types"
import type { CrawlBatchDetailResult, CrawlBatchSummaryItem } from "@/modules/prompts/jobs/queries"

const mockSources: PromptSourceDTO[] = [
  {
    id: "src-1",
    key: "meigen",
    name: "MeiGen",
    baseUrl: "https://meigen.ai",
    enabled: true,
    scheduleEnabled: true,
    scheduleCron: null,
    scheduleHour: 2,
    scheduleMinute: 0,
    scheduleTimezone: "Asia/Ho_Chi_Minh",
    downloadImagesOnSync: false,
    cursorUpdatedAt: "2026-11-10T02:00:00.000Z",
    lastCheckedAt: "2026-11-10T02:00:00.000Z",
    lastSuccessfulSyncAt: "2026-11-10T02:00:00.000Z",
    lastNewFoundAt: "2026-11-10T02:00:00.000Z",
    nextRunAt: "2026-11-11T02:00:00.000Z",
    lastErrorSummary: null,
    updatedAt: "2026-11-10T02:00:00.000Z",
  },
  {
    id: "src-2",
    key: "prompthero",
    name: "PromptHero",
    baseUrl: "https://prompthero.com",
    enabled: false,
    scheduleEnabled: false,
    scheduleCron: null,
    scheduleHour: null,
    scheduleMinute: null,
    scheduleTimezone: "Asia/Ho_Chi_Minh",
    downloadImagesOnSync: false,
    cursorUpdatedAt: null,
    lastCheckedAt: null,
    lastSuccessfulSyncAt: null,
    lastNewFoundAt: null,
    nextRunAt: null,
    lastErrorSummary: "Connection timed out",
    updatedAt: "2026-11-10T02:00:00.000Z",
  },
]

describe("Crawl Components Test Suite", () => {
  it("WorkerStatusCard renders running, idle, and offline states", () => {
    // 1. Running state
    const runningHtml = renderToString(
      <WorkerStatusCard
        status="running"
        activeRunsCount={3}
        heartbeatAt="2026-11-11T08:00:00.000Z"
        workerId="worker-alpha"
        isVi={true}
      />
    )
    expect(runningHtml).toContain("Đang xử lý")
    expect(runningHtml).toContain("3")
    expect(runningHtml).toContain("worker-alpha")

    // 2. Idle state in English
    const idleHtml = renderToString(
      <WorkerStatusCard
        status="idle"
        activeRunsCount={0}
        heartbeatAt="2026-11-11T08:00:00.000Z"
        workerId="worker-beta"
        isVi={false}
      />
    )
    expect(idleHtml).toContain("Idle / Ready")
    expect(idleHtml).toContain("standby")

    // 3. Offline state
    const offlineHtml = renderToString(
      <WorkerStatusCard
        status="offline"
        activeRunsCount={0}
        heartbeatAt={null}
        workerId={null}
        isVi={true}
      />
    )
    expect(offlineHtml).toContain("Ngoại tuyến")
  })

  it("SourceOverviewCards displays source information, status, and schedules", () => {
    const html = renderToString(
      <SourceOverviewCards
        sources={mockSources}
        isVi={true}
        sourceRunStats={{
          meigen: { lastDurationMs: 4200, recentDiscovered: 15 },
        }}
      />
    )

    expect(html).toContain("MeiGen")
    expect(html).toContain("PromptHero")
    expect(html).toContain("Đang bật")
    expect(html).toContain("Đã tắt")
    expect(html).toContain("02:00")
    expect(html).toContain("15")
    expect(html).toContain("4.2")
    expect(html).toContain("Connection timed out")
  })

  it("JobsTable renders batch items and cancel actions for admins", () => {
    const mockBatches: CrawlBatchSummaryItem[] = [
      {
        id: "batch-1001",
        mode: "incremental_sync",
        triggerType: "manual",
        status: "running",
        idempotencyKey: null,
        scheduledSlot: null,
        cancelRequestedAt: null,
        cancelRequestedById: null,
        discoveredCount: 50,
        processedCount: 25,
        createdCount: 10,
        updatedCount: 5,
        unchangedCount: 10,
        needsReviewCount: 0,
        mediaReadyCount: 8,
        mediaPendingCount: 2,
        mediaMissingCount: 0,
        mediaFailedCount: 0,
        errorCount: 1,
        restrictedCount: 0,
        startedAt: "2026-11-11T07:00:00.000Z",
        finishedAt: null,
        createdAt: "2026-11-11T07:00:00.000Z",
        updatedAt: "2026-11-11T07:05:00.000Z",
        triggeredBy: { id: "user-1", name: "Admin", email: "admin@example.com" },
        sourceRuns: [
          {
            id: "run-1",
            sourceId: "src-1",
            sourceKey: "meigen",
            sourceDisplayName: "MeiGen",
            mode: "incremental_sync",
            status: "running",
            phase: "extraction",
            scheduledSlot: null,
            discoveredCount: 50,
            processedCount: 25,
            createdCount: 10,
            updatedCount: 5,
            unchangedCount: 10,
            needsReviewCount: 0,
            mediaReadyCount: 8,
            mediaPendingCount: 2,
            mediaMissingCount: 0,
            mediaFailedCount: 0,
            errorCount: 1,
            restrictedCount: 0,
            errorCode: null,
            errorSummary: null,
            startedAt: "2026-11-11T07:00:00.000Z",
            finishedAt: null,
          },
        ],
      },
    ]

    const html = renderToString(
      <JobsTable batches={mockBatches} isAdmin={true} isVi={true} />
    )

    expect(html).toContain("batch-1001")
    expect(html).toContain("incremental sync")
    expect(html).toContain("MeiGen")
    expect(html).toContain("Hủy")
    expect(html).toContain("25")
    expect(html).toContain("50")
  })

  it("JobDetailHeader and JobSourceRunsTable render progress and phase badges", () => {
    const mockDetail: CrawlBatchDetailResult = {
      id: "batch-2002",
      mode: "check_new",
      triggerType: "scheduler",
      status: "partial",
      idempotencyKey: null,
      scheduledSlot: null,
      cancelRequestedAt: null,
      cancelRequestedById: null,
      errorSummary: "Rate limit encountered on detail fetch",
      requestJson: null,
      startedAt: "2026-11-11T08:00:00.000Z",
      finishedAt: "2026-11-11T08:05:00.000Z",
      createdAt: "2026-11-11T08:00:00.000Z",
      updatedAt: "2026-11-11T08:05:00.000Z",
      triggeredBy: null,
      cancelRequestedBy: null,
      sourceRuns: [
        {
          id: "run-201",
          sourceId: "src-1",
          sourceKey: "meigen",
          sourceDisplayName: "MeiGen",
          mode: "check_new",
          status: "succeeded",
          phase: "reconciliation",
          scheduledSlot: null,
          discoveredCount: 20,
          processedCount: 20,
          createdCount: 5,
          updatedCount: 0,
          unchangedCount: 15,
          needsReviewCount: 0,
          mediaReadyCount: 5,
          mediaPendingCount: 0,
          mediaMissingCount: 0,
          mediaFailedCount: 0,
          errorCount: 0,
          restrictedCount: 0,
          errorCode: null,
          errorSummary: null,
          startedAt: "2026-11-11T08:00:00.000Z",
          finishedAt: "2026-11-11T08:03:00.000Z",
          heartbeatAt: "2026-11-11T08:03:00.000Z",
          createdAt: "2026-11-11T08:00:00.000Z",
          updatedAt: "2026-11-11T08:03:00.000Z",
        },
        {
          id: "run-202",
          sourceId: "src-2",
          sourceKey: "prompthero",
          sourceDisplayName: "PromptHero",
          mode: "check_new",
          status: "failed",
          phase: "extraction",
          scheduledSlot: null,
          discoveredCount: 10,
          processedCount: 3,
          createdCount: 1,
          updatedCount: 0,
          unchangedCount: 2,
          needsReviewCount: 0,
          mediaReadyCount: 0,
          mediaPendingCount: 0,
          mediaMissingCount: 0,
          mediaFailedCount: 0,
          errorCount: 1,
          restrictedCount: 0,
          errorCode: "HTTP_429",
          errorSummary: "Too Many Requests",
          startedAt: "2026-11-11T08:00:00.000Z",
          finishedAt: "2026-11-11T08:05:00.000Z",
          heartbeatAt: "2026-11-11T08:05:00.000Z",
          createdAt: "2026-11-11T08:00:00.000Z",
          updatedAt: "2026-11-11T08:05:00.000Z",
        },
      ],
      progress: {
        totalRuns: 2,
        completedRuns: 2,
        activeRuns: 0,
        percent: 100,
        isTerminal: true,
      },
      aggregatedCounters: {
        discoveredCount: 30,
        processedCount: 23,
        createdCount: 6,
        updatedCount: 0,
        unchangedCount: 17,
        needsReviewCount: 0,
        mediaReadyCount: 5,
        mediaPendingCount: 0,
        mediaMissingCount: 0,
        mediaFailedCount: 0,
        errorCount: 1,
        restrictedCount: 0,
      },
    }

    const headerHtml = renderToString(
      <JobDetailHeader batch={mockDetail} isAdmin={true} isVi={true} />
    )
    expect(headerHtml).toContain("batch-2002")
    expect(headerHtml).toContain("Rate limit encountered")
    expect(headerHtml).toContain("30") // Discovered
    expect(headerHtml).toContain("6") // Created
    expect(headerHtml).toContain("5") // Media Ready

    const runsHtml = renderToString(
      <JobSourceRunsTable runs={mockDetail.sourceRuns} isVi={true} />
    )
    expect(runsHtml).toContain("MeiGen")
    expect(runsHtml).toContain("PromptHero")
    expect(runsHtml).toContain("Đối soát") // reconciliation phase
    expect(runsHtml).toContain("Trích xuất") // extraction phase
  })

  it("JobSourceRunsTable renders interactive actions for waiting_for_user only for supported sources", () => {
    const waitingRuns: CrawlBatchDetailResult["sourceRuns"] = [
      {
        id: "run-ph-waiting",
        sourceId: "src-ph",
        sourceKey: "prompthero",
        sourceDisplayName: "PromptHero",
        mode: "incremental_sync",
        status: "waiting_for_user",
        phase: "discovery",
        scheduledSlot: null,
        discoveredCount: 10,
        processedCount: 0,
        createdCount: 0,
        updatedCount: 0,
        unchangedCount: 0,
        needsReviewCount: 0,
        mediaReadyCount: 0,
        mediaPendingCount: 0,
        mediaMissingCount: 0,
        mediaFailedCount: 0,
        errorCount: 1,
        restrictedCount: 0,
        errorCode: "WAITING_FOR_USER",
        errorSummary: "Cloudflare Turnstile challenge detected",
        startedAt: "2026-11-14T10:00:00.000Z",
        finishedAt: null,
        heartbeatAt: "2026-11-14T10:02:00.000Z",
        createdAt: "2026-11-14T10:00:00.000Z",
        updatedAt: "2026-11-14T10:02:00.000Z",
      },
      {
        id: "run-mg-waiting",
        sourceId: "src-mg",
        sourceKey: "meigen",
        sourceDisplayName: "MeiGen",
        mode: "incremental_sync",
        status: "waiting_for_user",
        phase: "discovery",
        scheduledSlot: null,
        discoveredCount: 0,
        processedCount: 0,
        createdCount: 0,
        updatedCount: 0,
        unchangedCount: 0,
        needsReviewCount: 0,
        mediaReadyCount: 0,
        mediaPendingCount: 0,
        mediaMissingCount: 0,
        mediaFailedCount: 0,
        errorCount: 1,
        restrictedCount: 0,
        errorCode: "WAITING_FOR_USER",
        errorSummary: "HTTP 403 challenge",
        startedAt: "2026-11-14T10:00:00.000Z",
        finishedAt: null,
        heartbeatAt: "2026-11-14T10:02:00.000Z",
        createdAt: "2026-11-14T10:00:00.000Z",
        updatedAt: "2026-11-14T10:02:00.000Z",
      },
    ]

    const html = renderToString(
      <JobSourceRunsTable runs={waitingRuns} isVi={true} isAdmin={true} />
    )

    // PromptHero has browser buttons
    expect(html).toContain("Nguồn PromptHero: Đang chờ xử lý thử thách Cloudflare Turnstile / CAPTCHA")
    expect(html).toContain("Mở trình duyệt")
    expect(html).toContain("Tiếp tục chạy")

    // MeiGen shows HTTP client limitation and NO open browser button for it
    expect(html).toContain("Nguồn MeiGen: Đang chờ xử lý thử thách Cloudflare Turnstile / CAPTCHA")
    expect(html).toContain("HTTP client độc lập")
    expect(html).toContain("Không hỗ trợ mở profile tương tác")
  })

  it("JobDetailHeader renders waiting_for_user banner with batch resolution controls", () => {
    const waitingBatch: CrawlBatchDetailResult = {
      id: "batch-wait-101",
      mode: "incremental_sync",
      triggerType: "manual",
      status: "waiting_for_user",
      idempotencyKey: null,
      scheduledSlot: null,
      cancelRequestedAt: null,
      cancelRequestedById: null,
      cancelRequestedBy: null,
      requestJson: null,
      startedAt: "2026-11-14T10:00:00.000Z",
      finishedAt: null,
      createdAt: "2026-11-14T10:00:00.000Z",
      updatedAt: "2026-11-14T10:05:00.000Z",
      errorSummary: "Cloudflare challenge detected",
      triggeredBy: { id: "user-1", email: "admin@example.com", name: "Admin" },
      sourceRuns: [
        {
          id: "run-ph-1",
          sourceId: "src-ph",
          sourceKey: "prompthero",
          sourceDisplayName: "PromptHero",
          mode: "incremental_sync",
          status: "waiting_for_user",
          phase: "discovery",
          scheduledSlot: null,
          discoveredCount: 10,
          processedCount: 0,
          createdCount: 0,
          updatedCount: 0,
          unchangedCount: 0,
          needsReviewCount: 0,
          mediaReadyCount: 0,
          mediaPendingCount: 0,
          mediaMissingCount: 0,
          mediaFailedCount: 0,
          errorCount: 1,
          restrictedCount: 0,
          errorCode: "WAITING_FOR_USER",
          errorSummary: "Turnstile challenge",
          startedAt: "2026-11-14T10:00:00.000Z",
          finishedAt: null,
          heartbeatAt: "2026-11-14T10:05:00.000Z",
          createdAt: "2026-11-14T10:00:00.000Z",
          updatedAt: "2026-11-14T10:05:00.000Z",
        },
      ],
      progress: {
        totalRuns: 1,
        completedRuns: 0,
        activeRuns: 1,
        percent: 0,
        isTerminal: false,
      },
      aggregatedCounters: {
        discoveredCount: 10,
        processedCount: 0,
        createdCount: 0,
        updatedCount: 0,
        unchangedCount: 0,
        needsReviewCount: 0,
        mediaReadyCount: 0,
        mediaPendingCount: 0,
        mediaMissingCount: 0,
        mediaFailedCount: 0,
        errorCount: 1,
        restrictedCount: 0,
      },
    }

    const html = renderToString(
      <JobDetailHeader batch={waitingBatch} isAdmin={true} isVi={true} />
    )

    expect(html).toContain("Đợt crawl đang tạm dừng: Chờ xử lý thử thách Cloudflare Turnstile / CAPTCHA")
    expect(html).toContain("Mở trình duyệt xử lý")
    expect(html).toContain("Tiếp tục chạy đợt crawl")
  })

  it("JobFailedItemsTable renders failed work items and retry button", () => {
    // 1. With failed items
    const failedHtml = renderToString(
      <JobFailedItemsTable
        batchId="batch-3003"
        failedItems={[
          {
            id: "wi-1",
            sourceRunId: "run-101",
            sourceName: "MeiGen",
            sourceKey: "meigen",
            itemKey: "item-cyber-cat",
            sourceIdentity: "meigen:101",
            targetUrl: "https://meigen.ai/p/101",
            operation: "fetch_detail",
            status: "failed",
            attempt: 3,
            maxAttempts: 3,
            errorCode: "SELECTOR_NOT_FOUND",
            errorMessage: "Could not locate title element",
            updatedAt: "2026-11-11T08:10:00.000Z",
          },
        ]}
        isAdmin={true}
        isVi={true}
      />
    )
    expect(failedHtml).toContain("item-cyber-cat")
    expect(failedHtml).toContain("SELECTOR_NOT_FOUND")
    expect(failedHtml).toContain("Could not locate title element")
    expect(failedHtml).toContain("Thử lại mục này")
    expect(failedHtml).toContain("Thử lại tất cả lỗi")

    // 2. Empty state
    const emptyHtml = renderToString(
      <JobFailedItemsTable
        batchId="batch-3003"
        failedItems={[]}
        isAdmin={true}
        isVi={true}
      />
    )
    expect(emptyHtml).toContain("Không có mục crawl nào bị lỗi")
  })

  it("JobEventsLog renders sanitized log events with level badges", () => {
    const html = renderToString(
      <JobEventsLog
        events={[
          {
            id: "evt-1",
            batchId: "batch-1",
            sourceRunId: null,
            sourceId: null,
            workItemId: null,
            level: "info",
            eventCode: "BATCH_CREATED",
            message: "Batch batch-1 created with mode check_new",
            detailsJson: { mode: "check_new" },
            createdAt: "2026-11-11T08:00:00.000Z",
          },
          {
            id: "evt-2",
            batchId: "batch-1",
            sourceRunId: null,
            sourceId: null,
            workItemId: null,
            level: "error",
            eventCode: "ITEM_FAILED",
            message: "Item fetch failed for target [REDACTED]",
            detailsJson: null,
            createdAt: "2026-11-11T08:01:00.000Z",
          },
        ]}
        totalEvents={2}
        currentPage={1}
        pageSize={25}
        isVi={true}
      />
    )

    expect(html).toContain("BATCH_CREATED")
    expect(html).toContain("ITEM_FAILED")
    expect(html).toContain("INFO")
    expect(html).toContain("ERROR")
    expect(html).toContain("tự động redact an toàn")
  })

  it("LegacyImportClient renders preview DTO metrics and sends compact confirmation payload", async () => {
    const previewDto: LegacyImportPreviewDTO = {
      manifestId: "man-1",
      sourceKey: "meigen",
      manifestSha256:
        "abc123def4567890abcdef1234567890abcdef1234567890abcdef1234567890",
      sourceSnapshotHash: "snap-999",
      generatedAt: "2026-11-11T08:00:00.000Z",
      totalItems: 100,
      estimatedBytesToCopy: 15728640, // 15 MB
      mediaFoundCount: 80,
      mediaMissingCount: 5,
      unreferencedMediaCount: 3,
      summary: {
        totalPrompts: 100,
        estimatedBytes: 15728640,
        mediaGroups: {
          noMediaNeeded: 15,
          mediaMissing: 5,
          mediaFound: 80,
          orphanFiles: 3,
        },
        reviewBreakdown: {
          validItems: 90,
          needsReview: 2,
          ambiguousItems: 2,
          missingMediaItems: 5,
        },
      },
      sampleUnreferencedFiles: ["prompts/orphan1.jpg"],
    }

    const html = renderToString(
      <LegacyImportClient
        initialSourceKey="meigen"
        initialDryRun={previewDto}
        isVi={true}
      />
    )

    expect(html).toContain("MeiGen")
    expect(html).toContain("PromptHero")
    expect(html).toContain("prompts.chat")
    expect(html).toContain("YouMind")
    expect(html).toContain("Bản xem trước Dry-run")
    expect(html).toContain("90")
    expect(html).toContain("15.0 MB")
    expect(html).toContain("abc123def456")
    expect(html).toContain("man-1")
    expect(html).toContain("snap-999")
    expect(html).toContain("prompts/orphan1.jpg")
    expect(html).toContain("Xác nhận thực hiện nhập")

    const mockedAction = vi.mocked(executeLegacyImportAction)
    mockedAction.mockClear()
    mockedAction.mockResolvedValueOnce({
      ok: true,
      data: {
        batchId: "batch-queued-1",
        manifestId: "man-1",
        totalItems: 100,
        status: "created",
      },
    })

    const payload = buildConfirmLegacyImportInput(previewDto)
    expect(Object.keys(payload).sort()).toEqual([
      "manifestId",
      "manifestSha256",
      "sourceKey",
      "sourceSnapshotHash",
    ])
    expect(JSON.stringify(payload).length).toBeLessThan(1024)

    const confirmRes = await submitLegacyImportPreviewConfirmation(previewDto)
    expect(confirmRes).toEqual({
      ok: true,
      data: {
        batchId: "batch-queued-1",
        manifestId: "man-1",
        totalItems: 100,
        status: "created",
      },
    })
    expect(mockedAction).toHaveBeenCalledTimes(1)
    expect(mockedAction).toHaveBeenCalledWith({
      sourceKey: "meigen",
      manifestId: "man-1",
      manifestSha256: previewDto.manifestSha256,
      sourceSnapshotHash: "snap-999",
    })
  })

  it("SourcesTable renders Login & Check URL buttons for prompthero and limitation notice for HTTP client sources", () => {
    const html = renderToString(
      <SourcesTable sources={mockSources} isAdmin={true} isVi={true} />
    )

    // For prompthero:
    expect(html).toContain("Có Profile Chrome")
    expect(html).toContain("Đăng nhập")
    expect(html).toContain("Check URL")

    // For meigen (unsupported):
    expect(html).toContain("HTTP client độc lập")
    expect(html).toContain("Giới hạn phiên trình duyệt")
    expect(html).toContain("không chia sẻ phiên hay cookie với Google Chrome")
  })
})
