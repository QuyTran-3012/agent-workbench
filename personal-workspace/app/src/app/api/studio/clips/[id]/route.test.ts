import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest"

const mocks = vi.hoisted(() => ({
  getStudioUser: vi.fn(),
  findFirstClip: vi.fn(),
}))

vi.mock("@/modules/studio/access", () => ({
  getStudioUser: mocks.getStudioUser,
}))

vi.mock("@/server/db", () => ({
  prisma: {
    studioClip: {
      findFirst: mocks.findFirstClip,
    },
  },
}))

import { GET } from "./route"

describe("GET /api/studio/clips/[id]", () => {
  let testDir: string
  let originalEnv: string | undefined
  const fileBytes = Buffer.from(Array.from({ length: 100 }, (_, i) => i))

  const mockClip = {
    id: "clip-1",
    userId: "user-1",
    videoId: "video-1",
    sceneId: "scene-1",
    version: 1,
  }

  beforeEach(() => {
    vi.resetAllMocks()
    originalEnv = process.env.STUDIO_STORAGE_DIR
    testDir = fs.mkdtempSync(path.join(os.tmpdir(), "studio-clips-test-"))
    process.env.STUDIO_STORAGE_DIR = testDir

    const clipDir = path.join(
      testDir,
      "studio",
      mockClip.userId,
      "videos",
      mockClip.videoId,
      "clips",
      mockClip.sceneId,
    )
    fs.mkdirSync(clipDir, { recursive: true })
    fs.writeFileSync(path.join(clipDir, `${mockClip.version}.mp4`), fileBytes)
  })

  afterEach(() => {
    if (originalEnv !== undefined) {
      process.env.STUDIO_STORAGE_DIR = originalEnv
    } else {
      delete process.env.STUDIO_STORAGE_DIR
    }
    fs.rmSync(testDir, { recursive: true, force: true })
  })

  test("returns 206 Partial Content when Range header is provided", async () => {
    mocks.getStudioUser.mockResolvedValue({ id: "user-1", role: "user" })
    mocks.findFirstClip.mockResolvedValue(mockClip)

    const request = new Request("http://localhost/api/studio/clips/clip-1", {
      headers: { range: "bytes=0-9" },
    })
    const response = await GET(request, {
      params: Promise.resolve({ id: "clip-1" }),
    })

    expect(response.status).toBe(206)
    expect(response.headers.get("Accept-Ranges")).toBe("bytes")
    expect(response.headers.get("Content-Type")).toBe("video/mp4")
    expect(response.headers.get("Cache-Control")).toBe("private, max-age=3600")
    expect(response.headers.get("Content-Range")).toBe("bytes 0-9/100")
    expect(response.headers.get("Content-Length")).toBe("10")

    const body = Buffer.from(await response.arrayBuffer())
    expect(body.length).toBe(10)
    expect(body).toEqual(fileBytes.subarray(0, 10))
  })

  test("returns 200 OK with full file when no Range header is provided", async () => {
    mocks.getStudioUser.mockResolvedValue({ id: "user-1", role: "user" })
    mocks.findFirstClip.mockResolvedValue(mockClip)

    const request = new Request("http://localhost/api/studio/clips/clip-1")
    const response = await GET(request, {
      params: Promise.resolve({ id: "clip-1" }),
    })

    expect(response.status).toBe(200)
    expect(response.headers.get("Accept-Ranges")).toBe("bytes")
    expect(response.headers.get("Content-Type")).toBe("video/mp4")
    expect(response.headers.get("Cache-Control")).toBe("private, max-age=3600")
    expect(response.headers.get("Content-Length")).toBe("100")
    expect(response.headers.get("Content-Range")).toBeNull()

    const body = Buffer.from(await response.arrayBuffer())
    expect(body.length).toBe(100)
    expect(body).toEqual(fileBytes)
  })

  test("returns 404 when user is not authenticated", async () => {
    mocks.getStudioUser.mockResolvedValue(null)

    const request = new Request("http://localhost/api/studio/clips/clip-1")
    const response = await GET(request, {
      params: Promise.resolve({ id: "clip-1" }),
    })

    expect(response.status).toBe(404)
    expect(mocks.findFirstClip).not.toHaveBeenCalled()
  })

  test("returns 404 when clip is not found or owned by another user", async () => {
    mocks.getStudioUser.mockResolvedValue({ id: "user-2", role: "user" })
    mocks.findFirstClip.mockResolvedValue(null)

    const request = new Request("http://localhost/api/studio/clips/clip-1")
    const response = await GET(request, {
      params: Promise.resolve({ id: "clip-1" }),
    })

    expect(response.status).toBe(404)
    expect(mocks.findFirstClip).toHaveBeenCalledWith({
      where: { id: "clip-1", userId: "user-2" },
    })
  })

  test("returns 404 when clip has no sceneId", async () => {
    mocks.getStudioUser.mockResolvedValue({ id: "user-1", role: "user" })
    mocks.findFirstClip.mockResolvedValue({ ...mockClip, sceneId: null })

    const request = new Request("http://localhost/api/studio/clips/clip-1")
    const response = await GET(request, {
      params: Promise.resolve({ id: "clip-1" }),
    })

    expect(response.status).toBe(404)
  })

  test("returns 404 when file does not exist on disk", async () => {
    mocks.getStudioUser.mockResolvedValue({ id: "user-1", role: "user" })
    mocks.findFirstClip.mockResolvedValue({ ...mockClip, version: 999 })

    const request = new Request("http://localhost/api/studio/clips/clip-1")
    const response = await GET(request, {
      params: Promise.resolve({ id: "clip-1" }),
    })

    expect(response.status).toBe(404)
  })

  test("returns 416 Range Not Satisfiable when range is out of bounds", async () => {
    mocks.getStudioUser.mockResolvedValue({ id: "user-1", role: "user" })
    mocks.findFirstClip.mockResolvedValue(mockClip)

    const request = new Request("http://localhost/api/studio/clips/clip-1", {
      headers: { range: "bytes=999999-" },
    })
    const response = await GET(request, {
      params: Promise.resolve({ id: "clip-1" }),
    })

    expect(response.status).toBe(416)
    expect(response.headers.get("Accept-Ranges")).toBe("bytes")
    expect(response.headers.get("Content-Type")).toBe("video/mp4")
    expect(response.headers.get("Cache-Control")).toBe("private, max-age=3600")
    expect(response.headers.get("Content-Range")).toBe("bytes */100")
  })
})
