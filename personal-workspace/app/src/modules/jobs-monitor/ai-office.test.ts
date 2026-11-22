import { describe, expect, it, vi } from "vitest"
import { aiOfficeAdapter, aiOfficeStale } from "./ai-office"
import type { JobsFilter } from "./types"
import { prisma } from "@/server/db"

vi.mock("@/server/db", () => ({
  prisma: {
    aiOfficeAgentRun: {
      findMany: vi.fn(),
    },
  },
}))

describe("aiOfficeAdapter", () => {
  const now = new Date("2026-11-22T12:00:00.000Z")

  it("exports aiOfficeStale pure function conforming to stale rules", () => {
    // Non-running status is never stale
    expect(aiOfficeStale("succeeded", null, null, now)).toBeNull()
    expect(aiOfficeStale("failed", null, null, now)).toBeNull()

    // Running with recent heartbeat
    const recentHeartbeat = new Date(now.getTime() - 60_000)
    expect(aiOfficeStale("running", recentHeartbeat, null, now)).toBeNull()

    // Running with old heartbeat > 180_000ms
    const oldHeartbeat = new Date(now.getTime() - 200_000)
    expect(aiOfficeStale("running", oldHeartbeat, null, now)).toBe("heartbeat")

    // Running without heartbeat but old startedAt > 180_000ms
    const oldStartedAt = new Date(now.getTime() - 200_000)
    expect(aiOfficeStale("running", null, oldStartedAt, now)).toBe("heartbeat")

    // Running without heartbeat and recent startedAt
    const recentStartedAt = new Date(now.getTime() - 60_000)
    expect(aiOfficeStale("running", null, recentStartedAt, now)).toBeNull()
  })

  it("maps ai_office_agent_runs correctly to JobRow with task target", async () => {
    const createdAt = new Date("2026-11-22T11:00:00.000Z")
    const startedAt = new Date("2026-11-22T11:01:00.000Z")
    const endedAt = new Date("2026-11-22T11:05:00.000Z")
    const heartbeatAt = new Date("2026-11-22T11:04:00.000Z")

    const mockRun = {
      id: "run-1",
      stage: "planning",
      cli: "claude",
      role: "architect",
      inputTokens: 1200,
      outputTokens: 400,
      costUsd: 0.025,
      heartbeatAt,
      status: "succeeded",
      errorKind: null,
      startedAt,
      endedAt,
      createdAt,
      taskRun: {
        attempt: 2,
        task: {
          title: "Design Database Schema",
        },
      },
    }

    vi.mocked(prisma.aiOfficeAgentRun.findMany).mockResolvedValueOnce([mockRun as unknown as Awaited<ReturnType<typeof prisma.aiOfficeAgentRun.findMany>>[number]])

    const filter: JobsFilter = {
      view: "history",
      source: "ai-office",
      type: null,
      status: null,
      from: null,
      to: null,
      limit: 10,
      after: null,
    }

    const rows = await aiOfficeAdapter.list(filter, now)
    expect(rows).toHaveLength(1)

    const row = rows[0]!
    expect(row.key).toBe("ai-office:run-1")
    expect(row.id).toBe("run-1")
    expect(row.source).toBe("ai-office")
    expect(row.type).toBe("planning")
    expect(row.title).toBe("Planning (claude, architect)")
    expect(row.status).toBe("succeeded")
    expect(row.rawStatus).toBe("succeeded")
    expect(row.stale).toBeNull()
    expect(row.target).toEqual({
      label: "Design Database Schema",
      href: "/ai-office/work",
    })
    expect(row.queue).toBe("ai-office")
    expect(row.worker).toBe("ai-office")
    expect(row.progress).toBeNull()
    expect(row.attempts).toBe(2)
    expect(row.createdAt).toBe(createdAt.toISOString())
    expect(row.startedAt).toBe(startedAt.toISOString())
    expect(row.finishedAt).toBe(endedAt.toISOString())
    expect(row.heartbeatAt).toBe(heartbeatAt.toISOString())
    expect(row.waitMs).toBe(60_000)
    expect(row.durationMs).toBe(240_000)
    expect(row.error).toBeNull()
    expect(row.ai).toEqual({
      cli: "claude",
      role: "architect",
      inputTokens: 1200,
      outputTokens: 400,
      costUsd: 0.025,
    })
  })

  it("handles request-level runs without task (target is null)", async () => {
    const mockRun = {
      id: "run-request-level",
      stage: "analysis",
      cli: "agy",
      role: "reviewer",
      inputTokens: null,
      outputTokens: null,
      costUsd: null,
      heartbeatAt: null,
      status: "failed",
      errorKind: "CLI_CRASHED",
      startedAt: new Date("2026-11-22T11:00:00.000Z"),
      endedAt: new Date("2026-11-22T11:02:00.000Z"),
      createdAt: new Date("2026-11-22T10:59:00.000Z"),
      taskRun: null,
    }

    vi.mocked(prisma.aiOfficeAgentRun.findMany).mockResolvedValueOnce([mockRun as unknown as Awaited<ReturnType<typeof prisma.aiOfficeAgentRun.findMany>>[number]])

    const rows = await aiOfficeAdapter.list(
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

    expect(rows).toHaveLength(1)
    const row = rows[0]!
    expect(row.target).toBeNull()
    expect(row.attempts).toBeNull()
    expect(row.error).toBe("CLI_CRASHED")
    expect(row.title).toBe("Analysis (agy, reviewer)")
  })

  it("filters by status, type, view, and date range", async () => {
    const r1 = {
      id: "r1",
      stage: "planning",
      cli: "claude",
      role: "architect",
      status: "running",
      heartbeatAt: null,
      startedAt: new Date("2026-11-22T10:00:00.000Z"),
      endedAt: null,
      createdAt: new Date("2026-11-22T10:00:00.000Z"),
      taskRun: null,
    }
    const r2 = {
      id: "r2",
      stage: "coding",
      cli: "codex",
      role: "developer",
      status: "running",
      heartbeatAt: null,
      startedAt: new Date("2026-11-22T10:30:00.000Z"),
      endedAt: null,
      createdAt: new Date("2026-11-22T10:30:00.000Z"),
      taskRun: null,
    }

    vi.mocked(prisma.aiOfficeAgentRun.findMany).mockResolvedValue([r1, r2] as unknown as Awaited<ReturnType<typeof prisma.aiOfficeAgentRun.findMany>>)

    // Filter by type = "coding"
    const codingOnly = await aiOfficeAdapter.list(
      {
        view: "running",
        source: "ai-office",
        type: "coding",
        status: null,
        from: null,
        to: null,
        limit: 10,
        after: null,
      },
      now,
    )
    expect(codingOnly).toHaveLength(1)
    expect(codingOnly[0]!.id).toBe("r2")

    // Filter by from date
    const dateFiltered = await aiOfficeAdapter.list(
      {
        view: "running",
        source: null,
        type: null,
        status: null,
        from: new Date("2026-11-22T10:15:00.000Z"),
        to: null,
        limit: 10,
        after: null,
      },
      now,
    )
    expect(dateFiltered).toHaveLength(1)
    expect(dateFiltered[0]!.id).toBe("r2")
  })

  it("handles keyset pagination cursor and returns limit + 1 rows", async () => {
    const r1 = {
      id: "r1",
      stage: "coding",
      cli: "codex",
      role: "developer",
      status: "succeeded",
      heartbeatAt: null,
      startedAt: new Date("2026-11-22T10:00:00.000Z"),
      endedAt: new Date("2026-11-22T10:30:00.000Z"),
      createdAt: new Date("2026-11-22T09:50:00.000Z"),
      taskRun: null,
    }
    const r2 = {
      id: "r2",
      stage: "coding",
      cli: "codex",
      role: "developer",
      status: "succeeded",
      heartbeatAt: null,
      startedAt: new Date("2026-11-22T09:00:00.000Z"),
      endedAt: new Date("2026-11-22T09:30:00.000Z"),
      createdAt: new Date("2026-11-22T08:50:00.000Z"),
      taskRun: null,
    }

    vi.mocked(prisma.aiOfficeAgentRun.findMany).mockResolvedValue([r1, r2] as unknown as Awaited<ReturnType<typeof prisma.aiOfficeAgentRun.findMany>>)

    const page1 = await aiOfficeAdapter.list(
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
    expect(page1.map((r) => r.id)).toEqual(["r1", "r2"])

    const page2 = await aiOfficeAdapter.list(
      {
        view: "history",
        source: null,
        type: null,
        status: null,
        from: null,
        to: null,
        limit: 1,
        after: {
          t: r1.endedAt.toISOString(),
          id: r1.id,
        },
      },
      now,
    )
    expect(page2.map((r) => r.id)).toEqual(["r2"])
  })
})
