import { createHash, randomUUID } from "node:crypto"
import * as fs from "node:fs"
import * as os from "node:os"
import * as path from "node:path"
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest"

import { prisma } from "@/server/db"
import { ensurePromptSources } from "../data/sources"
import { closeMediaVerifierPool } from "../media/storage"
import { executeLegacyImport } from "./execute"
import { computeManifestSha256 } from "./manifest"
import {
  copyMediaToManagedStorage,
  resolveLegacyMediaFilePath,
} from "./storage-interop"
import type { LegacyImportItemManifest, LegacyImportManifest } from "./types"

const REAL_JPEG_1X1 = Buffer.from(
  "/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/2wBDAQkJCQwLDBgNDRgyIRwhMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjL/wAARCAABAAEDASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwDi6KKK+ZP3E//Z",
  "base64"
)
function makeDistinctValidJpeg(tag: string): Buffer {
  const payload = Buffer.from(tag, "utf8")
  const comMarker = Buffer.allocUnsafe(4 + payload.length)
  comMarker[0] = 0xff
  comMarker[1] = 0xfe
  comMarker.writeUInt16BE(payload.length + 2, 2)
  payload.copy(comMarker, 4)
  return Buffer.concat([
    REAL_JPEG_1X1.subarray(0, 2),
    comMarker,
    REAL_JPEG_1X1.subarray(2),
  ])
}

const enabled = Boolean(process.env.DATABASE_URL_TEST)

afterAll(async () => {
  await closeMediaVerifierPool()
})

