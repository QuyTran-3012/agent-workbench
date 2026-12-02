import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest"

const mocks = vi.hoisted(() => ({
  getStudioUser: vi.fn(),
}))

vi.mock("@/modules/studio/access", () => ({
  getStudioUser: mocks.getStudioUser,
}))

import { GET } from "./route"

describe("GET /api/studio/transition-previews/[id]", () => {
  let testDir: string
  const originalStorageDir = process.env.STUDIO_STORAGE_DIR
  const fileBytes = Buffer.from(Array.from({ length: 64 }, (_, i) => i))

  beforeEach(() => {
    vi.resetAllMocks()
    testDir = fs.mkdtempSync(path.join(os.tmpdir(), "studio-transition-previews-test-"))
    process.env.STUDIO_STORAGE_DIR = testDir
    const previewDir = path.join(testDir, "previews", "transitions")
    fs.mkdirSync(previewDir, { recursive: true })
    fs.writeFileSync(path.join(previewDir, "iris.mp4"), fileBytes)
  })

  afterEach(() => {
    if (originalStorageDir === undefined) {
      delete process.env.STUDIO_STORAGE_DIR
    } else {
      process.env.STUDIO_STORAGE_DIR = originalStorageDir
    }
    fs.rmSync(testDir, { recursive: true, force: true })
  })

  test("returns 404 when unauthenticated", async () => {
    mocks.getStudioUser.mockResolvedValue(null)

    const response = await GET(new Request("http://localhost/api/studio/transition-previews/iris"), {
      params: Promise.resolve({ id: "iris" }),
    })

    expect(response.status).toBe(404)
  })

  test("returns 404 for unknown or traversal id", async () => {
    mocks.getStudioUser.mockResolvedValue({ id: "user-1", role: "user" })

    const bogus = await GET(new Request("http://localhost/api/studio/transition-previews/bogus"), {
      params: Promise.resolve({ id: "bogus" }),
    })
    expect(bogus.status).toBe(404)

    const traversal = await GET(new Request("http://localhost/api/studio/transition-previews/..%2Fx"), {
      params: Promise.resolve({ id: "../x" }),
    })
    expect(traversal.status).toBe(404)
  })

  test("returns 404 when preview file does not exist", async () => {
    mocks.getStudioUser.mockResolvedValue({ id: "user-1", role: "user" })

    const response = await GET(new Request("http://localhost/api/studio/transition-previews/dissolve"), {
      params: Promise.resolve({ id: "dissolve" }),
    })

    expect(response.status).toBe(404)
  })

  test("returns 200 with video/mp4 and Accept-Ranges for existing preview", async () => {
    mocks.getStudioUser.mockResolvedValue({ id: "user-1", role: "user" })

    const response = await GET(new Request("http://localhost/api/studio/transition-previews/iris"), {
      params: Promise.resolve({ id: "iris" }),
    })

    expect(response.status).toBe(200)
    expect(response.headers.get("Content-Type")).toBe("video/mp4")
    expect(response.headers.get("Accept-Ranges")).toBe("bytes")
    expect(response.headers.get("Content-Length")).toBe(String(fileBytes.length))
    expect(Buffer.from(await response.arrayBuffer())).toEqual(fileBytes)
  })

  test("returns 206 with Content-Range for valid Range header", async () => {
    mocks.getStudioUser.mockResolvedValue({ id: "user-1", role: "user" })

    const response = await GET(
      new Request("http://localhost/api/studio/transition-previews/iris", {
        headers: { range: "bytes=0-9" },
      }),
      { params: Promise.resolve({ id: "iris" }) }
    )

    expect(response.status).toBe(206)
    expect(response.headers.get("Content-Range")).toBe(`bytes 0-9/${fileBytes.length}`)
    expect(response.headers.get("Content-Length")).toBe("10")
    expect(Buffer.from(await response.arrayBuffer())).toEqual(fileBytes.subarray(0, 10))
  })

  test("returns 416 when Range is out of bounds", async () => {
    mocks.getStudioUser.mockResolvedValue({ id: "user-1", role: "user" })

    const response = await GET(
      new Request("http://localhost/api/studio/transition-previews/iris", {
        headers: { range: "bytes=999-1020" },
      }),
      { params: Promise.resolve({ id: "iris" }) }
    )

    expect(response.status).toBe(416)
    expect(response.headers.get("Content-Range")).toBe(`bytes */${fileBytes.length}`)
  })
})
