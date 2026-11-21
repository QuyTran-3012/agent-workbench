import { createHash } from "node:crypto"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { afterAll, afterEach, beforeEach, describe, expect, it } from "vitest"

import {
  formatContentRange,
  getHttpRangeContentLength,
  parseHttpRange,
} from "./range"
import {
  closeMediaVerifierPool,
  copyMediaToManagedStorage,
  detectMagicMime,
  getPromptLegacyRoot,
  getPromptMediaRoot,
  MediaStorageError,
  MediaStorageErrorCode,
  resolveLegacyMediaFilePath,
  resolveManagedMediaFilePath,
  resolveStagingMediaFilePath,
  verifyFileMimeAndChecksum,
  verifyMediaStructure,
} from "./storage"

// Real minimal media fixtures verified by Pillow (1x1) & OpenCV (16x16)
const REAL_PNG_1X1 = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGP4z8AAAAMBAQDJ/pLvAAAAAElFTkSuQmCC",
  "base64"
)
const REAL_JPEG_1X1 = Buffer.from(
  "/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/2wBDAQkJCQwLDBgNDRgyIRwhMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjL/wAARCAABAAEDASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwDi6KKK+ZP3E//Z",
  "base64"
)
const REAL_WEBP_1X1 = Buffer.from(
  "UklGRjwAAABXRUJQVlA4IDAAAADQAQCdASoBAAEAAUAmJaACdLoB+AADsAD+8ut//NgVzXPv9//S4P0uD9Lg/9KQAAA=",
  "base64"
)
const REAL_GIF_1X1 = Buffer.from(
  "R0lGODdhAQABAIEAAP8AAAAAAAAAAAAAACwAAAAAAQABAAAIBAABBAQAOw==",
  "base64"
)
const REAL_MP4_16X16 = Buffer.from(
  "AAAAHGZ0eXBpc29tAAACAGlzb21pc28ybXA0MQAAAAhmcmVlAAAAGW1kYXQAAAGzABAHAAABthYHGCPbfgAAAzBtb292AAAAbG12aGQAAAAAAAAAAAAAAAAAAAPoAAAD6AABAAABAAAAAAAAAAAAAAAAAQAAAAAAAAAAAAAAAAAAAAEAAAAAAAAAAAAAAAAAAEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAACAAACW3RyYWsAAABcdGtoZAAAAAMAAAAAAAAAAAAAAAEAAAAAAAAD6AAAAAAAAAAAAAAAAAAAAAAAAQAAAAAAAAAAAAAAAAAAAAEAAAAAAAAAAAAAAAAAAEAAAAAAEAAAABAAAAAAACRlZHRzAAAAHGVsc3QAAAAAAAAAAQAAA+gAAAAAAAEAAAAAAdNtZGlhAAAAIG1kaGQAAAAAAAAAAAAAAAAAAEAAAABAAFXEAAAAAAAtaGRscgAAAAAAAAAAdmlkZQAAAAAAAAAAAAAAAFZpZGVvSGFuZGxlcgAAAAF+bWluZgAAABR2bWhkAAAAAQAAAAAAAAAAAAAAJGRpbmYAAAAcZHJlZgAAAAAAAAABAAAADHVybCAAAAABAAABPnN0YmwAAADac3RzZAAAAAAAAAABAAAAym1wNHYAAAAAAAAAAQAAAAAAAAAAAAAAAAAAAAAAEAAQAEgAAABIAAAAAAAAAAEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAY//8AAABgZXNkcwAAAAADgICATwABAASAgIBBIBEAAAAAAAIAAAAAiAWAgIAvAAABsAEAAAG1iRMAAAEAAAABIADEjYgADQCEAhRjAAABskxhdmM2MS4xOS4xMDAGgICAAQIAAAAUYnRydAAAAAAAAAIAAAAAiAAAABhzdHRzAAAAAAAAAAEAAAABAABAAAAAABxzdHNjAAAAAAAAAAEAAAABAAAAAQAAAAEAAAAUc3RzegAAAAAAAAARAAAAAQAAABRzdGNvAAAAAAAAAAEAAAAsAAAAYXVkdGEAAABZbWV0YQAAAAAAAAAhaGRscgAAAAAAAAAAbWRpcmFwcGwAAAAAAAAAAAAAAAAsaWxzdAAAACSpdG9vAAAAHGRhdGEAAAABAAAAAExhdmY2MS43LjEwMA==",
  "base64"
)
const REAL_WEBM_16X16 = Buffer.from(
  "GkXfo59ChoEBQveBAULygQRC84EIQoKEd2VibUKHgQJChYECGFOAZwEAAAAAAAG4EU2bdLpNu4tTq4QVSalmU6yBoU27i1OrhBZUrmtTrIHWTbuMU6uEElTDZ1OsggEZTbuMU6uEHFO7a1OsggGi7AEAAAAAAABZAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAVSalmsCrXsYMPQkBNgIxMYXZmNjEuNy4xMDBXQYxMYXZmNjEuNy4xMDBEiYhAj0AAAAAAABZUrmu+rgEAAAAAAAA114EBc8WI9DEzLAFAm3WcgQAitZyDdW5kiIEAhoVWX1ZQOIOBASPjg4Q7msoA4IawgRC6gRASVMNn13Nzn2PAgGfImUWjh0VOQ09ERVJEh4xMYXZmNjEuNy4xMDBzc7JjwItjxYj0MTMsAUCbdWfIoUWjiERVUkFUSU9ORIeTMDA6MDA6MDEuMDAwMDAwMDAwAB9DtnWo54EAo6OBAACAEAIAnQEqEAAQAABHCIWFiJmEiAGiEABgawD+/6tQgBxTu2uRu4+zgQC3iveBAfGCAXXwgQM=",
  "base64"
)

function crc32(buf: Buffer): number {
  let c = 0xffffffff
  for (let i = 0; i < buf.length; i += 1) {
    c ^= buf[i]!
    for (let k = 0; k < 8; k += 1) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    }
  }
  return (c ^ 0xffffffff) >>> 0
}

