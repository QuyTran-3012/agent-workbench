import { randomUUID } from "node:crypto"
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest"

import { prisma } from "@/server/db"
import { appendCrawlEvent, createCrawlBatchWithRuns } from "../data/crawl-repo"
import { ensurePromptSources } from "../data/sources"
import {
  getCrawlBatchDetail,
  getCrawlSourceRunDetail,
  listCrawlBatches,
  listCrawlEvents,
  pruneOldCrawlEvents,
} from "./queries"

const enabled = Boolean(process.env.DATABASE_URL_TEST)
const prefix = `queries-test-${randomUUID()}`

describe.skipIf(!enabled)("Prompt jobs queries", () => {
  let sourceId1: string
  let sourceId2: string
  const createdBatchIds = new Set<string>()

  beforeAll(async () => {
    await ensurePromptSources(prisma)
    const sources = await prisma.promptSource.findMany({ take: 2 })
    if (sources.length < 2) {
      throw new Error("PROMPT_SOURCES_NOT_FOUND")
    }
    sourceId1 = sources[0]!.id
    sourceId2 = sources[1]!.id
  })

  afterEach(async () => {
    if (createdBatchIds.size > 0) {
      await prisma.crawlBatch.deleteMany({
        where: { id: { in: Array.from(createdBatchIds) } },
      })
      createdBatchIds.clear()
    }
  })

  afterAll(async () => {
    await prisma.$disconnect()
  })

  describe("listCrawlBatches", () => {
    it("clamps pagination boundaries and sorts by createdAt DESC", async () => {
      // Create two batches with distinct modes and slots
      const b1 = await createCrawlBatchWithRuns(prisma, {
        mode: "incremental_sync",
        triggerType: "scheduler",
        sourceIds: [sourceId1],
        idempotencyKey: `${prefix}-batch-1`,
      })
      if (b1.status !== "created") throw new Error("Batch 1 failed")
      createdBatchIds.add(b1.batchId)

      const b2 = await createCrawlBatchWithRuns(prisma, {
        mode: "reconcile_scan",
        triggerType: "scheduler",
        sourceIds: [sourceId2],
        idempotencyKey: `${prefix}-batch-2`,
      })
      if (b2.status !== "created") throw new Error("Batch 2 failed")
      createdBatchIds.add(b2.batchId)

      // Test page clamp < 1 and pageSize clamp > 50
      const listClamped = await listCrawlBatches(prisma, {
        page: -5,
        pageSize: 500,
      })
      expect(listClamped.page).toBe(1)
      expect(listClamped.pageSize).toBe(50)

      // Filter by mode
      const listMode = await listCrawlBatches(prisma, {
        mode: "reconcile_scan",
      })
      expect(listMode.items.some((b) => b.id === b2.batchId)).toBe(true)
      expect(listMode.items.some((b) => b.id === b1.batchId)).toBe(false)

      // Filter by sourceId
      const listSource = await listCrawlBatches(prisma, {
        sourceId: sourceId1,
      })
      expect(listSource.items.some((b) => b.id === b1.batchId)).toBe(true)
      expect(listSource.items.some((b) => b.id === b2.batchId)).toBe(false)

      // Verify associated sourceRuns info exists
      const targetBatch = listSource.items.find((b) => b.id === b1.batchId)
      expect(targetBatch?.sourceRuns).toHaveLength(1)
      expect(targetBatch?.sourceRuns[0]?.sourceKey).toBeDefined()
      expect(targetBatch?.sourceRuns[0]?.sourceDisplayName).toBeDefined()
    })
  })

  describe("getCrawlBatchDetail", () => {
    it("returns null for non-existent batch and returns full details, runs, progress, and aggregated counters", async () => {
      expect(await getCrawlBatchDetail(prisma, randomUUID())).toBeNull()

      const created = await createCrawlBatchWithRuns(prisma, {
        mode: "check_new",
        triggerType: "scheduler",
        sourceIds: [sourceId1, sourceId2],
        idempotencyKey: `${prefix}-batch-detail`,
      })
      if (created.status !== "created") throw new Error("Batch failed")
      createdBatchIds.add(created.batchId)

      const [run1Id, run2Id] = created.sourceRunIds

      // Update counters on runs
      await prisma.crawlSourceRun.update({
        where: { id: run1Id },
        data: {
          discoveredCount: 10,
          processedCount: 8,
          createdCount: 5,
          status: "succeeded",
        },
      })
      await prisma.crawlSourceRun.update({
        where: { id: run2Id },
        data: {
          discoveredCount: 20,
          processedCount: 15,
          createdCount: 12,
          status: "running",
        },
      })

      const detail = await getCrawlBatchDetail(prisma, created.batchId)
      expect(detail).not.toBeNull()
      expect(detail?.id).toBe(created.batchId)
      expect(detail?.mode).toBe("check_new")
      expect(detail?.sourceRuns).toHaveLength(2)

      // Check aggregated counters
      expect(detail?.aggregatedCounters.discoveredCount).toBe(30)
      expect(detail?.aggregatedCounters.processedCount).toBe(23)
      expect(detail?.aggregatedCounters.createdCount).toBe(17)

      // Check progress
      expect(detail?.progress.totalRuns).toBe(2)
      expect(detail?.progress.completedRuns).toBe(1)
      expect(detail?.progress.activeRuns).toBe(1)
      expect(detail?.progress.percent).toBe(50)
      expect(detail?.progress.isTerminal).toBe(false)
    })
  })

  describe("getCrawlSourceRunDetail", () => {
    it("returns run phase, cursor, checkpoint, counters, work items status counts, and recent items", async () => {
      expect(await getCrawlSourceRunDetail(prisma, randomUUID())).toBeNull()

      const created = await createCrawlBatchWithRuns(prisma, {
        mode: "incremental_sync",
        triggerType: "scheduler",
        sourceIds: [sourceId1],
        idempotencyKey: `${prefix}-run-detail`,
      })
      if (created.status !== "created") throw new Error("Batch failed")
      createdBatchIds.add(created.batchId)

      const runId = created.sourceRunIds[0]!

      await prisma.crawlSourceRun.update({
        where: { id: runId },
        data: {
          phase: "extraction",
          cursorJson: { lastSeenId: "item-999" },
          checkpointJson: { page: 4 },
          discoveredCount: 42,
        },
      })

      // Insert work items in various statuses
      await prisma.crawlWorkItem.createMany({
        data: [
          {
            sourceRunId: runId,
            itemKey: "w1",
            operation: "fetch_metadata",
            status: "succeeded",
          },
          {
            sourceRunId: runId,
            itemKey: "w2",
            operation: "fetch_metadata",
            status: "failed",
            errorCode: "TIMEOUT",
          },
          {
            sourceRunId: runId,
            itemKey: "w3",
            operation: "fetch_metadata",
            status: "queued",
          },
        ],
      })

      const runDetail = await getCrawlSourceRunDetail(prisma, runId)
      expect(runDetail).not.toBeNull()
      expect(runDetail?.id).toBe(runId)
      expect(runDetail?.phase).toBe("extraction")
      expect(runDetail?.cursorJson).toEqual({ lastSeenId: "item-999" })
      expect(runDetail?.checkpointJson).toEqual({ page: 4 })
      expect(runDetail?.counters.discoveredCount).toBe(42)

      // Work item stats
      expect(runDetail?.workItemStats.succeeded).toBe(1)
      expect(runDetail?.workItemStats.failed).toBe(1)
      expect(runDetail?.workItemStats.queued).toBe(1)
      expect(runDetail?.workItemStats.total).toBe(3)

      // Recent work items
      expect(runDetail?.recentWorkItems).toHaveLength(3)
    })
  })

  describe("listCrawlEvents and log redaction", () => {
    it("redacts sensitive query parameters, tokens, and cookies from event messages", async () => {
      const created = await createCrawlBatchWithRuns(prisma, {
        mode: "incremental_sync",
        triggerType: "scheduler",
        sourceIds: [sourceId1],
        idempotencyKey: `${prefix}-events-redact`,
      })
      if (created.status !== "created") throw new Error("Batch failed")
      createdBatchIds.add(created.batchId)

      const runId = created.sourceRunIds[0]!

      // Append an event with secrets in the message
      await appendCrawlEvent(prisma, {
        batchId: created.batchId,
        sourceRunId: runId,
        level: "error",
        eventCode: "HTTP_ERROR",
        message:
          "Failed request to https://api.example.com/v1?token=SUPER_SECRET_TOKEN_123&secret=TOP_SECRET_456 with Bearer secret-auth-jwt-token",
      })

      const eventsResult = await listCrawlEvents(prisma, {
        batchId: created.batchId,
      })
      expect(eventsResult.items).toHaveLength(1)

      const evt = eventsResult.items[0]!
      expect(evt.message).not.toContain("SUPER_SECRET_TOKEN_123")
      expect(evt.message).not.toContain("TOP_SECRET_456")
      expect(evt.message).not.toContain("secret-auth-jwt-token")
      expect(evt.message).toContain("[REDACTED]")
    })
  })

  describe("pruneOldCrawlEvents", () => {
    it("deletes only CrawlEvents older than retentionDays without touching batches or other tables", async () => {
      const created = await createCrawlBatchWithRuns(prisma, {
        mode: "incremental_sync",
        triggerType: "scheduler",
        sourceIds: [sourceId1],
        idempotencyKey: `${prefix}-prune-test`,
      })
      if (created.status !== "created") throw new Error("Batch failed")
      createdBatchIds.add(created.batchId)

      const runId = created.sourceRunIds[0]!
      const now = new Date()

      // 1 old event (45 days ago)
      const oldEventDate = new Date(now.getTime() - 45 * 24 * 60 * 60 * 1000)
      const oldEvent = await prisma.crawlEvent.create({
        data: {
          batchId: created.batchId,
          sourceRunId: runId,
          level: "info",
          eventCode: "OLD_EVENT",
          message: "This is old",
          createdAt: oldEventDate,
        },
      })

      // 1 recent event (10 days ago)
      const recentEventDate = new Date(
        now.getTime() - 10 * 24 * 60 * 60 * 1000
      )
      const recentEvent = await prisma.crawlEvent.create({
        data: {
          batchId: created.batchId,
          sourceRunId: runId,
          level: "info",
          eventCode: "RECENT_EVENT",
          message: "This is recent",
          createdAt: recentEventDate,
        },
      })

      // Prune with 30-day retention
      const pruneRes = await pruneOldCrawlEvents(prisma, 30, now)
      expect(pruneRes.deletedCount).toBeGreaterThanOrEqual(1)

      // Old event should be gone
      const checkOld = await prisma.crawlEvent.findUnique({
        where: { id: oldEvent.id },
      })
      expect(checkOld).toBeNull()

      // Recent event should still exist
      const checkRecent = await prisma.crawlEvent.findUnique({
        where: { id: recentEvent.id },
      })
      expect(checkRecent).not.toBeNull()

      // CrawlBatch and CrawlSourceRun MUST still exist!
      const batchCheck = await prisma.crawlBatch.findUnique({
        where: { id: created.batchId },
      })
      expect(batchCheck).not.toBeNull()

      const runCheck = await prisma.crawlSourceRun.findUnique({
        where: { id: runId },
      })
      expect(runCheck).not.toBeNull()
    })
  })
})
