import { beforeEach, describe, expect, it, vi } from "vitest"
import { prisma } from "@/server/db"
import { studioAdapter } from "./studio"

vi.mock("@/server/db", () => ({
  prisma: {
    $queryRaw: vi.fn(),
  },
}))

describe("studioAdapter", () => {
  const now = new Date("2026-11-22T14:00:00.000Z")
  const mockedQueryRaw = vi.mocked(prisma.$queryRaw)

  beforeEach(() => {
    vi.clearAllMocks()
  })

  describe("mapping", () => {
    it("maps raw SQL rows into canonical JobRow objects", async () => {
      const rawCreatedAt = new Date("2026-11-22T13:50:00.000Z")
      const rawStartedAt = new Date("2026-11-22T13:52:00.000Z")
      const rawFinishedAt = new Date("2026-11-22T13:55:00.000Z")
      const rawHeartbeatAt = new Date("2026-11-22T13:54:00.000Z")

      mockedQueryRaw.mockResolvedValueOnce([
        {
          id: "job-1",
          type: "ai_script",
          lane: "studio-ai",
          status: "succeeded",
          attempts: 1,
          error: null,
          heartbeat_at: rawHeartbeatAt,
          started_at: rawStartedAt,
          finished_at: rawFinishedAt,
          created_at: rawCreatedAt,
          boss_job_id: "c8413b5e-0467-4d7a-8bfe-3004bb616782",
          video_id: "vid-123",
          boss_queue: "studio-ai",
          boss_state: "completed",
          video_name: "My Video Title",
        },
      ])

      const rows = await studioAdapter.list(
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

      expect(row.key).toBe("studio:job-1")
      expect(row.id).toBe("job-1")
      expect(row.source).toBe("studio")
      expect(row.type).toBe("ai_script")
      expect(row.title).toBe("AI script")
      expect(row.status).toBe("succeeded")
      expect(row.rawStatus).toBe("succeeded")
      expect(row.stale).toBeNull()
      expect(row.queue).toBe("studio-ai")
      expect(row.worker).toBe("worker-studio-ai")
      expect(row.progress).toBeNull()
      expect(row.attempts).toBe(1)
      expect(row.ai).toBeNull()
      expect(row.error).toBeNull()

      // Target
      expect(row.target).toEqual({
        label: "My Video Title",
        href: "/youtube/videos/vid-123",
      })

      // ISO dates
      expect(row.createdAt).toBe(rawCreatedAt.toISOString())
      expect(row.startedAt).toBe(rawStartedAt.toISOString())
      expect(row.finishedAt).toBe(rawFinishedAt.toISOString())
      expect(row.heartbeatAt).toBe(rawHeartbeatAt.toISOString())

      // Timing calculations
      // waitMs = 13:52:00 - 13:50:00 = 120,000 ms (2 mins)
      expect(row.waitMs).toBe(120_000)
      // durationMs = 13:55:00 - 13:52:00 = 180,000 ms (3 mins)
      expect(row.durationMs).toBe(180_000)
    })

    it("calculates waitMs and durationMs correctly for unstarted or running jobs", async () => {
      const createdAt = new Date("2026-11-22T13:50:00.000Z")
      const startedAt = new Date("2026-11-22T13:55:00.000Z")

      mockedQueryRaw.mockResolvedValueOnce([
        // Unstarted job
        {
          id: "job-queued",
          type: "ai_script",
          lane: "main",
          status: "queued",
          attempts: 0,
          error: null,
          heartbeat_at: null,
          started_at: null,
          finished_at: null,
          created_at: createdAt,
          boss_job_id: null,
          video_id: null,
          boss_queue: null,
          boss_state: null,
          video_name: null,
        },
        // Running job (no finishedAt)
        {
          id: "job-running",
          type: "ai_script",
          lane: "main",
          status: "running",
          attempts: 1,
          error: null,
          heartbeat_at: startedAt,
          started_at: startedAt,
          finished_at: null,
          created_at: createdAt,
          boss_job_id: null,
          video_id: null,
          boss_queue: null,
          boss_state: null,
          video_name: null,
        },
      ])

      const rows = await studioAdapter.list(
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

      const queued = rows.find((r) => r.id === "job-queued")
      // viewOf prunes "queued" from "running" view unless stale
      expect(queued).toBeUndefined()

      const running = rows.find((r) => r.id === "job-running")
      expect(running).toBeDefined()
      // waitMs = 13:55 - 13:50 = 300,000 ms
      expect(running?.waitMs).toBe(300_000)
      // durationMs = now (14:00) - 13:55 = 300,000 ms
      expect(running?.durationMs).toBe(300_000)
      expect(running?.target).toBeNull()
    })

    it("maps target href to null when video_name exists but video_id is null", async () => {
      mockedQueryRaw.mockResolvedValueOnce([
        {
          id: "job-1",
          type: "ai_script",
          lane: "main",
          status: "queued",
          attempts: 0,
          error: null,
          heartbeat_at: null,
          started_at: null,
          finished_at: null,
          created_at: new Date(),
          boss_job_id: null,
          video_id: null,
          boss_queue: null,
          boss_state: null,
          video_name: "Standalone Video",
        },
      ])

      const rows = await studioAdapter.list(
        {
          view: "queue",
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

      expect(rows[0]?.target).toEqual({
        label: "Standalone Video",
        href: null,
      })
    })
  })

  describe("truncation and redaction of error", () => {
    it("extracts only the first line of error, redacts secrets, and cuts to 300 characters", async () => {
      const secret = "sk-1234567890abcdef123456"
      const longTail = "x".repeat(350)
      const multiLineError = `Failed to invoke API with key ${secret} in lane main ${longTail}\nSecond line with stack trace\nThird line`

      mockedQueryRaw.mockResolvedValueOnce([
        {
          id: "job-err",
          type: "ai_script",
          lane: "main",
          status: "failed",
          attempts: 1,
          error: multiLineError,
          heartbeat_at: null,
          started_at: new Date(),
          finished_at: new Date(),
          created_at: new Date(),
          boss_job_id: null,
          video_id: null,
          boss_queue: null,
          boss_state: null,
          video_name: null,
        },
      ])

      const rows = await studioAdapter.list(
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

      const err = rows[0]?.error
      expect(err).toBeDefined()
      expect(err).not.toContain("\n")
      expect(err).not.toContain(secret)
      expect(err).toContain("sk-***REDACTED***")
      expect(err!.length).toBeLessThanOrEqual(300)
    })
  })

  describe("source derivation", () => {
    it("derives muse, tiktok, and studio sources from job type", async () => {
      mockedQueryRaw.mockResolvedValueOnce([
        {
          id: "job-muse",
          type: "muse_clips",
          lane: "studio-muse-clips",
          status: "running",
          attempts: 0,
          error: null,
          heartbeat_at: now,
          started_at: now,
          finished_at: null,
          created_at: now,
          boss_job_id: null,
          video_id: null,
          boss_queue: "studio-muse-clips",
          boss_state: "active",
          video_name: null,
        },
        {
          id: "job-tiktok",
          type: "tiktok_login",
          lane: "login",
          status: "running",
          attempts: 0,
          error: null,
          heartbeat_at: now,
          started_at: now,
          finished_at: null,
          created_at: now,
          boss_job_id: null,
          video_id: null,
          boss_queue: "login",
          boss_state: "active",
          video_name: null,
        },
        {
          id: "job-studio",
          type: "ai_script",
          lane: "main",
          status: "running",
          attempts: 0,
          error: null,
          heartbeat_at: now,
          started_at: now,
          finished_at: null,
          created_at: now,
          boss_job_id: null,
          video_id: null,
          boss_queue: null,
          boss_state: null,
          video_name: null,
        },
      ])

      const rows = await studioAdapter.list(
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

      expect(rows.find((r) => r.id === "job-muse")?.source).toBe("muse")
      expect(rows.find((r) => r.id === "job-tiktok")?.source).toBe("tiktok")
      expect(rows.find((r) => r.id === "job-studio")?.source).toBe("studio")
    })

    it("returns empty array immediately when source filter is crawl or ai-office", async () => {
      const crawlRows = await studioAdapter.list(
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
      expect(crawlRows).toEqual([])
      expect(mockedQueryRaw).not.toHaveBeenCalled()

      const aiOfficeRows = await studioAdapter.list(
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
      expect(aiOfficeRows).toEqual([])
      expect(mockedQueryRaw).not.toHaveBeenCalled()
    })
  })

  describe("non-uuid boss_job_id", () => {
    it("safely handles non-uuid boss_job_id and guards with regex in SQL join", async () => {
      mockedQueryRaw.mockResolvedValueOnce([
        {
          id: "job-non-uuid",
          type: "ai_script",
          lane: "main",
          status: "running",
          attempts: 0,
          error: null,
          heartbeat_at: now,
          started_at: now,
          finished_at: null,
          created_at: now,
          boss_job_id: "not-a-valid-uuid-string",
          video_id: null,
          boss_queue: null,
          boss_state: null,
          video_name: null,
        },
      ])

      const rows = await studioAdapter.list(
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

      expect(rows).toHaveLength(1)
      expect(rows[0]!.queue).toBe("main")
      expect(rows[0]!.worker).toBe("worker-main")

      // Inspect the raw SQL passed to prisma.$queryRaw
      const rawArg = mockedQueryRaw.mock.calls[0]![0] as unknown
      const sqlStrings = Array.isArray(rawArg)
        ? rawArg
        : (rawArg as { strings?: string[] })?.strings ?? []
      const fullSql = sqlStrings.join(" ")
      expect(fullSql).toContain("studio_jobs.boss_job_id ~ '^[0-9a-fA-F-]{36}$'")
      expect(fullSql).toContain("pgboss.job.id = studio_jobs.boss_job_id::uuid")
    })
  })

  describe("pagination and filtering", () => {
    it("returns at most limit + 1 rows ordered by compareRows", async () => {
      const t1 = new Date("2026-11-22T13:00:00.000Z")
      const t2 = new Date("2026-11-22T13:05:00.000Z")
      const t3 = new Date("2026-11-22T13:10:00.000Z")
      const t4 = new Date("2026-11-22T13:15:00.000Z")

      mockedQueryRaw.mockResolvedValueOnce([
        {
          id: "job-1",
          type: "ai_script",
          lane: "main",
          status: "queued",
          attempts: 0,
          error: null,
          heartbeat_at: null,
          started_at: null,
          finished_at: null,
          created_at: t1,
          boss_job_id: null,
          video_id: null,
          boss_queue: null,
          boss_state: null,
          video_name: null,
        },
        {
          id: "job-2",
          type: "ai_script",
          lane: "main",
          status: "queued",
          attempts: 0,
          error: null,
          heartbeat_at: null,
          started_at: null,
          finished_at: null,
          created_at: t2,
          boss_job_id: null,
          video_id: null,
          boss_queue: null,
          boss_state: null,
          video_name: null,
        },
        {
          id: "job-3",
          type: "ai_script",
          lane: "main",
          status: "queued",
          attempts: 0,
          error: null,
          heartbeat_at: null,
          started_at: null,
          finished_at: null,
          created_at: t3,
          boss_job_id: null,
          video_id: null,
          boss_queue: null,
          boss_state: null,
          video_name: null,
        },
        {
          id: "job-4",
          type: "ai_script",
          lane: "main",
          status: "queued",
          attempts: 0,
          error: null,
          heartbeat_at: null,
          started_at: null,
          finished_at: null,
          created_at: t4,
          boss_job_id: null,
          video_id: null,
          boss_queue: null,
          boss_state: null,
          video_name: null,
        },
      ])

      const rows = await studioAdapter.list(
        {
          view: "queue",
          source: null,
          type: null,
          status: null,
          from: null,
          to: null,
          limit: 2, // limit 2 -> returns at most 3
          after: null,
        },
        now,
      )

      expect(rows).toHaveLength(3)
      // Ordered descending: t4 (job-4), t3 (job-3), t2 (job-2)
      expect(rows[0]!.id).toBe("job-4")
      expect(rows[1]!.id).toBe("job-3")
      expect(rows[2]!.id).toBe("job-2")
    })

    it("filters out rows equal to or before after cursor", async () => {
      const t1 = new Date("2026-11-22T13:00:00.000Z")
      const t2 = new Date("2026-11-22T13:05:00.000Z")
      const t3 = new Date("2026-11-22T13:10:00.000Z")

      mockedQueryRaw.mockResolvedValueOnce([
        {
          id: "job-3",
          type: "ai_script",
          lane: "main",
          status: "queued",
          attempts: 0,
          error: null,
          heartbeat_at: null,
          started_at: null,
          finished_at: null,
          created_at: t3,
          boss_job_id: null,
          video_id: null,
          boss_queue: null,
          boss_state: null,
          video_name: null,
        },
        {
          id: "job-2",
          type: "ai_script",
          lane: "main",
          status: "queued",
          attempts: 0,
          error: null,
          heartbeat_at: null,
          started_at: null,
          finished_at: null,
          created_at: t2,
          boss_job_id: null,
          video_id: null,
          boss_queue: null,
          boss_state: null,
          video_name: null,
        },
        {
          id: "job-1",
          type: "ai_script",
          lane: "main",
          status: "queued",
          attempts: 0,
          error: null,
          heartbeat_at: null,
          started_at: null,
          finished_at: null,
          created_at: t1,
          boss_job_id: null,
          video_id: null,
          boss_queue: null,
          boss_state: null,
          video_name: null,
        },
      ])

      const rows = await studioAdapter.list(
        {
          view: "queue",
          source: null,
          type: null,
          status: null,
          from: null,
          to: null,
          limit: 10,
          after: {
            t: t2.toISOString(),
            id: "job-2",
          },
        },
        now,
      )

      // Rows strictly after (t2, job-2) in descending order: only job-1
      expect(rows).toHaveLength(1)
      expect(rows[0]!.id).toBe("job-1")
    })
  })
})
