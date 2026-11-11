import { createHash, randomUUID } from "node:crypto"
import * as fs from "node:fs"
import * as os from "node:os"
import * as path from "node:path"
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
} from "vitest"

import { prisma } from "@/server/db"
import { ensurePromptSources } from "../data/sources"
import { confirmLegacyImportBatch } from "./confirm"
import {
  computeLegacySourceSnapshotHash,
  computeManifestSha256,
  generateAndPersistLegacyImportPreview,
  generateLegacyImportManifest,
  loadVerifiedPersistedLegacyManifest,
  persistLegacyImportManifest,
  resolvePersistedManifestsRoot,
  toLegacyImportPreviewDTO,
  verifyManifestIntegrity,
} from "./manifest"

describe("Manifest generation and dry-run integrity", () => {
  let tmpRoot: string

  beforeEach(() => {
    tmpRoot = path.join(os.tmpdir(), `manifest-test-${randomUUID()}`)
    fs.mkdirSync(tmpRoot, { recursive: true })
  })

  afterEach(() => {
    try {
      fs.rmSync(tmpRoot, { recursive: true, force: true })
    } catch {}
  })

  it("generates dry-run manifest for all 4 sources with correct media classification", async () => {
    // -------------------------------------------------------------
    // 1. MeiGen Fixture
    // -------------------------------------------------------------
    const meigenRoot = path.join(tmpRoot, "meigen-prompts")
    const meigenExports = path.join(meigenRoot, "exports")
    const meigenImages = path.join(meigenRoot, "prompts", "image")
    const meigenVideos = path.join(meigenRoot, "prompts", "video")
    fs.mkdirSync(meigenExports, { recursive: true })
    fs.mkdirSync(meigenImages, { recursive: true })
    fs.mkdirSync(meigenVideos, { recursive: true })

    // Prompt 1: Image prompt with 2 found images
    const mgFolder1 = path.join(meigenImages, "mg-prompt-101")
    fs.mkdirSync(mgFolder1, { recursive: true })
    fs.writeFileSync(path.join(mgFolder1, "image_01.jpg"), Buffer.alloc(1024, 0x01))
    fs.writeFileSync(path.join(mgFolder1, "image_02.jpg"), Buffer.alloc(2048, 0x02))

    // Prompt 2: Video prompt missing file
    // (no video file created)

    // Orphan file: not referenced by any prompt
    const orphanFolder = path.join(meigenImages, "orphan-folder")
    fs.mkdirSync(orphanFolder, { recursive: true })
    fs.writeFileSync(path.join(orphanFolder, "image_01.jpg"), Buffer.alloc(512, 0x99))

    const meigenData = [
      {
        id: "101",
        title: "MeiGen Cyber Cat",
        prompt_text: "A cyberpunk cat in neon alley",
        prompt_type: "image",
        ai_model: "Midjourney",
        images: ["https://images.meigen.ai/101/0.jpg", "https://images.meigen.ai/101/1.jpg"],
        created_at: "2026-11-10T10:00:00Z",
      },
      {
        id: "102",
        title: "MeiGen Flying Drone",
        prompt_text: "A drone flying over mountains",
        prompt_type: "video",
        ai_model: "Runway",
        videos: ["https://videos.meigen.ai/102.mp4"],
        created_at: "2026-11-10T11:00:00Z",
      },
    ]
    fs.writeFileSync(
      path.join(meigenExports, "all_prompts.json"),
      JSON.stringify(meigenData, null, 2),
      "utf8"
    )

    const meigenResult = await generateLegacyImportManifest("meigen", {
      legacyRoot: tmpRoot,
    })
    expect(meigenResult.manifest.sourceKey).toBe("meigen")
    expect(meigenResult.manifest.totalItems).toBe(2)
    expect(meigenResult.manifest.mediaFoundCount).toBe(2)
    expect(meigenResult.manifest.mediaMissingCount).toBe(1)
    expect(meigenResult.manifest.unreferencedMediaCount).toBe(1)
    expect(meigenResult.manifest.estimatedBytesToCopy).toBe(1024 + 2048)
    expect(meigenResult.summary.mediaGroups.mediaFound).toBe(1)
    expect(meigenResult.summary.mediaGroups.mediaMissing).toBe(1)
    expect(meigenResult.summary.mediaGroups.orphanFiles).toBe(1)

    // -------------------------------------------------------------
    // 2. PromptHero Fixture
    // -------------------------------------------------------------
    const phRoot = path.join(tmpRoot, "prompthero-video")
    const phExports = path.join(phRoot, "exports")
    const phPrompts = path.join(phRoot, "prompts")
    fs.mkdirSync(phExports, { recursive: true })
    fs.mkdirSync(phPrompts, { recursive: true })

    const phSlugFolder = path.join(phPrompts, "cyber-car-ph01")
    fs.mkdirSync(phSlugFolder, { recursive: true })
    fs.writeFileSync(path.join(phSlugFolder, "video_01.mp4"), Buffer.alloc(4096, 0x03))
    fs.writeFileSync(path.join(phSlugFolder, "thumbnail.jpg"), Buffer.alloc(1024, 0x04))

    const phData = [
      {
        id: "ph_ph01",
        slug: "cyber-car-ph01",
        title: "Cyberpunk Sports Car",
        prompt_text: "Sports car speeding through futuristic city",
        prompt_type: "video",
        model: "Luma",
        video_urls: ["https://cdn.prompthero.com/ph01.mp4"],
        thumbnail_url: "https://cdn.prompthero.com/ph01.jpg",
        created_at: "2026-11-10T12:00:00Z",
      },
    ]
    fs.writeFileSync(
      path.join(phExports, "all_prompts.json"),
      JSON.stringify(phData, null, 2),
      "utf8"
    )

    const phResult = await generateLegacyImportManifest("prompthero", {
      legacyRoot: tmpRoot,
    })
    expect(phResult.manifest.sourceKey).toBe("prompthero")
    expect(phResult.manifest.totalItems).toBe(1)
    expect(phResult.manifest.mediaFoundCount).toBe(2)
    expect(phResult.manifest.mediaMissingCount).toBe(0)
    expect(phResult.manifest.estimatedBytesToCopy).toBe(4096 + 1024)

    // -------------------------------------------------------------
    // 3. prompts.chat Fixture (Pure Text -> noMediaNeeded)
    // -------------------------------------------------------------
    const chatRoot = path.join(tmpRoot, "prompts-chat")
    const chatExports = path.join(chatRoot, "exports")
    fs.mkdirSync(chatExports, { recursive: true })

    const chatData = [
      {
        id: "chat_001",
        title: "Act as a Linux Terminal",
        prompt_text: "I want you to act as a linux terminal.",
        prompt_type: "text",
        category: "Development",
        tags: ["linux", "terminal"],
        images: [],
        videos: [],
        media_url: "",
      },
    ]
    fs.writeFileSync(
      path.join(chatExports, "all_prompts.json"),
      JSON.stringify(chatData, null, 2),
      "utf8"
    )

    const chatResult = await generateLegacyImportManifest("prompts-chat", {
      legacyRoot: tmpRoot,
    })
    expect(chatResult.manifest.sourceKey).toBe("prompts-chat")
    expect(chatResult.manifest.totalItems).toBe(1)
    expect(chatResult.manifest.mediaFoundCount).toBe(0)
    expect(chatResult.manifest.mediaMissingCount).toBe(0)
    expect(chatResult.summary.mediaGroups.noMediaNeeded).toBe(1)

    // -------------------------------------------------------------
    // 4. YouMind Fixture
    // -------------------------------------------------------------
    const ymRoot = path.join(tmpRoot, "youmind-prompts")
    const ymDataDir = path.join(ymRoot, "data")
    const ymVideosDir = path.join(ymRoot, "videos", "ym-slug-01")
    fs.mkdirSync(ymDataDir, { recursive: true })
    fs.mkdirSync(ymVideosDir, { recursive: true })

    const ymVideoFile = path.join(ymVideosDir, "sample_clip.mp4")
    fs.writeFileSync(ymVideoFile, Buffer.alloc(8192, 0x05))

    const ymData = [
      {
        id: "ym_001",
        title: "YouMind Drone Flight",
        prompt_text: "FPV cinematic drone camera shot",
        prompt_type: "video",
        ai_model: "Sora",
        source_url: "https://youmind.com/video-prompts/ym-slug-01",
        video_files: ["youmind-prompts/videos/ym-slug-01/sample_clip.mp4"],
        video_url: "https://cms-assets.youmind.com/media/ym01.mp4",
        created_at: "2026-11-10T14:00:00Z",
      },
    ]
    fs.writeFileSync(
      path.join(ymDataDir, "all_prompts.json"),
      JSON.stringify(ymData, null, 2),
      "utf8"
    )

    const ymResult = await generateLegacyImportManifest("youmind", {
      legacyRoot: tmpRoot,
    })
    expect(ymResult.manifest.sourceKey).toBe("youmind")
    expect(ymResult.manifest.totalItems).toBe(1)
    expect(ymResult.manifest.mediaFoundCount).toBe(1)
    expect(ymResult.manifest.estimatedBytesToCopy).toBe(8192)
  })

  it("identifies ambiguous mapping when multiple candidate folders exist", async () => {
    const meigenRoot = path.join(tmpRoot, "meigen-prompts")
    const meigenExports = path.join(meigenRoot, "exports")
    const meigenImages = path.join(meigenRoot, "prompts", "image")
    fs.mkdirSync(meigenExports, { recursive: true })
    fs.mkdirSync(meigenImages, { recursive: true })

    // Create two ambiguous folders for the same ID "999"
    fs.mkdirSync(path.join(meigenImages, "art-style-a-999"), { recursive: true })
    fs.mkdirSync(path.join(meigenImages, "art-style-b-999"), { recursive: true })

    const meigenData = [
      {
        id: "999",
        title: "Ambiguous Artwork",
        prompt_text: "Abstract concept with conflicting folders",
        prompt_type: "image",
        created_at: "2026-11-10T10:00:00Z",
      },
    ]
    fs.writeFileSync(
      path.join(meigenExports, "all_prompts.json"),
      JSON.stringify(meigenData, null, 2),
      "utf8"
    )

    const res = await generateLegacyImportManifest("meigen", {
      legacyRoot: tmpRoot,
    })
    expect(res.manifest.totalItems).toBe(1)
    const item = res.manifest.items[0]!
    expect(item.media.length).toBe(1)
    expect(item.media[0]!.status).toBe("ambiguous")
    expect(item.media[0]!.mappingConfidence).toBe("ambiguous")
    expect(item.media[0]!.reason).toContain("Ambiguous match")
  })

  it("manifestSha256 is invariant to item ordering and deterministic", () => {
    const itemA = {
      sourceKey: "meigen" as const,
      legacyId: "1",
      sourceIdentity: "id-1",
      canonicalUrl: "https://www.meigen.ai/prompt/1",
      title: "Item 1",
      promptText: "Text 1",
      sourceType: "image",
      media: [],
      rawMetadata: {},
    }
    const itemB = {
      sourceKey: "meigen" as const,
      legacyId: "2",
      sourceIdentity: "id-2",
      canonicalUrl: "https://www.meigen.ai/prompt/2",
      title: "Item 2",
      promptText: "Text 2",
      sourceType: "image",
      media: [],
      rawMetadata: {},
    }

    const hash1 = computeManifestSha256([itemA, itemB])
    const hash2 = computeManifestSha256([itemB, itemA])

    expect(hash1).toBe(hash2)
    expect(hash1.length).toBe(64)

    // Altering title changes hash
    const itemAEdited = { ...itemA, title: "Item 1 Edited" }
    const hash3 = computeManifestSha256([itemAEdited, itemB])
    expect(hash3).not.toBe(hash1)
  })

  it("verifies manifest integrity against source snapshot hash", () => {
    const snapshotHash = createHash("sha256").update("sample json data").digest("hex")
    const item = {
      sourceKey: "prompts-chat" as const,
      legacyId: "c1",
      sourceIdentity: "c1",
      canonicalUrl: "https://prompts.chat/prompts/c1",
      title: "Sample Chat",
      promptText: "Tell me a joke",
      sourceType: "text",
      media: [],
      rawMetadata: {},
    }
    const manifestSha = computeManifestSha256([item])

    const manifest = {
      manifestId: "m-123",
      sourceKey: "prompts-chat" as const,
      manifestSha256: manifestSha,
      sourceSnapshotHash: snapshotHash,
      generatedAt: new Date().toISOString(),
      totalItems: 1,
      estimatedBytesToCopy: 0,
      mediaFoundCount: 0,
      mediaMissingCount: 0,
      unreferencedMediaCount: 0,
      items: [item],
      unreferencedFiles: [],
    }

    // Valid integrity
    expect(verifyManifestIntegrity(manifest, snapshotHash)).toBe(true)

    // Snapshot changed
    expect(verifyManifestIntegrity(manifest, "different_snapshot_hash")).toBe(false)

    // Manifest items modified
    const tamperedManifest = {
      ...manifest,
      items: [{ ...item, promptText: "Tampered prompt text" }],
    }
    expect(verifyManifestIntegrity(tamperedManifest, snapshotHash)).toBe(false)
  })
})