function makePngChunk(type: string, data: Buffer): Buffer {
  const lenBuf = Buffer.allocUnsafe(4)
  lenBuf.writeUInt32BE(data.length, 0)
  const typeBuf = Buffer.from(type, "ascii")
  const crcBuf = Buffer.allocUnsafe(4)
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0)
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf])
}

afterAll(async () => {
  await closeMediaVerifierPool()
})

describe("HTTP Range Parser (RFC 7233)", () => {
  const TOTAL_SIZE = 1000

  it("returns null when Range header is missing, empty, or whitespace", () => {
    expect(parseHttpRange(null, TOTAL_SIZE)).toBeNull()
    expect(parseHttpRange(undefined, TOTAL_SIZE)).toBeNull()
    expect(parseHttpRange("", TOTAL_SIZE)).toBeNull()
    expect(parseHttpRange("   ", TOTAL_SIZE)).toBeNull()
  })

  it("returns unsatisfiable for invalid size arguments", () => {
    expect(parseHttpRange("bytes=0-100", -1)).toBe("unsatisfiable")
    expect(parseHttpRange("bytes=0-100", 1.5)).toBe("unsatisfiable")
    expect(parseHttpRange("bytes=0-100", Number.NaN)).toBe("unsatisfiable")
  })

  it("returns unsatisfiable for invalid range strings and units", () => {
    expect(parseHttpRange("invalid", TOTAL_SIZE)).toBe("unsatisfiable")
    expect(parseHttpRange("bytes=", TOTAL_SIZE)).toBe("unsatisfiable")
    expect(parseHttpRange("bytes=-", TOTAL_SIZE)).toBe("unsatisfiable")
    expect(parseHttpRange("bytes=abc-def", TOTAL_SIZE)).toBe("unsatisfiable")
    expect(parseHttpRange("bytes=1-2-3", TOTAL_SIZE)).toBe("unsatisfiable")
    expect(parseHttpRange("bytes=--10", TOTAL_SIZE)).toBe("unsatisfiable")
    expect(parseHttpRange("bytes=10--5", TOTAL_SIZE)).toBe("unsatisfiable")
    expect(parseHttpRange("items=0-10", TOTAL_SIZE)).toBe("unsatisfiable")
    expect(parseHttpRange("bytes=0-10, 20-30", TOTAL_SIZE)).toBe("unsatisfiable")
  })

  it("handles standard full/closed range: bytes=start-end", () => {
    expect(parseHttpRange("bytes=0-499", TOTAL_SIZE)).toEqual({
      start: 0,
      end: 499,
    })
    expect(parseHttpRange("bytes=500-999", TOTAL_SIZE)).toEqual({
      start: 500,
      end: 999,
    })
    expect(parseHttpRange("bytes=0-999", TOTAL_SIZE)).toEqual({
      start: 0,
      end: 999,
    })
    expect(parseHttpRange("bytes=0-2000", TOTAL_SIZE)).toEqual({
      start: 0,
      end: 999,
    })
    expect(parseHttpRange("bytes=999-999", TOTAL_SIZE)).toEqual({
      start: 999,
      end: 999,
    })
    expect(parseHttpRange("BYTES=0-499", TOTAL_SIZE)).toEqual({
      start: 0,
      end: 499,
    })
    expect(parseHttpRange("bytes= 100 - 200 ", TOTAL_SIZE)).toEqual({
      start: 100,
      end: 200,
    })
  })

  it("handles open-ended range: bytes=start-", () => {
    expect(parseHttpRange("bytes=0-", TOTAL_SIZE)).toEqual({
      start: 0,
      end: 999,
    })
    expect(parseHttpRange("bytes=500-", TOTAL_SIZE)).toEqual({
      start: 500,
      end: 999,
    })
    expect(parseHttpRange("bytes=999-", TOTAL_SIZE)).toEqual({
      start: 999,
      end: 999,
    })
  })

  it("handles suffix byte range: bytes=-suffix", () => {
    expect(parseHttpRange("bytes=-500", TOTAL_SIZE)).toEqual({
      start: 500,
      end: 999,
    })
    expect(parseHttpRange("bytes=-1", TOTAL_SIZE)).toEqual({
      start: 999,
      end: 999,
    })
    expect(parseHttpRange("bytes=-1000", TOTAL_SIZE)).toEqual({
      start: 0,
      end: 999,
    })
    expect(parseHttpRange("bytes=-1500", TOTAL_SIZE)).toEqual({
      start: 0,
      end: 999,
    })
    expect(parseHttpRange("bytes=-0", TOTAL_SIZE)).toBe("unsatisfiable")
  })

  it("returns unsatisfiable when range boundaries are out-of-bounds or inverted", () => {
    expect(parseHttpRange("bytes=500-200", TOTAL_SIZE)).toBe("unsatisfiable")
    expect(parseHttpRange("bytes=1000-1500", TOTAL_SIZE)).toBe("unsatisfiable")
    expect(parseHttpRange("bytes=1000-", TOTAL_SIZE)).toBe("unsatisfiable")
    expect(parseHttpRange("bytes=1500-", TOTAL_SIZE)).toBe("unsatisfiable")
  })

  it("returns unsatisfiable for any range on size 0 resource", () => {
    expect(parseHttpRange("bytes=0-0", 0)).toBe("unsatisfiable")
    expect(parseHttpRange("bytes=0-", 0)).toBe("unsatisfiable")
    expect(parseHttpRange("bytes=-1", 0)).toBe("unsatisfiable")
  })

  it("formats Content-Range and computes range length", () => {
    const range = { start: 0, end: 499 }
    expect(formatContentRange(range, TOTAL_SIZE)).toBe("bytes 0-499/1000")
    expect(getHttpRangeContentLength(range)).toBe(500)
  })
})