describe("executeLegacyImport and storage operations", () => {
  let tmpRoot: string
  let legacyRoot: string
  let mediaRoot: string

  beforeEach(() => {
    tmpRoot = path.join(os.tmpdir(), `execute-test-${randomUUID()}`)
    legacyRoot = path.join(tmpRoot, "legacy")
    mediaRoot = path.join(tmpRoot, "managed-media")
    fs.mkdirSync(legacyRoot, { recursive: true })
    fs.mkdirSync(mediaRoot, { recursive: true })
  })

  afterEach(() => {
    try {
      fs.rmSync(tmpRoot, { recursive: true, force: true })
    } catch {}
  })

  describe("Manifest verification and dry-run guarantees", () => {
    it("rejects outdated or tampered manifest with MANIFEST_OUTDATED_PREVIEW_REQUIRED", async () => {
      const item: LegacyImportItemManifest = {
        sourceKey: "prompts-chat",
        legacyId: "c1",
        sourceIdentity: "c1",
        canonicalUrl: "https://prompts.chat/prompts/c1",
        title: "Chat 1",
        promptText: "Text 1",
        sourceType: "text",
        media: [],
        rawMetadata: {},
      }

      const tamperedManifest: LegacyImportManifest = {
        manifestId: "m-outdated",
        sourceKey: "prompts-chat",
        manifestSha256: "0000000000000000000000000000000000000000000000000000000000000000",
        sourceSnapshotHash: "hash123",
        generatedAt: new Date().toISOString(),
        totalItems: 1,
        estimatedBytesToCopy: 0,
        mediaFoundCount: 0,
        mediaMissingCount: 0,
        unreferencedMediaCount: 0,
        items: [item],
        unreferencedFiles: [],
      }

      await expect(
        executeLegacyImport(prisma, {
          manifest: tamperedManifest,
          sourceId: "src-dummy",
        })
      ).rejects.toThrow("MANIFEST_OUTDATED_PREVIEW_REQUIRED")
    })

    it("respects dryRunOnly without writing or copying", async () => {
      const item: LegacyImportItemManifest = {
        sourceKey: "prompts-chat",
        legacyId: "c_dry",
        sourceIdentity: "c_dry",
        canonicalUrl: "https://prompts.chat/prompts/c_dry",
        title: "Dry Run Prompt",
        promptText: "Dry run text",
        sourceType: "text",
        media: [],
        rawMetadata: {},
      }

      const validSha = computeManifestSha256([item])
      const manifest: LegacyImportManifest = {
        manifestId: "m-dry",
        sourceKey: "prompts-chat",
        manifestSha256: validSha,
        sourceSnapshotHash: "snap_dry",
        generatedAt: new Date().toISOString(),
        totalItems: 1,
        estimatedBytesToCopy: 0,
        mediaFoundCount: 0,
        mediaMissingCount: 0,
        unreferencedMediaCount: 0,
        items: [item],
        unreferencedFiles: [],
      }

      const res = await executeLegacyImport(prisma, {
        manifest,
        sourceId: "src-dummy",
        dryRunOnly: true,
      })

      expect(res.totalProcessed).toBe(0)
      expect(res.createdCount).toBe(0)
    })
  })

  describe("Storage atomic operations and path security", () => {
    it("safely resolves relative paths and blocks traversal and NTFS ADS", () => {
      const validSub = path.join(legacyRoot, "sub")
      fs.mkdirSync(validSub, { recursive: true })
      const sampleFile = path.join(validSub, "sample.jpg")
      fs.writeFileSync(sampleFile, "sample content")

      // Valid relative path
      const resolved = resolveLegacyMediaFilePath(legacyRoot, "sub/sample.jpg")
      expect(resolved).toBe(sampleFile)

      // Rejects path traversal with ..
      expect(() =>
        resolveLegacyMediaFilePath(legacyRoot, "../outside.jpg")
      ).toThrow()

      // Rejects absolute path
      expect(() =>
        resolveLegacyMediaFilePath(legacyRoot, "C:/Windows/system32.dll")
      ).toThrow()

      // Rejects NTFS ADS with colon
      expect(() =>
        resolveLegacyMediaFilePath(legacyRoot, "sample.jpg:hidden_stream")
      ).toThrow(/INVALID_MEDIA_PATH|UNSAFE_LEGACY_MEDIA_PATH/)
    })

    it("copies media to managed storage atomically with .part and verifies checksum", async () => {
      const sourceFile = path.join(legacyRoot, "test_image.jpg")
      const content = REAL_JPEG_1X1
      fs.writeFileSync(sourceFile, content)

      const expectedSha256 = createHash("sha256").update(content).digest("hex")

      const res = await copyMediaToManagedStorage({
        sourceFilePath: sourceFile,
        storageKey: "meigen/prompt_1/asset_1.jpg",
        mediaRoot,
        expectedSha256,
        expectedMime: "image/jpeg",
      })

      expect(res.byteSize).toBe(content.length)
      expect(res.sha256).toBe(expectedSha256)
      expect(res.mimeType).toBe("image/jpeg")

      const destPath = path.join(mediaRoot, "meigen", "prompt_1", "asset_1.jpg")
      expect(fs.existsSync(destPath)).toBe(true)
      expect(fs.readFileSync(destPath)).toEqual(content)

      // Idempotent copy: running again with matching sha256 returns without error
      const res2 = await copyMediaToManagedStorage({
        sourceFilePath: sourceFile,
        storageKey: "meigen/prompt_1/asset_1.jpg",
        mediaRoot,
        expectedSha256,
      })
      expect(res2.sha256).toBe(expectedSha256)

      // Checksum mismatch triggers failure and cleans up .part file
      await expect(
        copyMediaToManagedStorage({
          sourceFilePath: sourceFile,
          storageKey: "meigen/prompt_1/asset_2.jpg",
          mediaRoot,
          expectedSha256: "0000000000000000000000000000000000000000000000000000000000000000",
        })
      ).rejects.toThrow("CHECKSUM_MISMATCH")

      const destPath2 = path.join(mediaRoot, "meigen", "prompt_1", "asset_2.jpg")
      expect(fs.existsSync(destPath2)).toBe(false)
    })
  })

  // -----------------------------------------------------------------------
  // Database Integration Tests (isolated personal_workspace_test)
  // -----------------------------------------------------------------------
  describe.skipIf(!enabled)("Database idempotent execution & user state preservation", () => {
    let sourceId: string
    const testPrefix = `import-exec-${randomUUID().slice(0, 8)}`

    beforeAll(async () => {
      await ensurePromptSources(prisma)
      const src = await prisma.promptSource.findUniqueOrThrow({
        where: { key: "prompts-chat" },
        select: { id: true },
      })
      sourceId = src.id
    })

    it("runs idempotent import twice, preserves user notes/overrides, and updates media status", async () => {
      // Create unique local media file in legacyRoot (avoids shared sha256 asset collision across runs)
      const legacyMediaSub = path.join(legacyRoot, "prompts-chat", "media")
      fs.mkdirSync(legacyMediaSub, { recursive: true })
      const legacyImg = path.join(legacyMediaSub, "icon.jpg")
      const imgBuffer = makeDistinctValidJpeg(testPrefix)
      fs.writeFileSync(legacyImg, imgBuffer)
      const imgSha = createHash("sha256").update(imgBuffer).digest("hex")

      const identity = `${testPrefix}-item-1`
      const item: LegacyImportItemManifest = {
        sourceKey: "prompts-chat",
        legacyId: identity,
        sourceIdentity: identity,
        canonicalUrl: `https://prompts.chat/prompts/${identity}`,
        title: "Idempotent Test Prompt",
        promptText: "A comprehensive prompt for testing idempotency",
        sourceType: "text",
        categories: ["Testing"],
        tags: ["idempotent", "vitest"],
        media: [
          {
            role: "image",
            sourceRelativePath: "prompts-chat/media/icon.jpg",
            remoteUrl: `https://prompts.chat/media/${identity}.jpg`,
            expectedMime: "image/jpeg",
            bytes: imgBuffer.length,
            sha256: imgSha,
            status: "found",
            position: 0,
            mediaKey: `${identity}:image:0`,
            mappingConfidence: "exact",
          },
        ],
        rawMetadata: { sample: true },
      }

      const validSha = computeManifestSha256([item])
      const manifest: LegacyImportManifest = {
        manifestId: `m-${testPrefix}`,
        sourceKey: "prompts-chat",
        manifestSha256: validSha,
        sourceSnapshotHash: `snap-${testPrefix}`,
        generatedAt: new Date().toISOString(),
        totalItems: 1,
        estimatedBytesToCopy: imgBuffer.length,
        mediaFoundCount: 1,
        mediaMissingCount: 0,
        unreferencedMediaCount: 0,
        items: [item],
        unreferencedFiles: [],
      }

      let chunkCalls = 0
      // 1. First execution -> createdCount = 1, unchangedCount = 0
      const res1 = await executeLegacyImport(prisma, {
        manifest,
        sourceId,
        legacyRoot,
        mediaRoot,
        chunkSize: 10,
        onChunk: (prog) => {
          chunkCalls++
          expect(prog.total).toBe(1)
        },
      })

      expect(res1.createdCount).toBe(1)
      expect(res1.unchangedCount).toBe(0)
      expect(res1.mediaCopiedCount).toBe(1)
      expect(chunkCalls).toBe(1)

      // Verify prompt entry created and media rolled up to ready
      const entry = await prisma.promptEntry.findUnique({
        where: {
          sourceId_sourceIdentity: {
            sourceId,
            sourceIdentity: identity,
          },
        },
        include: {
          currentRevision: {
            include: {
              media: {
                include: { asset: true },
              },
            },
          },
        },
      })
      expect(entry).not.toBeNull()
      expect(entry?.mediaSummaryStatus).toBe("ready")
      expect(entry?.hasLocalMedia).toBe(true)
      expect(entry?.currentRevision?.media.length).toBe(1)
      expect(entry?.currentRevision?.media[0]?.status).toBe("ready")
      expect(entry?.currentRevision?.media[0]?.asset?.status).toBe("ready")

      // Add user note and admin override to simulate active user engagement
      let createdTestUserId: string | null = null
      let testUser = await prisma.user.findFirst({ select: { id: true } })
      if (!testUser) {
        const u = await prisma.user.create({
          data: {
            id: randomUUID(),
            email: `execute-test-${randomUUID()}@example.test`,
            name: "Test User",
            role: "user",
          },
          select: { id: true },
        })
        testUser = u
        createdTestUserId = u.id
      }

      await prisma.promptUserState.create({
        data: {
          promptId: entry!.id,
          userId: testUser.id,
          isFavorite: true,
          note: "Do not overwrite this user note!",
        },
      })

      await prisma.promptAdminOverride.create({
        data: {
          promptId: entry!.id,
          titleOverride: "Admin Overridden Title",
          reason: "Manual curation",
          updatedById: testUser.id,
        },
      })

      // 2. Second execution with identical manifest -> createdCount = 0, unchangedCount = 1
      const res2 = await executeLegacyImport(prisma, {
        manifest,
        sourceId,
        legacyRoot,
        mediaRoot,
      })

      expect(res2.createdCount).toBe(0)
      expect(res2.revisionCount).toBe(0)
      expect(res2.unchangedCount).toBe(1)
      expect(res2.mediaCopiedCount).toBe(0) // No redundant media copying

      // Verify user note and admin override are preserved
      if (testUser) {
        const userState = await prisma.promptUserState.findUnique({
          where: {
            userId_promptId: {
              userId: testUser.id,
              promptId: entry!.id,
            },
          },
        })
        expect(userState?.note).toBe("Do not overwrite this user note!")
        expect(userState?.isFavorite).toBe(true)
      }

      const override = await prisma.promptAdminOverride.findUnique({
        where: { promptId: entry!.id },
      })
      expect(override?.titleOverride).toBe("Admin Overridden Title")

      // Clean up test data
      const assetIds = (entry?.currentRevision?.media ?? [])
        .map((m) => m.assetId)
        .filter((id): id is string => Boolean(id))
      await prisma.promptAdminOverride.deleteMany({ where: { promptId: entry!.id } })
      await prisma.promptUserState.deleteMany({ where: { promptId: entry!.id } })
      await prisma.promptMedia.deleteMany({ where: { revision: { promptId: entry!.id } } })
      if (assetIds.length > 0) {
        await prisma.mediaAsset.deleteMany({ where: { id: { in: assetIds } } })
      }
      await prisma.promptRevision.deleteMany({ where: { promptId: entry!.id } })
      await prisma.promptEntry.delete({ where: { id: entry!.id } })
      if (createdTestUserId) {
        await prisma.user.delete({ where: { id: createdTestUserId } }).catch(() => {})
      }
    })
  })
})
