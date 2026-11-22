import { describe, it, expect, vi, beforeEach } from "vitest"
import type { JobRow, JobsSummary } from "./types"
import { getJobsSummary } from "./summary"
import { studioAdapter } from "./studio"
import { crawlAdapter } from "./crawl"
import { aiOfficeAdapter } from "./ai-office"
import { listWorkers } from "./workers"

vi.mock("./studio", () => ({
  studioAdapter: {
    list: vi.fn(),
  },
}))

vi.mock("./crawl", () => ({
  crawlAdapter: {
    list: vi.fn(),
  },
}))

vi.mock("./ai-office", () => ({
  aiOfficeAdapter: {
    list: vi.fn(),
  },
}))

vi.mock("./workers", () => ({
  isWorkerDown: vi.fn(
    (state) =>
      state !== "running" && state !== "starting" && state !== "completed",
  ),
  listWorkers: vi.fn(),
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

describe("getJobsSummary", () => {
  const now = new Date("2026-11-22T12:00:00.000Z")

  beforeEach(() => {
    vi.restoreAllMocks()
  })

  it("calculates summary counts correctly across running, queue, history, and workers", async () => {
    // running view
    const runningRows: JobRow[] = [
      makeJobRow({ id: "r1", status: "running", stale: null }),
      makeJobRow({ id: "r2", status: "running", stale: "heartbeat" }),
      makeJobRow({ id: "r3", status: "failed", stale: "queue-mismatch" }),
    ]

    // queue view
    const queueRows: JobRow[] = [
      makeJobRow({ id: "q1", status: "queued" }),
      makeJobRow({ id: "q2", status: "queued" }),
    ]

    // history view (failed in last 24h)
    const historyRows: JobRow[] = [
      makeJobRow({
        id: "h1",
        status: "failed",
        finishedAt: "2026-11-22T11:00:00.000Z",
      }),
      makeJobRow({
        id: "h2",
        status: "failed",
        finishedAt: "2026-11-21T13:00:00.000Z",
      }),
      // Older than 24h:
      makeJobRow({
        id: "h3",
        status: "failed",
        finishedAt: "2026-11-20T10:00:00.000Z",
      }),
      // Succeeded:
      makeJobRow({
        id: "h4",
        status: "succeeded",
        finishedAt: "2026-11-22T11:30:00.000Z",
      }),
    ]

    vi.mocked(studioAdapter.list).mockImplementation(async (filter) => {
      if (filter.view === "running") return runningRows
      if (filter.view === "queue") return queueRows
      if (filter.view === "history") return historyRows
      return []
    })
    vi.mocked(crawlAdapter.list).mockResolvedValue([])
    vi.mocked(aiOfficeAdapter.list).mockResolvedValue([])

    vi.mocked(listWorkers).mockResolvedValue([
      {
        serviceId: "worker-render",
        kind: "docker",
        state: "running",
        detail: null,
        startedAt: "2026-11-22T08:00:00.000Z",
        runningJobs: 1,
        lastHeartbeatAt: null,
        lastFinishedAt: null,
      },
      {
        serviceId: "worker-main",
        kind: "docker",
        state: "starting",
        detail: null,
        startedAt: null,
        runningJobs: 0,
        lastHeartbeatAt: null,
        lastFinishedAt: null,
      },
      {
        serviceId: "worker-studio-ai",
        kind: "docker",
        state: "stopped",
        detail: null,
        startedAt: null,
        runningJobs: 0,
        lastHeartbeatAt: null,
        lastFinishedAt: null,
      },
      {
        serviceId: "ai-office",
        kind: "systemd",
        state: "failed",
        detail: null,
        startedAt: null,
        runningJobs: 0,
        lastHeartbeatAt: null,
        lastFinishedAt: null,
      },
    ])

    const summary: JobsSummary = await getJobsSummary(now)

    // running: r1 and r2 (status === "running") -> 2
    expect(summary.running).toBe(2)
    // stale: r2 and r3 (stale !== null) -> 2
    expect(summary.stale).toBe(2)
    // queued: q1 and q2 -> 2
    expect(summary.queued).toBe(2)
    // failedLast24h: h1 and h2 -> 2
    expect(summary.failedLast24h).toBe(2)
    // workersDown: worker-studio-ai (stopped) and ai-office (failed) -> 2
    expect(summary.workersDown).toBe(2)
  })
})