function createLargeMeigenFixture(
  rootDir: string,
  options: { itemCount?: number; orphanCount?: number } = {}
) {
  const itemCount = options.itemCount ?? 3000
  const orphanCount = options.orphanCount ?? 25
  const legacyRoot = path.join(rootDir, "legacy")
  const manifestsRoot = path.join(rootDir, "manifests")
  const meigenRoot = path.join(legacyRoot, "meigen-prompts")
  const meigenExports = path.join(meigenRoot, "exports")
  const meigenImages = path.join(meigenRoot, "prompts", "image")
  const meigenVideos = path.join(meigenRoot, "prompts", "video")
  fs.mkdirSync(meigenExports, { recursive: true })
  fs.mkdirSync(meigenImages, { recursive: true })
  fs.mkdirSync(meigenVideos, { recursive: true })
  fs.mkdirSync(manifestsRoot, { recursive: true })

  // Create referenced media for item 1
  const itemFolder = path.join(meigenImages, "cyber-1")
  fs.mkdirSync(itemFolder, { recursive: true })
  fs.writeFileSync(path.join(itemFolder, "image_01.jpg"), Buffer.alloc(256, 0xaa))

  // Create orphan media files to verify sampleUnreferencedFiles cap of 20
  for (let o = 0; o < orphanCount; o++) {
    const oFolder = path.join(
      meigenImages,
      `orphan-folder-${String(o).padStart(2, "0")}-unused`
    )
    fs.mkdirSync(oFolder, { recursive: true })
    fs.writeFileSync(path.join(oFolder, "image_01.jpg"), Buffer.alloc(64, 0x11))
  }

  const padding = "detailed cyberpunk neon skyline volumetric fog ".repeat(6)
  const records = Array.from({ length: itemCount }, (_, idx) => ({
    id: String(idx + 1),
    slug: `prompt-slug-${idx + 1}`,
    title: `MeiGen Prompt #${idx + 1}`,
    prompt_text: `Prompt ${idx + 1}: ${padding}`,
    prompt_type: "image",
    ai_model: "Midjourney",
    tags: ["cyberpunk", "neon", `batch-${idx % 10}`],
    images: idx === 0 ? ["https://images.meigen.ai/1/0.jpg"] : [],
    created_at: "2026-11-10T10:00:00Z",
  }))

  const jsonPath = path.join(meigenExports, "all_prompts.json")
  fs.writeFileSync(jsonPath, JSON.stringify(records), "utf8")

  return {
    legacyRoot,
    manifestsRoot,
    jsonPath,
    meigenImages,
    referencedImagePath: path.join(itemFolder, "image_01.jpg"),
  }
}

