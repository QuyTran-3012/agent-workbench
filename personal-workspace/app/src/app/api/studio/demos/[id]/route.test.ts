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

import { formatContentDisposition } from "@/modules/studio/demo-filename"
import { GET } from "./route"

describe("formatContentDisposition", () => {
  test("generates safe ASCII fallback and RFC 5987 UTF-8 encoded filename", () => {
    const disp = formatContentDisposition("attachment", "Video Giới Thiệu Chú Mèo", 2)
    expect(disp).toContain('attachment; filename="demo-Video-Gioi-Thieu-Chu-Meo-v2.mp4"')
    expect(disp).toContain("filename*=UTF-8''demo-Video%20Gi%E1%BB%9Bi%20Thi%E1%BB%87u%20Ch%C3%BA%20M%C3%A8o-v2.mp4")
  })

  test("sanitizes dangerous control chars, quotes, and path separators", () => {
    const disp = formatContentDisposition("inline", 'My "Special" \r\n Video: #1 / Part\\2;', 1)
    expect(disp).not.toContain("\r")
    expect(disp).not.toContain("\n")
    expect(disp).not.toContain('"Special"')
    expect(disp).not.toContain("/")
    expect(disp).not.toContain("\\")
    expect(disp.startsWith("inline; filename=")).toBe(true)
  })

  test("falls back to 'video' when name consists only of special characters", () => {
    const disp = formatContentDisposition("attachment", "??? /// :::: ***", 3)
    expect(disp).toBe('attachment; filename="demo-video-v3.mp4"; filename*=UTF-8\'\'demo-video-v3.mp4')
  })
})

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
      'inline; filename="demo-video-muse-ai-1-v1.mp4"; filename*=UTF-8\'\'demo-video-muse-ai-1-v1.mp4'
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
      'attachment; filename="demo-video-muse-ai-1-v1.mp4"; filename*=UTF-8\'\'demo-video-muse-ai-1-v1.mp4'
    )
  })

  test("serves Vietnamese video name with safe Unicode and ASCII fallback headers without throwing", async () => {
    mocks.getStudioUser.mockResolvedValue({ id: "user-1", role: "user" })
    mocks.findFirstDemo.mockResolvedValue({
      ...mockDemo,
      video: { name: "Video Giới Thiệu Chú Mèo & Bạn" },
      snapshot: { version: 3 },
    })

    const request = new Request("http://localhost/api/studio/demos/demo-1?download=1")
    const response = await GET(request, {
      params: Promise.resolve({ id: "demo-1" }),
    })

    expect(response.status).toBe(200)
    const disp = response.headers.get("Content-Disposition")
    expect(disp).toContain('attachment; filename="demo-Video-Gioi-Thieu-Chu-Meo-Ban-v3.mp4"')
    expect(disp).toContain("filename*=UTF-8''demo-Video%20Gi%E1%BB%9Bi%20Thi%E1%BB%87u%20Ch%C3%BA%20M%C3%A8o%20%26%20B%E1%BA%A1n-v3.mp4")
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
