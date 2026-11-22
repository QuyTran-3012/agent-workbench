import { randomUUID } from "node:crypto"
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { prisma } from "@/server/db"
import { crawlAdapter } from "./crawl"
import type { JobsFilter } from "./types"

const enabled = Boolean(process.env.DATABASE_URL_TEST)
const testBatchId = `jm-test-${randomUUID()}`

describe.skipIf(!enabled)("crawlAdapter integration (isolated test database)", () => {
  beforeAll(async () => {
    // Insert one crawl_batches row with id prefixed jm-test-
    await prisma.crawlBatch.create({
      data: {
        id: testBatchId,
        mode: "check_new",
        triggerType: "manual",
        status: "running",
        discoveredCount: 10,
        processedCount: 3,
        errorCount: 1,
        startedAt: new Date(),
      },
    })
  })

  afterAll(async () => {
    await prisma.crawlSourceRun.deleteMany({
      where: { batchId: testBatchId },
    }).catch(() => {})
    await prisma.crawlBatch.deleteMany({
      where: { id: testBatchId },
    }).catch(() => {})
  })

  it("asserts the running view and the history view", async () => {
    const now = new Date()

    // 1. Running view: should include our newly created running batch
    const runningFilter: JobsFilter = {
      view: "running",
      source: "crawl",
      type: null,
      status: null,
      from: null,
      to: null,
      limit: 50,
      after: null,
    }
    const runningRows = await crawlAdapter.list(runningFilter, now)
    const runningRow = runningRows.find((r) => r.id === testBatchId)
    expect(runningRow).toBeDefined()
    expect(runningRow?.status).toBe("running")
    expect(runningRow?.worker).toBeNull()
    expect(runningRow?.progress).toEqual({ done: 3, total: 10, failed: 1 })

    // 2. History view: running batch shouldn't appear in history view yet
    const historyFilter: JobsFilter = {
      view: "history",
      source: "crawl",
      type: null,
      status: null,
      from: null,
      to: null,
      limit: 50,
      after: null,
    }
    const historyRowsBefore = await crawlAdapter.list(historyFilter, now)
    expect(historyRowsBefore.find((r) => r.id === testBatchId)).toBeUndefined()

    // Update batch to completed/succeeded
    await prisma.crawlBatch.update({
      where: { id: testBatchId },
      data: {
        status: "succeeded",
        finishedAt: new Date(),
      },
    })

    // Now it should appear in history view and NOT in running view
    const historyRowsAfter = await crawlAdapter.list(historyFilter, now)
    const historyRow = historyRowsAfter.find((r) => r.id === testBatchId)
    expect(historyRow).toBeDefined()
    expect(historyRow?.status).toBe("succeeded")

    const runningRowsAfter = await crawlAdapter.list(runningFilter, now)
    expect(runningRowsAfter.find((r) => r.id === testBatchId)).toBeUndefined()
  })
})
