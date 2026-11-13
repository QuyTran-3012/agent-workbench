import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest"

const mocks = vi.hoisted(() => ({
  getStudioUser: vi.fn(),
  findFirstDemo: vi.fn(),
}))

vi.mock("@/modules/studio/access", () => ({
  getStudioUser: mocks.getStudioUser,
}))

vi.mock("@/server/db", () => ({
  prisma: {
    studioDemoRender: {
      findFirst: mocks.findFirstDemo,
    },
  },
}))

import { GET } from "./route"

describe("GET /api/studio/demos/[id]", () => {
  let testDir: string
  let demoFilePath: string
  const fileBytes = Buffer.from(Array.from({ length: 120 }, (_, i) => i))

  const mockDemo = {
    id: "demo-1",
    userId: "user-1",
    videoId: "video-1",
    status: "completed",
    filePath: "",
    snapshot: { version: 1 },
    video: { name: "video-muse-ai-1" },
  }

  beforeEach(() => {
    vi.resetAllMocks()
    testDir = fs.mkdtempSync(path.join(os.tmpdir(), "studio-demos-test-"))
    demoFilePath = path.join(testDir, "demo-1.mp4")
    fs.writeFileSync(demoFilePath, fileBytes)
    mockDemo.filePath = demoFilePath
  })

  afterEach(() => {
    fs.rmSync(testDir, { recursive: true, force: true })
  })

  test("returns 404 when unauthenticated", async () => {
    mocks.getStudioUser.mockResolvedValue(null)

    const request = new Request("http://localhost/api/studio/demos/demo-1")
    const response = await GET(request, {
      params: Promise.resolve({ id: "demo-1" }),
    })

    expect(response.status).toBe(404)
  })

  test("returns 404 when user is not the owner or demo not found", async () => {
    mocks.getStudioUser.mockResolvedValue({ id: "user-other", role: "user" })
    mocks.findFirstDemo.mockResolvedValue(null)

    const request = new Request("http://localhost/api/studio/demos/demo-1")
    const response = await GET(request, {
      params: Promise.resolve({ id: "demo-1" }),
    })

    expect(response.status).toBe(404)
    expect(mocks.findFirstDemo).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: "demo-1", userId: "user-other" },
      })
    )
  })

  test("returns 404 when demo is not completed", async () => {
    mocks.getStudioUser.mockResolvedValue({ id: "user-1", role: "user" })
    mocks.findFirstDemo.mockResolvedValue({
      ...mockDemo,
      status: "rendering",
    })

    const request = new Request("http://localhost/api/studio/demos/demo-1")
    const response = await GET(request, {
      params: Promise.resolve({ id: "demo-1" }),
    })

    expect(response.status).toBe(404)
  })

  test("returns 200 OK with inline disposition for preview", async () => {
    mocks.getStudioUser.mockResolvedValue({ id: "user-1", role: "user" })
    mocks.findFirstDemo.mockResolvedValue(mockDemo)

    const request = new Request("http://localhost/api/studio/demos/demo-1")
    const response = await GET(request, {
      params: Promise.resolve({ id: "demo-1" }),
    })

    expect(response.status).toBe(200)
    expect(response.headers.get("Accept-Ranges")).toBe("bytes")
    expect(response.headers.get("Content-Type")).toBe("video/mp4")
    expect(response.headers.get("Content-Length")).toBe("120")
    expect(response.headers.get("Content-Disposition")).toBe(
      'inline; filename="demo-video-muse-ai-1-v1.mp4"'
    )

    const body = Buffer.from(await response.arrayBuffer())
    expect(body).toEqual(fileBytes)
  })

  test("returns attachment disposition when download=1 is requested", async () => {
    mocks.getStudioUser.mockResolvedValue({ id: "user-1", role: "user" })
    mocks.findFirstDemo.mockResolvedValue(mockDemo)

    const request = new Request("http://localhost/api/studio/demos/demo-1?download=1")
    const response = await GET(request, {
      params: Promise.resolve({ id: "demo-1" }),
    })

    expect(response.status).toBe(200)
    expect(response.headers.get("Content-Disposition")).toBe(
      'attachment; filename="demo-video-muse-ai-1-v1.mp4"'
    )
  })

  test("returns 206 Partial Content when Range header is provided", async () => {
    mocks.getStudioUser.mockResolvedValue({ id: "user-1", role: "user" })
    mocks.findFirstDemo.mockResolvedValue(mockDemo)

    const request = new Request("http://localhost/api/studio/demos/demo-1", {
      headers: { range: "bytes=0-19" },
    })
    const response = await GET(request, {
      params: Promise.resolve({ id: "demo-1" }),
    })

    expect(response.status).toBe(206)
    expect(response.headers.get("Content-Range")).toBe("bytes 0-19/120")
    expect(response.headers.get("Content-Length")).toBe("20")

    const body = Buffer.from(await response.arrayBuffer())
    expect(body).toEqual(fileBytes.subarray(0, 20))
  })

  test("returns 416 Range Not Satisfiable when range is beyond file size", async () => {
    mocks.getStudioUser.mockResolvedValue({ id: "user-1", role: "user" })
    mocks.findFirstDemo.mockResolvedValue(mockDemo)

    const request = new Request("http://localhost/api/studio/demos/demo-1", {
      headers: { range: "bytes=200-300" },
    })
    const response = await GET(request, {
      params: Promise.resolve({ id: "demo-1" }),
    })

    expect(response.status).toBe(416)
    expect(response.headers.get("Content-Range")).toBe("bytes */120")
  })
})
