import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import type { PrismaClient, StudioJob } from "@/generated/prisma/client"
import {
  runDemoRenderJob,
  startEphemeralClipServer,
} from "./render-job"

const mockBundle = vi.fn().mockResolvedValue("/mock/bundle/entry")
const mockSelectComposition = vi.fn().mockResolvedValue({
  id: "muse-stitched-scenes",
  durationInFrames: 300,
  width: 1280,
  height: 720,
  fps: 30,
})
const mockRenderMedia = vi.fn().mockImplementation(async ({ outputLocation }: { outputLocation: string }) => {
  await fs.promises.mkdir(path.dirname(outputLocation), { recursive: true })
  await fs.promises.writeFile(outputLocation, "dummy-rendered-content-bytes")
})
const mockMakeCancelSignal = vi.fn().mockReturnValue({
  cancelSignal: {},
  cancel: vi.fn(),
})

vi.mock("@remotion/bundler", () => ({
  bundle: (...args: unknown[]) => mockBundle(...args),
}))

vi.mock("@remotion/renderer", () => ({
  makeCancelSignal: (...args: unknown[]) => mockMakeCancelSignal(...args),
  selectComposition: (...args: unknown[]) => mockSelectComposition(...args),
  renderMedia: (...args: unknown[]) => mockRenderMedia(...args),
}))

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
        captions: [],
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

  it("serves audio assets with Range and full content, rejects unknown assets", async () => {
    const assetId = "audio-asset-1"
    const audioBytes = Buffer.from("audio-data-bytes-abcdefghij")
    const assetFilePath = path.join(testDir, "studio", userId, "library", assetId)
    fs.mkdirSync(path.dirname(assetFilePath), { recursive: true })
    fs.writeFileSync(assetFilePath, audioBytes)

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
        captions: [],
        audioAssetId: assetId,
        audioOffsetMs: 500,
      },
    ]

    const server = await startEphemeralClipServer(userId, videoId, scenes)
    try {
      // 1. Full audio GET
      const resFull = await fetch(`${server.baseUrl}/assets/${assetId}`)
      expect(resFull.status).toBe(200)
      expect(resFull.headers.get("Content-Type")).toBe("audio/mpeg")
      const text = await resFull.text()
      expect(text).toBe("audio-data-bytes-abcdefghij")

      // 2. Range audio GET
      const resRange = await fetch(`${server.baseUrl}/assets/${assetId}`, {
        headers: { Range: "bytes=0-9" },
      })
      expect(resRange.status).toBe(206)
      expect(resRange.headers.get("Content-Range")).toBe(`bytes 0-9/${audioBytes.length}`)
      const rangeText = await resRange.text()
      expect(rangeText).toBe("audio-data")

      // 3. Unknown asset -> 404
      const resUnknown = await fetch(`${server.baseUrl}/assets/unknown-asset`)
      expect(resUnknown.status).toBe(404)
    } finally {
      await server.close()
    }
  })

  it("serves music/extra assets provided in extraAssetIds", async () => {
    const musicAssetId = "music-asset-1"
    const musicBytes = Buffer.from("music-file-bytes-1234567890")
    const assetDir = path.join(testDir, "studio", userId, "library", musicAssetId)
    await fs.promises.mkdir(path.dirname(assetDir), { recursive: true })
    await fs.promises.writeFile(assetDir, musicBytes)

    const server = await startEphemeralClipServer(
      userId,
      videoId,
      [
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
          captions: [],
        },
      ],
      [musicAssetId]
    )

    try {
      const res = await fetch(`${server.baseUrl}/assets/${musicAssetId}`)
      expect(res.status).toBe(200)
      const text = await res.text()
      expect(text).toBe("music-file-bytes-1234567890")
    } finally {
      await server.close()
    }
  })
})

