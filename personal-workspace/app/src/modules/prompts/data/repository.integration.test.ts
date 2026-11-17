import { createHash, randomUUID } from "node:crypto"
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest"

import { prisma } from "@/server/db"

import { resolvePromptsViewerByUserId } from "../access"
import {
  acquireSourceRunLease,
  appendCrawlEvent,
  claimCrawlWorkItems,
  completeCrawlWorkItem,
  createCrawlBatchWithRuns,
  enqueueCrawlWorkItems,
  heartbeatWorkItem,
  LeaseLostError,
  listCrawlEvents,
  updateSourceRunWithFencing,
} from "./crawl-repo"
import {
  buildPromptMediaStorageKey,
  computeMediaPhysicalFingerprint,
  registerOrRecoverMediaAsset,
  updateMediaAssetStatusAndRollup,
} from "./media-repo"
import { normalizeRawPromptInput } from "./normalize"
import {
  archivePromptEntry,
  clearPromptAdminOverride,
  findAdvisoryCrossSourceDuplicates,
  getPromptDetail,
  getPromptUserState,
  ingestNormalizedOutcome,
  listPrompts,
  restorePromptEntry,
  setPromptAdminOverride,
  setPromptManualTaxonomy,
  upsertNormalizedPrompt,
  upsertPromptUserState,
} from "./prompts-repo"
import {
  archivePromptEntryForAdmin,
  getPromptUserStateForViewer,
  listPromptsForViewer,
  setPromptAdminOverrideForAdmin,
  upsertPromptUserStateForViewer,
} from "./service"
import {
  ensurePromptSources,
  recordPromptSourceSyncOutcome,
  updatePromptSourceConfig,
} from "./sources"

const enabled = Boolean(process.env.DATABASE_URL_TEST)
const prefix = `prompts-repo-${randomUUID()}`
const shaA = createHash("sha256").update(`${prefix}-a`).digest("hex")
const shaB = createHash("sha256").update(`${prefix}-b`).digest("hex")
const email = (suffix: string) => `${prefix}-${suffix}@example.test`

