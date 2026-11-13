import { randomUUID } from "node:crypto"
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest"

import { prisma } from "@/server/db"
import { ensurePromptSources } from "../data/sources"
import {
  cancelCrawlBatch,
  cancelSourceRun,
  createCrawlBatch,
  resumeCrawlSourceRun,
  retryFailedWorkItems,
} from "./actions"

const enabled = Boolean(process.env.DATABASE_URL_TEST)
const prefix = `actions-test-${randomUUID()}`
const email = (suffix: string) => `${prefix}-${suffix}@example.test`

describe.skipIf(!enabled)("Prompt jobs actions", () => {
  let adminUserId: string
  let regularUserId: string
  let sourceId1: string
  let sourceId2: string
  const createdUserIds: string[] = []
  const createdBatchIds = new Set<string>()

  beforeAll(async () => {
    await ensurePromptSources(prisma)
    const sources = await prisma.promptSource.findMany({ take: 2 })
    if (sources.length < 2) {
      throw new Error("PROMPT_SOURCES_NOT_FOUND")
    }
    sourceId1 = sources[0]!.id
    sourceId2 = sources[1]!.id

    // Check if an admin already exists in the test database (due to users_single_admin constraint)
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
          id: `${prefix}-admin`,
          email: email("admin"),
          name: "Admin User",
          role: "admin",
          banned: false,
        },
      })
      adminUserId = admin.id
      createdUserIds.push(admin.id)
    }

    const user = await prisma.user.create({
      data: {
        id: `${prefix}-user`,
        email: email("user"),
        name: "Regular User",
        role: "user",
        banned: false,
      },
    })
    regularUserId = user.id
    createdUserIds.push(user.id)
  })

  afterEach(async () => {
    if (adminUserId) {
      await prisma.user.update({
        where: { id: adminUserId },
        data: { banned: false },
      })
    }

    if (createdBatchIds.size > 0) {
      await prisma.crawlBatch.deleteMany({
        where: { id: { in: Array.from(createdBatchIds) } },
      })
      createdBatchIds.clear()
    }
  })

  afterAll(async () => {
    if (createdUserIds.length > 0) {
      await prisma.user.deleteMany({
        where: { id: { in: createdUserIds } },
      })
    }
  })

  describe("createCrawlBatch", () => {
    it("enforces admin permissions: rejects regular user and banned admin", async () => {
      // Regular user rejected
      await expect(
        createCrawlBatch(prisma, {
          mode: "incremental_sync",
          triggerType: "manual",
          sourceIds: [sourceId1],
          triggeredById: regularUserId,
        })
      ).rejects.toThrow("FORBIDDEN_PROMPTS_ADMIN_REQUIRED")

      // Temporarily ban admin
      await prisma.user.update({
        where: { id: adminUserId },
        data: { banned: true },
      })

      // Banned admin rejected
      await expect(
        createCrawlBatch(prisma, {
          mode: "incremental_sync",
          triggerType: "manual",
          sourceIds: [sourceId1],
          triggeredById: adminUserId,
        })
      ).rejects.toThrow("FORBIDDEN_PROMPTS_ADMIN_REQUIRED")

      // Unban admin
      await prisma.user.update({
        where: { id: adminUserId },
        data: { banned: false },
      })
    })

    it("creates batch with runs and records BATCH_CREATED event for admin user", async () => {
      const res = await createCrawlBatch(prisma, {
        mode: "incremental_sync",
        triggerType: "manual",
        sourceIds: [sourceId1, sourceId2],
        triggeredById: adminUserId,
      })

      expect(res.status).toBe("created")
      if (res.status !== "created") return
      createdBatchIds.add(res.batchId)

      expect(res.sourceRunIds).toHaveLength(2)

      const batch = await prisma.crawlBatch.findUnique({
        where: { id: res.batchId },
        include: { sourceRuns: true, events: true },
      })
      expect(batch).not.toBeNull()
      expect(batch?.status).toBe("queued")
      expect(batch?.triggeredById).toBe(adminUserId)
      expect(batch?.sourceRuns).toHaveLength(2)

      // Verify BATCH_CREATED event was recorded
      const createdEvent = batch?.events.find(
        (e) => e.eventCode === "BATCH_CREATED"
      )
      expect(createdEvent).toBeDefined()
      expect(createdEvent?.level).toBe("info")
      expect(createdEvent?.batchId).toBe(res.batchId)
    })

    it("handles idempotency key duplicate cleanly without duplicate events", async () => {
      const idempotencyKey = `${prefix}-idem-test`
      const res1 = await createCrawlBatch(prisma, {
        mode: "check_new",
        triggerType: "scheduler",
        sourceIds: [sourceId1],
        idempotencyKey,
      })
      expect(res1.status).toBe("created")
      if (res1.status === "created") createdBatchIds.add(res1.batchId)

      const res2 = await createCrawlBatch(prisma, {
        mode: "check_new",
        triggerType: "scheduler",
        sourceIds: [sourceId1],
        idempotencyKey,
      })
      expect(res2.status).toBe("duplicate_idempotency")
      if (res2.status === "duplicate_idempotency") {
        expect(res2.existingBatchId).toBe(
          (res1 as { batchId: string }).batchId
        )
      }
    })
  })

  describe("cancelCrawlBatch", () => {
    it("rejects unauthorized actor", async () => {
      const created = await createCrawlBatch(prisma, {
        mode: "incremental_sync",
        triggerType: "scheduler",
        sourceIds: [sourceId1],
      })
      if (created.status !== "created") throw new Error("Batch not created")
      createdBatchIds.add(created.batchId)

      await expect(
        cancelCrawlBatch(
          prisma,
          created.batchId,
          regularUserId,
          "Stop requested"
        )
      ).rejects.toThrow("FORBIDDEN_PROMPTS_ADMIN_REQUIRED")
    })

    it("cancels batch, active runs, pending work items, and logs BATCH_CANCELLED", async () => {
      const created = await createCrawlBatch(prisma, {
        mode: "incremental_sync",
        triggerType: "manual",
        sourceIds: [sourceId1, sourceId2],
        triggeredById: adminUserId,
      })
      if (created.status !== "created") throw new Error("Batch not created")
      createdBatchIds.add(created.batchId)

      const [run1Id, run2Id] = created.sourceRunIds

      // Create work items for run1: 1 queued, 1 retry_wait, 1 succeeded, 1 failed
      await prisma.crawlWorkItem.createMany({
        data: [
          {
            sourceRunId: run1Id,
            itemKey: "item-queued",
            operation: "fetch_metadata",
            status: "queued",
          },
          {
            sourceRunId: run1Id,
            itemKey: "item-retry",
            operation: "fetch_metadata",
            status: "retry_wait",
          },
          {
            sourceRunId: run1Id,
            itemKey: "item-succ",
            operation: "fetch_metadata",
            status: "succeeded",
          },
          {
            sourceRunId: run1Id,
            itemKey: "item-fail",
            operation: "fetch_metadata",
            status: "failed",
          },
        ],
      })

      const cancelRes = await cancelCrawlBatch(
        prisma,
        created.batchId,
        adminUserId,
        "User aborted execution"
      )

      expect(cancelRes.status).toBe("cancelled")
      expect(cancelRes.cancelledRunIds).toContain(run1Id)
      expect(cancelRes.cancelledRunIds).toContain(run2Id)
      expect(cancelRes.cancelledWorkItemCount).toBe(2) // item-queued and item-retry

      // Verify batch record
      const batch = await prisma.crawlBatch.findUnique({
        where: { id: created.batchId },
      })
      expect(batch?.status).toBe("cancelled")
      expect(batch?.cancelRequestedById).toBe(adminUserId)
      expect(batch?.cancelRequestedAt).not.toBeNull()
      expect(batch?.finishedAt).not.toBeNull()

      // Verify runs
      const runs = await prisma.crawlSourceRun.findMany({
        where: { batchId: created.batchId },
      })
      for (const r of runs) {
        expect(r.status).toBe("cancelled")
        expect(r.finishedAt).not.toBeNull()
      }

      // Verify work items: queued & retry_wait cancelled, succeeded & failed untouched
      const workItems = await prisma.crawlWorkItem.findMany({
        where: { sourceRunId: run1Id },
      })
      const queuedItem = workItems.find((w) => w.itemKey === "item-queued")
      const retryItem = workItems.find((w) => w.itemKey === "item-retry")
      const succItem = workItems.find((w) => w.itemKey === "item-succ")
      const failItem = workItems.find((w) => w.itemKey === "item-fail")

      expect(queuedItem?.status).toBe("cancelled")
      expect(retryItem?.status).toBe("cancelled")
      expect(succItem?.status).toBe("succeeded")
      expect(failItem?.status).toBe("failed")

      // Verify BATCH_CANCELLED event
      const cancelEvent = await prisma.crawlEvent.findFirst({
        where: {
          batchId: created.batchId,
          eventCode: "BATCH_CANCELLED",
        },
      })
      expect(cancelEvent).not.toBeNull()
      expect(cancelEvent?.level).toBe("warn")
      expect(cancelEvent?.message).toContain("User aborted execution")
    })
  })

  describe("cancelSourceRun", () => {
    it("cancels single run, leaves other runs intact, logs SOURCE_RUN_CANCELLED", async () => {
      const created = await createCrawlBatch(prisma, {
        mode: "incremental_sync",
        triggerType: "manual",
        sourceIds: [sourceId1, sourceId2],
        triggeredById: adminUserId,
      })
      if (created.status !== "created") throw new Error("Batch not created")
      createdBatchIds.add(created.batchId)

      const [run1Id, run2Id] = created.sourceRunIds

      await prisma.crawlWorkItem.create({
        data: {
          sourceRunId: run1Id,
          itemKey: "run1-work",
          operation: "fetch_metadata",
          status: "queued",
        },
      })

      const cancelRes = await cancelSourceRun(
        prisma,
        run1Id,
        adminUserId,
        "Cancelled source 1 only"
      )

      expect(cancelRes.status).toBe("cancelled")
      expect(cancelRes.cancelledWorkItemCount).toBe(1)

      const run1 = await prisma.crawlSourceRun.findUnique({
        where: { id: run1Id },
      })
      expect(run1?.status).toBe("cancelled")

      // Run2 should still be queued
      const run2 = await prisma.crawlSourceRun.findUnique({
        where: { id: run2Id },
      })
      expect(run2?.status).toBe("queued")

      // Event recorded
      const event = await prisma.crawlEvent.findFirst({
        where: {
          sourceRunId: run1Id,
          eventCode: "SOURCE_RUN_CANCELLED",
        },
      })
      expect(event).not.toBeNull()
      expect(event?.message).toContain("Cancelled source 1 only")
    })
  })

  describe("retryFailedWorkItems", () => {
    it("creates a separate media retry job containing only selected failed items", async () => {
      const original = await createCrawlBatch(prisma, {
        mode: "retry_media", triggerType: "manual", sourceIds: [sourceId1], triggeredById: adminUserId,
      })
      if (original.status !== "created") throw new Error("Batch not created")
      createdBatchIds.add(original.batchId)
      const runId = original.sourceRunIds[0]!
      const failed = await prisma.crawlWorkItem.create({ data: {
        sourceRunId: runId, itemKey: "selected-media", operation: "download_media", status: "failed",
        payloadJson: { mediaKey: "selected-media" },
      } })
      await prisma.crawlWorkItem.create({ data: {
        sourceRunId: runId, itemKey: "other-media", operation: "download_media", status: "failed",
      } })
      const result = await retryFailedWorkItems(prisma, {
        sourceRunId: runId, itemIds: [failed.id], actorId: adminUserId,
      })
      expect(result.batchId).toBeDefined()
      createdBatchIds.add(result.batchId!)
      expect(result.batchId).not.toBe(original.batchId)
      const copied = await prisma.crawlWorkItem.findMany({ where: { sourceRunId: result.sourceRunId } })
      expect(copied.map((item) => item.itemKey)).toEqual(["selected-media"])
      expect((await prisma.crawlWorkItem.findUniqueOrThrow({ where: { id: failed.id } })).status).toBe("failed")
      const batch = await prisma.crawlBatch.findUniqueOrThrow({ where: { id: result.batchId! } })
      expect(batch.requestJson).toMatchObject({ retryMediaSnapshot: true })
    })

    it("retries selectively or in full and queues the source run for a worker", async () => {
      const created = await createCrawlBatch(prisma, {
        mode: "incremental_sync",
        triggerType: "manual",
        sourceIds: [sourceId1],
        triggeredById: adminUserId,
      })
      if (created.status !== "created") throw new Error("Batch not created")
      createdBatchIds.add(created.batchId)

      const runId = created.sourceRunIds[0]!

      // Mark source run as failed
      await prisma.crawlSourceRun.update({
        where: { id: runId },
        data: {
          status: "failed",
          errorCode: "SOME_NETWORK_ERROR",
          errorSummary: "Network failed",
        },
      })

      // Insert work items: 3 failed, 1 succeeded
      const item1 = await prisma.crawlWorkItem.create({
        data: {
          sourceRunId: runId,
          itemKey: "item-fail-1",
          operation: "fetch_metadata",
          status: "failed",
          attempt: 3,
          errorCode: "TIMEOUT",
          errorMessage: "Request timed out",
        },
      })
      const item2 = await prisma.crawlWorkItem.create({
        data: {
          sourceRunId: runId,
          itemKey: "item-fail-2",
          operation: "fetch_metadata",
          status: "failed",
          attempt: 2,
          errorCode: "RATE_LIMIT",
          errorMessage: "Rate limited",
        },
      })
      const item3 = await prisma.crawlWorkItem.create({
        data: {
          sourceRunId: runId,
          itemKey: "item-fail-3",
          operation: "fetch_metadata",
          status: "failed",
          attempt: 1,
        },
      })
      const itemSucc = await prisma.crawlWorkItem.create({
        data: {
          sourceRunId: runId,
          itemKey: "item-succ",
          operation: "fetch_metadata",
          status: "succeeded",
          attempt: 1,
        },
      })

      // Selective retry: retry only item1
      const selectiveRes = await retryFailedWorkItems(prisma, {
        sourceRunId: runId,
        itemIds: [item1.id],
        actorId: adminUserId,
      })

      expect(selectiveRes.retriedCount).toBe(1)

      const reloaded1 = await prisma.crawlWorkItem.findUnique({
        where: { id: item1.id },
      })
      expect(reloaded1?.status).toBe("queued")
      expect(reloaded1?.attempt).toBe(0)
      expect(reloaded1?.errorCode).toBeNull()
      expect(reloaded1?.errorMessage).toBeNull()

      // Item2 and item3 still failed
      const reloaded2 = await prisma.crawlWorkItem.findUnique({
        where: { id: item2.id },
      })
      expect(reloaded2?.status).toBe("failed")

      // A worker must claim the queued run and establish its own lease.
      const runAfterFirstRetry = await prisma.crawlSourceRun.findUnique({
        where: { id: runId },
      })
      expect(runAfterFirstRetry?.status).toBe("queued")
      expect(runAfterFirstRetry?.leaseToken).toBeNull()
      expect(runAfterFirstRetry?.leaseExpiresAt).toBeNull()

      // Now retry all remaining failed items
      const fullRes = await retryFailedWorkItems(prisma, {
        sourceRunId: runId,
        actorId: adminUserId,
      })
      expect(fullRes.retriedCount).toBe(2) // items 2 and 3

      const reloaded2After = await prisma.crawlWorkItem.findUnique({
        where: { id: item2.id },
      })
      const reloaded3After = await prisma.crawlWorkItem.findUnique({
        where: { id: item3.id },
      })
      expect(reloaded2After?.status).toBe("queued")
      expect(reloaded2After?.attempt).toBe(0)
      expect(reloaded3After?.status).toBe("queued")
      expect(reloaded3After?.attempt).toBe(0)

      // itemSucc untouched
      const reloadedSucc = await prisma.crawlWorkItem.findUnique({
        where: { id: itemSucc.id },
      })
      expect(reloadedSucc?.status).toBe("succeeded")

      // Verified ITEMS_RETRIED events logged
      const retryEvents = await prisma.crawlEvent.findMany({
        where: {
          sourceRunId: runId,
          eventCode: "ITEMS_RETRIED",
        },
      })
      expect(retryEvents.length).toBeGreaterThanOrEqual(2)
    })

    it("resumeCrawlSourceRun requeues interrupted legacy_import run while preserving checkpointJson", async () => {
      const batch = await createCrawlBatch(prisma, {
        mode: "legacy_import",
        triggerType: "manual",
        sourceIds: [sourceId1],
        triggeredById: adminUserId,
      })
      if (batch.status !== "created") throw new Error("Expected created")
      createdBatchIds.add(batch.batchId)
      const runId = batch.sourceRunIds[0]!

      await prisma.crawlSourceRun.update({
        where: { id: runId },
        data: {
          status: "cancelled",
          errorSummary: "Cancelled mid-import",
          checkpointJson: {
            kind: "legacy_import",
            manifestId: "man-1",
            manifestSha256: "a".repeat(64),
            nextIndex: 25,
          },
        },
      })

      await expect(
        resumeCrawlSourceRun(prisma, runId, regularUserId)
      ).rejects.toThrow("FORBIDDEN_PROMPTS_ADMIN_REQUIRED")

      const resumed = await resumeCrawlSourceRun(prisma, runId, adminUserId)
      expect(resumed).toEqual({
        sourceRunId: runId,
        batchId: batch.batchId,
        status: "queued",
      })

      const runAfter = await prisma.crawlSourceRun.findUnique({
        where: { id: runId },
      })
      expect(runAfter?.status).toBe("queued")
      expect((runAfter?.checkpointJson as { nextIndex?: number })?.nextIndex).toBe(25)
    })
  })
})