describe("runDemoRenderJob error and cancel handling", () => {
  beforeEach(() => {
    mockBundle.mockClear()
    mockSelectComposition.mockClear()
    mockMakeCancelSignal.mockClear()
    mockRenderMedia.mockReset()
    mockRenderMedia.mockImplementation(async ({ outputLocation }: { outputLocation: string }) => {
      await fs.promises.mkdir(path.dirname(outputLocation), { recursive: true })
      await fs.promises.writeFile(outputLocation, "dummy-rendered-content-bytes")
    })
  })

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
      mockRenderMedia.mockRejectedValueOnce(new Error("REMOTION_RENDER_CRASH"))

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

      let copyCompletedBeforeDbError = false
      const copyFileSpy = vi.spyOn(fs.promises, "copyFile")

      // Mock $transaction to simulate a failure during DB commit after file copy
      const transactionMock = vi.fn().mockImplementation(async (callback) => {
        const fakeTx = {
          $queryRaw: vi.fn().mockResolvedValue([{ id: jobId, status: "running", cancel_requested: false }]),
          studioDemoRender: {
            update: vi.fn().mockImplementation(async () => {
              // Confirm that copyFile has already created finalPath on disk before this DB error
              if (fs.existsSync(finalPath)) {
                copyCompletedBeforeDbError = true
              }
              throw new Error("DB_TRANSACTION_ROLLBACK")
            }),
          },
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
            manifest: { version: 1, scenes: [], totalDurationMs: 5000, width: 1280, height: 720, fps: 30 },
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

      // Verify transaction and copy were explicitly invoked
      expect(transactionMock).toHaveBeenCalledTimes(1)
      expect(copyFileSpy).toHaveBeenCalledWith(tempPath, finalPath)
      expect(copyCompletedBeforeDbError).toBe(true)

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

      copyFileSpy.mockRestore()
    } finally {
      if (originalEnv !== undefined) {
        process.env.STUDIO_STORAGE_DIR = originalEnv
      } else {
        delete process.env.STUDIO_STORAGE_DIR
      }
      fs.rmSync(testDir, { recursive: true, force: true })
    }
  })

  it("preserves published video and marks demo completed/job succeeded even if post-commit appendLog fails", async () => {
    const originalEnv = process.env.STUDIO_STORAGE_DIR
    const testDir = fs.mkdtempSync(path.join(os.tmpdir(), "render-job-postlog-"))
    process.env.STUDIO_STORAGE_DIR = testDir

    try {
      const updateJobMock = vi.fn().mockResolvedValue({})
      const updateDemoMock = vi.fn().mockResolvedValue({})

      const userId = "user-postlog"
      const videoId = "video-postlog"
      const jobId = "job-postlog"
      const demoId = "demo-postlog"
      const snapId = "snap-postlog"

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

      let failLogs = false
      const executeRawMock = vi.fn().mockImplementation(async () => {
        if (failLogs) {
          throw new Error("DB_LOG_APPEND_FAILED")
        }
        return 1
      })

      const copyFileSpy = vi.spyOn(fs.promises, "copyFile")

      // Mock $transaction to succeed and commit
      const transactionMock = vi.fn().mockImplementation(async (callback) => {
        const fakeTx = {
          $queryRaw: vi.fn().mockResolvedValue([{ id: jobId, status: "running", cancel_requested: false }]),
          studioDemoRender: { update: updateDemoMock },
          studioVideo: { updateMany: vi.fn() },
          studioJob: { update: updateJobMock },
        }
        const result = await callback(fakeTx)
        // Set flag right after transaction succeeds to simulate post-commit appendLog failure
        failLogs = true
        return result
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
            manifest: { version: 1, scenes: [], totalDurationMs: 6000, width: 1280, height: 720, fps: 30 },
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

      // 1. Transaction and copy were executed
      expect(transactionMock).toHaveBeenCalledTimes(1)
      expect(copyFileSpy).toHaveBeenCalledWith(tempPath, finalPath)

      // 2. Video đã công bố vẫn tồn tại
      expect(fs.existsSync(finalPath)).toBe(true)
      expect(fs.readFileSync(finalPath, "utf-8")).toBe("dummy-rendered-content-bytes")

      // 3. File tạm đã được dọn
      expect(fs.existsSync(tempPath)).toBe(false)

      // 4. Demo vẫn completed và job vẫn succeeded (không bị chuyển sang failed)
      expect(updateDemoMock).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: demoId },
          data: expect.objectContaining({
            status: "completed",
            filePath: finalPath,
            durationSeconds: 6,
          }),
        })
      )
      expect(updateDemoMock).not.toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ status: "failed" }),
        })
      )

      expect(updateJobMock).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: jobId },
          data: expect.objectContaining({
            status: "succeeded",
          }),
        })
      )
      expect(updateJobMock).not.toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ status: "failed" }),
        })
      )

      // 5. Outcome trả về kết quả thành công
      expect(outcome).toEqual(
        expect.objectContaining({
          demoRenderId: demoId,
          sizeBytes: expect.any(Number),
          durationSeconds: 6,
        })
      )
      expect(outcome).not.toHaveProperty("failed")
      expect(outcome).not.toHaveProperty("cancelled")

      copyFileSpy.mockRestore()
    } finally {
      if (originalEnv !== undefined) {
        process.env.STUDIO_STORAGE_DIR = originalEnv
      } else {
        delete process.env.STUDIO_STORAGE_DIR
      }
      fs.rmSync(testDir, { recursive: true, force: true })
    }
  })

  it("cleans up partial destination file and marks demo/job failed without affecting original clips or other demos when copyFile fails midway", async () => {
    const originalEnv = process.env.STUDIO_STORAGE_DIR
    const testDir = fs.mkdtempSync(path.join(os.tmpdir(), "render-job-partial-"))
    process.env.STUDIO_STORAGE_DIR = testDir

    try {
      const updateJobMock = vi.fn().mockResolvedValue({})
      const updateDemoMock = vi.fn().mockResolvedValue({})
      const executeRawMock = vi.fn().mockResolvedValue(1)

      const userId = "user-partial"
      const videoId = "video-partial"
      const jobId = "job-partial"
      const demoId = "demo-partial"
      const snapId = "snap-partial"
      const otherDemoId = "demo-already-completed"

      // 1. Chuẩn bị file clip gốc
      const originalClipPath = path.join(
        testDir,
        "studio",
        userId,
        "videos",
        videoId,
        "clips",
        "scene-1",
        "1.mp4"
      )
      fs.mkdirSync(path.dirname(originalClipPath), { recursive: true })
      fs.writeFileSync(originalClipPath, "original-source-clip-bytes")

      // 2. Chuẩn bị bản demo cũ đã công bố
      const otherDemoPath = path.join(
        testDir,
        "studio",
        userId,
        "videos",
        videoId,
        "demos",
        `${otherDemoId}.mp4`
      )
      fs.mkdirSync(path.dirname(otherDemoPath), { recursive: true })
      fs.writeFileSync(otherDemoPath, "previously-published-demo-bytes")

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

      // 3. Spy copyFile để tạo file đích dở dang rồi ném lỗi ENOSPC
      let copyAttempted = false
      const copyFileSpy = vi.spyOn(fs.promises, "copyFile").mockImplementation(async (src, dest) => {
        copyAttempted = true
        await fs.promises.mkdir(path.dirname(dest as string), { recursive: true })
        // Ghi dữ liệu dở dang vào file đích mô phỏng lỗi ghi file giữa chừng
        await fs.promises.writeFile(dest as string, "corrupted-partial-bytes-midway")
        throw new Error("ENOSPC: no space left on device, copy failed midway")
      })

      const transactionMock = vi.fn().mockImplementation(async (callback) => {
        const fakeTx = {
          $queryRaw: vi.fn().mockResolvedValue([{ id: jobId, status: "running", cancel_requested: false }]),
          studioDemoRender: { update: updateDemoMock },
          studioVideo: { updateMany: vi.fn() },
          studioJob: { update: updateJobMock },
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
            manifest: { version: 1, scenes: [], totalDurationMs: 4000, width: 1280, height: 720, fps: 30 },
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

      // Xác nhận transaction và copyFile đã được gọi
      expect(transactionMock).toHaveBeenCalledTimes(1)
      expect(copyAttempted).toBe(true)

      // File đích dở dang phải được dọn sạch
      expect(fs.existsSync(finalPath)).toBe(false)

      // File tạm cũng được dọn sạch
      expect(fs.existsSync(tempPath)).toBe(false)

      // Clip gốc KHÔNG bị xóa
      expect(fs.existsSync(originalClipPath)).toBe(true)
      expect(fs.readFileSync(originalClipPath, "utf-8")).toBe("original-source-clip-bytes")

      // Demo đã công bố khác KHÔNG bị xóa
      expect(fs.existsSync(otherDemoPath)).toBe(true)
      expect(fs.readFileSync(otherDemoPath, "utf-8")).toBe("previously-published-demo-bytes")

      // Demo và job báo thất bại
      expect(outcome).toEqual(
        expect.objectContaining({
          failed: true,
          error: expect.stringContaining("ENOSPC"),
        })
      )
      expect(updateDemoMock).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: demoId },
          data: expect.objectContaining({
            status: "failed",
            error: expect.stringContaining("ENOSPC"),
          }),
        })
      )
      expect(updateJobMock).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({ id: jobId }),
          data: expect.objectContaining({
            status: "failed",
            error: expect.stringContaining("ENOSPC"),
          }),
        })
      )

      copyFileSpy.mockRestore()
    } finally {
      if (originalEnv !== undefined) {
        process.env.STUDIO_STORAGE_DIR = originalEnv
      } else {
        delete process.env.STUDIO_STORAGE_DIR
      }
      fs.rmSync(testDir, { recursive: true, force: true })
    }
  })

  it("passes subtitles and captions through inputProps to renderMedia", async () => {
    let testDir: string | undefined
    let originalEnv: string | undefined
    try {
      originalEnv = process.env.STUDIO_STORAGE_DIR
      testDir = fs.mkdtempSync(path.join(os.tmpdir(), "render-job-subs-test-"))
      process.env.STUDIO_STORAGE_DIR = testDir

      const userId = "user-subs"
      const videoId = "video-subs"
      const demoId = "demo-subs"
      const snapId = "snap-subs"
      const jobId = "job-subs"

      const clipDir = path.join(testDir, "studio", userId, "videos", videoId, "clips", "s1")
      fs.mkdirSync(clipDir, { recursive: true })
      fs.writeFileSync(path.join(clipDir, "1.mp4"), "clip-bytes")

      const updateDemoMock = vi.fn().mockResolvedValue({})
      const updateJobMock = vi.fn().mockResolvedValue({})
      const executeRawMock = vi.fn().mockResolvedValue(1)

      const transactionMock = vi.fn().mockImplementation(async (callback) => {
        const fakeTx = {
          $queryRaw: vi.fn().mockResolvedValue([{ id: jobId, status: "running", cancel_requested: false }]),
          studioDemoRender: { update: updateDemoMock },
          studioVideo: { updateMany: vi.fn() },
          studioJob: { update: updateJobMock },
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
            manifest: {
              version: 1,
              subtitles: true,
              aspect: "16:9",
              width: 1280,
              height: 720,
              fps: 30,
              totalFrames: 300,
              totalDurationMs: 10000,
              scenes: [
                {
                  sceneId: "s1",
                  position: 1,
                  duration: 10,
                  durationInFrames: 300,
                  clipId: "c1",
                  clipVersion: 1,
                  clipWidth: 1280,
                  clipHeight: 720,
                  dialogue: [{ speaker: "A", text: "Xin chào", start: 1, end: 3 }],
                  captions: [{ text: "Xin chào", startMs: 1000, endMs: 3000 }],
                },
              ],
            },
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
      expect(outcome).toEqual({
        demoRenderId: demoId,
        durationSeconds: 10,
        sizeBytes: expect.any(Number),
      })

      expect(mockRenderMedia).toHaveBeenCalledWith(
        expect.objectContaining({
          inputProps: expect.objectContaining({
            subtitles: true,
            scenes: [
              expect.objectContaining({
                sceneId: "s1",
                captions: [{ text: "Xin chào", startMs: 1000, endMs: 3000 }],
              }),
            ],
          }),
        })
      )
    } finally {
      if (originalEnv !== undefined) {
        process.env.STUDIO_STORAGE_DIR = originalEnv
      } else {
        delete process.env.STUDIO_STORAGE_DIR
      }
      if (testDir) {
        fs.rmSync(testDir, { recursive: true, force: true })
      }
    }
  })
})
