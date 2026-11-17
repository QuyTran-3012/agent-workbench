import { beforeEach, describe, expect, it, vi } from "vitest"
import type { PrismaClient } from "@/generated/prisma/client"
import {
  isPermanentError,
  extractErrorCode,
  processStudioMuseSessionJob,
} from "./studio-muse-session"
import type { Job, PgBoss } from "pg-boss"
import type { StudioMuseSessionJobPayload } from "@/server/job-queue/types"
import { reconcileStalledMuseSessionJobs } from "@/modules/studio/jobs"

describe("studio-muse-session unit tests", () => {
  describe("isPermanentError classification", () => {
    it("identifies permanent error codes correctly", () => {
      expect(isPermanentError({ code: "NOT_FOUND" })).toBe(true)
      expect(isPermanentError({ code: "INVALID_JOB" })).toBe(true)
      expect(isPermanentError({ code: "CANCELLED" })).toBe(true)
      expect(isPermanentError({ code: "STALE_EXECUTION" })).toBe(true)
      expect(isPermanentError({ code: "FORBIDDEN" })).toBe(true)
      expect(isPermanentError({ code: "UNAUTHORIZED" })).toBe(true)
      expect(isPermanentError({ code: "UNKNOWN_ACTION" })).toBe(true)
    })

    it("identifies permanent error messages correctly", () => {
      expect(isPermanentError(new Error("Account not found"))).toBe(true)
      expect(isPermanentError(new Error("HTTP 401 Unauthorized"))).toBe(true)
      expect(isPermanentError(new Error("HTTP 403 Forbidden access"))).toBe(true)
    })

    it("identifies transient errors correctly (returns false so pg-boss retries)", () => {
      expect(isPermanentError({ code: "PROFILE_BUSY" })).toBe(false)
      expect(isPermanentError({ code: "ACCOUNT_BUSY" })).toBe(false)
      expect(isPermanentError(new Error("connect ETIMEDOUT"))).toBe(false)
      expect(isPermanentError(new Error("socket hang up"))).toBe(false)
      expect(isPermanentError(new Error("Chrome process crashed"))).toBe(false)
    })
  })

  describe("extractErrorCode", () => {
    it("extracts code property when present", () => {
      expect(extractErrorCode({ code: "PROFILE_BUSY" })).toBe("PROFILE_BUSY")
    })

    it("falls back to message or INTERNAL", () => {
      expect(extractErrorCode(new Error("Browser timeout"))).toBe("Browser timeout")
      expect(extractErrorCode("unknown")).toBe("INTERNAL")
    })
  })

  describe("reconcileStalledMuseSessionJobs", () => {
    it("marks stalled session job failed and releases profile lock if mapped queue job is missing", async () => {
      const updateMany = vi.fn().mockResolvedValue({ count: 1 })
      const executeRaw = vi.fn().mockResolvedValue(1)
      const db = {
        studioJob: {
          findMany: vi.fn().mockResolvedValue([
            {
              id: "session-job-1",
              bossJobId: "queue-session-1",
              executionToken: "attempt-1",
              cancelRequested: false,
            },
          ]),
          updateMany,
        },
        $executeRaw: executeRaw,
      } as unknown as PrismaClient
      const boss = { getJobById: vi.fn().mockResolvedValue(null) } as unknown as PgBoss

      const count = await reconcileStalledMuseSessionJobs(db, boss)
      expect(count).toBe(1)
      expect(updateMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            id: "session-job-1",
            bossJobId: "queue-session-1",
            executionToken: "attempt-1",
          }),
          data: expect.objectContaining({ status: "failed", error: "QUEUE_MISSING" }),
        })
      )
      expect(executeRaw).toHaveBeenCalled()
    })
  })

  describe("processStudioMuseSessionJob fencing and lifecycle", () => {
    let mockDb: {
      studioJob: {
        findUnique: ReturnType<typeof vi.fn>
        updateMany: ReturnType<typeof vi.fn>
        update: ReturnType<typeof vi.fn>
      }
      studioMuseAccount: {
        findFirst: ReturnType<typeof vi.fn>
        update: ReturnType<typeof vi.fn>
      }
      $transaction: ReturnType<typeof vi.fn>
      $executeRaw: ReturnType<typeof vi.fn>
    }
    let mockJob: Job<StudioMuseSessionJobPayload>

    beforeEach(() => {
      mockJob = {
        id: "boss-session-1",
        name: "studio-muse-session",
        retryCount: 0,
        data: {
          payloadVersion: 1,
          jobId: "job-session-1",
          accountId: "acc-1",
          action: "check",
          generationToken: "token-gen-1",
          createdAt: new Date().toISOString(),
        },
      } as unknown as Job<StudioMuseSessionJobPayload>

      mockDb = {
        studioJob: {
          findUnique: vi.fn(),
          updateMany: vi.fn().mockResolvedValue({ count: 1 }),
          update: vi.fn().mockResolvedValue({}),
        },
        studioMuseAccount: {
          findFirst: vi.fn().mockResolvedValue({ id: "acc-1", userId: "user-1" }),
          update: vi.fn().mockResolvedValue({}),
        },
        $transaction: vi.fn(async (cb) => cb(mockDb)),
        $executeRaw: vi.fn().mockResolvedValue(1),
      }
    })

    it("drops execution if job is already cancelled", async () => {
      mockDb.studioJob.findUnique.mockResolvedValue({
        id: "job-session-1",
        status: "cancelled",
        cancelRequested: true,
        executionToken: "token-gen-1",
        attempts: 0,
      })

      const status = await processStudioMuseSessionJob(
        mockJob,
        mockDb as unknown as PrismaClient
      )
      expect(status).toBe("completed")
      expect(mockDb.studioJob.update).not.toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ status: "running" }),
        })
      )
    })

    it("drops stale execution attempt when job already succeeded", async () => {
      mockDb.studioJob.findUnique.mockResolvedValue({
        id: "job-session-1",
        status: "succeeded",
        cancelRequested: false,
        executionToken: "token-gen-1",
        bossJobId: "boss-session-1",
        bossRetryCount: 0,
        attempts: 1,
      })

      const status = await processStudioMuseSessionJob(
        mockJob,
        mockDb as unknown as PrismaClient
      )
      expect(status).toBe("completed")
      expect(mockDb.studioJob.update).not.toHaveBeenCalled()
    })

    it("does not claim an obsolete pg-boss job after mapping changes", async () => {
      mockDb.studioJob.findUnique.mockResolvedValue({
        id: "job-session-1",
        status: "running",
        cancelRequested: false,
        executionToken: "new-token",
        bossJobId: "different-boss-job",
        attempts: 1,
      })

      const status = await processStudioMuseSessionJob(
        mockJob,
        mockDb as unknown as PrismaClient
      )
      expect(status).toBe("completed")
      expect(mockDb.studioJob.update).not.toHaveBeenCalled()
    })

    it("transitions job to running and completes atomically on success", async () => {
      let currentJob = {
        id: "job-session-1",
        userId: "user-1",
        status: "queued",
        cancelRequested: false,
        executionToken: "token-gen-1",
        bossJobId: "boss-session-1",
        bossRetryCount: -1,
        attempts: 0,
      }
      mockDb.studioJob.findUnique.mockImplementation(async () => currentJob)
      mockDb.studioJob.update.mockImplementation(async ({ data }) => {
        currentJob = { ...currentJob, ...data }
        return currentJob
      })

      const mockBrowser = {
        check: vi.fn().mockResolvedValue("ok"),
        login: vi.fn(),
        open: vi.fn(),
      }

      const status = await processStudioMuseSessionJob(
        mockJob,
        mockDb as unknown as PrismaClient,
        {
          browser: mockBrowser as unknown as import("@/modules/studio/muse/types").MuseBrowser,
          boss: { complete: vi.fn().mockResolvedValue({ affected: 1 }) } as unknown as PgBoss,
        }
      )

      expect(status).toBe("completed")
      expect(mockDb.studioJob.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: "job-session-1" },
          data: expect.objectContaining({
            status: "running",
            attempts: { increment: 1 },
          }),
        })
      )
    })

    it("throws PROFILE_BUSY as transient retryable error so pg-boss will backoff and retry", async () => {
      let currentJob = {
        id: "job-session-1",
        userId: "user-1",
        status: "queued",
        cancelRequested: false,
        executionToken: "token-gen-1",
        bossJobId: "boss-session-1",
        bossRetryCount: -1,
        attempts: 0,
      }
      mockDb.studioJob.findUnique.mockImplementation(async () => currentJob)
      mockDb.studioJob.update.mockImplementation(async ({ data }) => {
        currentJob = { ...currentJob, ...data }
        return currentJob
      })

      // Giả lập acquireProfile thất bại (tài khoản đang bận)
      mockDb.$executeRaw.mockResolvedValue(0)

      const mockBrowser = {
        check: vi.fn(),
        login: vi.fn(),
        open: vi.fn(),
      }

      await expect(
        processStudioMuseSessionJob(
          mockJob,
          mockDb as unknown as PrismaClient,
          {
            browser: mockBrowser as unknown as import("@/modules/studio/muse/types").MuseBrowser,
            acquireMaxWaitMs: 10,
          }
        )
      ).rejects.toMatchObject({ code: "PROFILE_BUSY" })
    })
  })
})