describe("Media Storage Root Directory Resolution", () => {
  const origEnv = { ...process.env }

  afterEach(() => {
    process.env = { ...origEnv }
  })

  it("reads PROMPT_MEDIA_ROOT from env when set", () => {
    process.env.PROMPT_MEDIA_ROOT = "D:/custom-media-storage"
    expect(getPromptMediaRoot()).toBe(path.resolve("D:/custom-media-storage"))
  })

  it("falls back to PROMPT_CRAWL_DATA_ROOT/media or default", () => {
    delete process.env.PROMPT_MEDIA_ROOT
    process.env.PROMPT_CRAWL_DATA_ROOT = "D:/test-crawl-data"
    expect(getPromptMediaRoot()).toBe(path.resolve("D:/test-crawl-data/media"))

    delete process.env.PROMPT_CRAWL_DATA_ROOT
    delete process.env.CLAUDE_STORAGE_LOCAL
    expect(getPromptMediaRoot()).toBe(
      path.resolve("D:/claude-storage-local/crawling-data/media")
    )
  })

  it("reads PROMPT_LEGACY_ROOT from env or default", () => {
    process.env.PROMPT_LEGACY_ROOT = "D:/custom-legacy-storage"
    expect(getPromptLegacyRoot()).toBe(path.resolve("D:/custom-legacy-storage"))

    delete process.env.PROMPT_LEGACY_ROOT
    expect(getPromptLegacyRoot()).toBe(path.resolve("D:/claude-data/crawl-prompt"))
  })
})

describe("Path Traversal & Safety Protection", () => {
  let tempRoot: string

  beforeEach(() => {
    tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), "media-test-root-"))
  })

  afterEach(() => {
    try {
      fs.rmSync(tempRoot, { recursive: true, force: true })
    } catch {}
  })

  it("rejects path traversal attempts with ../", () => {
    expect(() =>
      resolveManagedMediaFilePath("../secret.txt", tempRoot)
    ).toThrow(MediaStorageError)

    expect(() =>
      resolveManagedMediaFilePath("subdir/../../secret.txt", tempRoot)
    ).toThrow(MediaStorageError)

    try {
      resolveManagedMediaFilePath("../secret.txt", tempRoot)
    } catch (err: unknown) {
      const e = err as MediaStorageError
      expect(e.code).toBe(MediaStorageErrorCode.INVALID_MEDIA_PATH)
      expect(e.message).not.toContain(tempRoot)
    }
  })

  it("rejects absolute paths (Windows C:/ and Unix /)", () => {
    expect(() =>
      resolveManagedMediaFilePath("C:/Windows/System32/cmd.exe", tempRoot)
    ).toThrow(MediaStorageError)

    expect(() =>
      resolveManagedMediaFilePath("/etc/passwd", tempRoot)
    ).toThrow(MediaStorageError)

    try {
      resolveManagedMediaFilePath("C:/Windows/System32", tempRoot)
    } catch (err: unknown) {
      const e = err as MediaStorageError
      expect(e.message).not.toContain("C:")
      expect(e.message).not.toContain(tempRoot)
    }
  })

  it("rejects NTFS Alternate Data Streams (file:ads)", () => {
    expect(() =>
      resolveManagedMediaFilePath("image.png:stream", tempRoot)
    ).toThrow(MediaStorageError)

    expect(() =>
      resolveManagedMediaFilePath("photo.jpg:stream:$DATA", tempRoot)
    ).toThrow(MediaStorageError)

    expect(() =>
      resolveManagedMediaFilePath(":stream", tempRoot)
    ).toThrow(MediaStorageError)
  })

  it("rejects backslashes and null bytes", () => {
    expect(() =>
      resolveManagedMediaFilePath("sub\\image.jpg", tempRoot)
    ).toThrow(MediaStorageError)

    expect(() =>
      resolveManagedMediaFilePath("image.jpg\0.png", tempRoot)
    ).toThrow(MediaStorageError)
  })

  it("resolves valid nested storage keys inside root", () => {
    const resolved = resolveManagedMediaFilePath(
      "meigen/p123/asset-1.jpg",
      tempRoot
    )
    expect(resolved).toBe(
      path.resolve(tempRoot, "meigen/p123/asset-1.jpg")
    )
  })

  it("works identically for legacy and staging root resolvers", () => {
    const legacyResolved = resolveLegacyMediaFilePath("legacy/item.jpg", tempRoot)
    expect(legacyResolved).toBe(path.resolve(tempRoot, "legacy/item.jpg"))

    expect(() =>
      resolveLegacyMediaFilePath("../outside.jpg", tempRoot)
    ).toThrow(MediaStorageError)

    const stagingResolved = resolveStagingMediaFilePath("staged/item.png", tempRoot)
    expect(stagingResolved).toBe(path.resolve(tempRoot, "staged/item.png"))

    expect(() =>
      resolveStagingMediaFilePath("../outside.png", tempRoot)
    ).toThrow(MediaStorageError)

    expect(() =>
      resolveStagingMediaFilePath("photo.png:ads", tempRoot)
    ).toThrow(MediaStorageError)

    expect(() =>
      resolveStagingMediaFilePath("staged/item.png", "")
    ).toThrow(MediaStorageError)
  })

  it("blocks directory traversal through symlinks and junctions in managedRoot, legacyRoot, and stagingDir", () => {
    const outsideDir = fs.mkdtempSync(
      path.join(os.tmpdir(), "media-test-outside-")
    )
    const legacyRoot = fs.mkdtempSync(
      path.join(os.tmpdir(), "media-test-legacy-junction-")
    )
    const stagingDir = fs.mkdtempSync(
      path.join(os.tmpdir(), "media-test-staging-junction-")
    )
    try {
      const junctionManaged = path.join(tempRoot, "escape-junction")
      fs.symlinkSync(outsideDir, junctionManaged, "junction")

      const junctionLegacy = path.join(legacyRoot, "evil_junction")
      fs.symlinkSync(outsideDir, junctionLegacy, "junction")

      const junctionStaging = path.join(stagingDir, "evil_junction")
      fs.symlinkSync(outsideDir, junctionStaging, "junction")

      // 1. Non-existent target inside junction -> detected via ancestor realpath check
      for (const fn of [
        () => resolveManagedMediaFilePath("escape-junction/evil.jpg", tempRoot),
        () => resolveLegacyMediaFilePath("evil_junction/photo.png", legacyRoot),
        () => resolveStagingMediaFilePath("evil_junction/photo.png", stagingDir),
      ]) {
        try {
          fn()
          expect.unreachable("Expected PATH_TRAVERSAL_DETECTED")
        } catch (err: unknown) {
          const e = err as MediaStorageError
          expect(e).toBeInstanceOf(MediaStorageError)
          expect(e.code).toBe(MediaStorageErrorCode.PATH_TRAVERSAL_DETECTED)
          expect(e.message).not.toContain(outsideDir)
          expect(e.message).not.toContain(tempRoot)
          expect(e.message).not.toContain(legacyRoot)
          expect(e.message).not.toContain(stagingDir)
        }
      }

      // 2. Existing real file inside outsideDir accessed via junction (lstat.isSymbolicLink() === false)
      fs.writeFileSync(path.join(outsideDir, "photo.png"), REAL_PNG_1X1)
      fs.mkdirSync(path.join(outsideDir, "nested"), { recursive: true })

      for (const fn of [
        () => resolveManagedMediaFilePath("escape-junction/photo.png", tempRoot),
        () => resolveLegacyMediaFilePath("evil_junction/photo.png", legacyRoot),
        () => resolveStagingMediaFilePath("evil_junction/photo.png", stagingDir),
        () =>
          resolveStagingMediaFilePath(
            "evil_junction/nested/future.png",
            stagingDir
          ),
      ]) {
        try {
          fn()
          expect.unreachable("Expected PATH_TRAVERSAL_DETECTED")
        } catch (err: unknown) {
          const e = err as MediaStorageError
          expect(e).toBeInstanceOf(MediaStorageError)
          expect(e.code).toBe(MediaStorageErrorCode.PATH_TRAVERSAL_DETECTED)
        }
      }
    } finally {
      try {
        fs.rmSync(outsideDir, { recursive: true, force: true })
        fs.rmSync(legacyRoot, { recursive: true, force: true })
        fs.rmSync(stagingDir, { recursive: true, force: true })
      } catch {}
    }
  })

  it("blocks broken symlinks inside root", () => {
    const brokenLink = path.join(tempRoot, "broken.jpg")
    fs.symlinkSync(path.join(tempRoot, "nonexistent.jpg"), brokenLink, "file")

    expect(() =>
      resolveManagedMediaFilePath("broken.jpg", tempRoot)
    ).toThrow(MediaStorageError)
  })

  it("blocks copyMediaToManagedStorage when sourceFilePath escapes sourceRoot via junction or symlink", async () => {
    const sourceRoot = fs.mkdtempSync(
      path.join(os.tmpdir(), "media-source-contained-")
    )
    const outsideDir = fs.mkdtempSync(
      path.join(os.tmpdir(), "media-source-outside-")
    )
    try {
      const outsideImg = path.join(outsideDir, "secret.png")
      fs.writeFileSync(outsideImg, REAL_PNG_1X1)

      const junctionSub = path.join(sourceRoot, "junc")
      fs.symlinkSync(outsideDir, junctionSub, "junction")

      await expect(
        copyMediaToManagedStorage({
          sourceFilePath: path.join(junctionSub, "secret.png"),
          sourceRoot,
          storageKey: "meigen/p1/secret.png",
          expectedMime: "image/png",
          customRoot: tempRoot,
        })
      ).rejects.toMatchObject({
        code: MediaStorageErrorCode.PATH_TRAVERSAL_DETECTED,
      })

      // Also rejects directory as sourceFilePath
      const subDir = path.join(sourceRoot, "subdir")
      fs.mkdirSync(subDir, { recursive: true })
      await expect(
        copyMediaToManagedStorage({
          sourceFilePath: subDir,
          sourceRoot,
          storageKey: "meigen/p1/dir.png",
          customRoot: tempRoot,
        })
      ).rejects.toThrow(MediaStorageError)
    } finally {
      try {
        fs.rmSync(sourceRoot, { recursive: true, force: true })
        fs.rmSync(outsideDir, { recursive: true, force: true })
      } catch {}
    }
  })
})

