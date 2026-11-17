import { beforeEach, describe, expect, it, vi } from "vitest"
import type { PrismaClient } from "@/generated/prisma/client"
import {
  isPermanentError,
  extractErrorCode,
  processStudioMuseClipsJob,
} from "./studio-muse-clips"
import type { Job, PgBoss } from "pg-boss"
import type { StudioMuseClipsJobPayload } from "@/server/job-queue/types"
import { reconcileStalledMuseClipsJobs } from "@/modules/studio/jobs"

describe("studio-muse-clips unit tests", () => {
  describe("isPermanentError classification", () => {
    it("identifies permanent error codes correctly", () => {
      expect(isPermanentError({ code: "NOT_FOUND" })).toBe(true)
      expect(isPermanentError({ code: "NO_MUSE_ACCOUNT" })).toBe(true)
      expect(isPermanentError({ code: "DELIVERY_NOT_CONFIRMED" })).toBe(true)
      expect(isPermanentError({ code: "INVALID_JOB" })).toBe(true)
      expect(isPermanentError({ code: "CANCELLED" })).toBe(true)
      expect(isPermanentError({ code: "STALE_EXECUTION" })).toBe(true)
      expect(isPermanentError({ code: "FORBIDDEN" })).toBe(true)
      expect(isPermanentError({ code: "UNAUTHORIZED" })).toBe(true)
      expect(isPermanentError({ code: "VIDEO_NOT_FOUND" })).toBe(true)
      expect(isPermanentError({ code: "ALL_ACCOUNTS_FAILED" })).toBe(true)
    })

    it("identifies permanent error messages correctly", () => {
      expect(isPermanentError(new Error("Video not found"))).toBe(true)
      expect(isPermanentError(new Error("No muse account configured"))).toBe(true)
      expect(isPermanentError(new Error("DELIVERY_NOT_CONFIRMED"))).toBe(true)
    })

    it("identifies transient errors correctly (returns false so pg-boss retries)", () => {
      expect(isPermanentError({ code: "ACCOUNT_BUSY" })).toBe(false)
      expect(isPermanentError({ code: "PROFILE_BUSY" })).toBe(false)
      expect(isPermanentError({ code: "ALL_ACCOUNTS_BUSY" })).toBe(false)
      expect(isPermanentError({ code: "VIDEO_BUSY" })).toBe(false)
      expect(isPermanentError(new Error("connect ETIMEDOUT"))).toBe(false)
      expect(isPermanentError(new Error("socket hang up"))).toBe(false)
    })
  })

  describe("extractErrorCode", () => {
    it("extracts code property when present", () => {
      expect(extractErrorCode({ code: "ACCOUNT_BUSY" })).toBe("ACCOUNT_BUSY")
    })

    it("falls back to message or INTERNAL", () => {
      expect(extractErrorCode(new Error("Render timeout"))).toBe("Render timeout")
      expect(extractErrorCode("unknown")).toBe("INTERNAL")
    })
  })

  describe("reconcileStalledMuseClipsJobs", () => {
    it("marks stalled clips job failed, releases profile, and restores video status if queue job is missing", async () => {
      const updateMany = vi.fn().mockResolvedValue({ count: 1 })
      const executeRaw = vi.fn().mockResolvedValue(1)
      const videoUpdateMany = vi.fn().mockResolvedValue({ count: 1 })
      const db = {
        studioJob: {
          findMany: vi.fn().mockResolvedValue([
            {
              id: "clips-job-1",
              bossJobId: "queue-clips-1",
              executionToken: "attempt-1",
              videoId: "video-1",
              cancelRequested: false,
            },
          ]),
          updateMany,
        },
        studioVideo: {
          updateMany: videoUpdateMany,
        },
        $executeRaw: executeRaw,
      } as unknown as PrismaClient
      const boss = { getJobById: vi.fn().mockResolvedValue(null) } as unknown as PgBoss

      const count = await reconcileStalledMuseClipsJobs(db, boss)
      expect(count).toBe(1)
      expect(updateMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            id: "clips-job-1",
            bossJobId: "queue-clips-1",
            executionToken: "attempt-1",
          }),
          data: expect.objectContaining({ status: "failed", error: "QUEUE_MISSING" }),
        })
      )
      expect(executeRaw).toHaveBeenCalled()
      expect(videoUpdateMany).toHaveBeenCalledWith({
        where: { id: "video-1", status: "generating_clips" },
        data: { status: "awaiting_review" },
      })
    })
  })

  describe("processStudioMuseClipsJob fencing, mutual exclusion and lifecycle", () => {
    let mockDb: {
      studioJob: {
        findUnique: ReturnType<typeof vi.fn>
        findFirst: ReturnType<typeof vi.fn>
        updateMany: ReturnType<typeof vi.fn>
        update: ReturnType<typeof vi.fn>
      }
      studioVideo: {
        findFirst: ReturnType<typeof vi.fn>
        updateMany: ReturnType<typeof vi.fn>
        update: ReturnType<typeof vi.fn>
      }
      studioAiSettings: {
        findUnique: ReturnType<typeof vi.fn>
      }
      studioLibraryItem: {
        findMany: ReturnType<typeof vi.fn>
      }
      studioMuseAccount: {
        findMany: ReturnType<typeof vi.fn>
        update: ReturnType<typeof vi.fn>
      }
      studioClip: {
        findMany: ReturnType<typeof vi.fn>
      }
      $transaction: ReturnType<typeof vi.fn>
      $executeRaw: ReturnType<typeof vi.fn>
    }
    let mockJob: Job<StudioMuseClipsJobPayload>

    beforeEach(() => {
      mockJob = {
        id: "boss-clips-1",
        name: "studio-muse-clips",
        retryCount: 0,
        data: {
          payloadVersion: 1,
          jobId: "job-clips-1",
          videoId: "video-1",
          generationToken: "token-gen-1",
          createdAt: new Date().toISOString(),
        },
      } as unknown as Job<StudioMuseClipsJobPayload>

      mockDb = {
        studioJob: {
          findUnique: vi.fn(),
          findFirst: vi.fn().mockResolvedValue(null),
          updateMany: vi.fn().mockResolvedValue({ count: 1 }),
          update: vi.fn().mockResolvedValue({}),
        },
        studioVideo: {
          findFirst: vi.fn().mockResolvedValue({
            id: "video-1",
            userId: "user-1",
            name: "Video 1",
            scenes: [],
          }),
          updateMany: vi.fn().mockResolvedValue({ count: 1 }),
          update: vi.fn().mockResolvedValue({}),
        },
        studioAiSettings: {
          findUnique: vi.fn().mockResolvedValue({ clipTimeoutSec: 180, museBrowserHidden: true }),
        },
        studioLibraryItem: {
          findMany: vi.fn().mockResolvedValue([]),
        },
        studioMuseAccount: {
          findMany: vi.fn().mockResolvedValue([
            { id: "acc-1", userId: "user-1", name: "Account 1", sessionState: "ok", position: 0 },
          ]),
          update: vi.fn().mockResolvedValue({}),
        },
        studioClip: {
          findMany: vi.fn().mockResolvedValue([]),
        },
        $transaction: vi.fn(async (cb) => cb(mockDb)),
        $executeRaw: vi.fn().mockResolvedValue(1),
      }
    })

    it("drops execution if job is already cancelled", async () => {
      mockDb.studioJob.findUnique.mockResolvedValue({
        id: "job-clips-1",
        status: "cancelled",
        cancelRequested: true,
        executionToken: "token-gen-1",
        attempts: 0,
      })

      const status = await processStudioMuseClipsJob(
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

    it("drops stale execution attempt when job already completed", async () => {
      mockDb.studioJob.findUnique.mockResolvedValue({
        id: "job-clips-1",
        status: "succeeded",
        cancelRequested: false,
        executionToken: "token-gen-1",
        bossJobId: "boss-clips-1",
        bossRetryCount: 0,
        attempts: 1,
      })

      const status = await processStudioMuseClipsJob(
        mockJob,
        mockDb as unknown as PrismaClient
      )
      expect(status).toBe("completed")
      expect(mockDb.studioJob.update).not.toHaveBeenCalled()
    })

    it("does not claim an obsolete pg-boss job after mapping changes", async () => {
      mockDb.studioJob.findUnique.mockResolvedValue({
        id: "job-clips-1",
        status: "running",
        cancelRequested: false,
        executionToken: "new-token",
        bossJobId: "different-boss-job",
        attempts: 1,
      })

      const status = await processStudioMuseClipsJob(
        mockJob,
        mockDb as unknown as PrismaClient
      )
      expect(status).toBe("completed")
      expect(mockDb.studioJob.update).not.toHaveBeenCalled()
    })

    it("yields with retryable VIDEO_BUSY error when another mutating job is running for the same video", async () => {
      mockDb.studioJob.findUnique.mockResolvedValue({
        id: "job-clips-1",
        videoId: "video-1",
        userId: "user-1",
        status: "queued",
        cancelRequested: false,
        executionToken: "token-gen-1",
        bossJobId: "boss-clips-1",
        bossRetryCount: -1,
        attempts: 0,
        createdAt: new Date(),
      })

      // Another job is already running for video-1
      mockDb.studioJob.findFirst.mockResolvedValue({
        id: "other-job-running",
        videoId: "video-1",
        status: "running",
        type: "muse_clips",
      })

      await expect(
        processStudioMuseClipsJob(
          mockJob,
          mockDb as unknown as PrismaClient
        )
      ).rejects.toMatchObject({ code: "VIDEO_BUSY" })

      // Job 1 did not claim or transition to running
      expect(mockDb.studioJob.update).not.toHaveBeenCalled()
    })

    it("transitions job to running and completes atomically on success", async () => {
      let currentJob = {
        id: "job-clips-1",
        videoId: "video-1",
        userId: "user-1",
        status: "queued",
        cancelRequested: false,
        executionToken: "token-gen-1",
        bossJobId: "boss-clips-1",
        bossRetryCount: -1,
        attempts: 0,
        createdAt: new Date(),
      }
      mockDb.studioJob.findUnique.mockImplementation(async () => currentJob)
      mockDb.studioJob.update.mockImplementation(async ({ data }) => {
        currentJob = { ...currentJob, ...data }
        return currentJob
      })

      const mockBrowser = {
        open: vi.fn(),
        login: vi.fn(),
        check: vi.fn(),
      }

      const status = await processStudioMuseClipsJob(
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
          where: { id: "job-clips-1" },
          data: expect.objectContaining({
            status: "running",
            attempts: { increment: 1 },
          }),
        })
      )
      expect(mockDb.studioVideo.updateMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: "video-1" },
          data: expect.objectContaining({
            status: "generating_clips",
          }),
        })
      )
    })
  })
})
