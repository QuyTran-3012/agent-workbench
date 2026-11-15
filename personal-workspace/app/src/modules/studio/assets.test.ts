import fs from "node:fs/promises"
import path from "node:path"
import { beforeEach, describe, expect, it, vi } from "vitest"

const mocks = vi.hoisted(() => ({
  createAsset: vi.fn(),
  deleteManyAsset: vi.fn(),
}))

vi.mock("@/server/db", () => ({
  prisma: {
    studioAsset: {
      create: mocks.createAsset,
      deleteMany: mocks.deleteManyAsset,
    },
  },
}))

import {
  deleteAssetFileAndRecord,
  AUDIO_MAX_BYTES,
  IMAGE_MAX_BYTES,
  sniffAudio,
  saveImageAsset,
  sniffImage,
} from "./assets"
import { assetPath } from "./storage"

describe("Task 4: Studio assets (sniffImage, saveImageAsset, deleteAssetFileAndRecord)", () => {
  const userId = "user-123"

  beforeEach(() => {
    vi.resetAllMocks()
  })

  describe("sniffImage", () => {
    it("recognizes PNG by 89 50 4E 47 prefix", () => {
      const png4 = new Uint8Array([0x89, 0x50, 0x4e, 0x47])
      expect(sniffImage(png4)).toBe("image/png")

      const png8 = new Uint8Array([
        0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
      ])
      expect(sniffImage(png8)).toBe("image/png")
    })

    it("recognizes JPEG by FF D8 FF prefix", () => {
      const jpeg3 = new Uint8Array([0xff, 0xd8, 0xff])
      expect(sniffImage(jpeg3)).toBe("image/jpeg")

      const jpegExif = new Uint8Array([
        0xff, 0xd8, 0xff, 0xe1, 0x00, 0x18, 0x45, 0x78,
      ])
      expect(sniffImage(jpegExif)).toBe("image/jpeg")
    })

    it("recognizes WebP by RIFF....WEBP header", () => {
      // 0..3: RIFF (0x52, 0x49, 0x46, 0x46)
      // 4..7: file size (any 4 bytes)
      // 8..11: WEBP (0x57, 0x45, 0x42, 0x50)
      const webp = new Uint8Array([
        0x52, 0x49, 0x46, 0x46, 0x24, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50,
        0x56, 0x50, 0x38,
      ])
      expect(sniffImage(webp)).toBe("image/webp")
    })

    it("rejects SVG, GIF, empty, or other files", () => {
      // Empty
      expect(sniffImage(new Uint8Array([]))).toBeNull()

      // Too short
      expect(sniffImage(new Uint8Array([0x89, 0x50]))).toBeNull()

      // GIF89a
      const gif = new TextEncoder().encode("GIF89a\x01\x00\x01\x00")
      expect(sniffImage(gif)).toBeNull()

      // SVG
      const svg = new TextEncoder().encode("<svg xmlns='...'>")
      expect(sniffImage(svg)).toBeNull()

      // Random text
      const txt = new TextEncoder().encode("Hello world")
      expect(sniffImage(txt)).toBeNull()
    })
  })

  describe("IMAGE_MAX_BYTES", () => {
    it("is exactly 5 MB", () => {
      expect(IMAGE_MAX_BYTES).toBe(5 * 1024 * 1024)
    })
  })

  describe("saveImageAsset", () => {
    it("returns INVALID_IMAGE when empty", async () => {
      const result = await saveImageAsset(userId, new Uint8Array([]))
      expect(result).toEqual({ ok: false, code: "INVALID_IMAGE" })
      expect(mocks.createAsset).not.toHaveBeenCalled()
    })

    it("returns TOO_LARGE when exceeding 5 MB", async () => {
      const big = new Uint8Array(IMAGE_MAX_BYTES + 1)
      big.set([0x89, 0x50, 0x4e, 0x47])
      const result = await saveImageAsset(userId, big)
      expect(result).toEqual({ ok: false, code: "TOO_LARGE" })
      expect(mocks.createAsset).not.toHaveBeenCalled()
    })

    it("returns INVALID_IMAGE for unknown format", async () => {
      const bad = new TextEncoder().encode("Not an image file")
      const result = await saveImageAsset(userId, bad)
      expect(result).toEqual({ ok: false, code: "INVALID_IMAGE" })
      expect(mocks.createAsset).not.toHaveBeenCalled()
    })

    it("saves valid PNG to assetPath and creates Prisma record", async () => {
      mocks.createAsset.mockResolvedValue({ id: "mock-id" })

      const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x00, 0x01, 0x02])
      const result = await saveImageAsset(userId, png)

      expect(result.ok).toBe(true)
      if (!result.ok) throw new Error("Expected ok")

      expect(result.assetId).toBeDefined()
      expect(typeof result.assetId).toBe("string")

      // Verify Prisma call
      expect(mocks.createAsset).toHaveBeenCalledWith({
        data: {
          id: result.assetId,
          userId,
          kind: "image",
          mime: "image/png",
          size: png.byteLength,
        },
      })

      // Check file was written to disk
      const filePath = assetPath(userId, result.assetId)
      const readBack = await fs.readFile(filePath)
      expect(Buffer.from(readBack)).toEqual(Buffer.from(png))

      // Clean up test file
      await fs.rm(filePath, { force: true })
    })
  })

  describe("deleteAssetFileAndRecord", () => {
    it("deletes file from disk and record from Prisma", async () => {
      const assetId = "test-delete-asset"
      const filePath = assetPath(userId, assetId)
      await fs.mkdir(path.dirname(filePath), { recursive: true })
      await fs.writeFile(filePath, Buffer.from("dummy"))

      mocks.deleteManyAsset.mockResolvedValue({ count: 1 })

      await deleteAssetFileAndRecord(userId, assetId)

      expect(mocks.deleteManyAsset).toHaveBeenCalledWith({
        where: { id: assetId, userId },
      })

      // File should no longer exist
      await expect(fs.access(filePath)).rejects.toThrow()
    })
  })
})