describe("Persisted manifest store, snapshot hashing, and security guards", () => {
  let tmpRoot: string

  beforeEach(() => {
    tmpRoot = path.join(os.tmpdir(), `manifest-persist-${randomUUID()}`)
    fs.mkdirSync(tmpRoot, { recursive: true })
  })

  afterEach(() => {
    try {
      fs.rmSync(tmpRoot, { recursive: true, force: true })
    } catch {}
  })

  it("persists >1MB manifest to disk while returning a compact PreviewDTO without items", async () => {
    const fixture = createLargeMeigenFixture(tmpRoot, {
      itemCount: 3000,
      orphanCount: 25,
    })

    const preview = await generateAndPersistLegacyImportPreview("meigen", {
      legacyRoot: fixture.legacyRoot,
      manifestsRoot: fixture.manifestsRoot,
    })

    const serializedPreview = JSON.stringify(preview)
    expect(serializedPreview.length).toBeLessThan(16_384)
    expect("items" in preview).toBe(false)
    expect("unreferencedFiles" in preview).toBe(false)
    expect(preview.totalItems).toBe(3000)
    expect(preview.unreferencedMediaCount).toBe(25)
    expect(preview.sampleUnreferencedFiles).toHaveLength(20)
    expect(preview.summary.reviewBreakdown.validItems).toBe(3000)

    const persistedFilePath = path.join(
      fixture.manifestsRoot,
      "meigen",
      `${preview.manifestId}.json`
    )
    expect(fs.existsSync(persistedFilePath)).toBe(true)
    const persistedStat = fs.statSync(persistedFilePath)
    expect(persistedStat.size).toBeGreaterThan(1_200_000)

    const loaded = await loadVerifiedPersistedLegacyManifest({
      manifestId: preview.manifestId,
      sourceKey: "meigen",
      expectedManifestSha256: preview.manifestSha256,
      expectedSourceSnapshotHash: preview.sourceSnapshotHash,
      legacyRoot: fixture.legacyRoot,
      manifestsRoot: fixture.manifestsRoot,
    })
    expect(loaded.items).toHaveLength(3000)
    expect(loaded.manifestSha256).toBe(preview.manifestSha256)
  })

  it("rejects tampered persisted manifest with MANIFEST_TAMPERED_OR_INVALID", async () => {
    const fixture = createLargeMeigenFixture(tmpRoot, {
      itemCount: 5,
      orphanCount: 0,
    })

    const preview = await generateAndPersistLegacyImportPreview("meigen", {
      legacyRoot: fixture.legacyRoot,
      manifestsRoot: fixture.manifestsRoot,
    })

    const persistedFilePath = path.join(
      fixture.manifestsRoot,
      "meigen",
      `${preview.manifestId}.json`
    )
    const original = fs.readFileSync(persistedFilePath, "utf8")
    const tampered = original.replace("MeiGen Prompt #1", "MeiGen Prompt #X")
    expect(tampered).not.toBe(original)
    fs.writeFileSync(persistedFilePath, tampered, "utf8")

    await expect(
      loadVerifiedPersistedLegacyManifest({
        manifestId: preview.manifestId,
        sourceKey: "meigen",
        expectedManifestSha256: preview.manifestSha256,
        expectedSourceSnapshotHash: preview.sourceSnapshotHash,
        legacyRoot: fixture.legacyRoot,
        manifestsRoot: fixture.manifestsRoot,
      })
    ).rejects.toThrow("MANIFEST_TAMPERED_OR_INVALID")

    // Also reject invalid JSON tampering
    fs.writeFileSync(persistedFilePath, `${original.slice(0, -5)}`, "utf8")
    await expect(
      loadVerifiedPersistedLegacyManifest({
        manifestId: preview.manifestId,
        sourceKey: "meigen",
        legacyRoot: fixture.legacyRoot,
        manifestsRoot: fixture.manifestsRoot,
      })
    ).rejects.toThrow("MANIFEST_TAMPERED_OR_INVALID")
  })

  it("rejects with SOURCE_CHANGED_PREVIEW_REQUIRED when JSON or legacy media files change after preview", async () => {
    const fixture = createLargeMeigenFixture(tmpRoot, {
      itemCount: 3,
      orphanCount: 1,
    })

    // 1. Add a new legacy media file without touching all_prompts.json
    const preview1 = await generateAndPersistLegacyImportPreview("meigen", {
      legacyRoot: fixture.legacyRoot,
      manifestsRoot: fixture.manifestsRoot,
    })
    const hashBeforeMediaAdd = computeLegacySourceSnapshotHash(
      "meigen",
      fixture.legacyRoot
    )
    expect(hashBeforeMediaAdd).toBe(preview1.sourceSnapshotHash)

    const addedFolder = path.join(fixture.meigenImages, "newly-dropped-4")
    fs.mkdirSync(addedFolder, { recursive: true })
    fs.writeFileSync(path.join(addedFolder, "image_01.jpg"), Buffer.alloc(128, 0x55))

    const hashAfterMediaAdd = computeLegacySourceSnapshotHash(
      "meigen",
      fixture.legacyRoot
    )
    expect(hashAfterMediaAdd).not.toBe(hashBeforeMediaAdd)

    await expect(
      loadVerifiedPersistedLegacyManifest({
        manifestId: preview1.manifestId,
        sourceKey: "meigen",
        expectedManifestSha256: preview1.manifestSha256,
        expectedSourceSnapshotHash: preview1.sourceSnapshotHash,
        legacyRoot: fixture.legacyRoot,
        manifestsRoot: fixture.manifestsRoot,
      })
    ).rejects.toThrow("SOURCE_CHANGED_PREVIEW_REQUIRED")

    // 2. Modify an existing media file after a fresh preview
    const preview2 = await generateAndPersistLegacyImportPreview("meigen", {
      legacyRoot: fixture.legacyRoot,
      manifestsRoot: fixture.manifestsRoot,
    })
    fs.writeFileSync(fixture.referencedImagePath, Buffer.alloc(512, 0xbb))

    await expect(
      loadVerifiedPersistedLegacyManifest({
        manifestId: preview2.manifestId,
        sourceKey: "meigen",
        expectedManifestSha256: preview2.manifestSha256,
        expectedSourceSnapshotHash: preview2.sourceSnapshotHash,
        legacyRoot: fixture.legacyRoot,
        manifestsRoot: fixture.manifestsRoot,
      })
    ).rejects.toThrow("SOURCE_CHANGED_PREVIEW_REQUIRED")

    // 3. Modify all_prompts.json after a fresh preview
    const preview3 = await generateAndPersistLegacyImportPreview("meigen", {
      legacyRoot: fixture.legacyRoot,
      manifestsRoot: fixture.manifestsRoot,
    })
    const parsedJson = JSON.parse(fs.readFileSync(fixture.jsonPath, "utf8")) as Array<
      Record<string, unknown>
    >
    parsedJson[0]!.title = "Updated JSON Title"
    fs.writeFileSync(fixture.jsonPath, JSON.stringify(parsedJson), "utf8")

    await expect(
      loadVerifiedPersistedLegacyManifest({
        manifestId: preview3.manifestId,
        sourceKey: "meigen",
        expectedManifestSha256: preview3.manifestSha256,
        expectedSourceSnapshotHash: preview3.sourceSnapshotHash,
        legacyRoot: fixture.legacyRoot,
        manifestsRoot: fixture.manifestsRoot,
      })
    ).rejects.toThrow("SOURCE_CHANGED_PREVIEW_REQUIRED")
  })

  it("blocks path traversal manifestId and symlink/junction escapes inside manifestsRoot", async () => {
    const fixture = createLargeMeigenFixture(tmpRoot, {
      itemCount: 2,
      orphanCount: 0,
    })

    await expect(
      loadVerifiedPersistedLegacyManifest({
        manifestId: "../evil",
        sourceKey: "meigen",
        legacyRoot: fixture.legacyRoot,
        manifestsRoot: fixture.manifestsRoot,
      })
    ).rejects.toThrow(/PATH_TRAVERSAL_DETECTED/)

    await expect(
      loadVerifiedPersistedLegacyManifest({
        manifestId: "nested/evil",
        sourceKey: "meigen",
        legacyRoot: fixture.legacyRoot,
        manifestsRoot: fixture.manifestsRoot,
      })
    ).rejects.toThrow(/PATH_TRAVERSAL_DETECTED/)

    await expect(
      loadVerifiedPersistedLegacyManifest({
        manifestId: "CON",
        sourceKey: "meigen",
        legacyRoot: fixture.legacyRoot,
        manifestsRoot: fixture.manifestsRoot,
      })
    ).rejects.toThrow(/PATH_TRAVERSAL_DETECTED/)

    // Create an outside directory containing a valid manifest file and expose via junction
    const dryRun = await generateLegacyImportManifest("meigen", {
      legacyRoot: fixture.legacyRoot,
    })
    const outsideDir = path.join(tmpRoot, "outside-manifests")
    fs.mkdirSync(outsideDir, { recursive: true })
    const outsideFile = path.join(outsideDir, `${dryRun.manifest.manifestId}.json`)
    fs.writeFileSync(outsideFile, JSON.stringify(dryRun.manifest), "utf8")

    const junctionPath = path.join(fixture.manifestsRoot, "meigen")
    fs.symlinkSync(
      outsideDir,
      junctionPath,
      process.platform === "win32" ? "junction" : "dir"
    )

    await expect(
      loadVerifiedPersistedLegacyManifest({
        manifestId: dryRun.manifest.manifestId,
        sourceKey: "meigen",
        expectedManifestSha256: dryRun.manifest.manifestSha256,
        expectedSourceSnapshotHash: dryRun.manifest.sourceSnapshotHash,
        legacyRoot: fixture.legacyRoot,
        manifestsRoot: fixture.manifestsRoot,
      })
    ).rejects.toThrow(/PATH_TRAVERSAL_DETECTED/)

    await expect(
      persistLegacyImportManifest(dryRun, {
        manifestsRoot: fixture.manifestsRoot,
      })
    ).rejects.toThrow(/PATH_TRAVERSAL_DETECTED/)
  })

  it("rejects missing manifest and outdated manifestSha256, and resolves persisted root from env", async () => {
    const fixture = createLargeMeigenFixture(tmpRoot, {
      itemCount: 2,
      orphanCount: 0,
    })

    const prevCrawlDataRoot = process.env.PROMPT_CRAWL_DATA_ROOT
    try {
      process.env.PROMPT_CRAWL_DATA_ROOT = path.join(tmpRoot, "crawl-data-env")
      expect(resolvePersistedManifestsRoot()).toBe(
        path.resolve(tmpRoot, "crawl-data-env", "manifests", "persisted")
      )
      expect(resolvePersistedManifestsRoot(fixture.manifestsRoot)).toBe(
        path.resolve(fixture.manifestsRoot)
      )
    } finally {
      if (prevCrawlDataRoot === undefined) {
        delete process.env.PROMPT_CRAWL_DATA_ROOT
      } else {
        process.env.PROMPT_CRAWL_DATA_ROOT = prevCrawlDataRoot
      }
    }

    await expect(
      loadVerifiedPersistedLegacyManifest({
        manifestId: "non-existent-manifest-id",
        sourceKey: "meigen",
        legacyRoot: fixture.legacyRoot,
        manifestsRoot: fixture.manifestsRoot,
      })
    ).rejects.toThrow("LEGACY_MANIFEST_NOT_FOUND")

    const dryRun = await generateLegacyImportManifest("meigen", {
      legacyRoot: fixture.legacyRoot,
    })
    const preview = await persistLegacyImportManifest(dryRun, {
      manifestsRoot: fixture.manifestsRoot,
    })
    expect(preview).toEqual(toLegacyImportPreviewDTO(dryRun))

    await expect(
      loadVerifiedPersistedLegacyManifest({
        manifestId: preview.manifestId,
        sourceKey: "meigen",
        expectedManifestSha256: "0".repeat(64),
        expectedSourceSnapshotHash: preview.sourceSnapshotHash,
        legacyRoot: fixture.legacyRoot,
        manifestsRoot: fixture.manifestsRoot,
      })
    ).rejects.toThrow("MANIFEST_OUTDATED_PREVIEW_REQUIRED")
  })
})

