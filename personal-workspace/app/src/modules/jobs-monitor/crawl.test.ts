import { describe, expect, it, vi } from "vitest"
import { crawlAdapter, crawlStale } from "./crawl"
import type { JobsFilter } from "./types"
import { prisma } from "@/server/db"

vi.mock("@/server/db", () => ({
  prisma: {
    crawlBatch: {
      findMany: vi.fn(),
    },
  },
}))

describe("crawlAdapter", () => {
  const now = new Date("2026-11-22T12:00:00.000Z")

  it("exports crawlStale pure function conforming to stale rules", () => {
    // Non-running status is never stale
    expect(crawlStale("succeeded", null, null, now)).toBeNull()
    expect(crawlStale("partial", null, null, now)).toBeNull()
    expect(crawlStale("failed", null, null, now)).toBeNull()
    expect(crawlStale("queued", null, null, now)).toBeNull()

    // Running with recent heartbeat
    const recentHeartbeat = new Date(now.getTime() - 60_000)
    expect(crawlStale("running", recentHeartbeat, null, now)).toBeNull()

    // Running with old heartbeat > 180_000ms
    const oldHeartbeat = new Date(now.getTime() - 200_000)
    expect(crawlStale("running", oldHeartbeat, null, now)).toBe("heartbeat")

    // Running without heartbeat but old startedAt > 180_000ms
    const oldStartedAt = new Date(now.getTime() - 200_000)
    expect(crawlStale("running", null, oldStartedAt, now)).toBe("heartbeat")

    // Running without heartbeat and recent startedAt
    const recentStartedAt = new Date(now.getTime() - 60_000)
    expect(crawlStale("running", null, recentStartedAt, now)).toBeNull()
  })

  it("maps crawl_batches and crawl_source_runs correctly to JobRow", async () => {
    const createdAt = new Date("2026-11-22T11:00:00.000Z")
    const startedAt = new Date("2026-11-22T11:01:00.000Z")
    const finishedAt = new Date("2026-11-22T11:10:00.000Z")
    const heartbeat1 = new Date("2026-11-22T11:05:00.000Z")
    const heartbeat2 = new Date("2026-11-22T11:08:00.000Z")

    const mockBatch = {
      id: "batch-1",
      mode: "discover",
      status: "partial",
      discoveredCount: 100,
      processedCount: 90,
      errorCount: 10,
      errorSummary: "Bearer secret-token-xyz123\nSecond line should be excluded",
      startedAt,
      finishedAt,
      createdAt,
      sourceRuns: [
        {
          workerId: "worker-latest",
          heartbeatAt: heartbeat1,
          createdAt: new Date("2026-11-22T11:02:00.000Z"),
        },
        {
          workerId: "worker-old",
          heartbeatAt: heartbeat2,
          createdAt: new Date("2026-11-22T11:01:00.000Z"),
        },
      ],
    }

    vi.mocked(prisma.crawlBatch.findMany).mockResolvedValueOnce([mockBatch as unknown as Awaited<ReturnType<typeof prisma.crawlBatch.findMany>>[number]])

    const filter: JobsFilter = {
      view: "history",
      source: "crawl",
      type: null,
      status: null,
      from: null,
      to: null,
      limit: 10,
      after: null,
    }

    const rows = await crawlAdapter.list(filter, now)
    expect(rows).toHaveLength(1)

    const row = rows[0]!
    expect(row.key).toBe("crawl:batch-1")
    expect(row.id).toBe("batch-1")
    expect(row.source).toBe("crawl")
    expect(row.type).toBe("discover")
    expect(row.title).toBe("Crawl: discover")
    expect(row.status).toBe("partial")
    expect(row.rawStatus).toBe("partial")
    expect(row.queue).toBe("crawl")
    expect(row.worker).toBe("worker-latest")
    expect(row.progress).toEqual({ done: 90, total: 100, failed: 10 })
    expect(row.attempts).toBeNull()
    expect(row.target).toBeNull()
    expect(row.ai).toBeNull()
    expect(row.heartbeatAt).toBe(heartbeat2.toISOString()) // max heartbeat
    expect(row.startedAt).toBe(startedAt.toISOString())
    expect(row.finishedAt).toBe(finishedAt.toISOString())
    expect(row.createdAt).toBe(createdAt.toISOString())
    expect(row.waitMs).toBe(60_000) // 11:01 - 11:00
    expect(row.durationMs).toBe(540_000) // 11:10 - 11:01

    // Error: first line only, secrets redacted, at most 300 chars
    expect(row.error).toBe("Bearer ***REDACTED***")
    expect(row.error).not.toContain("Second line")
  })

  it("truncates error messages exceeding 300 characters", async () => {
    const longError = "Error: " + "a".repeat(400)
    const mockBatch = {
      id: "batch-long-error",
      mode: "crawl_all",
      status: "failed",
      discoveredCount: 0,
      processedCount: 0,
      errorCount: 1,
      errorSummary: longError,
      startedAt: new Date("2026-11-22T11:00:00.000Z"),
      finishedAt: new Date("2026-11-22T11:01:00.000Z"),
      createdAt: new Date("2026-11-22T10:59:00.000Z"),
      sourceRuns: [],
    }

    vi.mocked(prisma.crawlBatch.findMany).mockResolvedValueOnce([mockBatch as unknown as Awaited<ReturnType<typeof prisma.crawlBatch.findMany>>[number]])

    const rows = await crawlAdapter.list(
      {
        view: "history",
        source: null,
        type: null,
        status: null,
        from: null,
        to: null,
        limit: 10,
        after: null,
      },
      now,
    )

    expect(rows[0]!.error?.length).toBe(300)
  })

  it("filters by status, type, and source correctly", async () => {
    const baseDate = new Date("2026-11-22T11:00:00.000Z")
    const batches = [
      {
        id: "b1",
        mode: "mode_a",
        status: "running",
        discoveredCount: 0,
        processedCount: 0,
        errorCount: 0,
        errorSummary: null,
        startedAt: baseDate,
        finishedAt: null,
        createdAt: baseDate,
        sourceRuns: [],
      },
      {
        id: "b2",
        mode: "mode_b",
        status: "running",
        discoveredCount: 0,
        processedCount: 0,
        errorCount: 0,
        errorSummary: null,
        startedAt: baseDate,
        finishedAt: null,
        createdAt: baseDate,
        sourceRuns: [],
      },
    ]

    vi.mocked(prisma.crawlBatch.findMany).mockResolvedValue(batches as unknown as Awaited<ReturnType<typeof prisma.crawlBatch.findMany>>)

    // Filter for wrong source returns empty immediately
    const noRows = await crawlAdapter.list(
      {
        view: "running",
        source: "studio",
        type: null,
        status: null,
        from: null,
        to: null,
        limit: 10,
        after: null,
      },
      now,
    )
    expect(noRows).toEqual([])

    // Filter by type = "mode_a"
    const typeFiltered = await crawlAdapter.list(
      {
        view: "running",
        source: "crawl",
        type: "mode_a",
        status: null,
        from: null,
        to: null,
        limit: 10,
        after: null,
      },
      now,
    )
    expect(typeFiltered).toHaveLength(1)
    expect(typeFiltered[0]!.id).toBe("b1")
  })

  it("handles keyset pagination cursor and returns limit + 1 rows", async () => {
    const b1 = {
      id: "b1",
      mode: "mode_a",
      status: "succeeded",
      discoveredCount: 0,
      processedCount: 0,
      errorCount: 0,
      errorSummary: null,
      startedAt: new Date("2026-11-22T10:00:00.000Z"),
      finishedAt: new Date("2026-11-22T10:30:00.000Z"),
      createdAt: new Date("2026-11-22T09:50:00.000Z"),
      sourceRuns: [],
    }
    const b2 = {
      id: "b2",
      mode: "mode_a",
      status: "succeeded",
      discoveredCount: 0,
      processedCount: 0,
      errorCount: 0,
      errorSummary: null,
      startedAt: new Date("2026-11-22T09:00:00.000Z"),
      finishedAt: new Date("2026-11-22T09:30:00.000Z"),
      createdAt: new Date("2026-11-22T08:50:00.000Z"),
      sourceRuns: [],
    }
    const b3 = {
      id: "b3",
      mode: "mode_a",
      status: "succeeded",
      discoveredCount: 0,
      processedCount: 0,
      errorCount: 0,
      errorSummary: null,
      startedAt: new Date("2026-11-22T08:00:00.000Z"),
      finishedAt: new Date("2026-11-22T08:30:00.000Z"),
      createdAt: new Date("2026-11-22T07:50:00.000Z"),
      sourceRuns: [],
    }

    vi.mocked(prisma.crawlBatch.findMany).mockResolvedValue([b1, b2, b3] as unknown as Awaited<ReturnType<typeof prisma.crawlBatch.findMany>>)

    // Request limit 1 without cursor -> returns b1, b2 (limit + 1 = 2 rows)
    const page1 = await crawlAdapter.list(
      {
        view: "history",
        source: null,
        type: null,
        status: null,
        from: null,
        to: null,
        limit: 1,
        after: null,
      },
      now,
    )
    expect(page1.map((r) => r.id)).toEqual(["b1", "b2"])

    // Page 2 using cursor after b1
    const page2 = await crawlAdapter.list(
      {
        view: "history",
        source: null,
        type: null,
        status: null,
        from: null,
        to: null,
        limit: 1,
        after: {
          t: b1.finishedAt.toISOString(),
          id: b1.id,
        },
      },
      now,
    )
    expect(page2.map((r) => r.id)).toEqual(["b2", "b3"])
  })
})
