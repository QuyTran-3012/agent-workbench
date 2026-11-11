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
  vi,
} from "vitest"

const mocks = vi.hoisted(() => ({
  getSessionUser: vi.fn(),
  redirect: vi.fn((url: string): never => {
    throw new Error(`NEXT_REDIRECT:${url}`)
  }),
  notFound: vi.fn((): never => {
    throw new Error("NEXT_NOT_FOUND")
  }),
  revalidatePath: vi.fn(),
}))

vi.mock("@/server/session", () => ({
  getSessionUser: mocks.getSessionUser,
}))

vi.mock("next/navigation", () => ({
  redirect: mocks.redirect,
  notFound: mocks.notFound,
}))

vi.mock("next/cache", () => ({
  revalidatePath: mocks.revalidatePath,
}))

import {
  computeContentHash,
  PROMPT_PROTOCOL_VERSION,
} from "@/modules/prompts/contracts"
import type { SessionUser } from "@/server/auth"
import { prisma } from "@/server/db"
import {
  executeLegacyImportAction,
  triggerCrawlAction,
  cancelCrawlBatchAction,
  retryFailedWorkItemsAction,
} from "@/components/prompts/crawl/crawl-actions"
import {
  authorizePromptsAdmin,
  authorizePromptsRead,
  requirePromptsAdminPage,
  requirePromptsReaderPage,
  resolvePromptsViewerByUserId,
  type PromptsAccessViewer,
} from "@/modules/prompts/access"
import {
  acquireSourceRunLease,
  createCrawlBatchWithRuns,
  enqueueCrawlWorkItems,
} from "@/modules/prompts/data/crawl-repo"
import {
  upsertNormalizedPrompt,
  listPrompts,
  type UpsertNormalizedPromptResult,
} from "@/modules/prompts/data/prompts-repo"
import {
  clearPromptAdminOverrideForAdmin,
  getPromptDetailForViewer,
  getPromptUserStateForViewer,
  listPromptsForViewer,
  setPromptAdminOverrideForAdmin,
  setPromptManualTaxonomyForAdmin,
  archivePromptEntryForAdmin,
  restorePromptEntryForAdmin,
  upsertPromptUserStateForViewer,
} from "@/modules/prompts/data/service"
import { ensurePromptSources } from "@/modules/prompts/data/sources"
import {
  normalizeRawPromptInput,
} from "@/modules/prompts/data/normalize"
import type {
  NormalizedPromptData,
  PromptSourceKey,
  RawMediaCandidateInput,
} from "@/modules/prompts/data/types"
import { confirmLegacyImportBatch } from "@/modules/prompts/import/confirm"
import { executeLegacyImport } from "@/modules/prompts/import/execute"
import {
  computeManifestSha256,
  generateAndPersistLegacyImportPreview,
} from "@/modules/prompts/import/manifest"
import { copyMediaToManagedStorage } from "@/modules/prompts/import/storage-interop"
import type {
  LegacyImportItemManifest,
  LegacyImportManifest,
} from "@/modules/prompts/import/types"
import {
  cancelCrawlBatch,
  createCrawlBatch,
  resumeCrawlSourceRun,
  retryFailedWorkItems,
} from "@/modules/prompts/jobs/actions"
import { claimWorkItems } from "@/modules/prompts/jobs/queue"
import { runSourcePipeline } from "@/modules/prompts/jobs/runner"
import { handleMediaRequest } from "@/modules/prompts/media/serve"
import { closeMediaVerifierPool } from "@/modules/prompts/media/storage"
import { formatScheduledSlot } from "@/modules/prompts/scheduler/slots"

function unwrapUpsertedPrompt(result: UpsertNormalizedPromptResult): {
  action: "created" | "updated_revision" | "unchanged"
  promptId: string
  revisionId: string
  version: number
} {
  if (result.action === "quarantined") {
    throw new Error(`Expected upserted prompt but got quarantined: ${result.reason}`)
  }
  return result
}

const testSuiteId = randomUUID().slice(0, 8)
const testPrefix = `prompt-acc-${testSuiteId}`
const userEmail = (suffix: string) => `${testPrefix}-${suffix}@example.test`

const enabled = Boolean(process.env.DATABASE_URL_TEST)

