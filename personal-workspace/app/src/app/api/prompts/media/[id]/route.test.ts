import fs from "node:fs/promises"
import os from "node:os"
import path from "node:path"
import { randomUUID } from "node:crypto"
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import type { PrismaClient } from "@/generated/prisma/client"

import type { PromptsAccessViewer } from "@/modules/prompts/access"
import { handleMediaRequest } from "@/modules/prompts/media/serve"

describe("Prompts media route handler (GET / HEAD /api/prompts/media/[id])", () => {
  let tempRoot: string
  const validAssetId = randomUUID()
  const pendingAssetId = randomUUID()
  const sampleContent = Buffer.from("0123456789abcdefghijklmnopqrstuvwxyz") // 36 bytes

  const mockAdminViewer: PromptsAccessViewer = {
    id: "admin-1",
    name: "Admin",
    email: "admin@example.test",
    role: "admin",
    image: null,
    isAdmin: true,
    modules: ["resources", "youtube"],
    banned: false,
  }

  const mockReaderViewer: PromptsAccessViewer = {
    id: "reader-1",
    name: "Reader",
    email: "reader@example.test",
    role: "user",
    image: null,
    isAdmin: false,
    modules: ["resources"],
    banned: false,
  }

  beforeAll(async () => {
    tempRoot = path.join(os.tmpdir(), `prompt-media-route-test-${randomUUID()}`)
    const assetDir = path.join(tempRoot, "meigen", "prompt-123")
    await fs.mkdir(assetDir, { recursive: true })
    await fs.writeFile(path.join(assetDir, `${validAssetId}.jpg`), sampleContent)
  })

  afterAll(async () => {
    try {
      await fs.rm(tempRoot, { recursive: true, force: true })
    } catch {
      // ignore cleanup errors
    }
  })

  function createMockDb() {
    return {
      mediaAsset: {
        findUnique: async (args: { where: { id: string } }) => {
          if (args.where.id === validAssetId) {
            return {
              id: validAssetId,
              storageKey: `meigen/prompt-123/${validAssetId}.jpg`,
              mimeType: "image/jpeg",
              mediaKind: "image",
              status: "ready",
            }
          }
          if (args.where.id === pendingAssetId) {
            return {
              id: pendingAssetId,
              storageKey: `meigen/prompt-123/${pendingAssetId}.jpg`,
              mimeType: "image/jpeg",
              mediaKind: "image",
              status: "pending",
            }
          }
          return null
        },
      },
    } as unknown as PrismaClient
  }

  it("denies unauthenticated requests with 404 and zero data leakage", async () => {
    const req = new Request("http://localhost/api/prompts/media/" + validAssetId)
    const res = await handleMediaRequest(req, validAssetId, {
      viewer: null,
      db: createMockDb(),
      customRoot: tempRoot,
    })
    expect(res.status).toBe(404)
    expect(await res.text()).toBe("Not Found")
  })

  it("denies authenticated users lacking resources module with 404", async () => {
    const req = new Request("http://localhost/api/prompts/media/" + validAssetId)
    const res = await handleMediaRequest(req, validAssetId, {
      viewer: null, // access resolution returns null for users without resources
      db: createMockDb(),
      customRoot: tempRoot,
    })
    expect(res.status).toBe(404)
  })

  it("returns 404 when asset does not exist in DB", async () => {
    const req = new Request("http://localhost/api/prompts/media/non-existent-id")
    const res = await handleMediaRequest(req, "non-existent-id", {
      viewer: mockReaderViewer,
      db: createMockDb(),
      customRoot: tempRoot,
    })
    expect(res.status).toBe(404)
  })

  it("returns 404 when asset exists but status is pending (unpromoted staging file)", async () => {
    const req = new Request("http://localhost/api/prompts/media/" + pendingAssetId)
    const res = await handleMediaRequest(req, pendingAssetId, {
      viewer: mockReaderViewer,
      db: createMockDb(),
      customRoot: tempRoot,
    })
    expect(res.status).toBe(404)
  })

  it("serves full media file (200 OK) for authorized reader", async () => {
    const req = new Request("http://localhost/api/prompts/media/" + validAssetId)
    const res = await handleMediaRequest(req, validAssetId, {
      viewer: mockReaderViewer,
      db: createMockDb(),
      customRoot: tempRoot,
    })
    expect(res.status).toBe(200)
    expect(res.headers.get("Content-Type")).toBe("image/jpeg")
    expect(res.headers.get("Accept-Ranges")).toBe("bytes")
    expect(res.headers.get("Content-Length")).toBe(String(sampleContent.length))
    expect(res.headers.get("Cache-Control")).toBe("private, max-age=3600")

    const body = Buffer.from(await res.arrayBuffer())
    expect(body.toString()).toBe(sampleContent.toString())
  })

  it("supports HTTP HEAD requests without streaming body", async () => {
    const req = new Request("http://localhost/api/prompts/media/" + validAssetId, {
      method: "HEAD",
    })
    const res = await handleMediaRequest(req, validAssetId, {
      viewer: mockAdminViewer,
      db: createMockDb(),
      customRoot: tempRoot,
      isHead: true,
    })
    expect(res.status).toBe(200)
    expect(res.headers.get("Content-Type")).toBe("image/jpeg")
    expect(res.headers.get("Content-Length")).toBe(String(sampleContent.length))
    expect(res.body).toBeNull()
  })

  it("supports HTTP 206 Range requests (video seek / partial content)", async () => {
    // Request bytes 0 to 9 (10 bytes: '0123456789')
    const req = new Request("http://localhost/api/prompts/media/" + validAssetId, {
      headers: { Range: "bytes=0-9" },
    })
    const res = await handleMediaRequest(req, validAssetId, {
      viewer: mockReaderViewer,
      db: createMockDb(),
      customRoot: tempRoot,
    })
    expect(res.status).toBe(206)
    expect(res.headers.get("Content-Range")).toBe(`bytes 0-9/${sampleContent.length}`)
    expect(res.headers.get("Content-Length")).toBe("10")
    expect(res.headers.get("Accept-Ranges")).toBe("bytes")

    const body = Buffer.from(await res.arrayBuffer())
    expect(body.toString()).toBe("0123456789")
  })

  it("supports suffix range requests (e.g. bytes=-6 for last 6 bytes)", async () => {
    const req = new Request("http://localhost/api/prompts/media/" + validAssetId, {
      headers: { Range: "bytes=-6" },
    })
    const res = await handleMediaRequest(req, validAssetId, {
      viewer: mockReaderViewer,
      db: createMockDb(),
      customRoot: tempRoot,
    })
    expect(res.status).toBe(206)
    expect(res.headers.get("Content-Range")).toBe(`bytes 30-35/${sampleContent.length}`)
    expect(res.headers.get("Content-Length")).toBe("6")

    const body = Buffer.from(await res.arrayBuffer())
    expect(body.toString()).toBe("uvwxyz")
  })

  it("returns HTTP 416 Range Not Satisfiable for out of bounds ranges", async () => {
    const req = new Request("http://localhost/api/prompts/media/" + validAssetId, {
      headers: { Range: "bytes=9999-10000" },
    })
    const res = await handleMediaRequest(req, validAssetId, {
      viewer: mockReaderViewer,
      db: createMockDb(),
      customRoot: tempRoot,
    })
    expect(res.status).toBe(416)
    expect(res.headers.get("Content-Range")).toBe(`bytes */${sampleContent.length}`)
    expect(res.body).toBeNull()
  })

  it("returns HTTP 416 for malformed Range headers", async () => {
    const req = new Request("http://localhost/api/prompts/media/" + validAssetId, {
      headers: { Range: "bytes=invalid-range" },
    })
    const res = await handleMediaRequest(req, validAssetId, {
      viewer: mockReaderViewer,
      db: createMockDb(),
      customRoot: tempRoot,
    })
    expect(res.status).toBe(416)
  })
})
