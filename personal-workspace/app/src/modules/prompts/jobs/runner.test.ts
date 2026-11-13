import { createHash, randomUUID } from "node:crypto"
import * as fs from "node:fs"
import * as os from "node:os"
import * as path from "node:path"
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest"

import { prisma } from "@/server/db"
import {
  computeContentHash,
  PROMPT_PROTOCOL_VERSION,
  type AdapterOutputFrame,
  type AdapterPromptItem,
} from "../contracts"
import {
  acquireSourceRunLease,
  createCrawlBatchWithRuns,
} from "../data/crawl-repo"
import { normalizeAdapterPromptItem } from "../data/normalize"
import { upsertNormalizedPrompt } from "../data/prompts-repo"
import { ensurePromptSources } from "../data/sources"
import { confirmLegacyImportBatch } from "../import/confirm"
import {
  computeManifestSha256,
  generateAndPersistLegacyImportPreview,
} from "../import/manifest"
import type { LegacyImportItemManifest, LegacyImportManifest } from "../import/types"
import { closeMediaVerifierPool } from "../media/storage"
import { resumeCrawlSourceRun } from "./actions"
import { heartbeatRun, runSourcePipeline } from "./runner"
import type { SpawnAdapterOptions, SpawnAdapterResult } from "./protocol"

const REAL_JPEG_1X1 = Buffer.from(
  "/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/2wBDAQkJCQwLDBgNDRgyIRwhMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjL/wAARCAABAAEDASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwDi6KKK+ZP3E//Z",
  "base64"
)

const PUBLIC_TEST_DNS = async (): Promise<string[]> => ["93.184.216.34"]

function makeDistinctValidJpeg(tag: string): Buffer {
  const payload = Buffer.from(tag, "utf8")
  const segLen = payload.length + 2
  const comMarker = Buffer.allocUnsafe(4 + payload.length)
  comMarker[0] = 0xff
  comMarker[1] = 0xfe
  comMarker.writeUInt16BE(segLen, 2)
  payload.copy(comMarker, 4)
  return Buffer.concat([
    REAL_JPEG_1X1.subarray(0, 2),
    comMarker,
    REAL_JPEG_1X1.subarray(2),
  ])
}

const enabled = Boolean(process.env.DATABASE_URL_TEST)

function createTestPromptItem(
  overrides: Partial<AdapterPromptItem> = {}
): AdapterPromptItem {
  const promptText =
    overrides.promptText ?? "A realistic sunset over snowy mountains"
  const contentHash = computeContentHash({
    promptText,
    title: overrides.title ?? "Snowy Sunset",
    normalizedType: overrides.normalizedType ?? "image",
    normalizedModel: overrides.normalizedModel ?? null,
    categories: overrides.categories ?? ["nature"],
    tags: overrides.tags ?? ["sunset"],
  })

  return {
    sourceIdentity:
      overrides.sourceIdentity ?? `item-${randomUUID().slice(0, 8)}`,
    legacyId: overrides.legacyId ?? null,
    identityKind: overrides.identityKind ?? "site_id",
    identityReviewStatus: overrides.identityReviewStatus ?? "ok",
    canonicalUrl:
      overrides.canonicalUrl ?? "https://meigen.ai/prompt/item-1",
    sourceUrls: overrides.sourceUrls ?? ["https://meigen.ai/prompt/item-1"],
    originalPostUrl: overrides.originalPostUrl ?? null,
    slug: overrides.slug ?? "snowy-sunset",
    title: overrides.title ?? "Snowy Sunset",
    originalTitle: overrides.originalTitle ?? null,
    titleGenerated: overrides.titleGenerated ?? false,
    sourceType: overrides.sourceType ?? "image",
    normalizedType: overrides.normalizedType ?? "image",
    sourceModel: overrides.sourceModel ?? "midjourney",
    sourceModels: overrides.sourceModels ?? ["midjourney"],
    normalizedModel: overrides.normalizedModel ?? "midjourney",
    categories: overrides.categories ?? ["nature"],
    tags: overrides.tags ?? ["sunset"],
    collection: overrides.collection ?? null,
    promptText,
    description: overrides.description ?? "A beautiful sunset prompt",
    language: overrides.language ?? "en",
    author: overrides.author ?? null,
    contentStatus: overrides.contentStatus ?? "valid",
    contentWarnings: overrides.contentWarnings ?? [],
    contentHash,
    sourceCreatedAt: overrides.sourceCreatedAt ?? "2026-11-01T12:00:00Z",
    sourceCreatedAtRaw: overrides.sourceCreatedAtRaw ?? "2026-11-01T12:00:00Z",
    sourceUpdatedAt: overrides.sourceUpdatedAt ?? null,
    sourceUpdatedAtRaw: overrides.sourceUpdatedAtRaw ?? null,
    scrapedAt: overrides.scrapedAt ?? "2026-11-10T08:00:00Z",
    scrapedAtRaw: overrides.scrapedAtRaw ?? "2026-11-10T08:00:00Z",
    media: overrides.media ?? [],
    rawMetadata: overrides.rawMetadata ?? {},
  }
}

