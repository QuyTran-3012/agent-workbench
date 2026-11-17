import { beforeEach, describe, expect, it, vi } from "vitest"
import type { PrismaClient } from "@/generated/prisma/client"
import {
  isPermanentError,
  extractErrorCode,
  processStudioAiJob,
} from "./studio-ai"
import type { Job, PgBoss } from "pg-boss"
import type { StudioAiJobPayload } from "@/server/job-queue/types"
import { reconcileStalledAiJobs } from "@/modules/studio/jobs"

vi.mock("@/modules/studio/ai-settings", () => ({
  getAiCredentials: vi.fn().mockResolvedValue({ baseUrl: "https://example.test", apiKey: "test", model: "gpt-5" }),
}))

describe("studio-ai unit tests", () => {
  it("marks a stale Studio job failed if its mapped queue job no longer exists", async () => {
    const updateMany = vi.fn().mockResolvedValue({ count: 1 })
    const db = { studioJob: { findMany: vi.fn().mockResolvedValue([{
      id: "job-1", bossJobId: "queue-1", executionToken: "attempt-1", cancelRequested: false,
    }]), updateMany } } as unknown as PrismaClient
    const boss = { getJobById: vi.fn().mockResolvedValue(null) } as unknown as PgBoss
    expect(await reconcileStalledAiJobs(db, boss)).toBe(1)
    expect(updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ id: "job-1", bossJobId: "queue-1", executionToken: "attempt-1" }),
      data: expect.objectContaining({ status: "failed", error: "QUEUE_MISSING" }),
    }))
  })
  describe("isPermanentError classification", () => {
    it("identifies permanent error codes correctly", () => {
      expect(isPermanentError({ code: "NO_AI_KEY" })).toBe(true)
      expect(isPermanentError({ code: "VIDEO_NOT_FOUND" })).toBe(true)
      expect(isPermanentError({ code: "INVALID_JOB" })).toBe(true)
      expect(isPermanentError({ code: "CANCELLED" })).toBe(true)
      expect(isPermanentError({ code: "STALE_EXECUTION" })).toBe(true)
      expect(isPermanentError({ code: "FORBIDDEN" })).toBe(true)
      expect(isPermanentError({ code: "UNAUTHORIZED" })).toBe(true)
      expect(isPermanentError({ code: "AI_BAD_JSON" })).toBe(true)
      expect(isPermanentError({ code: "AI_HTTP_400" })).toBe(true)
      expect(isPermanentError({ code: "AI_HTTP_401" })).toBe(true)
      expect(isPermanentError({ code: "AI_HTTP_403" })).toBe(true)
    })

    it("identifies permanent error messages correctly", () => {
      expect(isPermanentError(new Error("Invalid API key provided"))).toBe(true)
      expect(isPermanentError(new Error("HTTP 401 Unauthorized"))).toBe(true)
      expect(isPermanentError(new Error("HTTP 403 Forbidden access"))).toBe(true)
    })

    it("identifies transient errors correctly (should return false for isPermanent)", () => {
      expect(isPermanentError({ code: "RATE_LIMIT_429" })).toBe(false)
      expect(isPermanentError(new Error("connect ETIMEDOUT"))).toBe(false)
      expect(isPermanentError(new Error("socket hang up"))).toBe(false)
      expect(isPermanentError(new Error("503 Service Unavailable"))).toBe(false)
      expect(isPermanentError(new Error("500 Internal Server Error"))).toBe(false)
    })
  })

  describe("extractErrorCode", () => {
    it("extracts code property when present", () => {
      expect(extractErrorCode({ code: "CUSTOM_ERROR" })).toBe("CUSTOM_ERROR")
    })

    it("falls back to message or INTERNAL", () => {
      expect(extractErrorCode(new Error("Something broke"))).toBe("Something broke")
      expect(extractErrorCode("unknown")).toBe("INTERNAL")
    })
  })

  describe("processStudioAiJob fencing and lifecycle", () => {
    let mockDb: {
      studioJob: {
        findUnique: ReturnType<typeof vi.fn>
        updateMany: ReturnType<typeof vi.fn>
        update: ReturnType<typeof vi.fn>
      }
      studioVideo: {
        findUnique: ReturnType<typeof vi.fn>
        update: ReturnType<typeof vi.fn>
      }
      $transaction: ReturnType<typeof vi.fn>
      $executeRaw: ReturnType<typeof vi.fn>
    }
    let mockJob: Job<StudioAiJobPayload>

    beforeEach(() => {
      mockJob = {
        id: "boss-job-1",
        name: "studio-ai",
        retryCount: 0,
        data: {
          payloadVersion: 1,
          jobId: "studio-job-1",
          videoId: "video-1",
          task: "check",
          generationToken: "token-gen-1",
          createdAt: new Date().toISOString(),
        },
      } as unknown as Job<StudioAiJobPayload>

      mockDb = {
        studioJob: {
          findUnique: vi.fn(),
          updateMany: vi.fn().mockResolvedValue({ count: 1 }),
          update: vi.fn().mockResolvedValue({}),
        },
        studioVideo: {
          findUnique: vi.fn(),
          update: vi.fn().mockResolvedValue({}),
        },
        $transaction: vi.fn(async (cb) => cb(mockDb)),
        $executeRaw: vi.fn().mockResolvedValue(1),
      }
    })

    it("drops execution if job is already cancelled", async () => {
      mockDb.studioJob.findUnique.mockResolvedValue({
        id: "studio-job-1",
        status: "cancelled",
        cancelRequested: true,
        executionToken: "token-gen-1",
        attempts: 0,
      })

      await processStudioAiJob(mockJob, mockDb as unknown as PrismaClient)

      // Không chuyển sang running
      expect(mockDb.studioJob.update).not.toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ status: "running" }),
        })
      )
    })

    it("drops stale execution attempt when job already succeeded", async () => {
      mockDb.studioJob.findUnique.mockResolvedValue({
        id: "studio-job-1",
        status: "succeeded",
        cancelRequested: false,
        executionToken: "token-gen-1",
        attempts: 1,
      })

      await processStudioAiJob(mockJob, mockDb as unknown as PrismaClient)

      // Must not transition to running
      expect(mockDb.studioJob.update).not.toHaveBeenCalled()
    })

    it("does not claim an obsolete pg-boss job after the mapping changes", async () => {
      mockDb.studioJob.findUnique.mockResolvedValue({
        id: "studio-job-1", status: "running", cancelRequested: false,
        executionToken: "new-attempt", bossJobId: "new-boss-job", attempts: 1,
      })
      await processStudioAiJob(mockJob, mockDb as unknown as PrismaClient)
      expect(mockDb.studioJob.update).not.toHaveBeenCalled()
    })

    it("transitions job to running with incremented attempts on claim", async () => {
      mockDb.studioJob.findUnique.mockResolvedValue({
        id: "studio-job-1",
        userId: "user-1",
        videoId: null,
        status: "queued",
        cancelRequested: false,
        executionToken: "token-gen-1",
        bossJobId: "boss-job-1",
        attempts: 0,
        payload: {},
      })

      // Giả lập finishJob trả về ok
      mockDb.studioJob.updateMany.mockResolvedValue({ count: 1 })

      await processStudioAiJob(mockJob, mockDb as unknown as PrismaClient, {
        boss: { complete: vi.fn().mockResolvedValue({ affected: 1 }) } as unknown as PgBoss,
        fetchImpl: vi.fn().mockResolvedValue({
          ok: true,
          json: async () => ({ data: [{ id: "gpt-5" }] }),
        }) as unknown as typeof fetch,
      })

      expect(mockDb.studioJob.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: "studio-job-1" },
          data: expect.objectContaining({
            status: "running",
            attempts: { increment: 1 },
          }),
        })
      )
    })
  })
})
