import { beforeEach, describe, expect, test, vi } from "vitest"
import { renderToString } from "react-dom/server"

const mocks = vi.hoisted(() => ({
  requireUser: vi.fn(),
  getLocale: vi.fn(),
  getEnabledModules: vi.fn(),
  loadAiOfficeCrawlMonitoring: vi.fn(),
  notFound: vi.fn(() => {
    throw new Error("NEXT_NOT_FOUND")
  }),
}))

vi.mock("@/server/session", () => ({
  requireUser: mocks.requireUser,
}))

vi.mock("@/lib/get-locale", () => ({
  getLocale: mocks.getLocale,
}))

vi.mock("@/modules/access/user-modules", () => ({
  getEnabledModules: mocks.getEnabledModules,
}))

vi.mock("@/components/ai-office/crawl-monitoring-loader", () => ({
  loadAiOfficeCrawlMonitoring: mocks.loadAiOfficeCrawlMonitoring,
}))

vi.mock("next/navigation", () => ({
  notFound: mocks.notFound,
}))

import AiOfficeBatchesPage from "./page"

describe("AiOfficeBatchesPage", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.getLocale.mockResolvedValue("vi")
    mocks.getEnabledModules.mockResolvedValue(["resources"])
  })

  test("rejects non-admin users with notFound", async () => {
    mocks.requireUser.mockResolvedValue({
      id: "u1",
      email: "user@example.com",
      role: "user",
      name: "Normal User",
      banned: false,
    })

    await expect(AiOfficeBatchesPage()).rejects.toThrow("NEXT_NOT_FOUND")
    expect(mocks.notFound).toHaveBeenCalledTimes(1)
  })

  test("renders forbidden notice when admin lacks prompts catalog permission", async () => {
    mocks.requireUser.mockResolvedValue({
      id: "admin-1",
      email: "admin@example.com",
      role: "admin",
      name: "Admin User",
      banned: false,
      modules: [],
    })
    mocks.getEnabledModules.mockResolvedValue([])

    mocks.loadAiOfficeCrawlMonitoring.mockResolvedValue({
      status: "forbidden",
    })

    const jsx = await AiOfficeBatchesPage()
    const html = renderToString(jsx)

    expect(html).toContain("Đợt crawl")
    expect(html).toContain("Không có quyền truy cập dữ liệu crawl")
    expect(html).toContain("Theo dõi crawl không khả dụng")
  })

  test("renders summary metrics, batch flow, and batch list when ready", async () => {
    mocks.requireUser.mockResolvedValue({
      id: "admin-1",
      email: "admin@example.com",
      role: "admin",
      name: "Admin User",
      banned: false,
      modules: ["resources"],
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

    const jsx = await AiOfficeBatchesPage()
    const html = renderToString(jsx)

    expect(html).toContain("Đợt crawl")
    expect(html).toContain("Tổng số đợt")
    expect(html).toContain("Sơ đồ luồng đợt crawl")
    expect(html).toContain("Theo dõi tiến độ crawl (Batch gần đây)")
  })
})
