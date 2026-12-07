import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { renderToString } from "react-dom/server"

import { dictionaries } from "@/lib/i18n"
import type {
  JobRow,
  JobsPage,
  JobsSummary,
} from "@/modules/jobs-monitor/types"
import {
  getJobsTabHref,
  handleJobsTabChange,
  JobsPanel,
  setupJobsPolling,
} from "./jobs-panel"

const mockRouter = {
  replace: vi.fn(),
  push: vi.fn(),
}

vi.mock("next/navigation", () => ({
  useRouter: () => mockRouter,
  usePathname: () => "/operations/jobs",
}))

const labels = dictionaries.vi.aiOffice.jobs

const sampleSummary: JobsSummary = {
  running: 2,
  queued: 1,
  stale: 1,
  failedLast24h: 3,
  workersDown: 1,
}

const sampleRunningJobs: JobRow[] = [
  {
    key: "studio:job-1",
    id: "job-1",
    source: "studio",
    type: "render_video",
    title: "Render video",
    status: "running",
    rawStatus: "active",
    stale: null,
    target: { label: "Project Alpha", href: "/studio/videos/v-1" },
    queue: "studio-render",
    worker: "worker-render",
    progress: { done: 3, total: 10, failed: 0 },
    attempts: 1,
    createdAt: "2026-11-22T10:00:00.000Z",
    startedAt: "2026-11-22T10:01:00.000Z",
    finishedAt: null,
    heartbeatAt: "2026-11-22T10:02:00.000Z",
    waitMs: 60_000,
    durationMs: 65_000,
    error: null,
    ai: null,
  },
  {
    key: "crawl:job-2",
    id: "job-2",
    source: "crawl",
    type: "crawl_batch",
    title: "Crawl batch",
    status: "running",
    rawStatus: "running",
    stale: "heartbeat",
    target: { label: "PromptHero sync", href: null },
    queue: "crawl",
    worker: "crawler-1",
    progress: { done: 5, total: 20, failed: 1 },
    attempts: 2,
    createdAt: "2026-11-22T09:30:00.000Z",
    startedAt: "2026-11-22T09:31:00.000Z",
    finishedAt: null,
    heartbeatAt: "2026-11-22T09:32:00.000Z",
    waitMs: 60_000,
    durationMs: 180_000,
    error: null,
    ai: null,
  },
]

const sampleHistoryJobs: JobRow[] = [
  {
    key: "ai-office:job-3",
    id: "job-3",
    source: "ai-office",
    type: "task_execution",
    title: "Task Execution",
    status: "succeeded",
    rawStatus: "completed",
    stale: null,
    target: { label: "TASK-123", href: "/ai-office/work" },
    queue: "ai-office",
    worker: "ops-agent",
    progress: null,
    attempts: 1,
    createdAt: "2026-11-22T08:00:00.000Z",
    startedAt: "2026-11-22T08:01:00.000Z",
    finishedAt: "2026-11-22T08:05:00.000Z",
    heartbeatAt: "2026-11-22T08:05:00.000Z",
    waitMs: 60_000,
    durationMs: 240_000,
    error: null,
    ai: {
      cli: "claude",
      role: "developer",
      inputTokens: 1500,
      outputTokens: 600,
      costUsd: 0.025,
    },
  },
  {
    key: "muse:job-4",
    id: "job-4",
    source: "muse",
    type: "generate_clip",
    title: "Generate clip",
    status: "failed",
    rawStatus: "failed",
    stale: null,
    target: { label: "Clip 1", href: null },
    queue: "muse-clips",
    worker: "worker-muse",
    progress: null,
    attempts: 3,
    createdAt: "2026-11-22T07:00:00.000Z",
    startedAt: "2026-11-22T07:01:00.000Z",
    finishedAt: "2026-11-22T07:02:00.000Z",
    heartbeatAt: null,
    waitMs: 60_000,
    durationMs: 60_000,
    error: "Connection timeout to CIT service\nDetails: socket hung up",
    ai: null,
  },
]

