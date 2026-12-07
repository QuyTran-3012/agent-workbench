import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { renderToString } from "react-dom/server"

import { dictionaries } from "@/lib/i18n"
import type { WorkerRow } from "@/modules/jobs-monitor/types"
import type { RuntimeSnapshot } from "@/modules/runtime-ops/types"
import { formatUptime, RuntimePanel } from "./runtime-panel"

const sampleSnapshot: RuntimeSnapshot = {
  generatedAt: "2026-11-22T10:00:00.000Z",
  agent: {
    lastSeenAt: "2026-11-22T10:00:00.000Z",
    stale: false,
  },
  services: [
    {
      def: {
        id: "worker-ai-office",
        kind: "systemd",
        unit: "ai-office-worker",
        profile: null,
        port: null,
        group: "worker",
        actions: ["restart", "stop", "start", "logs"],
        description: {
          vi: "Worker xử lý công việc AI Office",
          en: "Worker processing AI Office tasks",
        },
      },
      status: {
        serviceId: "worker-ai-office",
        state: "running",
        detail: null,
        startedAt: "2026-11-22T08:00:00.000Z",
        restartCount: 0,
        exitCode: null,
        updatedAt: "2026-11-22T10:00:00.000Z",
      },
      pending: null,
    },
    {
      def: {
        id: "db",
        kind: "docker",
        unit: "postgres",
        profile: null,
        port: 5432,
        actions: ["logs"],
        description: {
          vi: "Cơ sở dữ liệu PostgreSQL",
          en: "PostgreSQL Database",
        },
      },
      status: {
        serviceId: "db",
        state: "running",
        detail: null,
        startedAt: "2026-11-22T06:00:00.000Z",
        restartCount: 0,
        exitCode: null,
        updatedAt: "2026-11-22T10:00:00.000Z",
      },
      pending: null,
    },
  ],
}

const sampleWorkers: WorkerRow[] = [
  {
    serviceId: "worker-ai-office",
    kind: "systemd",
    state: "running",
    detail: null,
    startedAt: "2026-11-22T08:00:00.000Z",
    runningJobs: 3,
    lastHeartbeatAt: "2026-11-22T10:02:00.000Z",
    lastFinishedAt: "2026-11-22T09:45:00.000Z",
  },
]

describe("formatUptime", () => {
  it("returns dash for null or undefined or invalid date", () => {
    expect(formatUptime(null)).toBe("—")
    expect(formatUptime(undefined)).toBe("—")
    expect(formatUptime("not-a-date")).toBe("—")
  })

  it("returns dash for future dates", () => {
    const now = 1_000_000
    const future = new Date(now + 10_000).toISOString()
    expect(formatUptime(future, now)).toBe("—")
  })

  it("formats seconds correctly for diff < 60s", () => {
    const now = 1_000_000
    const start = new Date(now - 45_000).toISOString()
    expect(formatUptime(start, now)).toBe("45s")
  })

  it("formats minutes correctly for diff < 1 hour", () => {
    const now = 1_000_000
    const start = new Date(now - 15 * 60 * 1000).toISOString()
    expect(formatUptime(start, now)).toBe("15m")
  })

  it("formats hours and minutes correctly for diff < 24 hours", () => {
    const now = 10_000_000
    const start = new Date(now - (3 * 3600 + 12 * 60) * 1000).toISOString()
    expect(formatUptime(start, now)).toBe("3h 12m")

    const startExactHour = new Date(now - 4 * 3600 * 1000).toISOString()
    expect(formatUptime(startExactHour, now)).toBe("4h")
  })

  it("formats days and hours correctly for diff >= 24 hours", () => {
    const now = 100_000_000
    const start = new Date(now - (2 * 86400 + 5 * 3600) * 1000).toISOString()
    expect(formatUptime(start, now)).toBe("2d 5h")

    const startExactDay = new Date(now - 3 * 86400 * 1000).toISOString()
    expect(formatUptime(startExactDay, now)).toBe("3d")
  })
})

describe("RuntimePanel Component", () => {
  beforeEach(() => {
    vi.restoreAllMocks()
    global.fetch = vi.fn().mockImplementation(async (url: string) => {
      if (url.includes("/api/ai-office/jobs/workers")) {
        return {
          ok: true,
          json: async () => ({ ok: true, data: sampleWorkers }),
        }
      }
      if (url.includes("/api/ai-office/runtime")) {
        return {
          ok: true,
          json: async () => ({ ok: true, data: sampleSnapshot }),
        }
      }
      return {
        ok: false,
        json: async () => ({ ok: false }),
      }
    })
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it("renders new columns and job stats when initialJobStats is provided (vi locale)", () => {
    const labels = dictionaries.vi.aiOffice.runtime
    const html = renderToString(
      <RuntimePanel
        initial={sampleSnapshot}
        locale="vi"
        labels={labels}
        initialJobStats={sampleWorkers}
      />
    )

    // Table headers
    expect(html).toContain(labels.columns.runningJobs)
    expect(html).toContain(labels.columns.lastJobFinished)
    expect(html).toContain("Job đang chạy")
    expect(html).toContain("Job xong gần nhất")

    // Worker row stats
    expect(html).toContain("worker-ai-office")
    expect(html).toContain("3")

    // Non-worker row (db) shows em dash
    expect(html).toContain("db")
    expect(html).toContain("—")
  })

  it("renders new columns with en locale labels", () => {
    const labels = dictionaries.en.aiOffice.runtime
    const html = renderToString(
      <RuntimePanel
        initial={sampleSnapshot}
        locale="en"
        labels={labels}
        initialJobStats={sampleWorkers}
      />
    )

    expect(html).toContain(labels.columns.runningJobs)
    expect(html).toContain(labels.columns.lastJobFinished)
    expect(html).toContain("Running jobs")
    expect(html).toContain("Last job finished")
  })

  it("renders em dash for services without worker stats when initialJobStats is empty or omitted", () => {
    const labels = dictionaries.vi.aiOffice.runtime
    const html = renderToString(
      <RuntimePanel
        initial={sampleSnapshot}
        locale="vi"
        labels={labels}
      />
    )

    expect(html).toContain(labels.columns.runningJobs)
    expect(html).toContain(labels.columns.lastJobFinished)
    expect(html).toContain("—")
  })

  it("does not render error banner when jobs endpoint fails", () => {
    global.fetch = vi.fn().mockImplementation(async (url: string) => {
      if (url.includes("/api/ai-office/jobs/workers")) {
        return {
          ok: false,
          status: 500,
          json: async () => ({ error: "internal error" }),
        }
      }
      return {
        ok: true,
        json: async () => ({ ok: true, data: sampleSnapshot }),
      }
    })

    const labels = dictionaries.vi.aiOffice.runtime
    const html = renderToString(
      <RuntimePanel
        initial={sampleSnapshot}
        locale="vi"
        labels={labels}
      />
    )

    // Should not show error banner for worker stats
    expect(html).not.toContain(labels.messages.refetchError)
    expect(html).toContain(labels.columns.service)
  })
})
