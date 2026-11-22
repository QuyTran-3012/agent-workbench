import { describe, it, expect, vi, beforeEach } from "vitest"
import type { JobRow, JobsPage } from "./types"
import { decodeCursor } from "./registry"
import { listJobs } from "./list"
import { studioAdapter } from "./studio"
import { crawlAdapter } from "./crawl"
import { aiOfficeAdapter } from "./ai-office"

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

describe("listJobs", () => {
  const now = new Date("2026-11-22T12:00:00.000Z")

  beforeEach(() => {
    vi.restoreAllMocks()
    vi.mocked(studioAdapter.list).mockResolvedValue([])
    vi.mocked(crawlAdapter.list).mockResolvedValue([])
    vi.mocked(aiOfficeAdapter.list).mockResolvedValue([])
  })

  it("merges rows across adapters in descending order based on compareRows", async () => {
    const rowStudio = makeJobRow({
      id: "studio-1",
      key: "studio:studio-1",
      source: "studio",
      startedAt: "2026-11-22T10:10:00.000Z",
    })
    const rowCrawl = makeJobRow({
      id: "crawl-1",
      key: "crawl:crawl-1",
      source: "crawl",
      startedAt: "2026-11-22T10:20:00.000Z",
    })
    const rowAiOffice = makeJobRow({
      id: "ai-1",
      key: "ai-office:ai-1",
      source: "ai-office",
      startedAt: "2026-11-22T10:05:00.000Z",
    })

    vi.mocked(studioAdapter.list).mockResolvedValue([rowStudio])
    vi.mocked(crawlAdapter.list).mockResolvedValue([rowCrawl])
    vi.mocked(aiOfficeAdapter.list).mockResolvedValue([rowAiOffice])

    const page: JobsPage = await listJobs(
      {
        view: "running",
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

    expect(page.rows).toHaveLength(3)
    expect(page.rows[0]?.id).toBe("crawl-1")
    expect(page.rows[1]?.id).toBe("studio-1")
    expect(page.rows[2]?.id).toBe("ai-1")
    expect(page.nextCursor).toBeNull()
  })

  it("skips adapters excluded by source filter", async () => {
    // studio source should only call studioAdapter
    await listJobs(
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
    expect(studioAdapter.list).toHaveBeenCalledTimes(1)
    expect(crawlAdapter.list).not.toHaveBeenCalled()
    expect(aiOfficeAdapter.list).not.toHaveBeenCalled()

    vi.clearAllMocks()

    // muse source -> studioAdapter
    await listJobs(
      {
        view: "running",
        source: "muse",
        type: null,
        status: null,
        from: null,
        to: null,
        limit: 10,
        after: null,
      },
      now,
    )
    expect(studioAdapter.list).toHaveBeenCalledTimes(1)
    expect(crawlAdapter.list).not.toHaveBeenCalled()
    expect(aiOfficeAdapter.list).not.toHaveBeenCalled()

    vi.clearAllMocks()

    // tiktok source -> studioAdapter
    await listJobs(
      {
        view: "running",
        source: "tiktok",
        type: null,
        status: null,
        from: null,
        to: null,
        limit: 10,
        after: null,
      },
      now,
    )
    expect(studioAdapter.list).toHaveBeenCalledTimes(1)
    expect(crawlAdapter.list).not.toHaveBeenCalled()
    expect(aiOfficeAdapter.list).not.toHaveBeenCalled()

    vi.clearAllMocks()

    // crawl source -> crawlAdapter
    await listJobs(
      {
        view: "running",
        source: "crawl",
        type: null,
        status: null,
        from: null,
        to: null,
        limit: 10,
        after: null,
      },
      now,
    )
    expect(studioAdapter.list).not.toHaveBeenCalled()
    expect(crawlAdapter.list).toHaveBeenCalledTimes(1)
    expect(aiOfficeAdapter.list).not.toHaveBeenCalled()

    vi.clearAllMocks()

    // ai-office source -> aiOfficeAdapter
    await listJobs(
      {
        view: "running",
        source: "ai-office",
        type: null,
        status: null,
        from: null,
        to: null,
        limit: 10,
        after: null,
      },
      now,
    )
    expect(studioAdapter.list).not.toHaveBeenCalled()
    expect(crawlAdapter.list).not.toHaveBeenCalled()
    expect(aiOfficeAdapter.list).toHaveBeenCalledTimes(1)
  })

  it("sets nextCursor only when more than limit rows were available and allows cursor round trip", async () => {
    const rows = [
      makeJobRow({ id: "job-3", startedAt: "2026-11-22T10:30:00.000Z" }),
      makeJobRow({ id: "job-2", startedAt: "2026-11-22T10:20:00.000Z" }),
      makeJobRow({ id: "job-1", startedAt: "2026-11-22T10:10:00.000Z" }),
    ]

    vi.mocked(studioAdapter.list).mockResolvedValue(rows)

    // With limit 2, 3 rows are available -> nextCursor must be set on job-2
    const page = await listJobs(
      {
        view: "running",
        source: "studio",
        type: null,
        status: null,
        from: null,
        to: null,
        limit: 2,
        after: null,
      },
      now,
    )

    expect(page.rows).toHaveLength(2)
    expect(page.rows[0]?.id).toBe("job-3")
    expect(page.rows[1]?.id).toBe("job-2")
    expect(page.nextCursor).not.toBeNull()

    const decoded = decodeCursor(page.nextCursor)
    expect(decoded).toEqual({
      t: "2026-11-22T10:20:00.000Z",
      id: "job-2",
    })

    // With limit 3, all 3 rows fit -> nextCursor is null
    const pageAll = await listJobs(
      {
        view: "running",
        source: "studio",
        type: null,
        status: null,
        from: null,
        to: null,
        limit: 3,
        after: null,
      },
      now,
    )
    expect(pageAll.rows).toHaveLength(3)
    expect(pageAll.nextCursor).toBeNull()
  })
})
