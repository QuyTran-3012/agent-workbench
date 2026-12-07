import { beforeEach, describe, expect, test, vi } from "vitest"
import { renderToString } from "react-dom/server"

const mocks = vi.hoisted(() => ({
  requirePromptsReaderPage: vi.fn(),
  getLocale: vi.fn(),
  loadAiOfficeCrawlMonitoring: vi.fn(),
}))

vi.mock("@/modules/prompts/access", () => ({
  requirePromptsReaderPage: mocks.requirePromptsReaderPage,
}))

vi.mock("@/lib/get-locale", () => ({
  getLocale: mocks.getLocale,
}))

vi.mock("@/components/ai-office/crawl-monitoring-loader", () => ({
  loadAiOfficeCrawlMonitoring: mocks.loadAiOfficeCrawlMonitoring,
}))

import CrawlingDataBatchesPage from "./page"

describe("CrawlingDataBatchesPage", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.getLocale.mockResolvedValue("vi")
  })

  test("rejects unauthorized users when requirePromptsReaderPage throws", async () => {
    mocks.requirePromptsReaderPage.mockRejectedValue(new Error("NEXT_NOT_FOUND"))

    await expect(CrawlingDataBatchesPage()).rejects.toThrow("NEXT_NOT_FOUND")
    expect(mocks.requirePromptsReaderPage).toHaveBeenCalledTimes(1)
  })

  test("renders forbidden notice when user lacks prompts catalog permission", async () => {
    mocks.requirePromptsReaderPage.mockResolvedValue({
      id: "u1",
      email: "user@example.com",
      role: "user",
      name: "Normal User",
      banned: false,
      modules: [],
      isAdmin: false,
    })

    mocks.loadAiOfficeCrawlMonitoring.mockResolvedValue({
      status: "forbidden",
    })

    const jsx = await CrawlingDataBatchesPage()
    const html = renderToString(jsx)

    expect(html).toContain("Đợt crawl")
    expect(html).toContain("Không có quyền truy cập dữ liệu crawl")
    expect(html).toContain("Theo dõi crawl không khả dụng")
  })

  test("renders summary metrics, batch flow, and batch list when ready", async () => {
    mocks.requirePromptsReaderPage.mockResolvedValue({
      id: "u1",
      email: "user@example.com",
      role: "user",
      name: "Normal User",
      banned: false,
      modules: ["resources"],
      isAdmin: false,
    })

    mocks.loadAiOfficeCrawlMonitoring.mockResolvedValue({
      status: "ready",
      total: 1,
      batches: [
        {
          id: "batch-1",
          mode: "incremental_sync",
          triggerType: "manual",
          status: "succeeded",
          idempotencyKey: null,
          scheduledSlot: null,
          cancelRequestedAt: null,
          cancelRequestedById: null,
          discoveredCount: 20,
          processedCount: 20,
          createdCount: 15,
          updatedCount: 5,
          unchangedCount: 0,
          needsReviewCount: 0,
          mediaReadyCount: 10,
          mediaPendingCount: 0,
          mediaMissingCount: 0,
          mediaFailedCount: 0,
          errorCount: 0,
          restrictedCount: 0,
          startedAt: "2026-11-14T00:00:00Z",
          finishedAt: "2026-11-14T00:05:00Z",
          createdAt: "2026-11-14T00:00:00Z",
          updatedAt: "2026-11-14T00:05:00Z",
          triggeredBy: null,
          sourceRuns: [],
        },
      ],
    })

    const jsx = await CrawlingDataBatchesPage()
    const html = renderToString(jsx)

    expect(html).toContain("Đợt crawl")
    expect(html).toContain("Tổng số đợt")
    expect(html).toContain("Sơ đồ luồng đợt crawl")
    expect(html).toContain("Theo dõi tiến độ crawl (Batch gần đây)")
  })

  test("renders empty state when no batches exist", async () => {
    mocks.requirePromptsReaderPage.mockResolvedValue({
      id: "u1",
      email: "user@example.com",
      role: "user",
      name: "Normal User",
      banned: false,
      modules: ["resources"],
      isAdmin: false,
    })

    mocks.loadAiOfficeCrawlMonitoring.mockResolvedValue({
      status: "ready",
      total: 0,
      batches: [],
    })

    const jsx = await CrawlingDataBatchesPage()
    const html = renderToString(jsx)

    expect(html).toContain("Đợt crawl")
    expect(html).toContain("Tổng số đợt")
    expect(html).not.toContain("Sơ đồ luồng đợt crawl")
  })
})