describe.skipIf(!enabled)(
  "Prompts & Crawl repository (isolated test database)",
  () => {
    beforeAll(async () => {
      if (
        new URL(process.env.DATABASE_URL!).pathname !==
        "/personal_workspace_test"
      ) {
        throw new Error("TEST_DATABASE_REQUIRED")
      }
      await ensurePromptSources(prisma)
    })

    afterEach(async () => {
      await prisma.promptEntry.deleteMany({
        where: { sourceIdentity: { startsWith: prefix } },
      })
      await prisma.crawlBatch.deleteMany({
        where: { idempotencyKey: { startsWith: prefix } },
      })
      await prisma.mediaAsset.deleteMany({
        where: {
          OR: [
            { idempotencyKey: { contains: prefix } },
            { sha256: { in: [shaA, shaB] } },
          ],
        },
      })
      await prisma.user.deleteMany({
        where: { email: { startsWith: prefix } },
      })
    })

    afterAll(async () => {
      await prisma.$disconnect()
    })

    async function getSource(
      key: "meigen" | "prompthero" | "prompts-chat" | "youmind"
    ) {
      const src = await prisma.promptSource.findUnique({ where: { key } })
      if (!src) throw new Error(`Missing source ${key}`)
      return src
    }

    async function createTestUser(
      suffix: string,
      role: "user" | "admin",
      modules: string[] = []
    ) {
      const user = await prisma.user.create({
        data: {
          id: randomUUID(),
          email: email(suffix),
          name: `Test ${suffix}`,
          role,
        },
      })
      for (const mod of modules) {
        await prisma.userModule.create({
          data: { userId: user.id, module: mod },
        })
      }
      return user
    }

    it("enforces schema constraints, quarantine of ambiguous records, and bigint media storage", async () => {
      const youmind = await getSource("youmind")
      const reader = await createTestUser("constraints-reader", "user", [
        "resources",
      ])
      const admin = await createTestUser("constraints-admin", "admin", [])
      const viewer = await resolvePromptsViewerByUserId(prisma, reader.id)
      expect(viewer).not.toBeNull()

      const batch = await createCrawlBatchWithRuns(prisma, {
        mode: "incremental_sync",
        triggerType: "manual",
        triggeredById: admin.id,
        sourceIds: [youmind.id],
        idempotencyKey: `${prefix}-quarantine-batch`,
      })
      expect(batch.status).toBe("created")
      if (batch.status !== "created") return

      const ambiguousOutcome = normalizeRawPromptInput({
        sourceKey: "youmind",
        canonicalUrl: "https://youmind.com/prompts-pack/creative-suite",
        packSlug: "creative-suite",
        collectionTitle: "Creative Suite",
        ambiguous: true,
        promptText: "Do not auto-merge ambiguous pack child",
        scrapedAtRaw: "2026-11-11T05:00:00Z",
      })
      expect(ambiguousOutcome.status).toBe("quarantined")

      const quarantinedIngest = await ingestNormalizedOutcome(prisma, {
        sourceId: youmind.id,
        outcome: ambiguousOutcome,
        batchId: batch.batchId,
        sourceRunId: batch.sourceRunIds[0],
      })
      expect(quarantinedIngest).toEqual({
        action: "quarantined",
        reason: "AMBIGUOUS_IDENTITY",
      })

      // Database CHECK constraint also blocks raw SQL insertion of ambiguous rows.
      await expect(
        prisma.$executeRaw`
          INSERT INTO "prompt_entries" (
            "id", "source_id", "source_identity", "identity_kind", "identity_review_status",
            "canonical_url", "slug", "raw_title", "display_title", "source_type",
            "auto_normalized_type", "normalized_type", "auto_content_status", "content_status", "updated_at"
          ) VALUES (
            ${randomUUID()}, ${youmind.id}, ${`${prefix}-raw-ambig`}, 'legacy_fallback', 'ambiguous',
            'https://youmind.com/prompts/test', 'test', 'T', 'T', 'image', 'image', 'image', 'valid', 'valid', NOW()
          )
        `
      ).rejects.toThrow()

      // Accepted entry enforces unique (sourceId, sourceIdentity) and bigint byteSize.
      const accepted = normalizeRawPromptInput({
        sourceKey: "youmind",
        rawId: `${prefix}-9001`,
        canonicalUrl: "https://youmind.com/prompts/test-style-9001",
        title: "YouMind Style",
        sourceType: "VIDEO",
        sourceModel: "Kling 2.6",
        promptText: "Cinematic orbital camera around neon lantern",
        scrapedAtRaw: "2026-11-11T05:00:00Z",
        media: [
          {
            mediaKey: "main-video",
            role: "video",
            position: 0,
            rawRemoteUrl: `/cdn-cgi/image/w=800/https://cms-assets.youmind.com/${prefix}/demo.mp4`,
            legacyRelativePath: `${prefix}/demo.mp4`,
            expectedMime: "video/mp4",
            bytes: 5_000_000_000,
            sha256: shaA,
            status: "ready",
            mappingConfidence: "exact",
          },
        ],
      })
      expect(accepted.status).toBe("accepted")
      if (accepted.status !== "accepted") return

      const entryData = {
        ...accepted.data,
        sourceIdentity: `${prefix}-ym-9001`,
      }
      const created = await upsertNormalizedPrompt(prisma, {
        sourceId: youmind.id,
        data: entryData,
      })
      expect(created.action).toBe("created")
      if (created.action === "quarantined") return

      const detail = await getPromptDetail(prisma, reader.id, created.promptId)
      expect(detail?.currentRevision?.media[0]?.byteSize).toBe(5_000_000_000)
      expect(detail?.currentRevision?.media[0]?.storageKey).toMatch(
        new RegExp(`^youmind/${created.promptId}/[0-9a-f-]+\\.mp4$`)
      )

      // Deleting entry cascades cleanly without circular currentRevision FK deadlock.
      await prisma.promptEntry.delete({ where: { id: created.promptId } })
      expect(
        await getPromptDetail(prisma, reader.id, created.promptId)
      ).toBeNull()
    })

    it("preserves revisions, overrides, archive, and user state across re-syncs", async () => {
      const promptsChat = await getSource("prompts-chat")
      const youmind = await getSource("youmind")
      const admin = await createTestUser("sync-admin", "admin")
      const alice = await createTestUser("sync-alice", "user", ["resources"])
      const bob = await createTestUser("sync-bob", "user", ["resources"])

      const norm1 = normalizeRawPromptInput({
        sourceKey: "prompts-chat",
        rawId: `${prefix}-pc-1`,
        canonicalUrl: "https://prompts.chat/prompts/skill-demo",
        title: "Original Skill Title",
        sourceType: "SKILL",
        sourceModel: "gpt-4o",
        categories: ["Coding", "Automation"],
        tags: ["TypeScript"],
        promptText: "Use \u001fname\u001e with clean steps.",
        language: "en",
        scrapedAtRaw: "2026-11-11T04:00:00Z",
      })
      expect(norm1.status).toBe("accepted")
      if (norm1.status !== "accepted") return

      const data1 = { ...norm1.data, sourceIdentity: `${prefix}-pc-1` }
      const r1 = await upsertNormalizedPrompt(prisma, {
        sourceId: promptsChat.id,
        data: data1,
        seenAt: new Date("2026-11-11T04:00:00Z"),
      })
      expect(r1.action).toBe("created")
      if (r1.action === "quarantined") return

      // Repeat identical sync -> unchanged, stays version 1.
      const r2 = await upsertNormalizedPrompt(prisma, {
        sourceId: promptsChat.id,
        data: data1,
        seenAt: new Date("2026-11-11T04:05:00Z"),
      })
      expect(r2).toMatchObject({ action: "unchanged", version: 1 })

      // Same content on another source -> advisory cross-source duplicate suggestion ONLY, not merged.
      const normYoumind = normalizeRawPromptInput({
        sourceKey: "youmind",
        rawId: "777",
        canonicalUrl: "https://youmind.com/prompts/same-skill-777",
        title: "Original Skill Title",
        sourceType: "SKILL",
        sourceModel: "gpt-4o",
        categories: ["Coding", "Automation"],
        tags: ["TypeScript"],
        promptText: "Use \u001fname\u001e with clean steps.",
        language: "en",
        scrapedAtRaw: "2026-11-11T04:06:00Z",
      })
      if (normYoumind.status !== "accepted")
        throw new Error("Expected accepted")
      const rOther = await upsertNormalizedPrompt(prisma, {
        sourceId: youmind.id,
        data: { ...normYoumind.data, sourceIdentity: `${prefix}-ym-777` },
      })
      if (rOther.action === "quarantined")
        throw new Error("Unexpected quarantine")
      const dupes = await findAdvisoryCrossSourceDuplicates(prisma, r1.promptId)
      expect(dupes.map((d) => d.id)).toContain(rOther.promptId)

      // Set personal note/favorite, admin override, manual tag, and archive.
      await upsertPromptUserState(prisma, alice.id, r1.promptId, {
        isFavorite: true,
        note: "Alice private workflow note",
      })
      await upsertPromptUserState(prisma, bob.id, r1.promptId, {
        isFavorite: false,
        note: "Bob separate note",
      })
      await setPromptAdminOverride(prisma, r1.promptId, admin.id, {
        titleOverride: "Curated Skill Override",
        typeOverride: "structured",
        modelOverride: "claude-4.5-sonnet",
        reason: "Verified manually",
      })
      await setPromptManualTaxonomy(prisma, r1.promptId, {
        tags: ["manual-verified"],
      })
      await archivePromptEntry(prisma, r1.promptId, admin.id)

      // New content sync changes promptText -> bumps to version 2 while keeping overrides, notes, archive!
      const normUpdated = normalizeRawPromptInput({
        sourceKey: "prompts-chat",
        rawId: `${prefix}-pc-1`,
        canonicalUrl: "https://prompts.chat/prompts/skill-demo",
        title: "Crawler Updated Title",
        sourceType: "SKILL",
        sourceModel: "gpt-4o",
        categories: ["Coding"],
        tags: ["JS"],
        promptText: "Use \u001fname\u001e with UPDATED v2 steps.",
        language: "en",
        scrapedAtRaw: "2026-11-11T05:00:00Z",
      })
      if (normUpdated.status !== "accepted")
        throw new Error("Expected accepted")
      const r3 = await upsertNormalizedPrompt(prisma, {
        sourceId: promptsChat.id,
        data: { ...normUpdated.data, sourceIdentity: `${prefix}-pc-1` },
        seenAt: new Date("2026-11-11T05:00:00Z"),
      })
      expect(r3).toMatchObject({ action: "updated_revision", version: 2 })

      const detailAlice = await getPromptDetail(prisma, alice.id, r1.promptId)
      expect(detailAlice?.revisions.map((rev) => rev.version)).toEqual([2, 1])
      expect(detailAlice?.revisions[1]?.promptText).toContain("clean steps")
      expect(detailAlice?.displayTitle).toBe("Curated Skill Override")
      expect(detailAlice?.rawTitle).toBe("Crawler Updated Title")
      expect(detailAlice?.normalizedType).toBe("structured")
      expect(detailAlice?.autoNormalizedType).toBe("skill")
      expect(detailAlice?.normalizedModel).toBe("claude-4.5-sonnet")
      expect(detailAlice?.archivedAt).not.toBeNull()
      expect(detailAlice?.tags.map((t) => t.name)).toContain("manual-verified")
      expect(detailAlice?.userState?.note).toBe("Alice private workflow note")

      const detailBob = await getPromptDetail(prisma, bob.id, r1.promptId)
      expect(detailBob?.userState?.note).toBe("Bob separate note")
      expect(detailBob?.userState?.isFavorite).toBe(false)

      // Clearing override restores crawler-derived classification cleanly.
      await clearPromptAdminOverride(prisma, r1.promptId)
      await restorePromptEntry(prisma, r1.promptId)
      const afterClear = await getPromptDetail(prisma, alice.id, r1.promptId)
      expect(afterClear?.displayTitle).toBe("Crawler Updated Title")
      expect(afterClear?.normalizedType).toBe("skill")
      expect(afterClear?.archivedAt).toBeNull()
    })

    it("supports stable cursor pagination across ties and multilingual FTS + trigram search", async () => {
      const meigen = await getSource("meigen")
      const viewer = await createTestUser("search-viewer", "user", [
        "resources",
      ])
      const tieSeenAt = new Date("2026-11-11T03:00:00Z")

      const specs = [
        {
          id: `${prefix}-s1`,
          title: "Ánh sáng hoàng hôn",
          promptText: "Chân dung ngoài trời ánh sáng vàng ấm áp",
          type: "image",
          model: "midjourney",
        },
        {
          id: `${prefix}-s2`,
          title: "Cyberpunk Rainy Neon",
          promptText: "赛博朋克风格雨夜霓虹灯街头镜头",
          type: "video",
          model: "veo 3.1",
        },
        {
          id: `${prefix}-s3`,
          title: "Minimalist Product Shot",
          promptText: "Clean studio lighting on white marble pedestal",
          type: "image",
          model: "midjourney",
        },
        {
          id: `${prefix}-s4`,
          title: "Architectural Sketch",
          promptText: "Isometric architectural sketch with warm sunlight",
          type: "image",
          model: "flux",
        },
      ]

      for (const spec of specs) {
        const norm = normalizeRawPromptInput({
          sourceKey: "meigen",
          rawId: spec.id,
          canonicalUrl: `https://www.meigen.ai/prompt/${spec.id}`,
          title: spec.title,
          sourceType: spec.type,
          sourceModel: spec.model,
          promptText: spec.promptText,
          scrapedAtRaw: "2026-11-11T03:00:00Z",
        })
        if (norm.status !== "accepted") throw new Error("Expected accepted")
        await upsertNormalizedPrompt(prisma, {
          sourceId: meigen.id,
          data: { ...norm.data, sourceIdentity: spec.id },
          seenAt: tieSeenAt,
        })
      }

      // Tie-breaker cursor pagination with pageSize=2 traverses all 4 without duplicates/gaps.
      const page1 = await listPrompts(prisma, viewer.id, {
        sources: "meigen",
        q: undefined,
        firstSeenFrom: "2026-11-11",
        firstSeenTo: "2026-11-11",
        sort: "last_seen_desc",
        pageSize: 2,
      })
      expect(page1.total).toBeGreaterThanOrEqual(4)
      expect(page1.items).toHaveLength(2)
      expect(page1.hasMore).toBe(true)
      expect(page1.nextCursor).not.toBeNull()

      const page2 = await listPrompts(prisma, viewer.id, {
        sources: "meigen",
        firstSeenFrom: "2026-11-11",
        firstSeenTo: "2026-11-11",
        sort: "last_seen_desc",
        pageSize: 2,
        cursor: page1.nextCursor,
      })
      const ids1 = new Set(page1.items.map((i) => i.id))
      for (const item of page2.items) {
        expect(ids1.has(item.id)).toBe(false)
      }

      // Vietnamese accent-folded FTS/trigram search:
      const viRes = await listPrompts(prisma, viewer.id, { q: "anh sang" })
      expect(viRes.items.some((i) => i.sourceIdentity === `${prefix}-s1`)).toBe(
        true
      )

      // CJK trigram substring search:
      const cjkRes = await listPrompts(prisma, viewer.id, { q: "赛博朋" })
      expect(
        cjkRes.items.some((i) => i.sourceIdentity === `${prefix}-s2`)
      ).toBe(true)

      // Model filter + pageSize clamping at max 50:
      const filtered = await listPrompts(prisma, viewer.id, {
        models: "veo-3.1",
        pageSize: 999,
      })
      expect(filtered.pageSize).toBe(50)
      expect(
        filtered.items.some((i) => i.sourceIdentity === `${prefix}-s2`)
      ).toBe(true)
    })

    it("enforces scheduled slot idempotency, active pipeline lock, lease fencing, SKIP LOCKED, and log redaction", async () => {
      const prompthero = await getSource("prompthero")
      const admin = await createTestUser("crawl-admin", "admin")
      const slot = new Date("2026-11-11T06:15:00+07:00")

      const b1 = await createCrawlBatchWithRuns(prisma, {
        mode: "incremental_sync",
        triggerType: "catch_up",
        triggeredById: admin.id,
        sourceIds: [prompthero.id],
        idempotencyKey: `${prefix}-slot-b1`,
        scheduledSlot: slot,
      })
      expect(b1.status).toBe("created")
      if (b1.status !== "created") return

      // Same scheduled slot rejected for duplicate catch-up batch.
      const bDupSlot = await createCrawlBatchWithRuns(prisma, {
        mode: "incremental_sync",
        triggerType: "scheduler",
        sourceIds: [prompthero.id],
        idempotencyKey: `${prefix}-slot-b2`,
        scheduledSlot: slot,
      })
      expect(bDupSlot).toEqual({
        status: "duplicate_scheduled_slot",
        existingSourceRunId: b1.sourceRunIds[0],
      })

      // Second manual batch for same source can queue, but partial unique index blocks two concurrent running runs.
      const bManual = await createCrawlBatchWithRuns(prisma, {
        mode: "check_new",
        triggerType: "manual",
        triggeredById: admin.id,
        sourceIds: [prompthero.id],
        idempotencyKey: `${prefix}-manual-b3`,
      })
      expect(bManual.status).toBe("created")
      if (bManual.status !== "created") return

      const lease1 = await acquireSourceRunLease(prisma, {
        sourceRunId: b1.sourceRunIds[0]!,
        workerId: "worker-A",
        leaseDurationMs: 10_000,
        now: new Date("2026-11-11T06:16:00Z"),
      })
      expect(lease1.acquired).toBe(true)
      if (!lease1.acquired) return

      const leaseOtherRun = await acquireSourceRunLease(prisma, {
        sourceRunId: bManual.sourceRunIds[0]!,
        workerId: "worker-B",
        leaseDurationMs: 10_000,
      })
      expect(leaseOtherRun).toEqual({ acquired: false, reason: "SOURCE_BUSY" })

      // Lease expires -> worker-B takes over; worker-A stale fencing token is rejected!
      const leaseReclaimed = await acquireSourceRunLease(prisma, {
        sourceRunId: b1.sourceRunIds[0]!,
        workerId: "worker-B",
        leaseDurationMs: 300_000,
      })
      expect(leaseReclaimed.acquired).toBe(true)
      if (!leaseReclaimed.acquired) return

      const staleWrite = await updateSourceRunWithFencing(prisma, {
        sourceRunId: b1.sourceRunIds[0]!,
        leaseToken: lease1.leaseToken,
        phase: "extraction",
      })
      expect(staleWrite).toEqual({ applied: false })

      const freshWrite = await updateSourceRunWithFencing(prisma, {
        sourceRunId: b1.sourceRunIds[0]!,
        leaseToken: leaseReclaimed.leaseToken,
        phase: "media",
        status: "running",
        counters: { processedCount: 2, createdCount: 2 },
      })
      expect(freshWrite).toEqual({ applied: true })

      // Work items idempotency & SKIP LOCKED + retries.
      const enq = await enqueueCrawlWorkItems(prisma, b1.sourceRunIds[0]!, [
        {
          itemKey: `${prefix}-item-1`,
          sourceIdentity: `${prefix}-item-1`,
          operation: "fetch_detail",
          maxAttempts: 2,
        },
        {
          itemKey: `${prefix}-item-1`,
          sourceIdentity: `${prefix}-item-1`,
          operation: "fetch_detail",
        },
        {
          itemKey: `${prefix}-item-2`,
          sourceIdentity: `${prefix}-item-2`,
          operation: "fetch_detail",
          maxAttempts: 2,
        },
      ])
      expect(enq.inserted).toBe(2)

      const claim1 = await claimCrawlWorkItems(prisma, {
        sourceRunId: b1.sourceRunIds[0]!,
        limit: 1,
      })
      const claim2 = await claimCrawlWorkItems(prisma, {
        sourceRunId: b1.sourceRunIds[0]!,
        limit: 5,
      })
      expect(claim1).toHaveLength(1)
      expect(claim2).toHaveLength(1)
      expect(claim1[0]!.id).not.toBe(claim2[0]!.id)

      // Heartbeat work item extends lease expiration with valid leaseToken, rejects mismatch
      const hbOk = await heartbeatWorkItem(prisma, {
        workItemId: claim2[0]!.id,
        leaseToken: claim2[0]!.leaseToken,
        leaseDurationMs: 45_000,
      })
      expect(hbOk).toEqual({ applied: true })

      const hbBad = await heartbeatWorkItem(prisma, {
        workItemId: claim2[0]!.id,
        leaseToken: "invalid-token",
        leaseDurationMs: 45_000,
      })
      expect(hbBad).toEqual({ applied: false })

      // PARSE_ERROR transitions directly to failed without retry loop.
      const parseFail = await completeCrawlWorkItem(prisma, {
        workItemId: claim1[0]!.id,
        leaseToken: claim1[0]!.leaseToken,
        status: "retry_wait",
        errorCode: "PARSE_ERROR",
        errorMessage: "bad payload with Cookie: secret=ABC_123",
      })
      expect(parseFail).toEqual({ updated: true, effectiveStatus: "failed" })

      await appendCrawlEvent(prisma, {
        batchId: b1.batchId,
        sourceRunId: b1.sourceRunIds[0]!,
        sourceId: prompthero.id,
        level: "error",
        eventCode: "FETCH_FAILED",
        message:
          "Failed https://prompthero.com/x?access%5Ftoken=SECRET_XYZ&page=2 Cookie: sid=HIDDEN Bearer TOP_SECRET",
        detailsJson: {
          cookie: "raw-cookie-val",
          nestedUrl: "https://youmind.com/api?token=LEAK_999&page=2",
        },
      })
      const events = await listCrawlEvents(prisma, { batchId: b1.batchId })
      expect(events.items[0]!.message).not.toContain("SECRET_XYZ")
      expect(events.items[0]!.message).not.toContain("HIDDEN")
      expect(events.items[0]!.message).not.toContain("TOP_SECRET")
      expect(events.items[0]!.message).toContain("page=2")
      expect(events.items[0]!.detailsJson).toMatchObject({
        cookie: "[REDACTED]",
      })
      expect(JSON.stringify(events.items[0]!.detailsJson)).not.toContain(
        "LEAK_999"
      )
      expect(JSON.stringify(events.items[0]!.detailsJson)).toContain("page=2")
    })

    it("enforces server-side RBAC in service.ts and asset crash recovery without duplicates", async () => {
      const meigen = await getSource("meigen")
      const unauth: null = null
      const noModuleUser = await createTestUser("svc-nomod", "user", [
        "youtube",
      ])
      const readerUser = await createTestUser("svc-reader", "user", [
        "resources",
      ])
      const adminUser = await createTestUser("svc-admin", "admin", [])

      const readerViewer = await resolvePromptsViewerByUserId(
        prisma,
        readerUser.id
      )
      const adminViewer = await resolvePromptsViewerByUserId(
        prisma,
        adminUser.id
      )
      const noModuleViewer = await resolvePromptsViewerByUserId(
        prisma,
        noModuleUser.id
      )
      expect(noModuleViewer).toBeNull()
      expect(readerViewer).not.toBeNull()
      expect(adminViewer?.isAdmin).toBe(true)

      const norm = normalizeRawPromptInput({
        sourceKey: "meigen",
        rawId: `${prefix}-rbac-1`,
        canonicalUrl: "https://www.meigen.ai/prompt/rbac-1",
        title: "RBAC Prompt",
        sourceType: "image",
        promptText: "Portrait under soft light",
        scrapedAtRaw: "2026-11-11T04:00:00Z",
      })
      if (norm.status !== "accepted") throw new Error("Expected accepted")
      const ingested = await upsertNormalizedPrompt(prisma, {
        sourceId: meigen.id,
        data: { ...norm.data, sourceIdentity: `${prefix}-rbac-1` },
      })
      if (ingested.action === "quarantined") throw new Error("Unexpected")

      // No resources -> forbidden with zero counts/data leaked.
      expect(await listPromptsForViewer(unauth, {}, prisma)).toEqual({
        ok: false,
        code: "FORBIDDEN",
      })
      expect(await listPromptsForViewer(noModuleViewer, {}, prisma)).toEqual({
        ok: false,
        code: "FORBIDDEN",
      })

      // Reader cannot invoke admin mutations or inspect another user's private note.
      expect(
        await setPromptAdminOverrideForAdmin(
          readerViewer,
          ingested.promptId,
          { typeOverride: "video" },
          prisma
        )
      ).toEqual({ ok: false, code: "FORBIDDEN" })

      expect(
        await archivePromptEntryForAdmin(
          readerViewer,
          ingested.promptId,
          prisma
        )
      ).toEqual({ ok: false, code: "FORBIDDEN" })

      const savedNote = await upsertPromptUserStateForViewer(
        readerViewer,
        ingested.promptId,
        { isFavorite: true, note: "My private idea" },
        readerUser.id,
        prisma
      )
      expect(savedNote.ok).toBe(true)

      // Even admin cannot read or overwrite reader's personal note!
      expect(
        await getPromptUserStateForViewer(
          adminViewer,
          ingested.promptId,
          readerUser.id,
          prisma
        )
      ).toEqual({ ok: false, code: "FORBIDDEN" })
      expect(
        await getPromptUserState(prisma, adminUser.id, ingested.promptId)
      ).toBeNull()

      // Asset crash recovery by idempotencyKey + sha256 + status rollup.
      const key = buildPromptMediaStorageKey({
        sourceKey: "meigen",
        promptId: ingested.promptId,
        assetId: randomUUID(),
        role: "image",
        mimeType: "image/jpeg",
      })
      expect(key).toMatch(new RegExp(`^meigen/${ingested.promptId}/.+\\.jpg$`))

      const hash = shaB
      const asset1 = await registerOrRecoverMediaAsset(prisma, {
        sourceKey: "meigen",
        promptId: ingested.promptId,
        role: "image",
        expectedMime: "image/jpeg",
        sha256: hash,
        status: "ready",
        idempotencyKey: `${prefix}-asset-1`,
      })
      const recovered = await registerOrRecoverMediaAsset(prisma, {
        sourceKey: "meigen",
        promptId: ingested.promptId,
        role: "image",
        expectedMime: "image/jpeg",
        sha256: hash,
        status: "ready",
        idempotencyKey: `${prefix}-asset-different-key`,
      })
      expect(recovered.id).toBe(asset1.id)

      // Test source health timestamps remain independent on failure.
      await recordPromptSourceSyncOutcome(prisma, meigen.id, {
        checkedAt: new Date("2026-11-11T06:00:00Z"),
        succeeded: false,
        errorSummary: "403 Bearer TOKEN_SECRET_LEAK",
      })
      const srcAfterErr = await prisma.promptSource.findUnique({
        where: { id: meigen.id },
      })
      expect(srcAfterErr?.lastErrorSummary).not.toContain("TOKEN_SECRET_LEAK")

      await updatePromptSourceConfig(prisma, "meigen", {
        scheduleHour: 6,
        scheduleMinute: 0,
      })

      await prisma.$transaction(async (tx) => {
        await updateMediaAssetStatusAndRollup(tx, {
          assetId: asset1.id,
          status: "missing",
          error: "File not found on disk",
        })
      })
    })

    it("creates distinct assets when media changes across revisions and keeps previous revision immutable", async () => {
      const meigen = await getSource("meigen")
      const sourceIdentity = `${prefix}-media-ver-1`

      // 1. Ingest Revision 1 with media version A
      const norm1 = normalizeRawPromptInput({
        sourceKey: "meigen",
        rawId: sourceIdentity,
        canonicalUrl: "https://www.meigen.ai/prompt/ver-1",
        title: "Versioned Media Prompt Rev 1",
        sourceType: "image",
        promptText: "Prompt text revision one",
        scrapedAtRaw: "2026-11-11T05:00:00Z",
      })
      if (norm1.status !== "accepted") throw new Error("Expected accepted")
      const data1 = {
        ...norm1.data,
        sourceIdentity,
        media: [
          {
            mediaKey: "primary",
            role: "image" as const,
            position: 0,
            remoteUrl: "https://www.meigen.ai/images/v1.png",
            rawRemoteUrl: null,
            cdnOriginalUrl: null,
            legacyRelativePath: null,
            stagedRelativePath: null,
            expectedMime: "image/png",
            bytes: 1024,
            sha256: shaA,
            status: "ready" as const,
            mappingConfidence: "exact" as const,
            error: null,
          },
        ],
      }
      const res1 = await upsertNormalizedPrompt(prisma, {
        sourceId: meigen.id,
        data: data1,
      })
      if (res1.action !== "created") throw new Error("Expected created")

      const rev1Media = await prisma.promptMedia.findUnique({
        where: {
          revisionId_mediaKey: {
            revisionId: res1.revisionId,
            mediaKey: "primary",
          },
        },
      })
      expect(rev1Media).not.toBeNull()
      expect(rev1Media?.assetId).not.toBeNull()
      const assetId1 = rev1Media!.assetId!

      // 2. Ingest Revision 2 with CHANGED media for the same mediaKey ('primary')
      const norm2 = normalizeRawPromptInput({
        sourceKey: "meigen",
        rawId: sourceIdentity,
        canonicalUrl: "https://www.meigen.ai/prompt/ver-1",
        title: "Versioned Media Prompt Rev 2 (content changed)",
        sourceType: "image",
        promptText: "Prompt text revision two with new wording",
        scrapedAtRaw: "2026-11-11T06:00:00Z",
      })
      if (norm2.status !== "accepted") throw new Error("Expected accepted")
      const data2 = {
        ...norm2.data,
        sourceIdentity,
        media: [
          {
            mediaKey: "primary",
            role: "image" as const,
            position: 0,
            remoteUrl: "https://www.meigen.ai/images/v2.png",
            rawRemoteUrl: null,
            cdnOriginalUrl: null,
            legacyRelativePath: null,
            stagedRelativePath: null,
            expectedMime: "image/png",
            bytes: 2048,
            sha256: shaB,
            status: "ready" as const,
            mappingConfidence: "exact" as const,
            error: null,
          },
        ],
      }
      const res2 = await upsertNormalizedPrompt(prisma, {
        sourceId: meigen.id,
        data: data2,
      })
      expect(res2.action).toBe("updated_revision")
      if (res2.action !== "updated_revision") throw new Error("Expected updated_revision")

      const rev2Media = await prisma.promptMedia.findUnique({
        where: {
          revisionId_mediaKey: {
            revisionId: res2.revisionId,
            mediaKey: "primary",
          },
        },
      })
      expect(rev2Media).not.toBeNull()
      expect(rev2Media?.assetId).not.toBeNull()
      const assetId2 = rev2Media!.assetId!

      // Regression Assertion: Different physical media must produce distinct assets!
      expect(assetId1).not.toBe(assetId2)
      expect(computeMediaPhysicalFingerprint(data1.media[0]!)).not.toBe(
        computeMediaPhysicalFingerprint(data2.media[0]!)
      )

      // Previous revision media link must remain unchanged (immutable)!
      const rev1MediaCheck = await prisma.promptMedia.findUnique({
        where: {
          revisionId_mediaKey: {
            revisionId: res1.revisionId,
            mediaKey: "primary",
          },
        },
      })
      expect(rev1MediaCheck?.assetId).toBe(assetId1)

      // Both assets exist with distinct storage keys
      const asset1Row = await prisma.mediaAsset.findUnique({
        where: { id: assetId1 },
      })
      const asset2Row = await prisma.mediaAsset.findUnique({
        where: { id: assetId2 },
      })
      expect(asset1Row?.storageKey).not.toBe(asset2Row?.storageKey)
    })

    it("starts crawler/staging media assets as pending and does not claim local media until promoted", async () => {
      const meigen = await getSource("meigen")
      const sourceIdentity = `${prefix}-staging-pending-1`

      const norm = normalizeRawPromptInput({
        sourceKey: "meigen",
        rawId: sourceIdentity,
        canonicalUrl: "https://www.meigen.ai/prompt/staging-1",
        title: "Staged Media Prompt",
        sourceType: "image",
        promptText: "A nice painting",
        scrapedAtRaw: "2026-11-11T05:00:00Z",
      })
      if (norm.status !== "accepted") throw new Error("Expected accepted")

      // Simulate adapter outputting stagedRelativePath with status 'ready' from staging download
      const stagedMedia = {
        mediaKey: "primary",
        role: "image" as const,
        position: 0,
        remoteUrl: "https://www.meigen.ai/images/staged.png",
        rawRemoteUrl: null,
        cdnOriginalUrl: null,
        legacyRelativePath: null,
        stagedRelativePath: "staging/meigen/abc123_staged.png",
        expectedMime: "image/png",
        bytes: 1024,
        status: "ready" as const,
        mappingConfidence: "exact" as const,
        error: null,
        sha256: null,
      }
      const upsertRes = await upsertNormalizedPrompt(prisma, {
        sourceId: meigen.id,
        data: {
          ...norm.data,
          sourceIdentity,
          media: [stagedMedia],
        },
      })
      expect(upsertRes.action).toBe("created")
      if (upsertRes.action !== "created") throw new Error("Expected created")

      // Regression Assertion 1: Entry media rollup must be 'pending' with hasLocalMedia = false
      const entry = await prisma.promptEntry.findUnique({
        where: { id: upsertRes.promptId },
        select: { mediaSummaryStatus: true, hasLocalMedia: true },
      })
      expect(entry?.mediaSummaryStatus).toBe("pending")
      expect(entry?.hasLocalMedia).toBe(false)

      // Regression Assertion 2: MediaAsset status in canonical storage must be 'pending'
      const promptMedia = await prisma.promptMedia.findUnique({
        where: {
          revisionId_mediaKey: {
            revisionId: upsertRes.revisionId,
            mediaKey: "primary",
          },
        },
        include: { asset: true },
      })
      expect(promptMedia?.status).toBe("pending")
      expect(promptMedia?.asset?.status).toBe("pending")

      // Now simulate T4 promotion: promote file and update status to 'ready'
      await prisma.$transaction(async (tx) => {
        await updateMediaAssetStatusAndRollup(tx, {
          assetId: promptMedia!.assetId!,
          status: "ready",
          sha256: shaA,
          byteSize: 1024,
        })
      })

      // After promotion: entry rollup becomes ready with hasLocalMedia = true!
      const entryAfter = await prisma.promptEntry.findUnique({
        where: { id: upsertRes.promptId },
        select: { mediaSummaryStatus: true, hasLocalMedia: true },
      })
      expect(entryAfter?.mediaSummaryStatus).toBe("ready")
      expect(entryAfter?.hasLocalMedia).toBe(true)
    })

    it("enforces run lease validity, cancellation fencing, and retry attempt ceiling in claimCrawlWorkItems", async () => {
      const meigen = await getSource("meigen")
      const batchRes = await createCrawlBatchWithRuns(prisma, {
        mode: "incremental_sync",
        triggerType: "manual",
        sourceIds: [meigen.id],
        idempotencyKey: `${prefix}-queue-fencing-batch`,
      })
      if (batchRes.status !== "created") throw new Error("Expected created")
      const sourceRunId = batchRes.sourceRunIds[0]!

      // Enqueue 4 test work items
      await enqueueCrawlWorkItems(prisma, sourceRunId, [
        { itemKey: "item-1", operation: "discover", maxAttempts: 3 },
        { itemKey: "item-2", operation: "discover", maxAttempts: 3 },
        { itemKey: "item-3", operation: "discover", maxAttempts: 3 },
        { itemKey: "item-crash-ceiling", operation: "discover", maxAttempts: 3 },
      ])

      // 1. Unleased run: run is currently 'queued' (not 'running' with lease).
      // Claim should return 0 items!
      const claimQueued = await claimCrawlWorkItems(prisma, {
        sourceRunId,
      })
      expect(claimQueued).toHaveLength(0)

      // 2. Acquire lease on sourceRun
      const lease = await acquireSourceRunLease(prisma, {
        sourceRunId,
        workerId: "test-worker-1",
        leaseDurationMs: 60_000,
      })
      expect(lease.acquired).toBe(true)
      if (!lease.acquired) throw new Error("Failed to acquire lease")

      // 3. Claim with wrong fencing token -> 0 items claimed
      const claimWrongToken = await claimCrawlWorkItems(prisma, {
        sourceRunId,
        expectedSourceRunLeaseToken: "wrong-lease-token-uuid",
      })
      expect(claimWrongToken).toHaveLength(0)

      // 4. Claim with correct fencing token -> successfully claims items
      const claimValid = await claimCrawlWorkItems(prisma, {
        sourceRunId,
        expectedSourceRunLeaseToken: lease.leaseToken,
        limit: 2,
      })
      expect(claimValid).toHaveLength(2)
      expect(claimValid[0]!.attempt).toBe(1)

      // 5. Cancel the sourceRun
      await updateSourceRunWithFencing(prisma, {
        sourceRunId,
        leaseToken: lease.leaseToken,
        status: "cancelled",
      })

      // When run is cancelled: NO MORE items should be claimable!
      const claimCancelled = await claimCrawlWorkItems(prisma, {
        sourceRunId,
      })
      expect(claimCancelled).toHaveLength(0)

      // 6. Test crash retry ceiling:
      // Create a separate run with an unexpired lease
      const batch2 = await createCrawlBatchWithRuns(prisma, {
        mode: "incremental_sync",
        triggerType: "manual",
        sourceIds: [meigen.id],
        idempotencyKey: `${prefix}-queue-crash-batch`,
      })
      if (batch2.status !== "created") throw new Error("Expected created")
      const run2Id = batch2.sourceRunIds[0]!
      const lease2 = await acquireSourceRunLease(prisma, {
        sourceRunId: run2Id,
        workerId: "test-worker-2",
        leaseDurationMs: 60_000,
      })
      if (!lease2.acquired) throw new Error("Failed lease 2")

      // Enqueue an item and simulate it crashing after reaching maxAttempts (attempt 3 of 3)
      // with its lease expired in the past.
      await enqueueCrawlWorkItems(prisma, run2Id, [
        { itemKey: "exhausted-item", operation: "discover", maxAttempts: 3 },
      ])
      await prisma.crawlWorkItem.updateMany({
        where: { sourceRunId: run2Id, itemKey: "exhausted-item" },
        data: {
          status: "running",
          attempt: 3,
          maxAttempts: 3,
          leaseExpiresAt: new Date(Date.now() - 10_000), // expired lease in the past
        },
      })

      // Claiming should reap the item to 'failed' (LEASE_EXPIRED_MAX_ATTEMPTS) and return 0
      const claimExhausted = await claimCrawlWorkItems(prisma, {
        sourceRunId: run2Id,
        expectedSourceRunLeaseToken: lease2.leaseToken,
      })
      expect(claimExhausted).toHaveLength(0)

      const reapedItem = await prisma.crawlWorkItem.findFirst({
        where: { sourceRunId: run2Id, itemKey: "exhausted-item" },
      })
      expect(reapedItem?.status).toBe("failed")
      expect(reapedItem?.errorCode).toBe("LEASE_EXPIRED_MAX_ATTEMPTS")
    })

    it("rejects stale or expired leases atomically inside prompt, work-item, and sourceUpdate transactions", async () => {
      const meigen = await getSource("meigen")
      const originalCursor = { cursor: "clean-v1" }
      await prisma.promptSource.update({
        where: { id: meigen.id },
        data: {
          cursorJson: originalCursor,
          lastErrorSummary: null,
        },
      })

      const batch = await createCrawlBatchWithRuns(prisma, {
        mode: "incremental_sync",
        triggerType: "manual",
        sourceIds: [meigen.id],
        idempotencyKey: `${prefix}-tx-fencing`,
      })
      expect(batch.status).toBe("created")
      if (batch.status !== "created") return
      const runId = batch.sourceRunIds[0]!

      // Worker 1 acquires short lease (already expired at write time)
      const pastAcquire = new Date(Date.now() - 120_000)
      const worker1Lease = await acquireSourceRunLease(prisma, {
        sourceRunId: runId,
        workerId: "stale-worker-1",
        leaseDurationMs: 5_000,
        now: pastAcquire,
      })
      expect(worker1Lease.acquired).toBe(true)
      if (!worker1Lease.acquired) return

      // 1. Expired lease write via updateSourceRunWithFencing must return applied=false
      //    and MUST NOT mutate promptSource.cursorJson or append CrawlEvent!
      const staleUpdate = await updateSourceRunWithFencing(prisma, {
        sourceRunId: runId,
        leaseToken: worker1Lease.leaseToken,
        cursorJson: { cursor: "poisoned-stale" },
        sourceUpdate: {
          sourceId: meigen.id,
          cursorJson: { cursor: "poisoned-stale" },
          lastErrorSummary: "Should never apply",
        },
        event: {
          batchId: batch.batchId,
          sourceRunId: runId,
          sourceId: meigen.id,
          level: "error",
          eventCode: "STALE_WRITE",
          message: "Must never be inserted",
        },
      })
      expect(staleUpdate).toEqual({ applied: false })

      const srcAfterExpired = await prisma.promptSource.findUnique({
        where: { id: meigen.id },
      })
      expect(srcAfterExpired?.cursorJson).toEqual(originalCursor)
      expect(srcAfterExpired?.lastErrorSummary).toBeNull()
      const staleEvents = await prisma.crawlEvent.findMany({
        where: { sourceRunId: runId, eventCode: "STALE_WRITE" },
      })
      expect(staleEvents).toHaveLength(0)

      // 2. Worker 2 takes over lease
      const worker2Lease = await acquireSourceRunLease(prisma, {
        sourceRunId: runId,
        workerId: "fresh-worker-2",
        leaseDurationMs: 60_000,
      })
      expect(worker2Lease.acquired).toBe(true)
      if (!worker2Lease.acquired) return

      // 3. Stale Worker 1 trying to upsertNormalizedPrompt or enqueue work items rolls back via LeaseLostError!
      const norm = normalizeRawPromptInput({
        sourceKey: "meigen",
        rawId: `${prefix}-fenced-prompt`,
        canonicalUrl: "https://meigen.ai/prompt/fenced-1",
        title: "Stale Worker Prompt",
        sourceType: "image",
        promptText: "Must never be committed by stale worker",
        scrapedAtRaw: "2026-11-11T05:00:00Z",
      })
      if (norm.status !== "accepted") throw new Error("Expected accepted")

      await expect(
        upsertNormalizedPrompt(prisma, {
          sourceId: meigen.id,
          data: { ...norm.data, sourceIdentity: `${prefix}-fenced-prompt` },
          batchId: batch.batchId,
          sourceRunId: runId,
          lease: {
            sourceRunId: runId,
            leaseToken: worker1Lease.leaseToken,
          },
        })
      ).rejects.toThrow(LeaseLostError)

      const leakedEntry = await prisma.promptEntry.findUnique({
        where: {
          sourceId_sourceIdentity: {
            sourceId: meigen.id,
            sourceIdentity: `${prefix}-fenced-prompt`,
          },
        },
      })
      expect(leakedEntry).toBeNull()

      await expect(
        enqueueCrawlWorkItems(
          prisma,
          runId,
          [{ itemKey: `${prefix}-stale-wi`, operation: "download_media" }],
          { leaseToken: worker1Lease.leaseToken }
        )
      ).rejects.toThrow(LeaseLostError)

      // 4. Fresh Worker 2 succeeds inside active lease
      const validUpsert = await upsertNormalizedPrompt(prisma, {
        sourceId: meigen.id,
        data: { ...norm.data, sourceIdentity: `${prefix}-fenced-prompt` },
        batchId: batch.batchId,
        sourceRunId: runId,
        lease: {
          sourceRunId: runId,
          leaseToken: worker2Lease.leaseToken,
        },
      })
      expect(validUpsert.action).toBe("created")
    })
  }
)