describe("saveAudioAsset", () => {
  it("rejects non-audio and oversize input without creating a record", async () => {
    const { saveAudioAsset } = await import("./assets")
    mocks.createAsset.mockClear()
    const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a])
    expect(await saveAudioAsset("u", png)).toEqual({ ok: false, code: "INVALID_AUDIO" })
    const big = new Uint8Array(AUDIO_MAX_BYTES + 1)
    big.set([0x49, 0x44, 0x33])
    expect(await saveAudioAsset("u", big)).toEqual({ ok: false, code: "TOO_LARGE" })
    expect(mocks.createAsset).not.toHaveBeenCalled()
  })
})

describe("sniffAudio", () => {
  const ascii = (s: string) => [...s].map((c) => c.charCodeAt(0))

  it("recognizes mp3 by ID3 and by frame sync", () => {
    expect(sniffAudio(new Uint8Array(ascii("ID3\x04\x00")))).toBe("audio/mpeg")
    expect(sniffAudio(new Uint8Array([0xff, 0xfb, 0x90, 0x00]))).toBe("audio/mpeg")
  })

  it("recognizes wav and m4a", () => {
    const wav = [...ascii("RIFF"), 0, 0, 0, 0, ...ascii("WAVE")]
    expect(sniffAudio(new Uint8Array(wav))).toBe("audio/wav")
    const m4a = [0, 0, 0, 0x20, ...ascii("ftypM4A ")]
    expect(sniffAudio(new Uint8Array(m4a))).toBe("audio/mp4")
  })

  it("rejects a PNG, webp and empty input", () => {
    expect(sniffAudio(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a]))).toBeNull()
    const webp = [...ascii("RIFF"), 0, 0, 0, 0, ...ascii("WEBP")]
    expect(sniffAudio(new Uint8Array(webp))).toBeNull()
    expect(sniffAudio(new Uint8Array())).toBeNull()
  })

  it("caps audio at 20 MB", () => {
    expect(AUDIO_MAX_BYTES).toBe(20 * 1024 * 1024)
  })
})
