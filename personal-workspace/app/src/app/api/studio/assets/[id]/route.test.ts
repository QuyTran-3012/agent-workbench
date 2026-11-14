import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest"

const mocks = vi.hoisted(() => ({
  getStudioUser: vi.fn(),
  findFirstAsset: vi.fn(),
}))

vi.mock("@/modules/studio/access", () => ({ getStudioUser: mocks.getStudioUser }))
vi.mock("@/server/db", () => ({
  prisma: { studioAsset: { findFirst: mocks.findFirstAsset } },
}))

import { GET } from "./route"

describe("GET /api/studio/assets/[id]", () => {
  let testDir: string
  let originalEnv: string | undefined
  const bytes = Buffer.from(Array.from({ length: 100 }, (_, i) => i))
  const asset = { id: "asset-1", userId: "user-1", mime: "audio/mpeg" }
  const call = (headers?: Record<string, string>) =>
    GET(new Request("http://localhost/api/studio/assets/asset-1", { headers }), {
      params: Promise.resolve({ id: "asset-1" }),
    })

  beforeEach(() => {
    vi.resetAllMocks()
    originalEnv = process.env.STUDIO_STORAGE_DIR
    testDir = fs.mkdtempSync(path.join(os.tmpdir(), "studio-assets-test-"))
    process.env.STUDIO_STORAGE_DIR = testDir
    const dir = path.join(testDir, "studio", "user-1", "library")
    fs.mkdirSync(dir, { recursive: true })
    fs.writeFileSync(path.join(dir, "asset-1"), bytes)
    mocks.getStudioUser.mockResolvedValue({ id: "user-1", role: "user" })
    mocks.findFirstAsset.mockResolvedValue(asset)
  })

  afterEach(() => {
    if (originalEnv !== undefined) process.env.STUDIO_STORAGE_DIR = originalEnv
    else delete process.env.STUDIO_STORAGE_DIR
    fs.rmSync(testDir, { recursive: true, force: true })
  })

  test("no Range keeps 200 with the whole file", async () => {
    const res = await call()
    expect(res.status).toBe(200)
    expect(res.headers.get("Content-Type")).toBe("audio/mpeg")
    expect(Buffer.from(await res.arrayBuffer())).toEqual(bytes)
  })

  test("Range bytes=0-9 returns 206 with 10 bytes", async () => {
    const res = await call({ range: "bytes=0-9" })
    expect(res.status).toBe(206)
    expect(res.headers.get("Content-Length")).toBe("10")
    expect(res.headers.get("Content-Range")).toBe("bytes 0-9/100")
    expect(Buffer.from(await res.arrayBuffer())).toEqual(bytes.subarray(0, 10))
  })

  test("Range beyond size returns 416", async () => {
    const res = await call({ range: "bytes=500-600" })
    expect(res.status).toBe(416)
    expect(res.headers.get("Content-Range")).toBe("bytes */100")
  })

  test("another user's asset returns 404", async () => {
    mocks.findFirstAsset.mockResolvedValue(null)
    expect((await call()).status).toBe(404)
  })
})