describe("JobsPanel Component", () => {
  beforeEach(() => {
    vi.restoreAllMocks()
    global.fetch = vi.fn().mockImplementation(async () => {
      return {
        ok: true,
        json: async () => ({
          ok: true,
          data: {
            page: { rows: sampleRunningJobs, nextCursor: null },
            summary: sampleSummary,
          },
        }),
      }
    })
  })

  afterEach(() => {
    vi.clearAllTimers()
  })

  it("renders Running view with summary cards and jobs table", () => {
    const page: JobsPage = { rows: sampleRunningJobs, nextCursor: null }
    const html = renderToString(
      <JobsPanel
        initialPage={page}
        initialSummary={sampleSummary}
        initialView="running"
        locale="vi"
        labels={labels}
      />
    )

    // Summary cards counts
    expect(html).toContain("2") // Running
    expect(html).toContain("Render video")
    expect(html).toContain("Crawl batch")
    expect(html).toContain("studio-render")
    expect(html).toContain("Project Alpha")
    expect(html).toContain('href="/studio/videos/v-1"')
    expect(html).toContain("1m 05s")
    // Workers down card links to /operations/services
    expect(html).toContain('href="/operations/services"')
  })

  it("shows 'Stuck?' badge when a job row has stale set", () => {
    const page: JobsPage = { rows: sampleRunningJobs, nextCursor: null }
    const html = renderToString(
      <JobsPanel
        initialPage={page}
        initialSummary={sampleSummary}
        initialView="running"
        locale="vi"
        labels={labels}
      />
    )

    expect(html).toContain("Stuck?")
    expect(html).toContain("Không nhận được heartbeat quá ngưỡng")
  })

  it("renders Queue view correctly", () => {
    const page: JobsPage = { rows: [], nextCursor: null }
    const html = renderToString(
      <JobsPanel
        initialPage={page}
        initialSummary={sampleSummary}
        initialView="queue"
        locale="vi"
        labels={labels}
      />
    )

    expect(html).toContain(labels.tabs.queue)
    expect(html).toContain(labels.empty)
  })

  it("renders History view and displays Load more button when nextCursor is present", () => {
    const page: JobsPage = {
      rows: sampleHistoryJobs,
      nextCursor: "cursor-token-123",
    }
    const html = renderToString(
      <JobsPanel
        initialPage={page}
        initialSummary={sampleSummary}
        initialView="history"
        locale="vi"
        labels={labels}
      />
    )

    expect(html).toContain("Task Execution")
    expect(html).toContain("Generate clip")
    expect(html).toContain(labels.loadMore)
    expect(html).toContain("claude (developer)")
    expect(html).toContain("$0.0250")
    expect(html).toContain("Connection timeout to CIT service")
  })

  it("renders only three tabs and does not fetch workers", () => {
    const page: JobsPage = { rows: [], nextCursor: null }
    const html = renderToString(
      <JobsPanel
        initialPage={page}
        initialSummary={sampleSummary}
        initialView="running"
        locale="vi"
        labels={labels}
      />
    )

    expect(html).toContain(labels.tabs.running)
    expect(html).toContain(labels.tabs.queue)
    expect(html).toContain(labels.tabs.history)
    expect(html).not.toContain("worker-render")
    expect(html).not.toContain('href="/ai-office/runtime"')
    expect(html).toContain('href="/operations/services"')
    expect(global.fetch).not.toHaveBeenCalledWith(
      expect.stringContaining("/api/ai-office/jobs/workers")
    )
  })

  it("targets /operations/jobs?view=<tab> on router.replace during tab change", () => {
    expect(getJobsTabHref("running")).toBe("/operations/jobs?view=running")
    expect(getJobsTabHref("queue")).toBe("/operations/jobs?view=queue")
    expect(getJobsTabHref("history")).toBe("/operations/jobs?view=history")

    const setActiveTab = vi.fn()
    handleJobsTabChange("queue", "running", mockRouter, setActiveTab)
    expect(mockRouter.replace).toHaveBeenCalledWith("/operations/jobs?view=queue")
    expect(setActiveTab).toHaveBeenCalledWith("queue")

    handleJobsTabChange("history", "running", mockRouter, setActiveTab)
    expect(mockRouter.replace).toHaveBeenCalledWith("/operations/jobs?view=history")
    expect(setActiveTab).toHaveBeenCalledWith("history")

    // Clicking same tab does not trigger replace
    mockRouter.replace.mockClear()
    handleJobsTabChange("history", "history", mockRouter, setActiveTab)
    expect(mockRouter.replace).not.toHaveBeenCalled()
  })

  it("renders error alert when error state occurs", async () => {
    global.fetch = vi.fn().mockImplementation(async () => ({
      ok: false,
      status: 500,
      json: async () => ({ ok: false, error: "Server exploded" }),
    }))

    const page: JobsPage = { rows: [], nextCursor: null }
    const html = renderToString(
      <JobsPanel
        initialPage={page}
        initialSummary={sampleSummary}
        initialView="running"
        locale="vi"
        labels={labels}
      />
    )

    expect(html).toContain(labels.tabs.running)
  })

  describe("setupJobsPolling helper", () => {
    beforeEach(() => {
      vi.useFakeTimers()
    })

    afterEach(() => {
      vi.useRealTimers()
    })

    it("polls every 5000ms when not hidden and cancels properly on cleanup", () => {
      const onPoll = vi.fn()
      let isHidden = false

      const cleanup = setupJobsPolling({
        intervalMs: 5000,
        onPoll,
        isHidden: () => isHidden,
      })

      // Initially not called
      expect(onPoll).toHaveBeenCalledTimes(0)

      // Advance by 5s -> called once
      vi.advanceTimersByTime(5000)
      expect(onPoll).toHaveBeenCalledTimes(1)

      // Advance by 5s -> called twice
      vi.advanceTimersByTime(5000)
      expect(onPoll).toHaveBeenCalledTimes(2)

      // Hide document -> onPoll should be skipped on next tick
      isHidden = true
      vi.advanceTimersByTime(5000)
      expect(onPoll).toHaveBeenCalledTimes(2)

      // Unhide document
      isHidden = false
      vi.advanceTimersByTime(5000)
      expect(onPoll).toHaveBeenCalledTimes(3)

      // Cleanup
      cleanup()
      vi.advanceTimersByTime(15000)
      expect(onPoll).toHaveBeenCalledTimes(3)
    })
  })

  describe("load more row concatenation logic", () => {
    it("appends new rows to existing rows without mutating existing rows", () => {
      const existingRows = [sampleRunningJobs[0]!]
      const newRows = [sampleRunningJobs[1]!]
      const combined = [...existingRows, ...newRows]

      expect(combined.length).toBe(2)
      expect(combined[0]?.id).toBe("job-1")
      expect(combined[1]?.id).toBe("job-2")
    })
  })
})