const dbTestsEnabled = Boolean(process.env.DATABASE_URL_TEST)
const dbSuitePrefix = `manifest-confirm-${randomUUID().slice(0, 8)}`

describe.skipIf(!dbTestsEnabled)(
  "confirmLegacyImportBatch (isolated test database)",
  () => {
    let tmpRoot: string
    let adminUserId: string
    let regularUserId: string
    const createdUserIds: string[] = []
    const createdBatchIds = new Set<string>()

    beforeAll(async () => {
      if (
        new URL(process.env.DATABASE_URL!).pathname !== "/personal_workspace_test"
      ) {
        throw new Error("DATABASE_URL must point to personal_workspace_test")
      }

      await ensurePromptSources(prisma)

      const existingAdmin = await prisma.user.findFirst({
        where: { role: "admin" },
      })
      if (existingAdmin) {
        adminUserId = existingAdmin.id
        await prisma.user.update({
          where: { id: adminUserId },
          data: { banned: false },
        })
      } else {
        const admin = await prisma.user.create({
          data: {
            id: `${dbSuitePrefix}-admin`,
            email: `${dbSuitePrefix}-admin@example.test`,
            name: "Manifest Admin",
            role: "admin",
            banned: false,
          },
        })
        adminUserId = admin.id
        createdUserIds.push(admin.id)
      }

      const regular = await prisma.user.create({
        data: {
          id: `${dbSuitePrefix}-user`,
          email: `${dbSuitePrefix}-user@example.test`,
          name: "Manifest User",
          role: "user",
          banned: false,
        },
      })
      regularUserId = regular.id
      createdUserIds.push(regular.id)
    })

    beforeEach(() => {
      tmpRoot = path.join(os.tmpdir(), `manifest-db-${randomUUID()}`)
      fs.mkdirSync(tmpRoot, { recursive: true })
    })

    afterEach(async () => {
      if (createdBatchIds.size > 0) {
        await prisma.crawlBatch.deleteMany({
          where: { id: { in: Array.from(createdBatchIds) } },
        })
        createdBatchIds.clear()
      }
      try {
        fs.rmSync(tmpRoot, { recursive: true, force: true })
      } catch {}
    })

    afterAll(async () => {
      if (createdUserIds.length > 0) {
        await prisma.user.deleteMany({
          where: { id: { in: createdUserIds } },
        })
      }
    })

    it("enqueues legacy_import batch from >1MB persisted manifest using compact confirmation payload and enforces idempotency", async () => {
      const fixture = createLargeMeigenFixture(tmpRoot, {
        itemCount: 3000,
        orphanCount: 22,
      })

      const preview = await generateAndPersistLegacyImportPreview("meigen", {
        legacyRoot: fixture.legacyRoot,
        manifestsRoot: fixture.manifestsRoot,
      })
      expect(JSON.stringify(preview).length).toBeLessThan(16_384)

      const confirmInput = {
        sourceKey: preview.sourceKey,
        manifestId: preview.manifestId,
        manifestSha256: preview.manifestSha256,
        sourceSnapshotHash: preview.sourceSnapshotHash,
      }
      expect(JSON.stringify(confirmInput).length).toBeLessThan(1024)

      // Regular user is rejected before enqueuing
      await expect(
        confirmLegacyImportBatch(prisma, {
          ...confirmInput,
          actorId: regularUserId,
          legacyRoot: fixture.legacyRoot,
          manifestsRoot: fixture.manifestsRoot,
        })
      ).rejects.toThrow("FORBIDDEN_PROMPTS_ADMIN_REQUIRED")

      const enqueue1 = await confirmLegacyImportBatch(prisma, {
        ...confirmInput,
        actorId: adminUserId,
        legacyRoot: fixture.legacyRoot,
        manifestsRoot: fixture.manifestsRoot,
      })
      createdBatchIds.add(enqueue1.batchId)

      expect(enqueue1.status).toBe("created")
      expect(enqueue1.manifestId).toBe(preview.manifestId)
      expect(enqueue1.totalItems).toBe(3000)
      expect(enqueue1.sourceRunIds).toHaveLength(1)

      const batch = await prisma.crawlBatch.findUnique({
        where: { id: enqueue1.batchId },
        include: { sourceRuns: true },
      })
      expect(batch).not.toBeNull()
      expect(batch?.mode).toBe("legacy_import")
      expect(batch?.status).toBe("queued")
      expect(batch?.idempotencyKey).toBe(`legacy-import:${preview.manifestId}`)
      expect(batch?.sourceRuns).toHaveLength(1)
      expect(batch?.sourceRuns[0]?.mode).toBe("legacy_import")
      expect(batch?.sourceRuns[0]?.status).toBe("queued")

      const reqJson = batch?.requestJson as Record<string, unknown> | null
      expect(reqJson).toEqual({
        manifestId: preview.manifestId,
        manifestSha256: preview.manifestSha256,
        sourceSnapshotHash: preview.sourceSnapshotHash,
        sourceKey: "meigen",
        totalItems: 3000,
      })
      expect(reqJson && "items" in reqJson).toBe(false)

      // Duplicate confirm returns duplicate_idempotency with same batchId
      const enqueue2 = await confirmLegacyImportBatch(prisma, {
        ...confirmInput,
        actorId: adminUserId,
        legacyRoot: fixture.legacyRoot,
        manifestsRoot: fixture.manifestsRoot,
      })
      expect(enqueue2.status).toBe("duplicate_idempotency")
      expect(enqueue2.batchId).toBe(enqueue1.batchId)
    })

    it("rejects confirmLegacyImportBatch and does not enqueue when manifest is tampered or source changed", async () => {
      const fixture = createLargeMeigenFixture(tmpRoot, {
        itemCount: 3,
        orphanCount: 0,
      })

      // 1. Tamper persisted manifest
      const previewTamper = await generateAndPersistLegacyImportPreview(
        "meigen",
        {
          legacyRoot: fixture.legacyRoot,
          manifestsRoot: fixture.manifestsRoot,
        }
      )
      const persistedPath = path.join(
        fixture.manifestsRoot,
        "meigen",
        `${previewTamper.manifestId}.json`
      )
      const rawManifest = fs.readFileSync(persistedPath, "utf8")
      fs.writeFileSync(
        persistedPath,
        rawManifest.replace("MeiGen Prompt #1", "Tampered Title"),
        "utf8"
      )

      await expect(
        confirmLegacyImportBatch(prisma, {
          sourceKey: "meigen",
          manifestId: previewTamper.manifestId,
          manifestSha256: previewTamper.manifestSha256,
          sourceSnapshotHash: previewTamper.sourceSnapshotHash,
          actorId: adminUserId,
          legacyRoot: fixture.legacyRoot,
          manifestsRoot: fixture.manifestsRoot,
        })
      ).rejects.toThrow("MANIFEST_TAMPERED_OR_INVALID")

      const tamperedBatch = await prisma.crawlBatch.findUnique({
        where: { idempotencyKey: `legacy-import:${previewTamper.manifestId}` },
      })
      expect(tamperedBatch).toBeNull()

      // 2. Source changed (media file added after preview)
      const previewChanged = await generateAndPersistLegacyImportPreview(
        "meigen",
        {
          legacyRoot: fixture.legacyRoot,
          manifestsRoot: fixture.manifestsRoot,
        }
      )
      const extraDir = path.join(fixture.meigenImages, "extra-post-preview")
      fs.mkdirSync(extraDir, { recursive: true })
      fs.writeFileSync(path.join(extraDir, "image_01.jpg"), Buffer.alloc(64, 0x33))

      await expect(
        confirmLegacyImportBatch(prisma, {
          sourceKey: "meigen",
          manifestId: previewChanged.manifestId,
          manifestSha256: previewChanged.manifestSha256,
          sourceSnapshotHash: previewChanged.sourceSnapshotHash,
          actorId: adminUserId,
          legacyRoot: fixture.legacyRoot,
          manifestsRoot: fixture.manifestsRoot,
        })
      ).rejects.toThrow("SOURCE_CHANGED_PREVIEW_REQUIRED")

      const changedBatch = await prisma.crawlBatch.findUnique({
        where: { idempotencyKey: `legacy-import:${previewChanged.manifestId}` },
      })
      expect(changedBatch).toBeNull()
    })
  }
)