describe("Structural Media Verification, Magic Bytes & Checksum", () => {
  let tempDir: string

  beforeEach(() => {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "media-verify-test-"))
  })

  afterEach(() => {
    try {
      fs.rmSync(tempDir, { recursive: true, force: true })
    } catch {}
  })

  it("detects valid MIME types from magic bytes in Buffer", () => {
    expect(detectMagicMime(REAL_JPEG_1X1)).toBe("image/jpeg")
    expect(detectMagicMime(REAL_PNG_1X1)).toBe("image/png")
    expect(detectMagicMime(REAL_WEBP_1X1)).toBe("image/webp")
    expect(detectMagicMime(REAL_GIF_1X1)).toBe("image/gif")
    expect(detectMagicMime(REAL_MP4_16X16)).toBe("video/mp4")
    expect(detectMagicMime(REAL_WEBM_16X16)).toBe("video/webm")
    expect(detectMagicMime(Buffer.from("HELLO WORLD"))).toBeNull()
  })

  it("verifies real JPEG/PNG/WebP/GIF/MP4/WebM files on disk with Layer 1 + Layer 2", async () => {
    const cases: Array<{
      name: string
      buf: Buffer
      mime: string
    }> = [
      { name: "sample.jpg", buf: REAL_JPEG_1X1, mime: "image/jpeg" },
      { name: "sample.png", buf: REAL_PNG_1X1, mime: "image/png" },
      { name: "sample.webp", buf: REAL_WEBP_1X1, mime: "image/webp" },
      { name: "sample.gif", buf: REAL_GIF_1X1, mime: "image/gif" },
      { name: "sample.mp4", buf: REAL_MP4_16X16, mime: "video/mp4" },
      { name: "sample.webm", buf: REAL_WEBM_16X16, mime: "video/webm" },
    ]

    for (const tc of cases) {
      const filePath = path.join(tempDir, tc.name)
      fs.writeFileSync(filePath, tc.buf)
      const sha = createHash("sha256").update(tc.buf).digest("hex")

      // With expectedMime & checksum
      const resWithExpected = await verifyFileMimeAndChecksum(
        filePath,
        tc.mime,
        sha
      )
      expect(resWithExpected.detectedMime).toBe(tc.mime)
      expect(resWithExpected.byteSize).toBe(BigInt(tc.buf.length))
      expect(resWithExpected.sha256).toBe(sha)

      // Without expectedMime (must infer detectedMime and still verify structure)
      const resWithoutExpected = await verifyFileMimeAndChecksum(filePath)
      expect(resWithoutExpected.detectedMime).toBe(tc.mime)
      expect(resWithoutExpected.sha256).toBe(sha)
    }
  })

  it("rejects 0-byte, HTML, XML, JSON error bodies, and unrecognizable MIME", async () => {
    const emptyPath = path.join(tempDir, "empty.png")
    fs.writeFileSync(emptyPath, Buffer.alloc(0))
    await expect(verifyFileMimeAndChecksum(emptyPath)).rejects.toMatchObject({
      code: MediaStorageErrorCode.INVALID_MEDIA_STRUCTURE,
    })

    const htmlPath = path.join(tempDir, "err.jpg")
    fs.writeFileSync(
      htmlPath,
      Buffer.from("<!DOCTYPE html><html><body>403 Forbidden</body></html>")
    )
    await expect(verifyFileMimeAndChecksum(htmlPath)).rejects.toMatchObject({
      code: MediaStorageErrorCode.INVALID_MEDIA_STRUCTURE,
    })
    await expect(
      verifyFileMimeAndChecksum(htmlPath, "image/jpeg")
    ).rejects.toMatchObject({
      code: MediaStorageErrorCode.INVALID_MEDIA_STRUCTURE,
    })

    const xmlPath = path.join(tempDir, "err.xml")
    fs.writeFileSync(
      xmlPath,
      Buffer.from('<?xml version="1.0"?><Error><Code>AccessDenied</Code></Error>')
    )
    await expect(verifyFileMimeAndChecksum(xmlPath)).rejects.toMatchObject({
      code: MediaStorageErrorCode.INVALID_MEDIA_STRUCTURE,
    })

    const jsonPath = path.join(tempDir, "err.json")
    fs.writeFileSync(
      jsonPath,
      Buffer.from('{"error": "not found", "status": 404}')
    )
    await expect(verifyFileMimeAndChecksum(jsonPath)).rejects.toMatchObject({
      code: MediaStorageErrorCode.INVALID_MEDIA_STRUCTURE,
    })

    const randomText = path.join(tempDir, "unknown.bin")
    fs.writeFileSync(randomText, Buffer.from("HELLO WORLD RANDOM BYTES"))
    await expect(verifyFileMimeAndChecksum(randomText)).rejects.toMatchObject({
      code: MediaStorageErrorCode.INVALID_MAGIC_BYTES,
    })
  })

  it("rejects truncated magic bytes with INVALID_MAGIC_BYTES", async () => {
    const truncJpegPath = path.join(tempDir, "trunc2.jpg")
    fs.writeFileSync(truncJpegPath, Buffer.from([0xff, 0xd8]))
    await expect(
      verifyFileMimeAndChecksum(truncJpegPath, "image/jpeg")
    ).rejects.toMatchObject({
      code: MediaStorageErrorCode.INVALID_MAGIC_BYTES,
    })

    const truncPngPath = path.join(tempDir, "trunc4.png")
    fs.writeFileSync(truncPngPath, Buffer.from([0x89, 0x50, 0x4e, 0x47]))
    await expect(
      verifyFileMimeAndChecksum(truncPngPath, "image/png")
    ).rejects.toMatchObject({
      code: MediaStorageErrorCode.INVALID_MAGIC_BYTES,
    })

    const truncMp4Path = path.join(tempDir, "trunc4.mp4")
    fs.writeFileSync(truncMp4Path, Buffer.from([0x00, 0x00, 0x00, 0x18]))
    await expect(
      verifyFileMimeAndChecksum(truncMp4Path, "video/mp4")
    ).rejects.toMatchObject({
      code: MediaStorageErrorCode.INVALID_MAGIC_BYTES,
    })
  })

  it("rejects truncated 8-byte PNG, 12-byte PNG, PNG missing IEND, and mid-IDAT truncated PNG with INVALID_MEDIA_STRUCTURE", async () => {
    // 1. 8-byte PNG signature only
    const png8 = path.join(tempDir, "only8.png")
    fs.writeFileSync(png8, REAL_PNG_1X1.subarray(0, 8))
    await expect(
      verifyFileMimeAndChecksum(png8, "image/png")
    ).rejects.toMatchObject({
      code: MediaStorageErrorCode.INVALID_MEDIA_STRUCTURE,
    })
    await expect(verifyFileMimeAndChecksum(png8)).rejects.toMatchObject({
      code: MediaStorageErrorCode.INVALID_MEDIA_STRUCTURE,
    })

    // 2. 12-byte truncated PNG (old broken test vector!)
    const png12 = path.join(tempDir, "only12.png")
    fs.writeFileSync(
      png12,
      Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d])
    )
    await expect(
      verifyFileMimeAndChecksum(png12, "image/png")
    ).rejects.toMatchObject({
      code: MediaStorageErrorCode.INVALID_MEDIA_STRUCTURE,
    })

    // 3. PNG missing IEND (last 12 bytes stripped)
    const pngNoIend = path.join(tempDir, "no-iend.png")
    fs.writeFileSync(pngNoIend, REAL_PNG_1X1.subarray(0, REAL_PNG_1X1.length - 12))
    await expect(
      verifyFileMimeAndChecksum(pngNoIend, "image/png")
    ).rejects.toMatchObject({
      code: MediaStorageErrorCode.INVALID_MEDIA_STRUCTURE,
    })

    // 4. PNG truncated mid-IDAT
    const pngMidCut = path.join(tempDir, "mid-cut.png")
    fs.writeFileSync(pngMidCut, REAL_PNG_1X1.subarray(0, REAL_PNG_1X1.length - 20))
    await expect(verifyFileMimeAndChecksum(pngMidCut)).rejects.toMatchObject({
      code: MediaStorageErrorCode.INVALID_MEDIA_STRUCTURE,
    })
  })

  it("catches PNG with syntactically valid chunks but corrupt IDAT zlib stream via Layer 2 Pillow decoder", async () => {
    const sig = REAL_PNG_1X1.subarray(0, 8)
    const ihdrChunk = REAL_PNG_1X1.subarray(8, 8 + 25)
    const corruptIdatChunk = makePngChunk(
      "IDAT",
      Buffer.from("NOT_VALID_ZLIB_DEFLATE_STREAM_PAYLOAD")
    )
    const iendChunk = makePngChunk("IEND", Buffer.alloc(0))
    const syntheticCorruptPng = Buffer.concat([
      sig,
      ihdrChunk,
      corruptIdatChunk,
      iendChunk,
    ])

    const p = path.join(tempDir, "corrupt-zlib.png")
    fs.writeFileSync(p, syntheticCorruptPng)

    // Layer 1 TS container parser accepts valid chunk framing + CRC32
    await expect(
      verifyMediaStructure(p, "image/png", { decoderMode: "ts-only" })
    ).resolves.toMatchObject({ detectedMime: "image/png" })

    // Layer 2 Pillow decoder rejects corrupt deflate bitstream
    await expect(
      verifyFileMimeAndChecksum(p, "image/png", null, { decoderMode: "auto" })
    ).rejects.toMatchObject({
      code: MediaStorageErrorCode.INVALID_MEDIA_STRUCTURE,
    })
  })

  it("rejects fake-header JPEG, header-only 30-byte JPEG, and JPEG truncated mid-scan", async () => {
    // Fake header JPEG: FF D8 FF E0 ... "test bytes"
    const fakeJpeg = path.join(tempDir, "fake-header.jpg")
    fs.writeFileSync(
      fakeJpeg,
      Buffer.concat([
        Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01]),
        Buffer.from("test bytes fake jpeg payload"),
      ])
    )
    await expect(
      verifyFileMimeAndChecksum(fakeJpeg, "image/jpeg")
    ).rejects.toMatchObject({
      code: MediaStorageErrorCode.INVALID_MEDIA_STRUCTURE,
    })
    await expect(verifyFileMimeAndChecksum(fakeJpeg)).rejects.toMatchObject({
      code: MediaStorageErrorCode.INVALID_MEDIA_STRUCTURE,
    })

    // Header-only 30-byte truncated JPEG
    const headerOnly30 = path.join(tempDir, "header30.jpg")
    fs.writeFileSync(headerOnly30, REAL_JPEG_1X1.subarray(0, 30))
    await expect(
      verifyFileMimeAndChecksum(headerOnly30, "image/jpeg")
    ).rejects.toMatchObject({
      code: MediaStorageErrorCode.INVALID_MEDIA_STRUCTURE,
    })

    // Truncated JPEG missing EOI FF D9
    const truncJpegEnd = path.join(tempDir, "trunc-end.jpg")
    fs.writeFileSync(
      truncJpegEnd,
      REAL_JPEG_1X1.subarray(0, REAL_JPEG_1X1.length - 10)
    )
    await expect(
      verifyFileMimeAndChecksum(truncJpegEnd, "image/jpeg")
    ).rejects.toMatchObject({
      code: MediaStorageErrorCode.INVALID_MEDIA_STRUCTURE,
    })
  })

  it("rejects MP4 missing moov box, truncated MP4, truncated WebP, truncated GIF, and corrupt WebM", async () => {
    // 1. MP4 with only ftyp box (no moov box)
    const ftypOnly = Buffer.from([
      0x00, 0x00, 0x00, 0x14, // size = 20
      0x66, 0x74, 0x79, 0x70, // ftyp
      0x69, 0x73, 0x6f, 0x6d, // isom
      0x00, 0x00, 0x02, 0x00, // minor
      0x69, 0x73, 0x6f, 0x6d, // compat
    ])
    const noMoovPath = path.join(tempDir, "no-moov.mp4")
    fs.writeFileSync(noMoovPath, ftypOnly)
    await expect(
      verifyFileMimeAndChecksum(noMoovPath, "video/mp4")
    ).rejects.toMatchObject({
      code: MediaStorageErrorCode.INVALID_MEDIA_STRUCTURE,
    })
    await expect(verifyFileMimeAndChecksum(noMoovPath)).rejects.toMatchObject({
      code: MediaStorageErrorCode.INVALID_MEDIA_STRUCTURE,
    })

    // 2. Truncated real MP4
    const truncMp4 = path.join(tempDir, "trunc.mp4")
    fs.writeFileSync(
      truncMp4,
      REAL_MP4_16X16.subarray(0, REAL_MP4_16X16.length - 25)
    )
    await expect(
      verifyFileMimeAndChecksum(truncMp4, "video/mp4")
    ).rejects.toMatchObject({
      code: MediaStorageErrorCode.INVALID_MEDIA_STRUCTURE,
    })

    // 3. Truncated 16-byte WebP
    const truncWebp = path.join(tempDir, "trunc.webp")
    fs.writeFileSync(
      truncWebp,
      Buffer.concat([
        Buffer.from("RIFF"),
        Buffer.from([0x20, 0x00, 0x00, 0x00]),
        Buffer.from("WEBP"),
        Buffer.from("VP8 "),
      ])
    )
    await expect(
      verifyFileMimeAndChecksum(truncWebp, "image/webp")
    ).rejects.toMatchObject({
      code: MediaStorageErrorCode.INVALID_MEDIA_STRUCTURE,
    })

    // 4. Truncated GIF missing trailer ;
    const truncGif = path.join(tempDir, "trunc.gif")
    fs.writeFileSync(
      truncGif,
      REAL_GIF_1X1.subarray(0, REAL_GIF_1X1.length - 1)
    )
    await expect(
      verifyFileMimeAndChecksum(truncGif, "image/gif")
    ).rejects.toMatchObject({
      code: MediaStorageErrorCode.INVALID_MEDIA_STRUCTURE,
    })

    // 5. WebM missing Segment marker
    const corruptWebm = path.join(tempDir, "bad.webm")
    fs.writeFileSync(corruptWebm, REAL_WEBM_16X16.subarray(0, 36))
    await expect(
      verifyFileMimeAndChecksum(corruptWebm, "video/webm")
    ).rejects.toMatchObject({
      code: MediaStorageErrorCode.INVALID_MEDIA_STRUCTURE,
    })
  })

  it("enforces decoderMode='required' fail-closed when Python binary is unavailable and enforces maxBytes", async () => {
    const pngPath = path.join(tempDir, "valid.png")
    fs.writeFileSync(pngPath, REAL_PNG_1X1)

    await expect(
      verifyFileMimeAndChecksum(pngPath, "image/png", null, {
        decoderMode: "required",
        pythonBin: path.join(tempDir, "missing-python-bin.exe"),
      })
    ).rejects.toMatchObject({
      code: MediaStorageErrorCode.INVALID_MEDIA_STRUCTURE,
    })

    await expect(
      verifyFileMimeAndChecksum(pngPath, "image/png", null, {
        maxBytes: 10,
      })
    ).rejects.toMatchObject({
      code: MediaStorageErrorCode.MEDIA_TOO_LARGE,
    })
  })

  it("throws CHECKSUM_MISMATCH when SHA-256 does not match expected", async () => {
    const filePath = path.join(tempDir, "test.jpg")
    fs.writeFileSync(filePath, REAL_JPEG_1X1)

    await expect(
      verifyFileMimeAndChecksum(
        filePath,
        "image/jpeg",
        "0000000000000000000000000000000000000000000000000000000000000000"
      )
    ).rejects.toMatchObject({
      code: MediaStorageErrorCode.CHECKSUM_MISMATCH,
    })
  })

  it("throws MEDIA_FILE_NOT_FOUND when file does not exist", async () => {
    await expect(
      verifyFileMimeAndChecksum(path.join(tempDir, "missing.jpg"))
    ).rejects.toMatchObject({
      code: MediaStorageErrorCode.MEDIA_FILE_NOT_FOUND,
    })
  })
})

