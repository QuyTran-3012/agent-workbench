import { describe, it, expect, vi, beforeEach } from "vitest"
import type { RuntimeSnapshot } from "@/modules/runtime-ops/types"
import { getRuntimeSnapshot } from "@/modules/runtime-ops/repository"
import { listJobs } from "./list"
import { isWorkerDown, listWorkers } from "./workers"
import type { JobRow } from "./types"

vi.mock("@/modules/runtime-ops/repository", () => ({
  getRuntimeSnapshot: vi.fn(),
}))

vi.mock("./list", () => ({
  listJobs: vi.fn(),
}))

function makeJobRow(overrides: Partial<JobRow> = {}): JobRow {
  return {
    key: "studio:1",
    id: "1",
    source: "studio",
    type: "ai_script",
    title: "AI script",
    status: "running",
    rawStatus: "running",
    stale: null,
    target: null,
    queue: "studio-ai",
    worker: "worker-studio-ai",
    progress: null,
    attempts: 1,
    createdAt: "2026-11-22T10:00:00.000Z",
    startedAt: "2026-11-22T10:01:00.000Z",
    finishedAt: null,
    heartbeatAt: "2026-11-22T10:05:00.000Z",
    waitMs: 60000,
    durationMs: 240000,
    error: null,
    ai: null,
    ...overrides,
  }
}

describe("listWorkers", () => {
  const now = new Date("2026-11-22T12:00:00.000Z")

  beforeEach(() => {
    vi.restoreAllMocks()
  })

  it("filters services to workers and QUEUE_SERVICE entries, and aggregates running/history stats", async () => {
    const mockSnapshot: RuntimeSnapshot = {
      services: [
        {
          def: {
            id: "db",
            kind: "docker",
            unit: "db",
            profile: null,
            port: 5433,
            description: { vi: "DB", en: "DB" },
            actions: ["logs"],
          },
          status: {
            serviceId: "db",
            state: "running",
            detail: null,
            startedAt: "2026-11-22T00:00:00.000Z",
            restartCount: 0,
            exitCode: null,
            updatedAt: null,
          },
          pending: null,
        },
        {
          def: {
            id: "worker-render",
            kind: "docker",
            unit: "worker-render",
            profile: null,
            port: null,
            description: { vi: "Render", en: "Render" },
            actions: ["restart"],
            group: "worker",
          },
          status: {
            serviceId: "worker-render",
            state: "running",
            detail: "Healthy",
            startedAt: "2026-11-22T08:00:00.000Z",
            restartCount: 0,
            exitCode: null,
            updatedAt: null,
          },
          pending: null,
        },
        {
          def: {
            id: "ai-office",
            kind: "systemd",
            unit: "ai-office",
            profile: null,
            port: null,
            description: { vi: "AI Office", en: "AI Office" },
            actions: ["restart"],
          },
          status: {
            serviceId: "ai-office",
            state: "failed",
            detail: "CrashLoopBackOff",
            startedAt: null,
            restartCount: 5,
            exitCode: 1,
            updatedAt: null,
          },
          pending: null,
        },
      ],
      agent: { lastSeenAt: null, stale: false },
      generatedAt: now.toISOString(),
    }

    vi.mocked(getRuntimeSnapshot).mockResolvedValue(mockSnapshot)

    // Running view rows:
    // 2 running rows for worker-render with different heartbeats
    // 1 non-running row for worker-render
    const runningRows: JobRow[] = [
      makeJobRow({
        id: "r1",
        worker: "worker-render",
        status: "running",
        heartbeatAt: "2026-11-22T10:00:00.000Z",
      }),
      makeJobRow({
        id: "r2",
        worker: "worker-render",
        status: "running",
        heartbeatAt: "2026-11-22T11:15:00.000Z",
      }),
      makeJobRow({
        id: "r3",
        worker: "worker-render",
        status: "failed",
        heartbeatAt: "2026-11-22T11:30:00.000Z",
      }),
    ]

    // History view rows:
    const historyRows: JobRow[] = [
      makeJobRow({
        id: "h1",
        worker: "worker-render",
        status: "succeeded",
        finishedAt: "2026-11-22T09:30:00.000Z",
      }),
      makeJobRow({
        id: "h2",
        worker: "worker-render",
        status: "succeeded",
        finishedAt: "2026-11-22T09:50:00.000Z",
      }),
      makeJobRow({
        id: "h3",
        worker: "ai-office",
        status: "succeeded",
        finishedAt: "2026-11-22T10:45:00.000Z",
      }),
    ]

    vi.mocked(listJobs).mockImplementation(async (filter) => {
      if (filter.view === "running") {
        return { rows: runningRows, nextCursor: null }
      }
      if (filter.view === "history") {
        return { rows: historyRows, nextCursor: null }
      }
      return { rows: [], nextCursor: null }
    })

    const workers = await listWorkers(now)

    // db service is excluded (not worker and not in QUEUE_SERVICE)
    expect(workers).toHaveLength(2)

    const renderWorker = workers.find((w) => w.serviceId === "worker-render")
    expect(renderWorker).toBeDefined()
    expect(renderWorker?.kind).toBe("docker")
    expect(renderWorker?.state).toBe("running")
    expect(renderWorker?.detail).toBe("Healthy")
    expect(renderWorker?.startedAt).toBe("2026-11-22T08:00:00.000Z")
    expect(renderWorker?.runningJobs).toBe(2)
    expect(renderWorker?.lastHeartbeatAt).toBe("2026-11-22T11:15:00.000Z")
    expect(renderWorker?.lastFinishedAt).toBe("2026-11-22T09:50:00.000Z")

    const aiWorker = workers.find((w) => w.serviceId === "ai-office")
    expect(aiWorker).toBeDefined()
    expect(aiWorker?.kind).toBe("systemd")
    expect(aiWorker?.state).toBe("failed")
    expect(aiWorker?.detail).toBe("CrashLoopBackOff")
    expect(aiWorker?.runningJobs).toBe(0)
    expect(aiWorker?.lastHeartbeatAt).toBeNull()
    expect(aiWorker?.lastFinishedAt).toBe("2026-11-22T10:45:00.000Z")
  })
})

describe("isWorkerDown", () => {
  it("returns false for running, starting, completed and true for others", () => {
    expect(isWorkerDown("running")).toBe(false)
    expect(isWorkerDown("starting")).toBe(false)
    expect(isWorkerDown("completed")).toBe(false)
    expect(isWorkerDown("stopped")).toBe(true)
    expect(isWorkerDown("failed")).toBe(true)
    expect(isWorkerDown("unhealthy")).toBe(true)
    expect(isWorkerDown("unknown")).toBe(true)
  })
})