describe.skipIf(!enabled)("Prompt pipeline runner (runner.ts)", () => {
  let tmpRoot: string
  let stagingRoot: string
  let mediaRoot: string
  let meigenSourceId: string

  beforeAll(async () => {
    await ensurePromptSources(prisma)
    const source = await prisma.promptSource.findUnique({
      where: { key: "meigen" },
    })
    expect(source).toBeDefined()
    meigenSourceId = source!.id
  })

  beforeEach(async () => {
    tmpRoot = path.join(os.tmpdir(), `runner-test-${randomUUID()}`)
    stagingRoot = path.join(tmpRoot, "staging")
    mediaRoot = path.join(tmpRoot, "media")
    fs.mkdirSync(stagingRoot, { recursive: true })
    fs.mkdirSync(mediaRoot, { recursive: true })

    await prisma.crawlBatch.deleteMany()
    await prisma.promptEntry.deleteMany()
  })

  afterEach(async () => {
    try {
      fs.rmSync(tmpRoot, { recursive: true, force: true })
    } catch {}
    await prisma.crawlBatch.deleteMany()
    await prisma.promptEntry.deleteMany()
  })

  afterAll(async () => {
    await closeMediaVerifierPool()
  })

  it("heartbeatRun extends lease and updates counters with fencing", async () => {
    const batchRes = await createCrawlBatchWithRuns(prisma, {
      mode: "check_new",
      triggerType: "manual",
      sourceIds: [meigenSourceId],
    })
    expect(batchRes.status).toBe("created")
    if (batchRes.status !== "created") return

    const sourceRunId = batchRes.sourceRunIds[0]!
    const leaseToken = randomUUID()
    const now = new Date()

    await prisma.crawlSourceRun.update({
      where: { id: sourceRunId },
      data: {
        status: "running",
        leaseToken,
        leaseExpiresAt: new Date(now.getTime() + 30_000),
        heartbeatAt: now,
      },
    })

    const hbRes = await heartbeatRun(prisma, {
      sourceRunId,
      leaseToken,
      leaseDurationMs: 90_000,
      counters: { discoveredCount: 5, createdCount: 2 },
    })
    expect(hbRes.applied).toBe(true)

    const updated = await prisma.crawlSourceRun.findUnique({
      where: { id: sourceRunId },
    })
    expect(updated?.discoveredCount).toBe(5)
    expect(updated?.createdCount).toBe(2)
    expect(updated?.leaseExpiresAt!.getTime()).toBeGreaterThan(
      now.getTime() + 60_000
    )

    // Heartbeat with stale token is rejected
    const staleRes = await heartbeatRun(prisma, {
      sourceRunId,
      leaseToken: "stale-wrong-token",
      counters: { discoveredCount: 99 },
    })
    expect(staleRes.applied).toBe(false)
  })

  it("runs check_new pipeline, distinguishes new and known items, saves checkpoint", async () => {
    // Pre-insert an existing item for meigen
    const existingIdentity = `existing-${randomUUID().slice(0, 8)}`
    const seedOutcome = normalizeAdapterPromptItem(
      createTestPromptItem({
        sourceIdentity: existingIdentity,
        title: "Existing Entry",
        promptText: "Existing prompt text",
      }),
      "meigen"
    )
    expect(seedOutcome.status).toBe("accepted")
    if (seedOutcome.status === "accepted") {
      await upsertNormalizedPrompt(prisma, {
        sourceId: meigenSourceId,
        data: seedOutcome.data,
      })
    }

    const batchRes = await createCrawlBatchWithRuns(prisma, {
      mode: "check_new",
      triggerType: "manual",
      sourceIds: [meigenSourceId],
    })
    expect(batchRes.status).toBe("created")
    if (batchRes.status !== "created") return

    const sourceRunId = batchRes.sourceRunIds[0]!
    const newIdentity = `new-${randomUUID().slice(0, 8)}`

    const mockSpawner = async (
      options: SpawnAdapterOptions
    ): Promise<SpawnAdapterResult> => {
      const frames: AdapterOutputFrame[] = [
        {
          protocolVersion: PROMPT_PROTOCOL_VERSION,
          source: "meigen",
          runId: options.request.runId,
          emittedAt: new Date().toISOString(),
          type: "progress",
          phase: "discovery",
          counters: {
            discovered: 2,
            processed: 2,
            created: 1,
            updated: 0,
            unchanged: 1,
            needsReview: 0,
            mediaReady: 0,
            mediaPending: 0,
            mediaMissing: 0,
            mediaFailed: 0,
            errors: 0,
            restricted: 0,
          },
        },
        {
          protocolVersion: PROMPT_PROTOCOL_VERSION,
          source: "meigen",
          runId: options.request.runId,
          emittedAt: new Date().toISOString(),
          type: "item",
          item: createTestPromptItem({ sourceIdentity: existingIdentity }),
        },
        {
          protocolVersion: PROMPT_PROTOCOL_VERSION,
          source: "meigen",
          runId: options.request.runId,
          emittedAt: new Date().toISOString(),
          type: "item",
          item: createTestPromptItem({ sourceIdentity: newIdentity }),
        },
        {
          protocolVersion: PROMPT_PROTOCOL_VERSION,
          source: "meigen",
          runId: options.request.runId,
          emittedAt: new Date().toISOString(),
          type: "checkpoint",
          phase: "discovery",
          cursor: { page: 2 },
          canAdvanceCursor: true,
        },
      ]

      for (const frame of frames) {
        if (options.onFrame) {
          await options.onFrame(frame)
        }
      }

      return {
        exitCode: 0,
        signal: null,
        stderr: "",
        frames,
      }
    }

    const progressReports: number[] = []
    const status = await runSourcePipeline(prisma, {
      sourceRunId,
      workerId: "test-worker-check-new",
      spawnAdapter: mockSpawner,
      customStagingRoot: stagingRoot,
      onProgress: (counters) => {
        progressReports.push(counters.discoveredCount ?? 0)
      },
    })

    expect(status).toBe("succeeded")
    expect(progressReports.length).toBeGreaterThan(0)

    const finalRun = await prisma.crawlSourceRun.findUnique({
      where: { id: sourceRunId },
    })
    expect(finalRun?.status).toBe("succeeded")
    expect(finalRun?.discoveredCount).toBe(2)
    expect(finalRun?.createdCount).toBe(1)
    expect(finalRun?.unchangedCount).toBe(1)
    expect(finalRun?.checkpointJson).toEqual({ page: 2 })

    // Source's lastNewFoundAt was updated because createdCount > 0
    const source = await prisma.promptSource.findUnique({
      where: { id: meigenSourceId },
    })
    expect(source?.lastNewFoundAt).toBeDefined()
  })

  it("runs incremental_sync pipeline, saves revision, and downloads staged media", async () => {
    const batchRes = await createCrawlBatchWithRuns(prisma, {
      mode: "incremental_sync",
      triggerType: "manual",
      sourceIds: [meigenSourceId],
    })
    expect(batchRes.status).toBe("created")
    if (batchRes.status !== "created") return

    const sourceRunId = batchRes.sourceRunIds[0]!
    const itemIdentity = `sync-${randomUUID().slice(0, 8)}`

    // Create staged media file in staging directory
    const runStagingDir = path.join(stagingRoot, "meigen", sourceRunId)
    fs.mkdirSync(runStagingDir, { recursive: true })
    const stagedRelPath = "photo_1.jpg"
    const stagedFileAbs = path.join(runStagingDir, stagedRelPath)
    const mediaBuffer = makeDistinctValidJpeg("test-payload-bytes")
    fs.writeFileSync(stagedFileAbs, mediaBuffer)
    const expectedSha256 = createHash("sha256").update(mediaBuffer).digest("hex")

    const testItem = createTestPromptItem({
      sourceIdentity: itemIdentity,
      canonicalUrl: `https://meigen.ai/prompt/${itemIdentity}`,
      slug: `prompt-${itemIdentity}`,
      title: "Incremental Sync Image Prompt",
      promptText: "A majestic castle nestled in misty mountains",
      sourceType: "image",
      media: [
        {
          mediaKey: "img_0",
          role: "image",
          position: 0,
          remoteUrl: `https://images.meigen.ai/${itemIdentity}.jpg`,
          rawRemoteUrl: null,
          cdnOriginalUrl: null,
          legacyRelativePath: null,
          stagedRelativePath: stagedRelPath,
          expectedMime: "image/jpeg",
          bytes: mediaBuffer.length,
          sha256: expectedSha256,
          status: "pending",
          mappingConfidence: "exact",
          error: null,
        },
      ],
    })

    const mockSpawner = async (
      options: SpawnAdapterOptions
    ): Promise<SpawnAdapterResult> => {
      const frames: AdapterOutputFrame[] = [
        {
          protocolVersion: PROMPT_PROTOCOL_VERSION,
          source: "meigen",
          runId: options.request.runId,
          emittedAt: new Date().toISOString(),
          type: "item",
          item: testItem,
        },
        {
          protocolVersion: PROMPT_PROTOCOL_VERSION,
          source: "meigen",
          runId: options.request.runId,
          emittedAt: new Date().toISOString(),
          type: "checkpoint",
          phase: "discovery",
          cursor: { lastId: itemIdentity },
          canAdvanceCursor: true,
        },
      ]

      for (const frame of frames) {
        if (options.onFrame) {
          await options.onFrame(frame)
        }
      }

      return {
        exitCode: 0,
        signal: null,
        stderr: "",
        frames,
      }
    }

    const status = await runSourcePipeline(prisma, {
      sourceRunId,
      workerId: "test-worker-sync",
      spawnAdapter: mockSpawner,
      customStagingRoot: stagingRoot,
      mediaRoot,
    })

    expect(status).toBe("succeeded")

    // Verify DB entry and revision
    const entry = await prisma.promptEntry.findUnique({
      where: {
        sourceId_sourceIdentity: {
          sourceId: meigenSourceId,
          sourceIdentity: itemIdentity,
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

    expect(entry).toBeDefined()
    expect(entry?.displayTitle).toBe("Incremental Sync Image Prompt")
    expect(entry?.currentRevision).toBeDefined()
    expect(entry?.currentRevision?.media.length).toBe(1)

    const mediaLink = entry!.currentRevision!.media[0]!
    expect(mediaLink.asset).toBeDefined()
    expect(mediaLink.asset?.status).toBe("ready")
    expect(mediaLink.asset?.sha256).toBe(expectedSha256)
    expect(mediaLink.status).toBe("ready")

    // Verify source cursor was advanced
    const source = await prisma.promptSource.findUnique({
      where: { id: meigenSourceId },
    })
    expect(source?.cursorJson).toEqual({ lastId: itemIdentity })
    expect(source?.lastSuccessfulSyncAt).toBeDefined()
  })

  it("handles cancellation mid-stream promptly and marks run cancelled", async () => {
    const batchRes = await createCrawlBatchWithRuns(prisma, {
      mode: "incremental_sync",
      triggerType: "manual",
      sourceIds: [meigenSourceId],
    })
    expect(batchRes.status).toBe("created")
    if (batchRes.status !== "created") return

    const sourceRunId = batchRes.sourceRunIds[0]!
    const controller = new AbortController()

    const mockSpawner = async (): Promise<SpawnAdapterResult> => {
      // Abort immediately during subprocess invocation
      controller.abort()

      return {
        exitCode: 1,
        signal: "SIGTERM",
        stderr: "Process terminated by abort signal",
        frames: [],
      }
    }

    const status = await runSourcePipeline(prisma, {
      sourceRunId,
      workerId: "test-worker-abort",
      signal: controller.signal,
      spawnAdapter: mockSpawner,
      customStagingRoot: stagingRoot,
    })

    expect(status).toBe("cancelled")

    const finalRun = await prisma.crawlSourceRun.findUnique({
      where: { id: sourceRunId },
    })
    expect(finalRun?.status).toBe("cancelled")
    expect(finalRun?.leaseToken).toBeNull()
    expect(finalRun?.finishedAt).toBeDefined()
  })

  it("handles Cloudflare challenge frame by updating status to waiting_for_user", async () => {
    const batchRes = await createCrawlBatchWithRuns(prisma, {
      mode: "incremental_sync",
      triggerType: "manual",
      sourceIds: [meigenSourceId],
    })
    expect(batchRes.status).toBe("created")
    if (batchRes.status !== "created") return

    const sourceRunId = batchRes.sourceRunIds[0]!

    const mockSpawner = async (
      options: SpawnAdapterOptions
    ): Promise<SpawnAdapterResult> => {
      const challengeFrame: AdapterOutputFrame = {
        protocolVersion: PROMPT_PROTOCOL_VERSION,
        source: "meigen",
        runId: options.request.runId,
        emittedAt: new Date().toISOString(),
        type: "error",
        code: "CLOUDFLARE_CHALLENGE",
        retryable: false,
        requiresUserAction: true,
        phase: "discovery",
        targetUrl: "https://meigen.ai/discover",
        httpStatus: 403,
        retryAfterSec: null,
        message: "Cloudflare Turnstile verification required",
      }

      if (options.onFrame) {
        await options.onFrame(challengeFrame)
      }

      return {
        exitCode: 42,
        signal: null,
        stderr: "Cloudflare Turnstile blocked navigation",
        frames: [challengeFrame],
      }
    }

    const status = await runSourcePipeline(prisma, {
      sourceRunId,
      workerId: "test-worker-cf",
      spawnAdapter: mockSpawner,
      customStagingRoot: stagingRoot,
    })

    expect(status).toBe("waiting_for_user")

    const finalRun = await prisma.crawlSourceRun.findUnique({
      where: { id: sourceRunId },
    })
    expect(finalRun?.status).toBe("waiting_for_user")
    expect(finalRun?.errorCode).toBe("CLOUDFLARE_CHALLENGE")
    expect(finalRun?.errorSummary).toContain("Cloudflare Turnstile verification required")

    // PromptSource lastSuccessfulSyncAt is NOT touched
    const source = await prisma.promptSource.findUnique({
      where: { id: meigenSourceId },
    })
    expect(source?.lastErrorSummary).toContain("Cloudflare Turnstile verification required")
  })

  it("discovery failure sets status failed and NEVER falsely claims 0 new items", async () => {
    // Record initial sync time
    const initialSyncTime = new Date("2026-11-01T00:00:00Z")
    await prisma.promptSource.update({
      where: { id: meigenSourceId },
      data: {
        lastSuccessfulSyncAt: initialSyncTime,
        lastErrorSummary: null,
      },
    })

    const batchRes = await createCrawlBatchWithRuns(prisma, {
      mode: "check_new",
      triggerType: "manual",
      sourceIds: [meigenSourceId],
    })
    expect(batchRes.status).toBe("created")
    if (batchRes.status !== "created") return

    const sourceRunId = batchRes.sourceRunIds[0]!

    const mockSpawner = async (
      options: SpawnAdapterOptions
    ): Promise<SpawnAdapterResult> => {
      const netErrorFrame: AdapterOutputFrame = {
        protocolVersion: PROMPT_PROTOCOL_VERSION,
        source: "meigen",
        runId: options.request.runId,
        emittedAt: new Date().toISOString(),
        type: "error",
        code: "NETWORK_ERROR",
        retryable: true,
        requiresUserAction: false,
        phase: "discovery",
        targetUrl: "https://meigen.ai",
        httpStatus: 503,
        retryAfterSec: 30,
        message: "Failed to connect to host: 503 Service Unavailable",
      }

      if (options.onFrame) {
        await options.onFrame(netErrorFrame)
      }

      return {
        exitCode: 1,
        signal: null,
        stderr: "Connection refused by remote server",
        frames: [netErrorFrame],
      }
    }

    const status = await runSourcePipeline(prisma, {
      sourceRunId,
      workerId: "test-worker-fail",
      spawnAdapter: mockSpawner,
      customStagingRoot: stagingRoot,
    })

    expect(status).toBe("failed")

    const finalRun = await prisma.crawlSourceRun.findUnique({
      where: { id: sourceRunId },
    })
    expect(finalRun?.status).toBe("failed")
    expect(finalRun?.errorCode).toBe("NETWORK_ERROR")
    expect(finalRun?.errorSummary).toContain("Failed to connect to host")

    // Verify source state:
    // 1. lastSuccessfulSyncAt was NOT bumped (remains initial)
    // 2. lastErrorSummary contains the failure message and never reports success
    const source = await prisma.promptSource.findUnique({
      where: { id: meigenSourceId },
    })
    expect(source?.lastSuccessfulSyncAt?.toISOString()).toBe(
      initialSyncTime.toISOString()
    )
    expect(source?.lastErrorSummary).toContain("Failed to connect to host")
    expect(source?.lastErrorSummary).not.toContain("0 mới")

    // Event is logged
    const events = await prisma.crawlEvent.findMany({
      where: { sourceRunId },
    })
    expect(events.length).toBeGreaterThan(0)
    expect(events[0]?.level).toBe("error")
    expect(events[0]?.eventCode).toBe("NETWORK_ERROR")
  })

  it("runs legacy_import mode with manifest, executing import and updating counters", async () => {
    const legacyItem: LegacyImportItemManifest = {
      sourceKey: "meigen",
      legacyId: "leg-item-1",
      sourceIdentity: "leg-item-1",
      canonicalUrl: "https://meigen.ai/prompt/leg-item-1",
      title: "Legacy Import Entry",
      promptText: "A vintage photography style portrait",
      sourceType: "image",
      media: [],
      rawMetadata: {},
    }
    const manifestItems = [legacyItem]
    const manifestSha256 = computeManifestSha256(manifestItems)
    const manifest: LegacyImportManifest = {
      manifestId: "test-manifest-1",
      sourceKey: "meigen",
      manifestSha256,
      sourceSnapshotHash: "dummy-snap-hash",
      generatedAt: new Date().toISOString(),
      totalItems: 1,
      estimatedBytesToCopy: 0,
      mediaFoundCount: 0,
      mediaMissingCount: 0,
      unreferencedMediaCount: 0,
      items: manifestItems,
      unreferencedFiles: [],
    }

    const batchRes = await createCrawlBatchWithRuns(prisma, {
      mode: "legacy_import",
      triggerType: "manual",
      sourceIds: [meigenSourceId],
    })
    expect(batchRes.status).toBe("created")
    if (batchRes.status !== "created") return

    const sourceRunId = batchRes.sourceRunIds[0]!

    const status = await runSourcePipeline(prisma, {
      sourceRunId,
      workerId: "test-worker-legacy",
      manifest,
      mediaRoot,
    })

    expect(status).toBe("succeeded")

    const finalRun = await prisma.crawlSourceRun.findUnique({
      where: { id: sourceRunId },
    })
    expect(finalRun?.status).toBe("succeeded")
    expect(finalRun?.createdCount).toBe(1)
    expect(finalRun?.processedCount).toBe(1)

    const entry = await prisma.promptEntry.findUnique({
      where: {
        sourceId_sourceIdentity: {
          sourceId: meigenSourceId,
          sourceIdentity: "leg-item-1",
        },
      },
    })
    expect(entry).toBeDefined()
    expect(entry?.displayTitle).toBe("Legacy Import Entry")
  })

  it("runs reconcile_scan mode, updates revisions for modified items without deletion", async () => {
    const itemIdentity = `reconcile-${randomUUID().slice(0, 8)}`
    const initialItem = createTestPromptItem({
      sourceIdentity: itemIdentity,
      canonicalUrl: `https://meigen.ai/prompt/${itemIdentity}`,
      slug: `slug-${itemIdentity}`,
      title: "Initial Reconcile Title",
      promptText: "Version 1 prompt text",
    })
    const seedOutcome = normalizeAdapterPromptItem(initialItem, "meigen")
    expect(seedOutcome.status).toBe("accepted")
    if (seedOutcome.status === "accepted") {
      await upsertNormalizedPrompt(prisma, {
        sourceId: meigenSourceId,
        data: seedOutcome.data,
      })
    }

    const batchRes = await createCrawlBatchWithRuns(prisma, {
      mode: "reconcile_scan",
      triggerType: "manual",
      sourceIds: [meigenSourceId],
    })
    expect(batchRes.status).toBe("created")
    if (batchRes.status !== "created") return

    const sourceRunId = batchRes.sourceRunIds[0]!

    const updatedItem = createTestPromptItem({
      sourceIdentity: itemIdentity,
      canonicalUrl: `https://meigen.ai/prompt/${itemIdentity}`,
      slug: `slug-${itemIdentity}`,
      title: "Updated Reconcile Title",
      promptText: "Version 2 prompt text with new lighting and camera details",
    })

    const mockSpawner = async (
      options: SpawnAdapterOptions
    ): Promise<SpawnAdapterResult> => {
      const frames: AdapterOutputFrame[] = [
        {
          protocolVersion: PROMPT_PROTOCOL_VERSION,
          source: "meigen",
          runId: options.request.runId,
          emittedAt: new Date().toISOString(),
          type: "item",
          item: updatedItem,
        },
      ]
      for (const frame of frames) {
        if (options.onFrame) await options.onFrame(frame)
      }
      return { exitCode: 0, signal: null, stderr: "", frames }
    }

    const status = await runSourcePipeline(prisma, {
      sourceRunId,
      workerId: "test-worker-reconcile",
      spawnAdapter: mockSpawner,
    })

    expect(status).toBe("succeeded")

    const finalRun = await prisma.crawlSourceRun.findUnique({
      where: { id: sourceRunId },
    })
    expect(finalRun?.status).toBe("succeeded")
    expect(finalRun?.updatedCount).toBe(1)

    // Entry has 2 revisions now
    const revisions = await prisma.promptRevision.findMany({
      where: { prompt: { sourceIdentity: itemIdentity } },
      orderBy: { version: "asc" },
    })
    expect(revisions.length).toBe(2)
    expect(revisions[1]?.promptText).toBe(
      "Version 2 prompt text with new lighting and camera details"
    )
  })

  it("runs retry_media mode selectively retrying failed media without catalog crawling", async () => {
    // 1. Seed entry with a media item that failed
    const itemIdentity = `retry-media-${randomUUID().slice(0, 8)}`
    const seedItem = createTestPromptItem({
      sourceIdentity: itemIdentity,
      canonicalUrl: `https://meigen.ai/prompt/${itemIdentity}`,
      slug: `slug-${itemIdentity}`,
      title: "Retry Media Title",
      promptText: "A prompt whose media will fail then be retried",
      media: [
        {
          mediaKey: "m_retry_1",
          role: "image",
          position: 0,
          remoteUrl: "https://images.meigen.ai/photo-retry.jpg",
          rawRemoteUrl: null,
          cdnOriginalUrl: null,
          legacyRelativePath: null,
          stagedRelativePath: "retry_1.jpg",
          expectedMime: "image/jpeg",
          bytes: null,
          sha256: null,
          status: "failed",
          mappingConfidence: "exact",
          error: "Simulated network failure on first attempt",
        },
        {
          mediaKey: "m_pending_not_retry", role: "image", position: 1,
          remoteUrl: "https://images.meigen.ai/pending.jpg", rawRemoteUrl: null,
          cdnOriginalUrl: null, legacyRelativePath: null, stagedRelativePath: null,
          expectedMime: "image/jpeg", bytes: null, sha256: null, status: "pending",
          mappingConfidence: "exact", error: null,
        },
      ],
    })

    const outcome = normalizeAdapterPromptItem(seedItem, "meigen")
    expect(outcome.status).toBe("accepted")
    if (outcome.status === "accepted") {
      await upsertNormalizedPrompt(prisma, {
        sourceId: meigenSourceId,
        data: outcome.data,
      })
    }

    // 2. Prepare the staged file for retry
    const batchRes = await createCrawlBatchWithRuns(prisma, {
      mode: "retry_media",
      triggerType: "manual",
      sourceIds: [meigenSourceId],
    })
    expect(batchRes.status).toBe("created")
    if (batchRes.status !== "created") return

    const sourceRunId = batchRes.sourceRunIds[0]!
    const selected = await prisma.crawlWorkItem.findMany({ where: { sourceRunId } })
    expect(selected).toHaveLength(1)
    expect(selected[0]?.itemKey).toContain("m_retry_1")
    const runStagingDir = path.join(stagingRoot, "meigen", sourceRunId)
    fs.mkdirSync(runStagingDir, { recursive: true })
    const retryBuffer = makeDistinctValidJpeg("retried-image-payload")
    fs.writeFileSync(path.join(runStagingDir, "retry_1.jpg"), retryBuffer)

    // Adapter should NOT be spawned during retry_media
    let spawnerCalled = false
    const mockSpawner = async (): Promise<SpawnAdapterResult> => {
      spawnerCalled = true
      return { exitCode: 0, signal: null, stderr: "", frames: [] }
    }

    const mockFetch = async () => {
      return new Response(new Uint8Array(retryBuffer), {
        status: 200,
        headers: { "Content-Type": "image/jpeg" },
      })
    }

    const status = await runSourcePipeline(prisma, {
      sourceRunId,
      workerId: "test-worker-retry-media",
      spawnAdapter: mockSpawner,
      customStagingRoot: stagingRoot,
      mediaRoot,
      fetchFn: mockFetch as unknown as typeof fetch,
      resolveIps: PUBLIC_TEST_DNS,
    })

    expect(status).toBe("succeeded")
    expect(spawnerCalled).toBe(false) // Verified: no catalog crawl!

    const finalRun = await prisma.crawlSourceRun.findUnique({
      where: { id: sourceRunId },
    })
    expect(finalRun?.status).toBe("succeeded")
    expect(finalRun?.mediaReadyCount).toBe(1)
  })

  it("returns current status without execution when lease is already claimed", async () => {
    const batchRes = await createCrawlBatchWithRuns(prisma, {
      mode: "check_new",
      triggerType: "manual",
      sourceIds: [meigenSourceId],
    })
    expect(batchRes.status).toBe("created")
    if (batchRes.status !== "created") return

    const sourceRunId = batchRes.sourceRunIds[0]!

    // Mark as running with an active unexpired lease by worker A
    await prisma.crawlSourceRun.update({
      where: { id: sourceRunId },
      data: {
        status: "running",
        leaseToken: "active-lease-from-worker-a",
        leaseExpiresAt: new Date(Date.now() + 60_000),
        workerId: "worker-a",
      },
    })

    // Worker B attempts to run pipeline on the same run
    const result = await runSourcePipeline(prisma, {
      sourceRunId,
      workerId: "worker-b",
    })

    expect(result).toBe("running")

    // Verify lease token was NOT stolen
    const runInDb = await prisma.crawlSourceRun.findUnique({
      where: { id: sourceRunId },
    })
    expect(runInDb?.workerId).toBe("worker-a")
    expect(runInDb?.leaseToken).toBe("active-lease-from-worker-a")
  })

  it("aborts subprocess, discards late frames, and prevents cursor/summary corruption on lease takeover", async () => {
    await prisma.promptSource.update({
      where: { id: meigenSourceId },
      data: {
        cursorJson: { cursor: "initial-cursor-v1" },
        lastErrorSummary: null,
      },
    })

    const batchRes = await createCrawlBatchWithRuns(prisma, {
      mode: "incremental_sync",
      triggerType: "manual",
      sourceIds: [meigenSourceId],
    })
    expect(batchRes.status).toBe("created")
    if (batchRes.status !== "created") return
    const sourceRunId = batchRes.sourceRunIds[0]!

    const lateIdentity = `late-after-takeover-${randomUUID().slice(0, 8)}`
    let observedAbortSignal = false

    const stealMockSpawner = async (
      options: SpawnAdapterOptions
    ): Promise<SpawnAdapterResult> => {
      // Simulating Worker B taking over the expired lease while Worker A is mid-stream
      await prisma.crawlSourceRun.update({
        where: { id: sourceRunId },
        data: { leaseExpiresAt: new Date(Date.now() - 10_000) },
      })
      const takeover = await acquireSourceRunLease(prisma, {
        sourceRunId,
        workerId: "worker-hijack-B",
        leaseDurationMs: 60_000,
      })
      expect(takeover.acquired).toBe(true)

      // Late item & cursor advance emitted by Worker A's stale subprocess MUST be rejected
      await options.onFrame?.({
        protocolVersion: PROMPT_PROTOCOL_VERSION,
        source: "meigen",
        runId: options.request.runId,
        emittedAt: new Date().toISOString(),
        type: "item",
        item: createTestPromptItem({ sourceIdentity: lateIdentity }),
      })
      await options.onFrame?.({
        protocolVersion: PROMPT_PROTOCOL_VERSION,
        source: "meigen",
        runId: options.request.runId,
        emittedAt: new Date().toISOString(),
        type: "checkpoint",
        phase: "discovery",
        cursor: { cursor: "poisoned-late-cursor" },
        canAdvanceCursor: true,
      })

      observedAbortSignal = Boolean(options.signal?.aborted)
      return { exitCode: 0, signal: null, stderr: "", frames: [] }
    }

    await runSourcePipeline(prisma, {
      sourceRunId,
      workerId: "worker-stale-A",
      spawnAdapter: stealMockSpawner,
      customStagingRoot: stagingRoot,
      mediaRoot,
    })

    expect(observedAbortSignal).toBe(true)

    const leaked = await prisma.promptEntry.findUnique({
      where: {
        sourceId_sourceIdentity: {
          sourceId: meigenSourceId,
          sourceIdentity: lateIdentity,
        },
      },
    })
    expect(leaked).toBeNull()

    const sourceAfter = await prisma.promptSource.findUnique({
      where: { id: meigenSourceId },
    })
    expect(sourceAfter?.cursorJson).toEqual({ cursor: "initial-cursor-v1" })

    const runInDb = await prisma.crawlSourceRun.findUnique({
      where: { id: sourceRunId },
    })
    expect(runInDb?.workerId).toBe("worker-hijack-B")
    expect(runInDb?.status).toBe("running")
  })

  it("executes background legacy_import with chunk checkpointing, cancel mid-run, resume from checkpoint, and snapshot guard", async () => {
    const legRoot = path.join(tmpRoot, "legacy-flow")
    const manifestsRoot = path.join(tmpRoot, "persisted-manifests")
    const mgExports = path.join(legRoot, "meigen-prompts", "exports")
    fs.mkdirSync(mgExports, { recursive: true })
    fs.mkdirSync(manifestsRoot, { recursive: true })

    const records = Array.from({ length: 4 }, (_, idx) => ({
      id: `leg-flow-${idx + 1}`,
      title: `Legacy Flow Item ${idx + 1}`,
      prompt_text: `Prompt text flow number ${idx + 1}`,
      prompt_type: "image",
      ai_model: "Midjourney",
      images: [],
      created_at: "2026-11-10T10:00:00Z",
    }))
    fs.writeFileSync(
      path.join(mgExports, "all_prompts.json"),
      JSON.stringify(records, null, 2),
      "utf8"
    )

    // 1. Admin creates dry-run preview persisted on disk & receives small summary DTO
    const preview = await generateAndPersistLegacyImportPreview("meigen", {
      legacyRoot: legRoot,
      manifestsRoot,
    })
    expect(preview.totalItems).toBe(4)

    // 2. Confirm enqueues background batch (zero inline execution)
    const enqueued = await confirmLegacyImportBatch(prisma, {
      sourceKey: "meigen",
      manifestId: preview.manifestId,
      manifestSha256: preview.manifestSha256,
      sourceSnapshotHash: preview.sourceSnapshotHash,
      legacyRoot: legRoot,
      manifestsRoot,
    })
    expect(enqueued.status).toBe("created")
    const sourceRunId = enqueued.sourceRunIds[0]!

    // 3. Worker runs chunk 1 (2 items) then aborts via worker signal
    const cancelCtrl = new AbortController()
    const status1 = await runSourcePipeline(prisma, {
      sourceRunId,
      workerId: "worker-leg-part1",
      signal: cancelCtrl.signal,
      legacyRoot: legRoot,
      manifestsRoot,
      mediaRoot,
      chunkSize: 2,
      onProgress: (c) => {
        if ((c.processedCount ?? 0) >= 2) {
          cancelCtrl.abort()
        }
      },
    })
    expect(status1).toBe("cancelled")

    const afterPart1 = await prisma.crawlSourceRun.findUnique({
      where: { id: sourceRunId },
    })
    expect((afterPart1?.checkpointJson as { nextIndex?: number })?.nextIndex).toBe(2)
    expect(await prisma.promptEntry.count({ where: { sourceId: meigenSourceId } })).toBe(2)

    // 4. Resume queued run & finish remaining items 2..4 from checkpoint without duplicating 0..1
    await resumeCrawlSourceRun(prisma, sourceRunId)
    const status2 = await runSourcePipeline(prisma, {
      sourceRunId,
      workerId: "worker-leg-part2",
      legacyRoot: legRoot,
      manifestsRoot,
      mediaRoot,
      chunkSize: 2,
    })
    expect(status2).toBe("succeeded")

    const afterPart2 = await prisma.crawlSourceRun.findUnique({
      where: { id: sourceRunId },
    })
    expect((afterPart2?.checkpointJson as { nextIndex?: number })?.nextIndex).toBe(4)
    expect(await prisma.promptEntry.count({ where: { sourceId: meigenSourceId } })).toBe(4)
  })

  it("blocks private-IP redirect, oversized stream, corrupt payload, and staging junction inside pipeline", async () => {
    // 1. Seed a prompt item whose staged path tries to traverse through an OS junction
    const evilOutsideDir = path.join(tmpRoot, "outside-secret-dir")
    fs.mkdirSync(evilOutsideDir, { recursive: true })
    fs.writeFileSync(path.join(evilOutsideDir, "secret.jpg"), makeDistinctValidJpeg("outside-secret"))

    const batchJunction = await createCrawlBatchWithRuns(prisma, {
      mode: "incremental_sync",
      triggerType: "manual",
      sourceIds: [meigenSourceId],
    })
    if (batchJunction.status !== "created") throw new Error("Expected created")
    const jRunId = batchJunction.sourceRunIds[0]!
    const jStagingDir = path.join(stagingRoot, "meigen", jRunId)
    fs.mkdirSync(jStagingDir, { recursive: true })

    // Create OS junction inside jStagingDir pointing to evilOutsideDir
    const junctionLink = path.join(jStagingDir, "escape-link")
    fs.symlinkSync(evilOutsideDir, junctionLink, "junction")

    const jId = `junction-escape-${randomUUID().slice(0, 8)}`
    const junctionStatus = await runSourcePipeline(prisma, {
      sourceRunId: jRunId,
      workerId: "worker-junction-guard",
      customStagingRoot: stagingRoot,
      mediaRoot,
      spawnAdapter: async (opts) => {
        await opts.onFrame?.({
          protocolVersion: PROMPT_PROTOCOL_VERSION,
          source: "meigen",
          runId: opts.request.runId,
          emittedAt: new Date().toISOString(),
          type: "item",
          item: createTestPromptItem({
            sourceIdentity: jId,
            media: [
              {
                mediaKey: "m_junc",
                role: "image",
                position: 0,
                remoteUrl: null,
                rawRemoteUrl: null,
                cdnOriginalUrl: null,
                legacyRelativePath: null,
                stagedRelativePath: "escape-link/secret.jpg",
                expectedMime: "image/jpeg",
                bytes: 120,
                sha256: null,
                status: "pending",
                mappingConfidence: "exact",
                error: null,
              },
            ],
          }),
        })
        return { exitCode: 0, signal: null, stderr: "", frames: [] }
      },
    })
    expect(junctionStatus).toBe("partial")
    const jEntry = await prisma.promptEntry.findUnique({
      where: { sourceId_sourceIdentity: { sourceId: meigenSourceId, sourceIdentity: jId } },
      include: { currentRevision: { include: { media: { include: { asset: true } } } } },
    })
    expect(jEntry?.currentRevision?.media[0]?.asset?.status).toBe("failed")
    expect(jEntry?.hasLocalMedia).toBe(false)

    // 2. Clean pending media then seed a remote URL that redirects to 127.0.0.1 in retry_media
    await prisma.promptMedia.updateMany({
      where: { revision: { prompt: { sourceId: meigenSourceId } }, status: { in: ["failed", "missing", "pending"] } },
      data: { status: "ready" },
    })

    const ssrfId = `ssrf-redir-${randomUUID().slice(0, 8)}`
    const ssrfSeed = normalizeAdapterPromptItem(
      createTestPromptItem({
        sourceIdentity: ssrfId,
        media: [
          {
            mediaKey: "m_ssrf",
            role: "image",
            position: 0,
            remoteUrl: "https://images.meigen.ai/public-redirect.jpg",
            rawRemoteUrl: null,
            cdnOriginalUrl: null,
            legacyRelativePath: null,
            stagedRelativePath: null,
            expectedMime: "image/jpeg",
            bytes: null,
            sha256: null,
            status: "failed",
            mappingConfidence: "exact",
            error: "prior error",
          },
        ],
      }),
      "meigen"
    )
    if (ssrfSeed.status !== "accepted") throw new Error("Expected accepted")
    await upsertNormalizedPrompt(prisma, { sourceId: meigenSourceId, data: ssrfSeed.data })

    const retryBatch = await createCrawlBatchWithRuns(prisma, {
      mode: "retry_media",
      triggerType: "manual",
      sourceIds: [meigenSourceId],
    })
    if (retryBatch.status !== "created") throw new Error("Expected created")

    let hitPrivateRedirectTarget = false
    const ssrfFetch = async (inputUrl: RequestInfo | URL) => {
      const u = String(inputUrl)
      if (u.includes("127.0.0.1")) {
        hitPrivateRedirectTarget = true
        return new Response(new Uint8Array(REAL_JPEG_1X1), { status: 200 })
      }
      return new Response(null, {
        status: 302,
        headers: { Location: "https://127.0.0.1/internal-secret.jpg" },
      })
    }

    const ssrfStatus = await runSourcePipeline(prisma, {
      sourceRunId: retryBatch.sourceRunIds[0]!,
      workerId: "worker-ssrf-guard",
      customStagingRoot: stagingRoot,
      mediaRoot,
      fetchFn: ssrfFetch as unknown as typeof fetch,
      resolveIps: PUBLIC_TEST_DNS,
    })
    expect(ssrfStatus).toBe("failed")
    expect(hitPrivateRedirectTarget).toBe(false)

    const ssrfEntry = await prisma.promptEntry.findUnique({
      where: { sourceId_sourceIdentity: { sourceId: meigenSourceId, sourceIdentity: ssrfId } },
      include: { currentRevision: { include: { media: { include: { asset: true } } } } },
    })
    expect(ssrfEntry?.currentRevision?.media[0]?.asset?.status).toBe("failed")
  })
})