describe("Atomic Media Copy & Idempotent Crash Recovery", () => {
  let mediaRoot: string
  let sourceDir: string

  const SAMPLE_SHA = createHash("sha256").update(REAL_PNG_1X1).digest("hex")

  beforeEach(() => {
    mediaRoot = fs.mkdtempSync(path.join(os.tmpdir(), "media-storage-root-"))
    sourceDir = fs.mkdtempSync(path.join(os.tmpdir(), "media-source-dir-"))
  })

  afterEach(() => {
    try {
      fs.rmSync(mediaRoot, { recursive: true, force: true })
      fs.rmSync(sourceDir, { recursive: true, force: true })
    } catch {}
  })

  it("copies valid 1x1 PNG atomically from source to target without leaving .part file", async () => {
    const sourcePath = path.join(sourceDir, "source.png")
    fs.writeFileSync(sourcePath, REAL_PNG_1X1)

    const result = await copyMediaToManagedStorage({
      sourceFilePath: sourcePath,
      sourceRoot: sourceDir,
      storageKey: "prompthero/p456/asset-1.png",
      expectedMime: "image/png",
      expectedSha256: SAMPLE_SHA,
      customRoot: mediaRoot,
    })

    expect(result.alreadyExisted).toBe(false)
    expect(result.byteSize).toBe(BigInt(REAL_PNG_1X1.length))
    expect(result.sha256).toBe(SAMPLE_SHA)
    expect(result.detectedMime).toBe("image/png")
    expect(fs.existsSync(result.targetPath)).toBe(true)

    const destDir = path.dirname(result.targetPath)
    const files = fs.readdirSync(destDir)
    expect(files.filter((f) => f.endsWith(".part")).length).toBe(0)
  })

  it("cleans up temporary .part file and does not modify destination on checksum error", async () => {
    const sourcePath = path.join(sourceDir, "valid_source.png")
    fs.writeFileSync(sourcePath, REAL_PNG_1X1)

    const targetKey = "meigen/p1/asset.png"
    const expectedTarget = path.join(mediaRoot, targetKey)

    await expect(
      copyMediaToManagedStorage({
        sourceFilePath: sourcePath,
        storageKey: targetKey,
        expectedMime: "image/png",
        expectedSha256:
          "ffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffff",
        customRoot: mediaRoot,
      })
    ).rejects.toMatchObject({
      code: MediaStorageErrorCode.CHECKSUM_MISMATCH,
    })

    expect(fs.existsSync(expectedTarget)).toBe(false)
    if (fs.existsSync(path.dirname(expectedTarget))) {
      const files = fs.readdirSync(path.dirname(expectedTarget))
      expect(files.filter((f) => f.endsWith(".part")).length).toBe(0)
    }
  })

  it("rejects truncated PNG, PNG missing IEND, fake-header JPEG, and MP4 missing moov in copyMediaToManagedStorage without leaving .part or overwriting target", async () => {
    const invalidPayloads: Array<{
      filename: string
      storageKey: string
      expectedMime: string
      bytes: Buffer
    }> = [
      {
        filename: "trunc8.png",
        storageKey: "meigen/bad/trunc8.png",
        expectedMime: "image/png",
        bytes: REAL_PNG_1X1.subarray(0, 8),
      },
      {
        filename: "no-iend.png",
        storageKey: "meigen/bad/no-iend.png",
        expectedMime: "image/png",
        bytes: REAL_PNG_1X1.subarray(0, REAL_PNG_1X1.length - 12),
      },
      {
        filename: "fake-header.jpg",
        storageKey: "meigen/bad/fake-header.jpg",
        expectedMime: "image/jpeg",
        bytes: Buffer.concat([
          Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01]),
          Buffer.from("test bytes"),
        ]),
      },
      {
        filename: "no-moov.mp4",
        storageKey: "meigen/bad/no-moov.mp4",
        expectedMime: "video/mp4",
        bytes: Buffer.from([
          0x00, 0x00, 0x00, 0x14, 0x66, 0x74, 0x79, 0x70, 0x69, 0x73, 0x6f,
          0x6d, 0x00, 0x00, 0x02, 0x00, 0x69, 0x73, 0x6f, 0x6d,
        ]),
      },
    ]

    for (const tc of invalidPayloads) {
      const sourcePath = path.join(sourceDir, tc.filename)
      fs.writeFileSync(sourcePath, tc.bytes)
      const expectedTarget = resolveManagedMediaFilePath(
        tc.storageKey,
        mediaRoot
      )

      await expect(
        copyMediaToManagedStorage({
          sourceFilePath: sourcePath,
          storageKey: tc.storageKey,
          expectedMime: tc.expectedMime,
          customRoot: mediaRoot,
        })
      ).rejects.toMatchObject({
        code: MediaStorageErrorCode.INVALID_MEDIA_STRUCTURE,
      })

      expect(fs.existsSync(expectedTarget)).toBe(false)
      if (fs.existsSync(path.dirname(expectedTarget))) {
        const files = fs.readdirSync(path.dirname(expectedTarget))
        expect(files.filter((f) => f.endsWith(".part")).length).toBe(0)
      }
    }

    // Verify existing valid destination file is NOT overwritten when copyMediaToManagedStorage fails structural verification
    const protectedKey = "meigen/bad/existing-valid.jpg"
    const protectedTarget = resolveManagedMediaFilePath(protectedKey, mediaRoot)
    fs.mkdirSync(path.dirname(protectedTarget), { recursive: true })
    fs.writeFileSync(protectedTarget, REAL_JPEG_1X1)

    const badJpegSource = path.join(sourceDir, "overwrite-attempt.jpg")
    fs.writeFileSync(badJpegSource, REAL_JPEG_1X1.subarray(0, 30))

    await expect(
      copyMediaToManagedStorage({
        sourceFilePath: badJpegSource,
        storageKey: protectedKey,
        expectedMime: "image/jpeg",
        customRoot: mediaRoot,
      })
    ).rejects.toMatchObject({
      code: MediaStorageErrorCode.INVALID_MEDIA_STRUCTURE,
    })

    expect(fs.readFileSync(protectedTarget).equals(REAL_JPEG_1X1)).toBe(true)
    const filesAfter = fs.readdirSync(path.dirname(protectedTarget))
    expect(filesAfter.filter((f) => f.endsWith(".part")).length).toBe(0)
  })

  it("cleans up temporary .part file when magic bytes validation fails", async () => {
    const sourcePath = path.join(sourceDir, "bad_magic.jpg")
    fs.writeFileSync(sourcePath, Buffer.from("THIS IS NOT A VALID JPEG"))

    const targetKey = "meigen/p2/asset.jpg"
    const expectedTarget = path.join(mediaRoot, targetKey)

    await expect(
      copyMediaToManagedStorage({
        sourceFilePath: sourcePath,
        storageKey: targetKey,
        expectedMime: "image/jpeg",
        customRoot: mediaRoot,
      })
    ).rejects.toMatchObject({
      code: MediaStorageErrorCode.INVALID_MAGIC_BYTES,
    })

    expect(fs.existsSync(expectedTarget)).toBe(false)
    if (fs.existsSync(path.dirname(expectedTarget))) {
      const files = fs.readdirSync(path.dirname(expectedTarget))
      expect(files.filter((f) => f.endsWith(".part")).length).toBe(0)
    }
  })

  it("recovers idempotently if destination file already exists with matching SHA-256", async () => {
    const sourcePath = path.join(sourceDir, "source.png")
    fs.writeFileSync(sourcePath, REAL_PNG_1X1)

    const targetKey = "youmind/p999/asset.png"

    const firstResult = await copyMediaToManagedStorage({
      sourceFilePath: sourcePath,
      storageKey: targetKey,
      expectedMime: "image/png",
      expectedSha256: SAMPLE_SHA,
      customRoot: mediaRoot,
    })
    expect(firstResult.alreadyExisted).toBe(false)

    const secondResult = await copyMediaToManagedStorage({
      sourceFilePath: sourcePath,
      storageKey: targetKey,
      expectedMime: "image/png",
      expectedSha256: SAMPLE_SHA,
      customRoot: mediaRoot,
    })
    expect(secondResult.alreadyExisted).toBe(true)
    expect(secondResult.sha256).toBe(SAMPLE_SHA)
  })

  it("atomically replaces existing file if existing destination file is corrupt", async () => {
    const sourcePath = path.join(sourceDir, "source.png")
    fs.writeFileSync(sourcePath, REAL_PNG_1X1)

    const targetKey = "youmind/p888/asset.png"
    const targetPath = resolveManagedMediaFilePath(targetKey, mediaRoot)
    fs.mkdirSync(path.dirname(targetPath), { recursive: true })
    fs.writeFileSync(targetPath, Buffer.from([0x00, 0x00, 0x00, 0x00]))

    const result = await copyMediaToManagedStorage({
      sourceFilePath: sourcePath,
      storageKey: targetKey,
      expectedMime: "image/png",
      expectedSha256: SAMPLE_SHA,
      customRoot: mediaRoot,
    })

    expect(result.alreadyExisted).toBe(false)
    expect(result.sha256).toBe(SAMPLE_SHA)
    const diskContent = fs.readFileSync(targetPath)
    expect(diskContent.equals(REAL_PNG_1X1)).toBe(true)
  })

  it("throws SOURCE_FILE_NOT_FOUND when source file does not exist", async () => {
    await expect(
      copyMediaToManagedStorage({
        sourceFilePath: path.join(sourceDir, "nonexistent.png"),
        storageKey: "test/p1/img.png",
        customRoot: mediaRoot,
      })
    ).rejects.toMatchObject({
      code: MediaStorageErrorCode.SOURCE_FILE_NOT_FOUND,
    })
  })
})
