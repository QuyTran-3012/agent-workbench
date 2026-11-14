import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import type { PrismaClient, StudioJob } from "@/generated/prisma/client"
import {
  runDemoRenderJob,
  startEphemeralClipServer,
} from "./render-job"

describe("startEphemeralClipServer", () => {
  let testDir: string
  let originalEnv: string | undefined
  const fileBytes = Buffer.from("test-clip-content-bytes-1234567890")

  const userId = "user-test"
  const videoId = "video-test"
  const sceneId = "scene-1"
  const clipId = "clip-1"
  const clipVersion = 1

  beforeEach(() => {
    originalEnv = process.env.STUDIO_STORAGE_DIR
    testDir = fs.mkdtempSync(path.join(os.tmpdir(), "clip-server-test-"))
    process.env.STUDIO_STORAGE_DIR = testDir

    const clipDir = path.join(
      testDir,
      "studio",
      userId,
      "videos",
      videoId,
      "clips",
      sceneId
    )
    fs.mkdirSync(clipDir, { recursive: true })
    fs.writeFileSync(path.join(clipDir, `${clipVersion}.mp4`), fileBytes)
  })

  afterEach(() => {
    if (originalEnv !== undefined) {
      process.env.STUDIO_STORAGE_DIR = originalEnv
    } else {
      delete process.env.STUDIO_STORAGE_DIR
    }
    fs.rmSync(testDir, { recursive: true, force: true })
  })

  it("serves clip with Range and full content, rejects unknown clips", async () => {
    const scenes = [
      {
        sceneId,
        position: 1,
        duration: 10,
        durationInFrames: 300,
        clipId,
        clipVersion,
        clipWidth: 1280,
        clipHeight: 720,
        dialogue: [],
      },
    ]

    const server = await startEphemeralClipServer(userId, videoId, scenes)
    expect(server.port).toBeGreaterThan(0)
    expect(server.baseUrl).toContain("127.0.0.1")

    try {
      // 1. Full GET
      const resFull = await fetch(`${server.baseUrl}/clips/${clipId}`)
      expect(resFull.status).toBe(200)
      expect(resFull.headers.get("Content-Type")).toBe("video/mp4")
      const text = await resFull.text()
      expect(text).toBe("test-clip-content-bytes-1234567890")

      // 2. Range GET
      const resRange = await fetch(`${server.baseUrl}/clips/${clipId}`, {
        headers: { Range: "bytes=0-8" },
      })
      expect(resRange.status).toBe(206)
      expect(resRange.headers.get("Content-Range")).toBe(`bytes 0-8/${fileBytes.length}`)
      const rangeText = await resRange.text()
      expect(rangeText).toBe("test-clip")

      // 3. Unknown clip -> 404
      const resUnknown = await fetch(`${server.baseUrl}/clips/unknown-id`)
      expect(resUnknown.status).toBe(404)
    } finally {
      await server.close()
    }
  })
})