describe.skipIf(!enabled)("Prompts Acceptance Test Suite (T8 Gates)", () => {
  let tmpRoot: string
  let legacyRoot: string
  let mediaRoot: string
  let stagingRoot: string
  let meigenSourceId: string
  let youmindSourceId: string
  let chatSourceId: string

  const createdBatchIds: string[] = []
  const createdEntryIds: string[] = []
  const createdUserIds: string[] = []

  beforeAll(async () => {
    if (
      new URL(process.env.DATABASE_URL!).pathname !== "/personal_workspace_test"
    ) {
      throw new Error("DATABASE_URL must point to personal_workspace_test")
    }

    await ensurePromptSources(prisma)

    const sources = await prisma.promptSource.findMany({
      where: { key: { in: ["meigen", "youmind", "prompts-chat"] } },
      select: { id: true, key: true },
    })

    const meigen = sources.find((s) => s.key === "meigen")
    const youmind = sources.find((s) => s.key === "youmind")
    const chat = sources.find((s) => s.key === "prompts-chat")

    if (!meigen || !youmind || !chat) {
      throw new Error("Default prompt sources missing in personal_workspace_test")
    }

    meigenSourceId = meigen.id
    youmindSourceId = youmind.id
    chatSourceId = chat.id

    tmpRoot = path.join(os.tmpdir(), `prompts-acceptance-${testSuiteId}`)
    legacyRoot = path.join(tmpRoot, "legacy")
    mediaRoot = path.join(tmpRoot, "managed-media")
    stagingRoot = path.join(tmpRoot, "staging")

    fs.mkdirSync(legacyRoot, { recursive: true })
    fs.mkdirSync(mediaRoot, { recursive: true })
    fs.mkdirSync(stagingRoot, { recursive: true })
  })

  beforeEach(() => {
    vi.clearAllMocks()
    mocks.getSessionUser.mockResolvedValue(null)
  })

  afterEach(async () => {
    if (createdBatchIds.length > 0) {
      await prisma.crawlBatch.deleteMany({
        where: { id: { in: createdBatchIds.splice(0) } },
      })
    }
    if (createdEntryIds.length > 0) {
      const ids = createdEntryIds.splice(0)
      await prisma.promptAdminOverride.deleteMany({
        where: { promptId: { in: ids } },
      })
      await prisma.promptUserState.deleteMany({
        where: { promptId: { in: ids } },
      })
      await prisma.promptMedia.deleteMany({
        where: { revision: { promptId: { in: ids } } },
      })
      await prisma.promptRevision.deleteMany({
        where: { promptId: { in: ids } },
      })
      await prisma.promptEntry.deleteMany({
        where: { id: { in: ids } },
      })
    }
    if (createdUserIds.length > 0) {
      const ids = createdUserIds.splice(0)
      await prisma.userModule.deleteMany({
        where: { userId: { in: ids } },
      })
      await prisma.user.deleteMany({
        where: { id: { in: ids } },
      })
    }
  })

  afterAll(async () => {
    try {
      fs.rmSync(tmpRoot, { recursive: true, force: true })
    } catch {
      // ignore directory cleanup errors
    }
    await closeMediaVerifierPool()
    await prisma.$disconnect()
  })

  async function createTestDbUser(options: {
    suffix: string
    role?: string
    banned?: boolean
    modules?: string[]
  }) {
    const user = await prisma.user.create({
      data: {
        id: randomUUID(),
        email: userEmail(options.suffix),
        name: `User ${options.suffix}`,
        role: options.role ?? "user",
        banned: options.banned ?? false,
      },
    })
    createdUserIds.push(user.id)

    if (options.modules && options.modules.length > 0) {
      await prisma.userModule.createMany({
        data: options.modules.map((m) => ({
          userId: user.id,
          module: m,
        })),
      })
    }

    return user
  }

  function toSession(user: {
    id: string
    name: string
    email: string
    role: string
    banned: boolean | null
    image?: string | null
  }): SessionUser {
    return {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role === "admin" ? "admin" : "user",
      banned: user.banned,
      image: user.image ?? null,
    }
  }

  const REAL_JPEG_1X1 = Buffer.from(
    "/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/2wBDAQkJCQwLDBgNDRgyIRwhMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjL/wAARCAABAAEDASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwDi6KKK+ZP3E//Z",
    "base64"
  )

  function makeJpegBuffer(content: string): Buffer {
    const commentPayload = Buffer.from(content, "utf8")
    const comSegment = Buffer.allocUnsafe(4 + commentPayload.length)
    comSegment[0] = 0xff
    comSegment[1] = 0xfe
    comSegment.writeUInt16BE(commentPayload.length + 2, 2)
    commentPayload.copy(comSegment, 4)
    return Buffer.concat([
      REAL_JPEG_1X1.subarray(0, 2),
      comSegment,
      REAL_JPEG_1X1.subarray(2),
    ])
  }

  function createNormalizedPromptData(
    identity: string,
    options: {
      sourceKey?: PromptSourceKey
      canonicalUrl?: string
      title?: string
      promptText?: string
      contentHash?: string
      media?: RawMediaCandidateInput[]
    } = {}
  ): NormalizedPromptData {
    const sourceKey = options.sourceKey ?? "meigen"
    const canonicalUrl =
      options.canonicalUrl ??
      (sourceKey === "meigen"
        ? `https://meigen.ai/prompt/${identity}`
        : sourceKey === "youmind"
          ? `https://youmind.com/video-prompts/${identity}`
          : `https://prompts.chat/prompts/${identity}`)

    const outcome = normalizeRawPromptInput({
      sourceKey,
      rawId: identity,
      canonicalUrl,
      title: options.title ?? "Sample Acceptance Title",
      promptText:
        options.promptText ??
        "Acceptance test prompt text for verifying pipeline guarantees",
      sourceType: "image",
      sourceModel: "midjourney",
      categories: ["photography"],
      tags: ["camera"],
      media: options.media ?? [],
    })

    if (outcome.status !== "accepted") {
      throw new Error(`Normalization failed: ${outcome.status} ${outcome.message}`)
    }

    if (options.contentHash) {
      outcome.data.contentHash = options.contentHash
    }

    return outcome.data
  }

  // =========================================================================
  // MỤC 1: KIỂM TRA QUYỀN TRỰC TIẾP (Direct URL & API RBAC)
  // =========================================================================
  describe("1. Direct URL & API RBAC Acceptance", () => {
    it("denies user without resources module from catalog and media (fail-closed, 404, no metadata leakage)", async () => {
      // 1. Create user with other modules (youtube, tasks) but lacking resources
      const userWithoutResources = await createTestDbUser({
        suffix: "no-resources",
        modules: ["youtube", "tasks"],
      })

      // Verify DB viewer resolver rejects
      const resolved = await resolvePromptsViewerByUserId(
        prisma,
        userWithoutResources.id
      )
      expect(resolved).toBeNull()

      // Session authentication check
      mocks.getSessionUser.mockResolvedValue(toSession(userWithoutResources))

      // Catalog page direct access -> throws NEXT_NOT_FOUND (404), fails closed
      await expect(requirePromptsReaderPage()).rejects.toThrow("NEXT_NOT_FOUND")
      // Admin page direct access -> throws NEXT_NOT_FOUND
      await expect(requirePromptsAdminPage()).rejects.toThrow("NEXT_NOT_FOUND")
      expect(mocks.notFound).toHaveBeenCalledTimes(2)
      expect(mocks.redirect).not.toHaveBeenCalled()

      // Authorization predicates fail-closed
      expect(await authorizePromptsRead()).toEqual({
        ok: false,
        code: "FORBIDDEN",
      })
      expect(await authorizePromptsAdmin()).toEqual({
        ok: false,
        code: "FORBIDDEN",
      })

      // Seed a prompt entry with a ready media asset
      const itemKey = `${testPrefix}-denied-media`
      const assetContent = makeJpegBuffer("super-secret-media-content")
      const assetSha = createHash("sha256").update(assetContent).digest("hex")

      const entry = unwrapUpsertedPrompt(
        await upsertNormalizedPrompt(prisma, {
          sourceId: meigenSourceId,
          data: createNormalizedPromptData(itemKey, {
            media: [
              {
                mediaKey: "m_denied",
                role: "image",
                position: 0,
                remoteUrl: "https://images.meigen.ai/img.jpg",
                rawRemoteUrl: null,
                cdnOriginalUrl: null,
                legacyRelativePath: null,
                stagedRelativePath: "meigen/secret.jpg",
                expectedMime: "image/jpeg",
                bytes: assetContent.length,
                sha256: assetSha,
                status: "ready",
                mappingConfidence: "exact",
                error: null,
              },
            ],
          }),
        })
      )
      createdEntryIds.push(entry.promptId)

      // Query media asset ID
      const mediaRow = await prisma.promptMedia.findFirst({
        where: { revision: { promptId: entry.promptId } },
        select: { id: true, assetId: true, asset: { select: { storageKey: true } } },
      })
      expect(mediaRow?.assetId).toBeDefined()
      const assetId = mediaRow!.assetId!

      // Promote asset in DB to ready and write to disk
      await prisma.mediaAsset.update({
        where: { id: assetId },
        data: { status: "ready" },
      })
      await prisma.promptMedia.update({
        where: { id: mediaRow!.id },
        data: { status: "ready" },
      })

      const diskPath = path.join(mediaRoot, mediaRow!.asset!.storageKey)
      fs.mkdirSync(path.dirname(diskPath), { recursive: true })
      fs.writeFileSync(diskPath, assetContent)

      // Media endpoint request with viewer lacking resources
      const req = new Request(`http://localhost/api/prompts/media/${assetId}`)
      const res = await handleMediaRequest(req, assetId, {
        viewer: null, // viewer resolution yields null for user lacking resources
        db: prisma,
        customRoot: mediaRoot,
      })

      // Must be HTTP 404, with generic body and no leaked media metadata
      expect(res.status).toBe(404)
      expect(await res.text()).toBe("Not Found")
      expect(res.headers.get("Content-Type")).toBe("text/plain;charset=UTF-8")
      expect(res.headers.get("ETag")).toBeNull()
      expect(res.headers.get("Accept-Ranges")).toBeNull()

      // Service calls with viewer lacking resources are forbidden
      const fakeViewerNoResources: PromptsAccessViewer = {
        id: userWithoutResources.id,
        name: userWithoutResources.name,
        email: userWithoutResources.email,
        role: "user",
        isAdmin: false,
        banned: false,
        image: null,
        modules: ["youtube", "tasks"],
      }

      const listRes = await listPromptsForViewer(fakeViewerNoResources, {}, prisma)
      expect(listRes).toEqual({ ok: false, code: "FORBIDDEN" })

      const detailRes = await getPromptDetailForViewer(
        fakeViewerNoResources,
        entry.promptId,
        prisma
      )
      expect(detailRes).toEqual({ ok: false, code: "FORBIDDEN" })
    })

    it("allows user with resources module to read catalog and media, but denies all admin actions", async () => {
      // 1. Create regular user with resources module
      const regularReader = await createTestDbUser({
        suffix: "reader",
        modules: ["resources"],
      })

      const viewer = await resolvePromptsViewerByUserId(prisma, regularReader.id)
      expect(viewer).not.toBeNull()
      expect(viewer?.isAdmin).toBe(false)
      expect(viewer?.modules).toContain("resources")

      mocks.getSessionUser.mockResolvedValue(toSession(regularReader))

      // Catalog page allowed
      const pageViewer = await requirePromptsReaderPage()
      expect(pageViewer.id).toBe(regularReader.id)
      expect(pageViewer.isAdmin).toBe(false)

      // Admin page direct access rejected with 404
      await expect(requirePromptsAdminPage()).rejects.toThrow("NEXT_NOT_FOUND")

      // Seed catalog prompt
      const itemKey = `${testPrefix}-read-ok`
      const assetContent = makeJpegBuffer("reader-authorized-media-content")
      const assetSha = createHash("sha256").update(assetContent).digest("hex")

      const entry = unwrapUpsertedPrompt(
        await upsertNormalizedPrompt(prisma, {
          sourceId: meigenSourceId,
          data: createNormalizedPromptData(itemKey, {
            title: "Public Catalog Prompt",
            promptText: "A public prompt readable by users with resources",
            media: [
              {
                mediaKey: "m_reader",
                role: "image",
                position: 0,
                remoteUrl: "https://images.meigen.ai/reader.jpg",
                rawRemoteUrl: null,
                cdnOriginalUrl: null,
                legacyRelativePath: null,
                stagedRelativePath: "meigen/reader.jpg",
                expectedMime: "image/jpeg",
                bytes: assetContent.length,
                sha256: assetSha,
                status: "ready",
                mappingConfidence: "exact",
                error: null,
              },
            ],
          }),
        })
      )
      createdEntryIds.push(entry.promptId)

      // Catalog list & detail service works for reader
      const listRes = await listPromptsForViewer(viewer, {}, prisma)
      expect(listRes.ok).toBe(true)
      if (listRes.ok) {
        expect(listRes.data.items.some((i) => i.id === entry.promptId)).toBe(true)
      }

      const detailRes = await getPromptDetailForViewer(viewer, entry.promptId, prisma)
      expect(detailRes.ok).toBe(true)

      // Media endpoint works for reader
      const mediaRow = await prisma.promptMedia.findFirst({
        where: { revision: { promptId: entry.promptId } },
        select: { id: true, assetId: true, asset: { select: { storageKey: true } } },
      })
      expect(mediaRow?.assetId).toBeDefined()
      const assetId = mediaRow!.assetId!

      // Promote asset in DB to ready and write to disk
      await prisma.mediaAsset.update({
        where: { id: assetId },
        data: { status: "ready" },
      })
      await prisma.promptMedia.update({
        where: { id: mediaRow!.id },
        data: { status: "ready" },
      })

      const diskPath = path.join(mediaRoot, mediaRow!.asset!.storageKey)
      fs.mkdirSync(path.dirname(diskPath), { recursive: true })
      fs.writeFileSync(diskPath, assetContent)

      const mediaReq = new Request(`http://localhost/api/prompts/media/${assetId}`)
      const mediaRes = await handleMediaRequest(mediaReq, assetId, {
        viewer,
        db: prisma,
        customRoot: mediaRoot,
      })
      expect(mediaRes.status).toBe(200)
      expect(mediaRes.headers.get("Content-Type")).toBe("image/jpeg")

      // 2. VERIFY ALL ADMIN OPERATIONS ARE DENIED TO REGULAR USER
      // a) Create crawl batch
      await expect(
        createCrawlBatch(prisma, {
          mode: "check_new",
          triggerType: "manual",
          sourceIds: [meigenSourceId],
          triggeredById: regularReader.id,
        })
      ).rejects.toThrow("FORBIDDEN_PROMPTS_ADMIN_REQUIRED")

      // b) Cancel crawl batch
      const batchRes = await createCrawlBatchWithRuns(prisma, {
        mode: "check_new",
        triggerType: "manual",
        sourceIds: [meigenSourceId],
      })
      expect(batchRes.status).toBe("created")
      if (batchRes.status === "created") {
        createdBatchIds.push(batchRes.batchId)
        await expect(
          cancelCrawlBatch(prisma, batchRes.batchId, regularReader.id)
        ).rejects.toThrow("FORBIDDEN_PROMPTS_ADMIN_REQUIRED")

        // c) Retry failed work items
        await expect(
          retryFailedWorkItems(prisma, {
            sourceRunId: batchRes.sourceRunIds[0]!,
            actorId: regularReader.id,
          })
        ).rejects.toThrow("FORBIDDEN_PROMPTS_ADMIN_REQUIRED")
      }

      // d) Admin override
      const overrideRes = await setPromptAdminOverrideForAdmin(
        viewer,
        entry.promptId,
        { titleOverride: "Unauthorized Override Title" },
        prisma
      )
      expect(overrideRes).toEqual({ ok: false, code: "FORBIDDEN" })

      // e) Clear admin override
      const clearRes = await clearPromptAdminOverrideForAdmin(
        viewer,
        entry.promptId,
        prisma
      )
      expect(clearRes).toEqual({ ok: false, code: "FORBIDDEN" })

      // f) Manual taxonomy override
      const taxonomyRes = await setPromptManualTaxonomyForAdmin(
        viewer,
        entry.promptId,
        { categories: ["HackedCategory"] },
        prisma
      )
      expect(taxonomyRes).toEqual({ ok: false, code: "FORBIDDEN" })

      // g) Archive / restore
      const archiveRes = await archivePromptEntryForAdmin(
        viewer,
        entry.promptId,
        prisma
      )
      expect(archiveRes).toEqual({ ok: false, code: "FORBIDDEN" })

      const restoreRes = await restorePromptEntryForAdmin(
        viewer,
        entry.promptId,
        prisma
      )
      expect(restoreRes).toEqual({ ok: false, code: "FORBIDDEN" })

      // h) Server actions from web UI (crawl-actions.ts)
      const actionTrigger = await triggerCrawlAction("check_new", [meigenSourceId])
      expect(actionTrigger.ok).toBe(false)
      if (!actionTrigger.ok) {
        expect(actionTrigger.error).toContain("NEXT_NOT_FOUND")
      }

      const actionCancel = await cancelCrawlBatchAction("dummy-batch-id")
      expect(actionCancel.ok).toBe(false)
      if (!actionCancel.ok) {
        expect(actionCancel.error).toContain("NEXT_NOT_FOUND")
      }

      const actionRetry = await retryFailedWorkItemsAction("dummy-run-id")
      expect(actionRetry.ok).toBe(false)
      if (!actionRetry.ok) {
        expect(actionRetry.error).toContain("NEXT_NOT_FOUND")
      }

      const actionImport = await executeLegacyImportAction({
        sourceKey: "prompts-chat",
        manifestId: "dummy",
        manifestSha256: "0".repeat(64),
        sourceSnapshotHash: "dummy",
      })
      expect(actionImport.ok).toBe(false)
      if (!actionImport.ok) {
        expect(actionImport.error).toContain("NEXT_NOT_FOUND")
      }
    })

    it("grants admin full catalog and administrative capabilities", async () => {
      const adminUser = await createTestDbUser({
        suffix: "admin",
        role: "admin",
        modules: [],
      })

      const adminViewer = await resolvePromptsViewerByUserId(prisma, adminUser.id)
      expect(adminViewer).not.toBeNull()
      expect(adminViewer?.isAdmin).toBe(true)

      mocks.getSessionUser.mockResolvedValue(toSession(adminUser))

      // Direct page access
      const readerPage = await requirePromptsReaderPage()
      expect(readerPage.isAdmin).toBe(true)
      const adminPage = await requirePromptsAdminPage()
      expect(adminPage.isAdmin).toBe(true)

      // Admin authorization predicates
      expect(await authorizePromptsAdmin()).toEqual({
        ok: true,
        viewer: expect.objectContaining({ id: adminUser.id, isAdmin: true }),
      })

      // Admin can create crawl batch
      const createRes = await createCrawlBatch(prisma, {
        mode: "check_new",
        triggerType: "manual",
        sourceIds: [meigenSourceId],
        triggeredById: adminUser.id,
      })
      expect(createRes.status).toBe("created")
      if (createRes.status === "created") {
        createdBatchIds.push(createRes.batchId)

        // Admin can cancel crawl batch
        const cancelRes = await cancelCrawlBatch(
          prisma,
          createRes.batchId,
          adminUser.id,
          "Admin acceptance test cancel"
        )
        expect(cancelRes.status).toBe("cancelled")
        expect(cancelRes.batchId).toBe(createRes.batchId)

        // Admin can retry failed work items
        const retryRes = await retryFailedWorkItems(prisma, {
          sourceRunId: createRes.sourceRunIds[0]!,
          actorId: adminUser.id,
        })
        expect(retryRes.sourceRunId).toBe(createRes.sourceRunIds[0]!)
      }

      // Admin can set and clear overrides
      const itemKey = `${testPrefix}-admin-override-entry`
      const entry = unwrapUpsertedPrompt(
        await upsertNormalizedPrompt(prisma, {
          sourceId: meigenSourceId,
          data: createNormalizedPromptData(itemKey, {
            title: "Pre-Override Title",
          }),
        })
      )
      createdEntryIds.push(entry.promptId)

      const overrideSet = await setPromptAdminOverrideForAdmin(
        adminViewer,
        entry.promptId,
        {
          titleOverride: "Admin Curated Title",
          reason: "Quality curation by admin",
        },
        prisma
      )
      expect(overrideSet.ok).toBe(true)
      if (overrideSet.ok) {
        expect(overrideSet.data.titleOverride).toBe("Admin Curated Title")
      }

      const overrideClear = await clearPromptAdminOverrideForAdmin(
        adminViewer,
        entry.promptId,
        prisma
      )
      expect(overrideClear).toEqual({ ok: true, data: { cleared: true } })
    })

    it("strictly isolates personal prompt state (notes/favorites) between users and from admins", async () => {
      // Create user A, user B, and admin
      const userA = await createTestDbUser({
        suffix: "state-user-a",
        modules: ["resources"],
      })
      const userB = await createTestDbUser({
        suffix: "state-user-b",
        modules: ["resources"],
      })
      const admin = await createTestDbUser({
        suffix: "state-admin",
        role: "admin",
        modules: [],
      })

      const viewerA = await resolvePromptsViewerByUserId(prisma, userA.id)
      const viewerB = await resolvePromptsViewerByUserId(prisma, userB.id)
      const adminViewer = await resolvePromptsViewerByUserId(prisma, admin.id)

      expect(viewerA).not.toBeNull()
      expect(viewerB).not.toBeNull()
      expect(adminViewer).not.toBeNull()

      // Seed a prompt entry
      const itemKey = `${testPrefix}-state-isolation-item`
      const entry = unwrapUpsertedPrompt(
        await upsertNormalizedPrompt(prisma, {
          sourceId: meigenSourceId,
          data: createNormalizedPromptData(itemKey),
        })
      )
      createdEntryIds.push(entry.promptId)

      // User A creates private note and favorites the prompt
      const upsertA = await upsertPromptUserStateForViewer(
        viewerA,
        entry.promptId,
        {
          isFavorite: true,
          note: "User A strictly secret personal note",
        },
        userA.id,
        prisma
      )
      expect(upsertA.ok).toBe(true)
      if (upsertA.ok) {
        expect(upsertA.data.isFavorite).toBe(true)
        expect(upsertA.data.note).toBe("User A strictly secret personal note")
      }

      // User B attempts to read User A's note -> FORBIDDEN
      const readB = await getPromptUserStateForViewer(
        viewerB,
        entry.promptId,
        userA.id,
        prisma
      )
      expect(readB).toEqual({ ok: false, code: "FORBIDDEN" })

      // User B attempts to write/overwrite User A's state -> FORBIDDEN
      const writeB = await upsertPromptUserStateForViewer(
        viewerB,
        entry.promptId,
        { note: "User B malicious tampering" },
        userA.id,
        prisma
      )
      expect(writeB).toEqual({ ok: false, code: "FORBIDDEN" })

      // Admin attempts to read User A's private note -> FORBIDDEN
      const readAdmin = await getPromptUserStateForViewer(
        adminViewer,
        entry.promptId,
        userA.id,
        prisma
      )
      expect(readAdmin).toEqual({ ok: false, code: "FORBIDDEN" })

      // Admin attempts to overwrite User A's private note -> FORBIDDEN
      const writeAdmin = await upsertPromptUserStateForViewer(
        adminViewer,
        entry.promptId,
        { note: "Admin attempting to overwrite User A" },
        userA.id,
        prisma
      )
      expect(writeAdmin).toEqual({ ok: false, code: "FORBIDDEN" })

      // User A can read their own state
      const readSelf = await getPromptUserStateForViewer(
        viewerA,
        entry.promptId,
        userA.id,
        prisma
      )
      expect(readSelf.ok).toBe(true)
      if (readSelf.ok) {
        expect(readSelf.data?.note).toBe("User A strictly secret personal note")
        expect(readSelf.data?.isFavorite).toBe(true)
      }

      // Verify repository level: listPrompts never leaks user A's state to user B or admin
      const catalogUserB = await listPrompts(prisma, userB.id, {
        q: itemKey,
      })
      const foundItemB = catalogUserB.items.find((i) => i.id === entry.promptId)
      expect(foundItemB?.userState).toBeNull()

      const catalogAdmin = await listPrompts(prisma, admin.id, {
        q: itemKey,
      })
      const foundItemAdmin = catalogAdmin.items.find((i) => i.id === entry.promptId)
      expect(foundItemAdmin?.userState).toBeNull()
    })
  })

  // =========================================================================
  // MỤC 2: NHẬP IDEMPOTENT, REORDER & YOUMIND LEGACY ID
  // =========================================================================
  describe("2. Idempotent Import, Reorder & YouMind Legacy ID Acceptance", () => {
    it("imports manifest idempotently without duplicate prompt entries or duplicate revisions", async () => {
      const item1Id = `${testPrefix}-idemp-1`
      const item2Id = `${testPrefix}-idemp-2`

      const item1: LegacyImportItemManifest = {
        sourceKey: "prompts-chat",
        legacyId: item1Id,
        sourceIdentity: item1Id,
        canonicalUrl: `https://prompts.chat/prompts/${item1Id}`,
        title: "Chat Prompt One",
        promptText: "Detailed system prompt for coding assistant",
        sourceType: "text",
        categories: ["coding"],
        tags: ["typescript"],
        media: [],
        rawMetadata: { originalIndex: 1 },
      }

      const item2: LegacyImportItemManifest = {
        sourceKey: "prompts-chat",
        legacyId: item2Id,
        sourceIdentity: item2Id,
        canonicalUrl: `https://prompts.chat/prompts/${item2Id}`,
        title: "Chat Prompt Two",
        promptText: "Detailed system prompt for poetry generator",
        sourceType: "text",
        categories: ["writing"],
        tags: ["poetry"],
        media: [],
        rawMetadata: { originalIndex: 2 },
      }

      const items = [item1, item2]
      const manifestSha = computeManifestSha256(items)

      const manifest: LegacyImportManifest = {
        manifestId: `m-${testPrefix}-idemp`,
        sourceKey: "prompts-chat",
        manifestSha256: manifestSha,
        sourceSnapshotHash: `snap-${testPrefix}-idemp`,
        generatedAt: new Date().toISOString(),
        totalItems: 2,
        estimatedBytesToCopy: 0,
        mediaFoundCount: 0,
        mediaMissingCount: 0,
        unreferencedMediaCount: 0,
        items,
        unreferencedFiles: [],
      }

      // 1st Execution
      const res1 = await executeLegacyImport(prisma, {
        manifest,
        sourceId: chatSourceId,
        legacyRoot,
        mediaRoot,
      })
      expect(res1.createdCount).toBe(2)
      expect(res1.revisionCount).toBe(0)
      expect(res1.unchangedCount).toBe(0)

      // Query DB to track created IDs
      const dbEntries1 = await prisma.promptEntry.findMany({
        where: {
          sourceId: chatSourceId,
          sourceIdentity: { in: [item1Id, item2Id] },
        },
        include: { revisions: true },
      })
      expect(dbEntries1.length).toBe(2)
      for (const e of dbEntries1) {
        createdEntryIds.push(e.id)
        expect(e.revisions.length).toBe(1)
        expect(e.revisions[0]?.version).toBe(1)
      }

      // 2nd Execution with identical manifest -> zero created, zero revisions, all unchanged
      const res2 = await executeLegacyImport(prisma, {
        manifest,
        sourceId: chatSourceId,
        legacyRoot,
        mediaRoot,
      })
      expect(res2.createdCount).toBe(0)
      expect(res2.revisionCount).toBe(0)
      expect(res2.unchangedCount).toBe(2)

      // 3rd Execution -> still completely idempotent
      const res3 = await executeLegacyImport(prisma, {
        manifest,
        sourceId: chatSourceId,
        legacyRoot,
        mediaRoot,
      })
      expect(res3.createdCount).toBe(0)
      expect(res3.revisionCount).toBe(0)
      expect(res3.unchangedCount).toBe(2)

      // Check DB: verify entries count remains 2 and revision count per entry remains strictly 1
      const dbEntriesAfter = await prisma.promptEntry.findMany({
        where: {
          sourceId: chatSourceId,
          sourceIdentity: { in: [item1Id, item2Id] },
        },
        include: { revisions: true },
      })
      expect(dbEntriesAfter.length).toBe(2)
      for (const e of dbEntriesAfter) {
        expect(e.revisions.length).toBe(1)
        expect(e.revisions[0]?.version).toBe(1)
      }
    })

    it("ensures reordering manifest items preserves manifestSha256 without conflicts or duplicate revisions", async () => {
      const itemAId = `${testPrefix}-reorder-a`
      const itemBId = `${testPrefix}-reorder-b`
      const itemCId = `${testPrefix}-reorder-c`

      const itemA: LegacyImportItemManifest = {
        sourceKey: "prompts-chat",
        legacyId: itemAId,
        sourceIdentity: itemAId,
        canonicalUrl: `https://prompts.chat/prompts/${itemAId}`,
        title: "Prompt Alpha",
        promptText: "Prompt Alpha content",
        sourceType: "text",
        media: [],
        rawMetadata: {},
      }
      const itemB: LegacyImportItemManifest = {
        sourceKey: "prompts-chat",
        legacyId: itemBId,
        sourceIdentity: itemBId,
        canonicalUrl: `https://prompts.chat/prompts/${itemBId}`,
        title: "Prompt Beta",
        promptText: "Prompt Beta content",
        sourceType: "text",
        media: [],
        rawMetadata: {},
      }
      const itemC: LegacyImportItemManifest = {
        sourceKey: "prompts-chat",
        legacyId: itemCId,
        sourceIdentity: itemCId,
        canonicalUrl: `https://prompts.chat/prompts/${itemCId}`,
        title: "Prompt Gamma",
        promptText: "Prompt Gamma content",
        sourceType: "text",
        media: [],
        rawMetadata: {},
      }

      // Canonical order: [A, B, C]
      const shaOrder1 = computeManifestSha256([itemA, itemB, itemC])

      // Reordered: [C, A, B]
      const shaOrder2 = computeManifestSha256([itemC, itemA, itemB])

      // Reversed: [C, B, A]
      const shaOrder3 = computeManifestSha256([itemC, itemB, itemA])

      // Manifest SHA256 must be invariant to item sequence because of code-point sorting
      expect(shaOrder2).toBe(shaOrder1)
      expect(shaOrder3).toBe(shaOrder1)

      // First import in order [itemA, itemB, itemC]
      const manifest1: LegacyImportManifest = {
        manifestId: `m-${testPrefix}-reorder-1`,
        sourceKey: "prompts-chat",
        manifestSha256: shaOrder1,
        sourceSnapshotHash: `snap-${testPrefix}-reorder`,
        generatedAt: new Date().toISOString(),
        totalItems: 3,
        estimatedBytesToCopy: 0,
        mediaFoundCount: 0,
        mediaMissingCount: 0,
        unreferencedMediaCount: 0,
        items: [itemA, itemB, itemC],
        unreferencedFiles: [],
      }

      const res1 = await executeLegacyImport(prisma, {
        manifest: manifest1,
        sourceId: chatSourceId,
        legacyRoot,
        mediaRoot,
      })
      expect(res1.createdCount).toBe(3)

      const entries = await prisma.promptEntry.findMany({
        where: {
          sourceId: chatSourceId,
          sourceIdentity: { in: [itemAId, itemBId, itemCId] },
        },
        select: { id: true },
      })
      createdEntryIds.push(...entries.map((e) => e.id))

      // Second import with completely reordered items [itemC, itemA, itemB]
      const manifestReordered: LegacyImportManifest = {
        ...manifest1,
        manifestId: `m-${testPrefix}-reorder-2`,
        items: [itemC, itemA, itemB],
      }

      // Checksum validation passes and returns unchangedCount = 3 without error
      const res2 = await executeLegacyImport(prisma, {
        manifest: manifestReordered,
        sourceId: chatSourceId,
        legacyRoot,
        mediaRoot,
      })
      expect(res2.createdCount).toBe(0)
      expect(res2.unchangedCount).toBe(3)
    })

    it("preserves YouMind legacy UUID and composite identity across repeated imports", async () => {
      const legacyUuid = "f47ac10b-58cc-4372-a567-0e02b2c3d479"
      const itemCanonicalUrl = "https://youmind.com/video-prompts/cinematic-aerials-479"
      const itemIdentity = "video-prompt:479"

      const youmindItem: LegacyImportItemManifest = {
        sourceKey: "youmind",
        legacyId: legacyUuid,
        sourceIdentity: itemIdentity,
        canonicalUrl: itemCanonicalUrl,
        title: "Cinematic Aerial Drone Over Coastline",
        promptText: "FPV drone cinematic continuous shot over sunset coastline",
        sourceType: "video",
        categories: ["cinematic", "travel"],
        tags: ["fpv", "drone", "ocean"],
        media: [],
        rawMetadata: {
          legacy_id: legacyUuid,
          fps: 60,
        },
      }

      const manifestSha = computeManifestSha256([youmindItem])
      const manifest: LegacyImportManifest = {
        manifestId: `m-${testPrefix}-youmind`,
        sourceKey: "youmind",
        manifestSha256: manifestSha,
        sourceSnapshotHash: `snap-${testPrefix}-youmind`,
        generatedAt: new Date().toISOString(),
        totalItems: 1,
        estimatedBytesToCopy: 0,
        mediaFoundCount: 0,
        mediaMissingCount: 0,
        unreferencedMediaCount: 0,
        items: [youmindItem],
        unreferencedFiles: [],
      }

      // 1st Execution via executeLegacyImport
      const res1 = await executeLegacyImport(prisma, {
        manifest,
        sourceId: youmindSourceId,
        legacyRoot,
        mediaRoot,
      })
      expect(res1.createdCount).toBe(1)

      const entry1 = await prisma.promptEntry.findUnique({
        where: {
          sourceId_sourceIdentity: {
            sourceId: youmindSourceId,
            sourceIdentity: itemIdentity,
          },
        },
        include: { revisions: true },
      })
      expect(entry1).not.toBeNull()
      createdEntryIds.push(entry1!.id)

      expect(entry1?.sourceIdentity).toBe(itemIdentity)
      expect(entry1?.legacyId).toBe(legacyUuid)
      expect(entry1?.canonicalUrl).toBe(itemCanonicalUrl)
      expect(entry1?.normalizedType).toBe("video")
      expect(entry1?.revisions.length).toBe(1)

      // 2nd Execution -> must preserve legacyId identically without creating new revision
      const res2 = await executeLegacyImport(prisma, {
        manifest,
        sourceId: youmindSourceId,
        legacyRoot,
        mediaRoot,
      })
      expect(res2.createdCount).toBe(0)
      expect(res2.unchangedCount).toBe(1)

      const entry2 = await prisma.promptEntry.findUnique({
        where: {
          sourceId_sourceIdentity: {
            sourceId: youmindSourceId,
            sourceIdentity: itemIdentity,
          },
        },
        include: { revisions: true },
      })
      expect(entry2?.id).toBe(entry1?.id)
      expect(entry2?.legacyId).toBe(legacyUuid)
      expect(entry2?.revisions.length).toBe(1)

      // 3. Also verify YouMind composite identity and UUID preservation in upsert
      const packCompositeIdentity = `pack:cinematic-aerials:legacy:${legacyUuid}`
      const packNorm = normalizeRawPromptInput({
        sourceKey: "youmind",
        rawId: legacyUuid,
        legacyId: legacyUuid,
        canonicalUrl: "https://youmind.com/prompts-pack/cinematic-aerials",
        packSlug: "cinematic-aerials",
        childKey: legacyUuid,
        childKeySource: "site_dom_id",
        title: "Pack Item Aerial",
        promptText: "Drone continuous shot over sunset coastline pack item",
        sourceType: "video",
      })
      expect(packNorm.status).toBe("accepted")
      if (packNorm.status === "accepted") {
        const packEntry = unwrapUpsertedPrompt(
          await upsertNormalizedPrompt(prisma, {
            sourceId: youmindSourceId,
            data: {
              ...packNorm.data,
              sourceIdentity: packCompositeIdentity,
              legacyId: legacyUuid,
            },
          })
        )
        expect(packEntry.action).toBe("created")
        createdEntryIds.push(packEntry.promptId)

        const packDbEntry = await prisma.promptEntry.findUnique({
          where: { id: packEntry.promptId },
        })
        expect(packDbEntry?.sourceIdentity).toBe(packCompositeIdentity)
        expect(packDbEntry?.legacyId).toBe(legacyUuid)

        // Repeat sync/import of composite pack item -> unchanged
        const packEntryRepeat = unwrapUpsertedPrompt(
          await upsertNormalizedPrompt(prisma, {
            sourceId: youmindSourceId,
            data: {
              ...packNorm.data,
              sourceIdentity: packCompositeIdentity,
              legacyId: legacyUuid,
            },
          })
        )
        expect(packEntryRepeat.action).toBe("unchanged")
      }
    })
  })

  // =========================================================================
  // MỤC 3: BẢO TOÀN MEDIA & REVISION SAU RETRY
  // =========================================================================
  describe("3. Media & Revision Preservation After Retry Acceptance", () => {
    it("keeps older revisions strictly immutable during retry_media and re-sync without overwrite", async () => {
      const itemKey = `${testPrefix}-revision-immutable`

      // 1. Seed initial revision 1 with a failed media item
      const rev1Text = "Version 1 immutable prompt text created before retry"
      const rev1Hash = createHash("sha256").update(rev1Text).digest("hex")

      const entry = unwrapUpsertedPrompt(
        await upsertNormalizedPrompt(prisma, {
          sourceId: meigenSourceId,
          data: createNormalizedPromptData(itemKey, {
            title: "Immutable Revision Test",
            promptText: rev1Text,
            contentHash: rev1Hash,
            media: [
              {
                mediaKey: "m_retry_preserved",
                role: "image",
                position: 0,
                remoteUrl: "https://images.meigen.ai/photo-retry.jpg",
                rawRemoteUrl: null,
                cdnOriginalUrl: null,
                legacyRelativePath: null,
                stagedRelativePath: "retry_img.jpg",
                expectedMime: "image/jpeg",
                bytes: null,
                sha256: null,
                status: "failed",
                mappingConfidence: "exact",
                error: "Initial network connection reset",
              },
            ],
          }),
        })
      )
      createdEntryIds.push(entry.promptId)

      // Record snapshot of revision 1
      const initialRev = await prisma.promptRevision.findFirst({
        where: { promptId: entry.promptId, version: 1 },
      })
      expect(initialRev).not.toBeNull()
      const initialRevId = initialRev!.id
      const initialCreatedAt = initialRev!.createdAt.toISOString()

      // Ensure other media on meigen source is marked ready so retry_media focuses solely on this test item
      await prisma.promptMedia.updateMany({
        where: {
          revision: { prompt: { sourceId: meigenSourceId, id: { not: entry.promptId } } },
          status: { in: ["failed", "missing", "pending"] },
        },
        data: { status: "ready" },
      })

      // 2. Prepare staging file and trigger retry_media pipeline
      const batchRes = await createCrawlBatchWithRuns(prisma, {
        mode: "retry_media",
        triggerType: "manual",
        sourceIds: [meigenSourceId],
      })
      expect(batchRes.status).toBe("created")
      if (batchRes.status !== "created") return
      createdBatchIds.push(batchRes.batchId)

      const sourceRunId = batchRes.sourceRunIds[0]!
      const runStagingDir = path.join(stagingRoot, "meigen", sourceRunId)
      fs.mkdirSync(runStagingDir, { recursive: true })
      const retryContent = makeJpegBuffer("retried-and-repaired-image-bytes")
      fs.writeFileSync(path.join(runStagingDir, "retry_img.jpg"), retryContent)

      const mockFetch = async () =>
        new Response(new Uint8Array(retryContent), {
          status: 200,
          headers: { "Content-Type": "image/jpeg" },
        })

      const status = await runSourcePipeline(prisma, {
        sourceRunId,
        workerId: `worker-${testPrefix}-retry`,
        customStagingRoot: stagingRoot,
        mediaRoot,
        fetchFn: mockFetch as unknown as typeof fetch,
        resolveIps: async () => ["93.184.216.34"],
      })
      expect(status).toBe("succeeded")

      // 3. Verify Revision 1 in DB remains completely unchanged
      const revAfterRetry = await prisma.promptRevision.findUnique({
        where: { id: initialRevId },
      })
      expect(revAfterRetry).not.toBeNull()
      expect(revAfterRetry?.version).toBe(1)
      expect(revAfterRetry?.promptText).toBe(rev1Text)
      expect(revAfterRetry?.contentHash).toBe(rev1Hash)
      expect(revAfterRetry?.createdAt.toISOString()).toBe(initialCreatedAt)

      // Total revisions for this prompt entry is still 1
      const allRevs = await prisma.promptRevision.findMany({
        where: { promptId: entry.promptId },
      })
      expect(allRevs.length).toBe(1)

      const updatedMediaRow = await prisma.promptMedia.findFirst({
        where: { revisionId: initialRevId },
        include: { asset: true },
      })
      expect(updatedMediaRow?.status).toBe("ready")
      expect(updatedMediaRow?.asset?.status).toBe("ready")
    })

    it("never re-downloads or overwrites media files that are already in 'ready' status", async () => {
      // Ensure all media on meigen source is clean before test
      await prisma.promptMedia.updateMany({
        where: {
          revision: { prompt: { sourceId: meigenSourceId } },
          status: { in: ["failed", "missing", "pending"] },
        },
        data: { status: "ready" },
      })

      const itemKey = `${testPrefix}-media-ready-preservation`
      const mediaContent = makeJpegBuffer("ready-asset-original-bytes-never-touch")
      const mediaSha = createHash("sha256").update(mediaContent).digest("hex")

      // Seed prompt entry with a 'ready' media item
      const entry = unwrapUpsertedPrompt(
        await upsertNormalizedPrompt(prisma, {
          sourceId: meigenSourceId,
          data: createNormalizedPromptData(itemKey, {
            title: "Ready Media Prompt",
            media: [
              {
                mediaKey: "m_already_ready",
                role: "image",
                position: 0,
                remoteUrl: "https://images.meigen.ai/already-ready.jpg",
                rawRemoteUrl: null,
                cdnOriginalUrl: null,
                legacyRelativePath: null,
                stagedRelativePath: "meigen/ready.jpg",
                expectedMime: "image/jpeg",
                bytes: mediaContent.length,
                sha256: mediaSha,
                status: "ready",
                mappingConfidence: "exact",
                error: null,
              },
            ],
          }),
        })
      )
      createdEntryIds.push(entry.promptId)

      // Promote asset and promptMedia to 'ready'
      const mediaRow = await prisma.promptMedia.findFirst({
        where: { revision: { promptId: entry.promptId } },
        include: { asset: true },
      })
      expect(mediaRow?.asset).not.toBeNull()
      await prisma.mediaAsset.update({
        where: { id: mediaRow!.assetId! },
        data: { status: "ready" },
      })
      await prisma.promptMedia.update({
        where: { id: mediaRow!.id },
        data: { status: "ready" },
      })

      // Write physical file to managed mediaRoot
      const storageKey = mediaRow!.asset!.storageKey
      const fullDiskPath = path.join(mediaRoot, storageKey)
      fs.mkdirSync(path.dirname(fullDiskPath), { recursive: true })
      fs.writeFileSync(fullDiskPath, mediaContent)

      const statBefore = fs.statSync(fullDiskPath)

      // 1. Run retry_media
      const batchRes = await createCrawlBatchWithRuns(prisma, {
        mode: "retry_media",
        triggerType: "manual",
        sourceIds: [meigenSourceId],
      })
      expect(batchRes.status).toBe("created")
      if (batchRes.status !== "created") return
      createdBatchIds.push(batchRes.batchId)

      const sourceRunId = batchRes.sourceRunIds[0]!

      // Fetch function tracking: should never be called for already-ready media
      let fetchCalled = false
      const trackingFetch = async () => {
        fetchCalled = true
        return new Response("unwanted-payload", { status: 200 })
      }

      await runSourcePipeline(prisma, {
        sourceRunId,
        workerId: `worker-${testPrefix}-ready-check`,
        customStagingRoot: stagingRoot,
        mediaRoot,
        fetchFn: trackingFetch as unknown as typeof fetch,
      })

      // Fetch must NOT be called for ready media
      expect(fetchCalled).toBe(false)

      // File on disk must NOT be modified
      const statAfter = fs.statSync(fullDiskPath)
      expect(statAfter.mtimeMs).toBe(statBefore.mtimeMs)
      expect(fs.readFileSync(fullDiskPath)).toEqual(mediaContent)

      // 2. Also verify copyMediaToManagedStorage directly:
      // If destination exists and matches checksum, it returns immediately without writing
      const sampleSource = path.join(legacyRoot, "source_ready_test.jpg")
      fs.writeFileSync(sampleSource, mediaContent)

      const copyRes = await copyMediaToManagedStorage({
        sourceFilePath: sampleSource,
        storageKey,
        mediaRoot,
        expectedSha256: mediaSha,
      })
      expect(copyRes.sha256).toBe(mediaSha)

      const statAfterCopy = fs.statSync(fullDiskPath)
      expect(statAfterCopy.mtimeMs).toBe(statBefore.mtimeMs)
    })
  })

  // =========================================================================
  // MỤC 4: HAI WORKER ĐỒNG THỜI & HAI SCHEDULER ĐỒNG THỜI
  // =========================================================================
  describe("4. Concurrent Workers & Concurrent Schedulers Acceptance", () => {
    it("partitions work items across 2 concurrent workers using PostgreSQL SKIP LOCKED without duplicates", async () => {
      const batch = await createCrawlBatchWithRuns(prisma, {
        mode: "check_new",
        triggerType: "manual",
        sourceIds: [meigenSourceId],
      })
      expect(batch.status).toBe("created")
      if (batch.status !== "created") return
      createdBatchIds.push(batch.batchId)
      const runId = batch.sourceRunIds[0]!

      const lease = await acquireSourceRunLease(prisma, {
        sourceRunId: runId,
        workerId: `worker-leader-${testPrefix}`,
        leaseDurationMs: 60_000,
      })
      expect(lease.acquired).toBe(true)
      if (!lease.acquired) return

      // Enqueue 10 queued work items
      const itemsToEnqueue = Array.from({ length: 10 }, (_, i) => ({
        itemKey: `${testPrefix}-concurrent-item-${i + 1}`,
        operation: "fetch_detail" as const,
        maxAttempts: 3,
      }))
      const enqRes = await enqueueCrawlWorkItems(prisma, runId, itemsToEnqueue)
      expect(enqRes.inserted).toBe(10)

      // Concurrently simulate Worker 1 and Worker 2 claiming 5 items each
      const [claimedWorker1, claimedWorker2] = await Promise.all([
        claimWorkItems(prisma, {
          sourceRunId: runId,
          expectedSourceRunLeaseToken: lease.leaseToken,
          limit: 5,
        }),
        claimWorkItems(prisma, {
          sourceRunId: runId,
          expectedSourceRunLeaseToken: lease.leaseToken,
          limit: 5,
        }),
      ])

      // Each worker gets 5 items
      expect(claimedWorker1.length).toBe(5)
      expect(claimedWorker2.length).toBe(5)

      // Total items claimed equals 10
      expect(claimedWorker1.length + claimedWorker2.length).toBe(10)

      // STRICT ZERO OVERLAP: No 2 workers process the same item!
      const worker1Keys = new Set(claimedWorker1.map((i) => i.itemKey))
      const worker2Keys = new Set(claimedWorker2.map((i) => i.itemKey))

      for (const k of worker1Keys) {
        expect(worker2Keys.has(k)).toBe(false)
      }

      // Check DB statuses: all 10 items are now 'running' with attempt 1
      const runningCount = await prisma.crawlWorkItem.count({
        where: {
          sourceRunId: runId,
          status: "running",
          attempt: 1,
        },
      })
      expect(runningCount).toBe(10)
    })

    it("enforces partial unique index on active runs blocking a 2nd worker from violating mutex run on the same source", async () => {
      // Create batch 1 with run 1 on MeiGen
      const batch1 = await createCrawlBatchWithRuns(prisma, {
        mode: "check_new",
        triggerType: "manual",
        sourceIds: [meigenSourceId],
      })
      expect(batch1.status).toBe("created")
      if (batch1.status !== "created") return
      createdBatchIds.push(batch1.batchId)
      const run1Id = batch1.sourceRunIds[0]!

      // Worker 1 transitions Run 1 into status 'running'
      await prisma.crawlSourceRun.update({
        where: { id: run1Id },
        data: {
          status: "running",
          workerId: `worker-1-${testPrefix}`,
          leaseToken: "lease-worker-1",
          leaseExpiresAt: new Date(Date.now() + 60_000),
        },
      })

      // Create batch 2 with run 2 on the same MeiGen source (queued)
      const batch2 = await createCrawlBatchWithRuns(prisma, {
        mode: "incremental_sync",
        triggerType: "manual",
        sourceIds: [meigenSourceId],
      })
      expect(batch2.status).toBe("created")
      if (batch2.status !== "created") return
      createdBatchIds.push(batch2.batchId)
      const run2Id = batch2.sourceRunIds[0]!

      // Worker 2 attempts to concurrently transition Run 2 to 'running' on the same source
      // PostgreSQL partial unique index "crawl_source_runs_one_active_per_source_idx"
      // WHERE status IN ('running', 'cancelling', 'waiting_for_user') MUST reject this with P2002
      let caughtError: unknown = null
      try {
        await prisma.crawlSourceRun.update({
          where: { id: run2Id },
          data: {
            status: "running",
            workerId: `worker-2-${testPrefix}`,
            leaseToken: "lease-worker-2",
            leaseExpiresAt: new Date(Date.now() + 60_000),
          },
        })
      } catch (err) {
        caughtError = err
      }

      expect(caughtError).not.toBeNull()
      // Prisma error code P2002 indicates unique constraint violation
      expect((caughtError as { code?: string }).code).toBe("P2002")

      // Clean up Run 1 so other tests are not blocked
      await prisma.crawlSourceRun.update({
        where: { id: run1Id },
        data: { status: "succeeded" },
      })
    })

    it("ensures 2 concurrent schedulers ticking the exact same slot result in exactly 1 batch/run, with the 2nd receiving duplicate_scheduled_slot and skipping safely", async () => {
      // Pick a fixed future scheduled slot (e.g. Wednesday 06:00 VN)
      const slotInstant = new Date("2026-11-25T23:00:00.000Z")
      const slotId = formatScheduledSlot("meigen", "incremental_sync", slotInstant)

      // Concurrently simulate Scheduler 1 and Scheduler 2 triggering for this exact slot
      const [res1, res2] = await Promise.all([
        createCrawlBatchWithRuns(prisma, {
          mode: "incremental_sync",
          triggerType: "scheduler",
          sourceIds: [meigenSourceId],
          scheduledSlot: slotInstant,
          idempotencyKey: slotId,
        }),
        createCrawlBatchWithRuns(prisma, {
          mode: "incremental_sync",
          triggerType: "scheduler",
          sourceIds: [meigenSourceId],
          scheduledSlot: slotInstant,
          idempotencyKey: `${slotId}-concurrent-attempt`,
        }),
      ])

      const statuses = [res1.status, res2.status]

      // Exactly 1 must succeed with "created"
      expect(statuses).toContain("created")
      // The other must be rejected by the unique constraint on (sourceId, scheduledSlot)
      // returning "duplicate_scheduled_slot"
      expect(statuses).toContain("duplicate_scheduled_slot")

      const createdRes = res1.status === "created" ? res1 : res2
      if (createdRes.status === "created") {
        createdBatchIds.push(createdRes.batchId)
      }

      // Verify in DB: exactly ONE crawl_source_runs row exists for this (sourceId, scheduledSlot)
      const matchingRuns = await prisma.crawlSourceRun.findMany({
        where: {
          sourceId: meigenSourceId,
          scheduledSlot: slotInstant,
        },
      })
      expect(matchingRuns.length).toBe(1)
      expect(matchingRuns[0]?.scheduledSlot?.toISOString()).toBe(slotInstant.toISOString())
    })
  })

  // =========================================================================
  // MỤC 5: REVIEW HARDENING REGRESSION ACCEPTANCE
  // =========================================================================
  describe("5. Review Hardening Regression Acceptance", () => {
    it("persists >1 MB manifest on disk, returns lightweight preview DTO, chunks background import, cancels cleanly, and resumes from checkpoint", async () => {
      const accLegacyRoot = path.join(tmpRoot, "acc5-legacy-large")
      const accManifestsRoot = path.join(tmpRoot, "acc5-manifests-large")
      const chatExports = path.join(accLegacyRoot, "prompts-chat", "exports")
      fs.mkdirSync(chatExports, { recursive: true })
      fs.mkdirSync(accManifestsRoot, { recursive: true })

      const largePadding = "A".repeat(20_000)
      const totalPrompts = 60
      const chatData = Array.from({ length: totalPrompts }, (_, idx) => ({
        id: `${testPrefix}-acc5-large-${idx + 1}`,
        title: `Large Manifest Prompt #${idx + 1}`,
        prompt_text: `Prompt ${idx + 1} content ${largePadding}`,
        prompt_type: "text",
        category: "Acceptance",
        tags: ["chunking", "large-manifest"],
        created_at: "2026-11-11T00:00:00Z",
      }))
      const jsonPath = path.join(chatExports, "all_prompts.json")
      fs.writeFileSync(jsonPath, JSON.stringify(chatData), "utf8")
      const rawJsonBytes = fs.statSync(jsonPath).size
      expect(rawJsonBytes).toBeGreaterThan(1_100_000)

      const preview = await generateAndPersistLegacyImportPreview(
        "prompts-chat",
        {
          legacyRoot: accLegacyRoot,
          manifestsRoot: accManifestsRoot,
        }
      )
      expect(preview.totalItems).toBe(totalPrompts)
      // Browser payload must remain small even when raw manifest > 1 MB
      expect(Buffer.byteLength(JSON.stringify(preview), "utf8")).toBeLessThan(
        64 * 1024
      )

      const adminUser = await createTestDbUser({
        suffix: "acc5-admin",
        role: "admin",
        modules: [],
      })
      const enqueued = await confirmLegacyImportBatch(prisma, {
        sourceKey: "prompts-chat",
        manifestId: preview.manifestId,
        manifestSha256: preview.manifestSha256,
        sourceSnapshotHash: preview.sourceSnapshotHash,
        actorId: adminUser.id,
        legacyRoot: accLegacyRoot,
        manifestsRoot: accManifestsRoot,
      })
      createdBatchIds.push(enqueued.batchId)
      const sourceRunId = enqueued.sourceRunIds[0]!

      const controller = new AbortController()
      const firstStatus = await runSourcePipeline(prisma, {
        sourceRunId,
        workerId: `worker-${testPrefix}-acc5-chunk-1`,
        signal: controller.signal,
        legacyRoot: accLegacyRoot,
        manifestsRoot: accManifestsRoot,
        mediaRoot,
        customStagingRoot: stagingRoot,
        chunkSize: 15,
        onProgress: (counters) => {
          if ((counters.processedCount ?? 0) >= 15 && !controller.signal.aborted) {
            controller.abort()
          }
        },
      })
      expect(firstStatus).toBe("cancelled")

      const afterCancelRun = await prisma.crawlSourceRun.findUnique({
        where: { id: sourceRunId },
      })
      expect(afterCancelRun?.status).toBe("cancelled")
      const cp = afterCancelRun?.checkpointJson as
        | { nextIndex?: number; manifestId?: string }
        | null
      expect(cp?.manifestId).toBe(preview.manifestId)
      expect(cp?.nextIndex).toBeGreaterThanOrEqual(15)
      expect(cp?.nextIndex).toBeLessThan(totalPrompts)

      const resumed = await resumeCrawlSourceRun(
        prisma,
        sourceRunId,
        adminUser.id
      )
      expect(resumed.status).toBe("queued")

      const finalStatus = await runSourcePipeline(prisma, {
        sourceRunId,
        workerId: `worker-${testPrefix}-acc5-chunk-2`,
        legacyRoot: accLegacyRoot,
        manifestsRoot: accManifestsRoot,
        mediaRoot,
        customStagingRoot: stagingRoot,
        chunkSize: 15,
      })
      expect(finalStatus).toBe("succeeded")

      const importedEntries = await prisma.promptEntry.findMany({
        where: {
          sourceId: chatSourceId,
          sourceIdentity: {
            in: chatData.map((d) => d.id),
          },
        },
        include: { revisions: true },
      })
      for (const e of importedEntries) {
        createdEntryIds.push(e.id)
      }
      expect(importedEntries.length).toBe(totalPrompts)
      for (const e of importedEntries) {
        expect(e.revisions.length).toBe(1)
      }
    })

    it("rejects confirm and fails background import when persisted manifest or legacy source changes", async () => {
      const accLegacyRoot = path.join(tmpRoot, "acc5-legacy-tamper")
      const accManifestsRoot = path.join(tmpRoot, "acc5-manifests-tamper")
      const chatExports = path.join(accLegacyRoot, "prompts-chat", "exports")
      fs.mkdirSync(chatExports, { recursive: true })
      fs.mkdirSync(accManifestsRoot, { recursive: true })

      const jsonPath = path.join(chatExports, "all_prompts.json")
      const initialId = `${testPrefix}-acc5-tamper-1`
      fs.writeFileSync(
        jsonPath,
        JSON.stringify([
          {
            id: initialId,
            title: "Original Untampered Title",
            prompt_text: "Original prompt text before drift",
            prompt_type: "text",
          },
        ]),
        "utf8"
      )

      const preview = await generateAndPersistLegacyImportPreview(
        "prompts-chat",
        {
          legacyRoot: accLegacyRoot,
          manifestsRoot: accManifestsRoot,
        }
      )

      // 1. Mutate live source after preview -> Confirm must reject
      fs.writeFileSync(
        jsonPath,
        JSON.stringify([
          {
            id: initialId,
            title: "Drifted Title",
            prompt_text: "Drifted prompt text after preview",
            prompt_type: "text",
          },
        ]),
        "utf8"
      )
      await expect(
        confirmLegacyImportBatch(prisma, {
          sourceKey: "prompts-chat",
          manifestId: preview.manifestId,
          manifestSha256: preview.manifestSha256,
          sourceSnapshotHash: preview.sourceSnapshotHash,
          legacyRoot: accLegacyRoot,
          manifestsRoot: accManifestsRoot,
        })
      ).rejects.toThrow("SOURCE_CHANGED_PREVIEW_REQUIRED")

      // Restore live file and re-preview so confirm succeeds, then tamper persisted manifest before worker runs
      fs.writeFileSync(
        jsonPath,
        JSON.stringify([
          {
            id: initialId,
            title: "Original Untampered Title",
            prompt_text: "Original prompt text before drift",
            prompt_type: "text",
          },
        ]),
        "utf8"
      )
      const freshPreview = await generateAndPersistLegacyImportPreview(
        "prompts-chat",
        {
          legacyRoot: accLegacyRoot,
          manifestsRoot: accManifestsRoot,
        }
      )
      const enqueued = await confirmLegacyImportBatch(prisma, {
        sourceKey: "prompts-chat",
        manifestId: freshPreview.manifestId,
        manifestSha256: freshPreview.manifestSha256,
        sourceSnapshotHash: freshPreview.sourceSnapshotHash,
        legacyRoot: accLegacyRoot,
        manifestsRoot: accManifestsRoot,
      })
      createdBatchIds.push(enqueued.batchId)

      const persistedPath = path.join(
        accManifestsRoot,
        "prompts-chat",
        `${freshPreview.manifestId}.json`
      )
      const stored = JSON.parse(fs.readFileSync(persistedPath, "utf8")) as {
        items: Array<{ title?: string }>
      }
      stored.items[0]!.title = "Tampered Manifest Title"
      fs.writeFileSync(persistedPath, JSON.stringify(stored), "utf8")

      const runStatus = await runSourcePipeline(prisma, {
        sourceRunId: enqueued.sourceRunIds[0]!,
        workerId: `worker-${testPrefix}-acc5-tamper`,
        legacyRoot: accLegacyRoot,
        manifestsRoot: accManifestsRoot,
        mediaRoot,
        customStagingRoot: stagingRoot,
      })
      expect(runStatus).toBe("failed")

      const leaked = await prisma.promptEntry.findFirst({
        where: {
          sourceId: chatSourceId,
          sourceIdentity: `legacy:${initialId}`,
        },
      })
      expect(leaked).toBeNull()
    })

    it("aborts subprocess on lease takeover and blocks late writes, private-IP redirects, and truncated PNG assets", async () => {
      const batch = await createCrawlBatchWithRuns(prisma, {
        mode: "check_new",
        triggerType: "manual",
        sourceIds: [meigenSourceId],
      })
      expect(batch.status).toBe("created")
      if (batch.status !== "created") return
      createdBatchIds.push(batch.batchId)
      const runId = batch.sourceRunIds[0]!

      const lateItemKey = `${testPrefix}-acc5-stale-late-item`
      let abortedSeen = false
      const workerAPromise = runSourcePipeline(prisma, {
        sourceRunId: runId,
        workerId: `worker-${testPrefix}-acc5-stolen`,
        heartbeatIntervalMs: 100,
        customStagingRoot: stagingRoot,
        mediaRoot,
        spawnAdapter: async (opts) => {
          // Simulate Worker B taking over the lease while Worker A adapter is mid-run
          await prisma.crawlSourceRun.update({
            where: { id: runId },
            data: {
              leaseToken: `stolen-lease-${testPrefix}`,
              leaseExpiresAt: new Date(Date.now() + 60_000),
            },
          })

          // Force lease check via slow batch-boundary/late frame after waiting for takeover detection
          await new Promise<void>((resolve) => {
            if (opts.signal?.aborted) {
              abortedSeen = true
              resolve()
              return
            }
            const timer = setTimeout(resolve, 1500)
            opts.signal?.addEventListener(
              "abort",
              () => {
                abortedSeen = true
                clearTimeout(timer)
                resolve()
              },
              { once: true }
            )
          })

          // Late emitted frame after lease takeover must be discarded/fenced
          await opts.onFrame?.({
            protocolVersion: PROMPT_PROTOCOL_VERSION,
            source: "meigen",
            runId: opts.request.runId,
            emittedAt: new Date().toISOString(),
            type: "item",
            item: {
              sourceIdentity: lateItemKey,
              legacyId: null,
              identityKind: "site_id",
              identityReviewStatus: "ok",
              canonicalUrl: `https://meigen.ai/prompt/${lateItemKey}`,
              sourceUrls: [`https://meigen.ai/prompt/${lateItemKey}`],
              originalPostUrl: null,
              slug: `slug-${lateItemKey}`,
              title: "Should Never Land",
              originalTitle: null,
              titleGenerated: false,
              sourceType: "text",
              normalizedType: "text",
              sourceModel: "gpt-4",
              sourceModels: ["gpt-4"],
              normalizedModel: "gpt-4",
              categories: ["writing"],
              tags: [],
              collection: null,
              promptText: "Stale worker late frame must not commit to DB",
              description: null,
              language: "en",
              author: null,
              contentStatus: "valid",
              contentWarnings: [],
              contentHash: computeContentHash({
                promptText: "Stale worker late frame must not commit to DB",
                title: "Should Never Land",
                normalizedType: "text",
                normalizedModel: "gpt-4",
                categories: ["writing"],
                tags: [],
              }),
              sourceCreatedAt: "2026-11-11T00:00:00Z",
              sourceCreatedAtRaw: "2026-11-11T00:00:00Z",
              sourceUpdatedAt: null,
              sourceUpdatedAtRaw: null,
              scrapedAt: "2026-11-11T00:00:00Z",
              scrapedAtRaw: "2026-11-11T00:00:00Z",
              media: [],
              rawMetadata: {},
            },
          })
          return {
            exitCode: 1,
            signal: null,
            stderr: "",
            frames: [],
            timedOut: false,
            aborted: true,
          }
        },
      })

      await workerAPromise
      expect(abortedSeen).toBe(true)

      const staleEntry = await prisma.promptEntry.findFirst({
        where: {
          sourceId: meigenSourceId,
          sourceIdentity: lateItemKey,
        },
      })
      expect(staleEntry).toBeNull()

      // Mark the overtaken run terminal so the next meigen acceptance run can acquire the active mutex
      await prisma.crawlSourceRun.update({
        where: { id: runId },
        data: { status: "cancelled", finishedAt: new Date() },
      })

      // Verify media security: private IP redirect & truncated 8-byte PNG are rejected before ready promotion
      const secBatch = await createCrawlBatchWithRuns(prisma, {
        mode: "incremental_sync",
        triggerType: "manual",
        sourceIds: [meigenSourceId],
      })
      if (secBatch.status !== "created") return
      createdBatchIds.push(secBatch.batchId)
      const secRunId = secBatch.sourceRunIds[0]!
      const secItemKey = `${testPrefix}-acc5-media-sec`

      const prevSourceCfg = await prisma.promptSource.findUnique({
        where: { id: meigenSourceId },
        select: { downloadImagesOnSync: true },
      })
      await prisma.promptSource.update({
        where: { id: meigenSourceId },
        data: { downloadImagesOnSync: true },
      })

      let secStatus: string
      try {
        secStatus = await runSourcePipeline(prisma, {
          sourceRunId: secRunId,
          workerId: `worker-${testPrefix}-acc5-media-sec`,
          customStagingRoot: stagingRoot,
          mediaRoot,
          resolveIps: async (host) =>
            host === "127.0.0.1" ? ["127.0.0.1"] : ["93.184.216.34"],
          fetchFn: (async () =>
            new Response(null, {
              status: 302,
              headers: { location: "https://127.0.0.1/secret.png" },
            })) as unknown as typeof fetch,
          spawnAdapter: async (opts) => {
            const stagedFile = (() => {
              const runStage = path.join(stagingRoot, "meigen", secRunId)
              fs.mkdirSync(runStage, { recursive: true })
              fs.writeFileSync(
                path.join(runStage, "truncated.png"),
                Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
              )
              return "truncated.png"
            })()
            const secPromptText =
              "Must fail SSRF redirect and truncated PNG structural check"
            await opts.onFrame?.({
              protocolVersion: PROMPT_PROTOCOL_VERSION,
              source: "meigen",
              runId: opts.request.runId,
              emittedAt: new Date().toISOString(),
              type: "item",
              item: {
                sourceIdentity: secItemKey,
                legacyId: null,
                identityKind: "site_id",
                identityReviewStatus: "ok",
                canonicalUrl: `https://meigen.ai/prompt/${secItemKey}`,
                sourceUrls: [`https://meigen.ai/prompt/${secItemKey}`],
                originalPostUrl: null,
                slug: `slug-${secItemKey}`,
                title: "SSRF and Truncated PNG",
                originalTitle: null,
                titleGenerated: false,
                sourceType: "image",
                normalizedType: "image",
                sourceModel: "midjourney",
                sourceModels: ["midjourney"],
                normalizedModel: "midjourney",
                categories: ["test"],
                tags: [],
                collection: null,
                promptText: secPromptText,
                description: null,
                language: "en",
                author: null,
                contentStatus: "valid",
                contentWarnings: [],
                contentHash: computeContentHash({
                  promptText: secPromptText,
                  title: "SSRF and Truncated PNG",
                  normalizedType: "image",
                  normalizedModel: "midjourney",
                  categories: ["test"],
                  tags: [],
                }),
                sourceCreatedAt: "2026-11-11T00:00:00Z",
                sourceCreatedAtRaw: "2026-11-11T00:00:00Z",
                sourceUpdatedAt: null,
                sourceUpdatedAtRaw: null,
                scrapedAt: "2026-11-11T00:00:00Z",
                scrapedAtRaw: "2026-11-11T00:00:00Z",
                media: [
                  {
                    mediaKey: "m_ssrf",
                    role: "image",
                    position: 0,
                    remoteUrl: "https://images.meigen.ai/redirect-private.png",
                    rawRemoteUrl: null,
                    cdnOriginalUrl: null,
                    legacyRelativePath: null,
                    stagedRelativePath: null,
                    expectedMime: "image/png",
                    bytes: null,
                    sha256: null,
                    status: "pending",
                    mappingConfidence: "exact",
                    error: null,
                  },
                  {
                    mediaKey: "m_trunc",
                    role: "image",
                    position: 1,
                    remoteUrl: null,
                    rawRemoteUrl: null,
                    cdnOriginalUrl: null,
                    legacyRelativePath: null,
                    stagedRelativePath: stagedFile,
                    expectedMime: "image/png",
                    bytes: 8,
                    sha256: null,
                    status: "pending",
                    mappingConfidence: "exact",
                    error: null,
                  },
                ],
                rawMetadata: {},
              },
            })
            return {
              exitCode: 0,
              signal: null,
              stderr: "",
              frames: [],
              timedOut: false,
              aborted: false,
            }
          },
        })
      } finally {
        if (prevSourceCfg) {
          await prisma.promptSource.update({
            where: { id: meigenSourceId },
            data: { downloadImagesOnSync: prevSourceCfg.downloadImagesOnSync },
          })
        }
      }

      expect(["partial", "failed"]).toContain(secStatus)
      const secEntry = await prisma.promptEntry.findFirst({
        where: {
          sourceId: meigenSourceId,
          sourceIdentity: secItemKey,
        },
        include: {
          revisions: {
            include: { media: { include: { asset: true } } },
          },
        },
      })
      if (secEntry) createdEntryIds.push(secEntry.id)
      const medias = secEntry?.revisions[0]?.media ?? []
      expect(medias.length).toBe(2)
      for (const m of medias) {
        expect(m.status).toBe("failed")
        expect(m.asset?.status).toBe("failed")
        if (m.asset?.storageKey) {
          expect(fs.existsSync(path.join(mediaRoot, m.asset.storageKey))).toBe(false)
        }
      }
    })
  })
})