describe("runDemoRenderJob error and cancel handling", () => {
  it("fails cleanly when payload is missing required fields", async () => {
    const updateJobMock = vi.fn().mockResolvedValue({})
    const executeRawMock = vi.fn().mockResolvedValue(1)

    const db = {
      studioJob: { update: updateJobMock },
      $executeRaw: executeRawMock,
    } as unknown as PrismaClient

    const job = {
      id: "job-1",
      userId: "user-1",
      payload: {},
    } as StudioJob

    await runDemoRenderJob({ db, job })

    expect(updateJobMock).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: "job-1" },
        data: expect.objectContaining({
          status: "failed",
          error: "MISSING_PAYLOAD_FIELDS",
        }),
      })
    )
  })

  it("handles cancelled job before rendering starts and cleans up", async () => {
    const updateJobMock = vi.fn().mockResolvedValue({})
    const updateDemoMock = vi.fn().mockResolvedValue({})
    const executeRawMock = vi.fn().mockResolvedValue(1)

    const db = {
      studioDemoRender: {
        findFirst: vi.fn().mockResolvedValue({ id: "demo-1", userId: "user-1" }),
        update: updateDemoMock,
      },
      studioVideoSnapshot: {
        findFirst: vi.fn().mockResolvedValue({
          id: "snap-1",
          userId: "user-1",
          videoId: "video-1",
          manifest: { version: 1, scenes: [] },
        }),
      },
      studioJob: {
        findUnique: vi.fn().mockResolvedValue({ cancelRequested: true, status: "queued" }),
        update: updateJobMock,
      },
      $executeRaw: executeRawMock,
    } as unknown as PrismaClient

    const job = {
      id: "job-cancel",
      userId: "user-1",
      payload: { demoRenderId: "demo-1", snapshotId: "snap-1" },
    } as unknown as StudioJob

    await runDemoRenderJob({ db, job })

    expect(updateDemoMock).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: "demo-1" },
        data: expect.objectContaining({ status: "cancelled" }),
      })
    )

    expect(updateJobMock).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: "job-cancel" },
        data: expect.objectContaining({ status: "cancelled" }),
      })
    )
  })

  it("cleans up temporary file and records error when render fails", async () => {
    const originalEnv = process.env.STUDIO_STORAGE_DIR
    const testDir = fs.mkdtempSync(path.join(os.tmpdir(), "render-job-fail-"))
    process.env.STUDIO_STORAGE_DIR = testDir

    try {
      const updateJobMock = vi.fn().mockResolvedValue({})
      const updateDemoMock = vi.fn().mockResolvedValue({})
      const executeRawMock = vi.fn().mockResolvedValue(1)

      const db = {
        studioDemoRender: {
          findFirst: vi.fn().mockResolvedValue({ id: "demo-fail", userId: "user-fail" }),
          update: updateDemoMock,
        },
        studioVideoSnapshot: {
          findFirst: vi.fn().mockResolvedValue({
            id: "snap-fail",
            userId: "user-fail",
            videoId: "video-fail",
            manifest: {
              version: 1,
              scenes: [
                {
                  sceneId: "s1",
                  position: 1,
                  durationInFrames: 30,
                  clipId: "c1",
                  clipVersion: 1,
                },
              ],
            },
          }),
        },
        studioJob: {
          findUnique: vi.fn().mockResolvedValue({ cancelRequested: false, status: "running" }),
          update: updateJobMock,
        },
        $executeRaw: executeRawMock,
      } as unknown as PrismaClient

      const job = {
        id: "job-fail",
        userId: "user-fail",
        payload: { demoRenderId: "demo-fail", snapshotId: "snap-fail" },
      } as unknown as StudioJob

      // Simulate temp file already created
      const tempPath = path.join(
        testDir,
        "studio",
        "user-fail",
        "videos",
        "video-fail",
        "temp",
        "job-fail.mp4"
      )
      fs.mkdirSync(path.dirname(tempPath), { recursive: true })
      fs.writeFileSync(tempPath, "temp-partial-video")

      await runDemoRenderJob({ db, job })

      // Verify temp file was cleaned up on error
      expect(fs.existsSync(tempPath)).toBe(false)

      expect(updateDemoMock).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: "demo-fail" },
          data: expect.objectContaining({ status: "failed" }),
        })
      )
    } finally {
      if (originalEnv !== undefined) {
        process.env.STUDIO_STORAGE_DIR = originalEnv
      } else {
        delete process.env.STUDIO_STORAGE_DIR
      }
      fs.rmSync(testDir, { recursive: true, force: true })
    }
  })

  it("cleans up finalFile so it is not orphaned if publish transaction fails", async () => {
    const originalEnv = process.env.STUDIO_STORAGE_DIR
    const testDir = fs.mkdtempSync(path.join(os.tmpdir(), "render-job-orphan-"))
    process.env.STUDIO_STORAGE_DIR = testDir

    try {
      const updateJobMock = vi.fn().mockResolvedValue({})
      const updateDemoMock = vi.fn().mockResolvedValue({})
      const executeRawMock = vi.fn().mockResolvedValue(1)

      const userId = "user-orphan"
      const videoId = "video-orphan"
      const jobId = "job-orphan"
      const demoId = "demo-orphan"
      const snapId = "snap-orphan"

      const tempPath = path.join(
        testDir,
        "studio",
        userId,
        "videos",
        videoId,
        "temp",
        `${jobId}.mp4`
      )
      const finalPath = path.join(
        testDir,
        "studio",
        userId,
        "videos",
        videoId,
        "demos",
        `${demoId}.mp4`
      )

      fs.mkdirSync(path.dirname(tempPath), { recursive: true })
      fs.writeFileSync(tempPath, "dummy-rendered-content-bytes")

      // Mock $transaction to simulate a failure during DB commit after file copy
      const transactionMock = vi.fn().mockImplementation(async (callback) => {
        // Run the callback to trigger copyFile, then throw a DB serialization/connection error
        const fakeTx = {
          $queryRaw: vi.fn().mockResolvedValue([{ id: jobId, status: "running", cancel_requested: false }]),
          studioDemoRender: { update: vi.fn().mockRejectedValue(new Error("DB_TRANSACTION_ROLLBACK")) },
          studioJob: { update: vi.fn() },
        }
        return await callback(fakeTx)
      })

      const db = {
        studioDemoRender: {
          findFirst: vi.fn().mockResolvedValue({ id: demoId, userId }),
          update: updateDemoMock,
        },
        studioVideoSnapshot: {
          findFirst: vi.fn().mockResolvedValue({
            id: snapId,
            userId,
            videoId,
            manifest: { version: 1, scenes: [], totalDurationMs: 5000 },
          }),
        },
        studioJob: {
          findUnique: vi.fn().mockResolvedValue({ cancelRequested: false, status: "running" }),
          update: updateJobMock,
          updateMany: updateJobMock,
        },
        $transaction: transactionMock,
        $executeRaw: executeRawMock,
      } as unknown as PrismaClient

      const job = {
        id: jobId,
        userId,
        payload: { demoRenderId: demoId, snapshotId: snapId },
      } as unknown as StudioJob

      const outcome = await runDemoRenderJob({ db, job })

      // 1. Result indicates failure, not success
      expect(outcome).toEqual(
        expect.objectContaining({ failed: true, error: expect.stringContaining("DB_TRANSACTION_ROLLBACK") })
      )

      // 2. Destination finalFile MUST NOT be orphaned
      expect(fs.existsSync(finalPath)).toBe(false)

      // 3. Temporary file cleaned up
      expect(fs.existsSync(tempPath)).toBe(false)

      // 4. DemoRender marked as failed in DB
      expect(updateDemoMock).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: demoId },
          data: expect.objectContaining({ status: "failed" }),
        })
      )
    } finally {
      if (originalEnv !== undefined) {
        process.env.STUDIO_STORAGE_DIR = originalEnv
      } else {
        delete process.env.STUDIO_STORAGE_DIR
      }
      fs.rmSync(testDir, { recursive: true, force: true })
    }
  })
})
