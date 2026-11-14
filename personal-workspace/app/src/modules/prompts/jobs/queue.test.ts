import { randomUUID } from "node:crypto"
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest"

import { getRealtimeHub } from "@/modules/realtime/event-hub"
import { prisma } from "@/server/db"

import {
  acquireSourceRunLease,
  completeCrawlWorkItem,
  createCrawlBatchWithRuns,
  enqueueCrawlWorkItems,
} from "../data/crawl-repo"
import { ensurePromptSources } from "../data/sources"
import {
  calcRetryBackoff,
  claimWorkItems,
  heartbeatRun,
  heartbeatWorkItem,
  MAX_JITTER_MS,
  reapExpiredLeases,
} from "./queue"
import { rollupBatchStatus } from "./runner"

describe("Queue: calcRetryBackoff (Unit)", () => {
  const baseNow = new Date("2026-11-11T12:00:00.000Z")

  it("respects retryAfterMs explicitly without adding jitter", () => {
    const next1 = calcRetryBackoff(1, 15_000, baseNow)
    expect(next1.getTime()).toBe(baseNow.getTime() + 15_000)

    const next2 = calcRetryBackoff(2, 0, baseNow)
    expect(next2.getTime()).toBe(baseNow.getTime())

    // Negative retryAfterMs is clamped to 0
    const nextNeg = calcRetryBackoff(3, -5_000, baseNow)
    expect(nextNeg.getTime()).toBe(baseNow.getTime())
  })

  it("increases backoff exponentially and monotonically across attempts", () => {
    // Attempt 1: 5_000 * 2^0 = 5_000 + jitter(0..1000) -> [5000, 6000]
    // Attempt 2: 5_000 * 2^1 = 10_000 + jitter(0..1000) -> [10000, 11000]
    // Attempt 3: 5_000 * 2^2 = 20_000 + jitter(0..1000) -> [20000, 21000]
    // Attempt 4: 5_000 * 2^3 = 40_000 + jitter(0..1000) -> [40000, 41000]
    // Attempt 5: 5_000 * 2^4 = 80_000 -> capped at 60_000 + jitter -> [60000, 61000]

    for (let i = 0; i < 20; i++) {
      const d1 = calcRetryBackoff(1, null, baseNow).getTime() - baseNow.getTime()
      const d2 = calcRetryBackoff(2, null, baseNow).getTime() - baseNow.getTime()
      const d3 = calcRetryBackoff(3, null, baseNow).getTime() - baseNow.getTime()
      const d4 = calcRetryBackoff(4, null, baseNow).getTime() - baseNow.getTime()
      const d5 = calcRetryBackoff(5, null, baseNow).getTime() - baseNow.getTime()

      expect(d1).toBeGreaterThanOrEqual(5_000)
      expect(d1).toBeLessThanOrEqual(6_000)

      expect(d2).toBeGreaterThanOrEqual(10_000)
      expect(d2).toBeLessThanOrEqual(11_000)

      expect(d3).toBeGreaterThanOrEqual(20_000)
      expect(d3).toBeLessThanOrEqual(21_000)

      expect(d4).toBeGreaterThanOrEqual(40_000)
      expect(d4).toBeLessThanOrEqual(41_000)

      expect(d5).toBeGreaterThanOrEqual(60_000)
      expect(d5).toBeLessThanOrEqual(61_000)

      // Strict monotonic progression for attempts 1 -> 2 -> 3 -> 4
      expect(d1).toBeLessThan(d2)
      expect(d2).toBeLessThan(d3)
      expect(d3).toBeLessThan(d4)
    }
  })

  it("adds jitter within [0, 1000ms] and varies across iterations", () => {
    const samples: number[] = []
    for (let i = 0; i < 50; i++) {
      const delay = calcRetryBackoff(1, null, baseNow).getTime() - baseNow.getTime()
      expect(delay).toBeGreaterThanOrEqual(5_000)
      expect(delay).toBeLessThanOrEqual(5_000 + MAX_JITTER_MS)
      samples.push(delay)
    }

    const uniqueSamples = new Set(samples)
    expect(uniqueSamples.size).toBeGreaterThan(1)
  })

  it("handles non-positive attempt numbers safely", () => {
    const d0 = calcRetryBackoff(0, null, baseNow).getTime() - baseNow.getTime()
    expect(d0).toBeGreaterThanOrEqual(5_000)
    expect(d0).toBeLessThanOrEqual(6_000)

    const dNeg = calcRetryBackoff(-2, null, baseNow).getTime() - baseNow.getTime()
    expect(dNeg).toBeGreaterThanOrEqual(5_000)
    expect(dNeg).toBeLessThanOrEqual(6_000)
  })

  it("defaults now to current timestamp when omitted", () => {
    const before = Date.now()
    const next = calcRetryBackoff(1, null)
    const after = Date.now()

    expect(next.getTime()).toBeGreaterThanOrEqual(before + 5_000)
    expect(next.getTime()).toBeLessThanOrEqual(after + 6_000)
  })
})

describe("Queue: Unit Tests with Mock DB", () => {
  it("reapExpiredLeases handles empty results gracefully", async () => {
    const mockDb = {
      $transaction: async (cb: (tx: unknown) => Promise<unknown>) =>
        cb({
          crawlWorkItem: {
            findMany: async () => [],
            updateMany: async () => ({ count: 0 }),
          },
          crawlSourceRun: {
            findMany: async () => [],
            updateMany: async () => ({ count: 0 }),
          },
        }),
    }

    const res = await reapExpiredLeases(
      mockDb as unknown as Parameters<typeof reapExpiredLeases>[0],
      new Date()
    )
    expect(res).toEqual({ reapedRuns: 0, reapedItems: 0 })
  })

  it("reapExpiredLeases splits items into failed vs retry_wait according to attempt ceiling", async () => {
    const updatedFailedCalls: Array<{
      where: { id: { in?: string[] } }
      data: { status: string; errorCode?: string; finishedAt?: Date }
    }> = []
    const updatedRetryCalls: Array<{
      where: { id: string }
      data: {
        status: string
        nextAttemptAt: Date
        errorCode?: string
        errorMessage?: string
      }
    }> = []

    const mockDb = {
      $transaction: async (cb: (tx: unknown) => Promise<unknown>) =>
        cb({
          crawlWorkItem: {
            findMany: async () => [
              { id: "item-retry-1", attempt: 1, maxAttempts: 3 },
              { id: "item-retry-2", attempt: 2, maxAttempts: 3 },
              { id: "item-failed-3", attempt: 3, maxAttempts: 3 },
              { id: "item-failed-4", attempt: 4, maxAttempts: 3 },
            ],
            updateMany: async (args: {
              where: { id: { in?: string[] } | string }
              data: {
                status: string
                errorCode?: string
                errorMessage?: string
                finishedAt?: Date
                nextAttemptAt?: Date
              }
            }) => {
              if (args.data.status === "failed") {
                updatedFailedCalls.push(args as {
                  where: { id: { in?: string[] } }
                  data: { status: string; errorCode?: string; finishedAt?: Date }
                })
                const whereIn = (args.where as { id: { in?: string[] } }).id.in
                return { count: whereIn ? whereIn.length : 1 }
              }
              if (args.data.status === "retry_wait") {
                updatedRetryCalls.push(args as {
                  where: { id: string }
                  data: {
                    status: string
                    nextAttemptAt: Date
                    errorCode?: string
                    errorMessage?: string
                  }
                })
                return { count: 1 }
              }
              return { count: 0 }
            },
          },
          crawlSourceRun: {
            findMany: async () => [
              { id: "run-1", batchId: "batch-1" },
              { id: "run-2", batchId: "batch-1" },
            ],
            updateMany: async () => ({ count: 2 }),
          },
          crawlBatch: {
            update: async () => ({}),
          },
        }),
    }

    const cutoff = new Date("2026-11-11T14:00:00Z")
    const res = await reapExpiredLeases(
      mockDb as unknown as Parameters<typeof reapExpiredLeases>[0],
      cutoff
    )

    expect(res.reapedRuns).toBe(2)
    expect(res.reapedItems).toBe(4)

    expect(updatedFailedCalls).toHaveLength(1)
    expect(updatedFailedCalls[0].where.id.in).toEqual(["item-failed-3", "item-failed-4"])
    expect(updatedFailedCalls[0].data.errorCode).toBe("LEASE_EXPIRED_MAX_ATTEMPTS")
    expect(updatedFailedCalls[0].data.finishedAt).toEqual(cutoff)

    expect(updatedRetryCalls).toHaveLength(2)
    expect(updatedRetryCalls[0].data.status).toBe("retry_wait")
    expect(updatedRetryCalls[0].data.errorCode).toBe("LEASE_EXPIRED")
    expect(updatedRetryCalls[0].data.nextAttemptAt.getTime()).toBeGreaterThanOrEqual(
      cutoff.getTime() + 5_000
    )
  })

  it("reapExpiredLeases rolls up batch status so it cannot remain running indefinitely after run reap", async () => {
    const batchUpdates: Array<{
      where: { id: string }
      data: { status: string; finishedAt?: Date }
    }> = []

    const sourceRunFindMany = async (args?: { where?: { batchId?: string } }) => {
      if (args?.where?.batchId === "batch-stalled-1") {
        return [{ status: "failed" }]
      }
      return [{ id: "run-stalled-1", batchId: "batch-stalled-1" }]
    }
    const batchUpdate = async (args: {
      where: { id: string }
      data: { status: string; finishedAt?: Date }
    }) => {
      batchUpdates.push(args)
      return args
    }

    const mockDb = {
      crawlSourceRun: {
        findMany: sourceRunFindMany,
      },
      crawlBatch: {
        update: batchUpdate,
      },
      $transaction: async (cb: (tx: unknown) => Promise<unknown>) =>
        cb({
          crawlWorkItem: {
            findMany: async () => [],
            updateMany: async () => ({ count: 0 }),
          },
          crawlSourceRun: {
            findMany: sourceRunFindMany,
            updateMany: async () => ({ count: 1 }),
          },
          crawlBatch: {
            update: batchUpdate,
          },
        }),
    }

    const cutoff = new Date("2026-11-14T10:00:00Z")
    const res = await reapExpiredLeases(
      mockDb as unknown as Parameters<typeof reapExpiredLeases>[0],
      cutoff
    )

    expect(res.reapedRuns).toBe(1)
    expect(batchUpdates).toHaveLength(1)
    expect(batchUpdates[0].where.id).toBe("batch-stalled-1")
    expect(batchUpdates[0].data.status).toBe("failed")
    expect(batchUpdates[0].data.finishedAt).toBeInstanceOf(Date)
  })

  it("reapExpiredLeases transitions queued batch to running state if runs are still pending", async () => {
    const batchUpdates: Array<{
      where: { id: string }
      data: { status: string; finishedAt?: Date }
    }> = []

    const multiRunFindMany = async (args?: { where?: { batchId?: string } }) => {
      if (args?.where?.batchId === "batch-multi-run") {
        return [{ status: "failed" }, { status: "running" }]
      }
      return [{ id: "run-multi-1", batchId: "batch-multi-run" }]
    }
    const multiBatchUpdate = async (args: {
      where: { id: string }
      data: { status: string; finishedAt?: Date }
    }) => {
      batchUpdates.push(args)
      return args
    }

    const mockDb = {
      crawlSourceRun: {
        findMany: multiRunFindMany,
      },
      crawlBatch: {
        findUnique: async () => ({ status: "queued" }),
        update: multiBatchUpdate,
      },
      $transaction: async (cb: (tx: unknown) => Promise<unknown>) =>
        cb({
          crawlWorkItem: {
            findMany: async () => [],
            updateMany: async () => ({ count: 0 }),
          },
          crawlSourceRun: {
            findMany: multiRunFindMany,
            updateMany: async () => ({ count: 1 }),
          },
          crawlBatch: {
            findUnique: async () => ({ status: "queued" }),
            update: multiBatchUpdate,
          },
        }),
    }

    const cutoff = new Date("2026-11-14T10:00:00Z")
    const res = await reapExpiredLeases(
      mockDb as unknown as Parameters<typeof reapExpiredLeases>[0],
      cutoff
    )

    expect(res.reapedRuns).toBe(1)
    expect(batchUpdates).toHaveLength(1)
    expect(batchUpdates[0].where.id).toBe("batch-multi-run")
    expect(batchUpdates[0].data.status).toBe("running")
    expect(batchUpdates[0].data.finishedAt).toBeUndefined()
  })

  it("reapExpiredLeases does not update or dispatch events for running batch when runs are still pending", async () => {
    const batchUpdates: Array<{
      where: { id: string }
      data: { status: string; finishedAt?: Date }
    }> = []

    const multiRunFindMany = async (args?: { where?: { batchId?: string } }) => {
      if (args?.where?.batchId === "batch-already-running") {
        return [{ status: "failed" }, { status: "running" }]
      }
      return [{ id: "run-multi-1", batchId: "batch-already-running" }]
    }
    const multiBatchUpdate = async (args: {
      where: { id: string }
      data: { status: string; finishedAt?: Date }
    }) => {
      batchUpdates.push(args)
      return args
    }

    const hub = getRealtimeHub()
    const receivedEvents: unknown[] = []
    const unsub = hub.subscribe("crawl_batch", "batch-already-running", (e) => {
      receivedEvents.push(e)
    })

    try {
      const mockDb = {
        crawlSourceRun: {
          findMany: multiRunFindMany,
        },
        crawlBatch: {
          findUnique: async () => ({ status: "running" }),
          update: multiBatchUpdate,
        },
        $transaction: async (cb: (tx: unknown) => Promise<unknown>) =>
          cb({
            crawlWorkItem: {
              findMany: async () => [],
              updateMany: async () => ({ count: 0 }),
            },
            crawlSourceRun: {
              findMany: multiRunFindMany,
              updateMany: async () => ({ count: 1 }),
            },
            crawlBatch: {
              findUnique: async () => ({ status: "running" }),
              update: multiBatchUpdate,
            },
          }),
      }

      const cutoff = new Date("2026-11-14T10:00:00Z")
      const res = await reapExpiredLeases(
        mockDb as unknown as Parameters<typeof reapExpiredLeases>[0],
        cutoff
      )

      expect(res.reapedRuns).toBe(1)
      // Batch is already running -> no DB update to crawlBatch!
      expect(batchUpdates).toHaveLength(0)
      // No duplicate status_change event dispatched!
      expect(receivedEvents).toHaveLength(0)
    } finally {
      unsub()
    }
  })

  it("heartbeatWorkItem renews work item lease when token matches and rejects on mismatch", async () => {
    let updatedWhere: unknown = null
    let updatedData: unknown = null

    const mockDb = {
      crawlWorkItem: {
        updateMany: async (args: { where: unknown; data: unknown }) => {
          updatedWhere = args.where
          updatedData = args.data
          const whereObj = args.where as { leaseToken: string }
          if (whereObj.leaseToken === "valid-token") {
            return { count: 1 }
          }
          return { count: 0 }
        },
      },
    }

    const now = new Date("2026-11-14T10:00:00Z")
    const ok = await heartbeatWorkItem(
      mockDb as unknown as Parameters<typeof heartbeatWorkItem>[0],
      "item-123",
      "valid-token",
      45_000,
      now
    )
    expect(ok).toBe(true)
    expect((updatedWhere as { id: string; status: string; leaseToken: string; leaseExpiresAt?: unknown })).toEqual({
      id: "item-123",
      status: "running",
      leaseToken: "valid-token",
      leaseExpiresAt: { gte: now },
    })
    expect((updatedData as { leaseExpiresAt: Date; updatedAt: Date }).leaseExpiresAt.getTime()).toBe(
      now.getTime() + 45_000
    )

    const rejected = await heartbeatWorkItem(
      mockDb as unknown as Parameters<typeof heartbeatWorkItem>[0],
      "item-123",
      "stale-token",
      45_000,
      now
    )
    expect(rejected).toBe(false)
  })

  it("reapExpiredLeases does not swallow crawlBatch.update errors, causing transaction failure for retry", async () => {
    const mockDb = {
      $transaction: async (cb: (tx: unknown) => Promise<unknown>) =>
        cb({
          crawlWorkItem: {
            findMany: async () => [],
            updateMany: async () => ({ count: 0 }),
          },
          crawlSourceRun: {
            findMany: async (args?: { where?: { batchId?: string } }) => {
              if (args?.where?.batchId) return [{ status: "failed" }]
              return [{ id: "run-fail-1", batchId: "batch-fail-1" }]
            },
            updateMany: async () => ({ count: 1 }),
          },
          crawlBatch: {
            update: async () => {
              throw new Error("DB deadlock on crawlBatch update")
            },
          },
        }),
    }

    await expect(
      reapExpiredLeases(
        mockDb as unknown as Parameters<typeof reapExpiredLeases>[0],
        new Date()
      )
    ).rejects.toThrow("DB deadlock on crawlBatch update")
  })

  it("heartbeatWorkItem rejects renewal if lease has expired even before reaper runs", async () => {
    const mockDb = {
      crawlWorkItem: {
        updateMany: async (args: { where: { leaseExpiresAt?: { gte?: Date } } }) => {
          if (args.where.leaseExpiresAt?.gte) {
            return { count: 0 }
          }
          return { count: 1 }
        },
      },
    }

    const now = new Date("2026-11-14T12:00:00Z")
    const res = await heartbeatWorkItem(
      mockDb as unknown as Parameters<typeof heartbeatWorkItem>[0],
      "item-expired-1",
      "valid-token",
      60_000,
      now
    )
    expect(res).toBe(false)
  })

  it("reapExpiredLeases does not dispatch SSE events if transaction rolls back", async () => {
    const hub = getRealtimeHub()
    const receivedEvents: unknown[] = []
    const unsub = hub.subscribe("crawl_batch", "batch-rollback-test", (evt) => {
      receivedEvents.push(evt)
    })

    try {
      const mockDb = {
        crawlSourceRun: {
          findMany: async () => [{ id: "run-1", batchId: "batch-rollback-test" }],
        },
        crawlBatch: {
          findUnique: async () => ({ status: "running" }),
          update: async () => {
            throw new Error("DB deadlock on crawlBatch update")
          },
        },
        $transaction: async (cb: (tx: unknown) => Promise<unknown>) =>
          cb({
            crawlWorkItem: {
              findMany: async () => [],
              updateMany: async () => ({ count: 0 }),
            },
            crawlSourceRun: {
              findMany: async (args?: { where?: { batchId?: string } }) => {
                if (args?.where?.batchId) return [{ status: "failed" }]
                return [{ id: "run-1", batchId: "batch-rollback-test" }]
              },
              updateMany: async () => ({ count: 1 }),
            },
            crawlBatch: {
              findUnique: async () => ({ status: "running" }),
              update: async () => {
                throw new Error("DB deadlock on crawlBatch update")
              },
            },
          }),
      }

      await expect(
        reapExpiredLeases(
          mockDb as unknown as Parameters<typeof reapExpiredLeases>[0],
          new Date()
        )
      ).rejects.toThrow("DB deadlock on crawlBatch update")

      // Verification: Zero SSE events dispatched because transaction rolled back!
      expect(receivedEvents).toHaveLength(0)
    } finally {
      unsub()
    }
  })

  it("rollupBatchStatus dispatches terminal event exactly once and skips re-dispatch if already terminal", async () => {
    const hub = getRealtimeHub()
    const receivedEvents: unknown[] = []
    const batchId = "batch-terminal-once-test"
    const unsub = hub.subscribe("crawl_batch", batchId, (evt) => {
      receivedEvents.push(evt)
    })

    let currentBatchStatus = "running"
    const mockDb = {
      crawlSourceRun: {
        findMany: async () => [{ status: "succeeded" }],
      },
      crawlBatch: {
        findUnique: async () => ({ status: currentBatchStatus }),
        update: async (args: { data: { status: string } }) => {
          currentBatchStatus = args.data.status
          return args
        },
      },
    }

    try {
      // First call: status transitions from "running" to "succeeded" -> dispatches exactly once
      const res1 = await rollupBatchStatus(
        mockDb as unknown as Parameters<typeof rollupBatchStatus>[0],
        batchId
      )
      expect(res1.updated).toBe(true)
      expect(res1.newStatus).toBe("succeeded")
      expect(receivedEvents).toHaveLength(1)
      expect((receivedEvents[0] as { eventType: string }).eventType).toBe("completed")

      // Second call: batch is already "succeeded" in DB -> must NOT dispatch again!
      const res2 = await rollupBatchStatus(
        mockDb as unknown as Parameters<typeof rollupBatchStatus>[0],
        batchId
      )
      expect(res2.updated).toBe(false)
      expect(res2.newStatus).toBe("succeeded")
      // Still only 1 event received (no duplicate terminal event)
      expect(receivedEvents).toHaveLength(1)
    } finally {
      unsub()
    }
  })
})

const hasTestDb = Boolean(process.env.DATABASE_URL_TEST)
const suitePrefix = `queue-test-${randomUUID()}`

describe.skipIf(!hasTestDb)("Queue: Integration Tests (PostgreSQL)", () => {
  let sourceId: string

  beforeAll(async () => {
    await ensurePromptSources(prisma)
    const source = await prisma.promptSource.findUnique({
      where: { key: "prompthero" },
    })
    if (!source) throw new Error("Missing promptSource prompthero")
    sourceId = source.id
  })

  afterEach(async () => {
    await prisma.crawlWorkItem.deleteMany({
      where: { itemKey: { startsWith: suitePrefix } },
    })
    await prisma.crawlBatch.deleteMany({
      where: { idempotencyKey: { startsWith: suitePrefix } },
    })
  })

  afterAll(async () => {
    await prisma.$disconnect()
  })

  it("claimWorkItems claims ready items with valid run lease, rejects expired runs or mismatched tokens", async () => {
    const batch = await createCrawlBatchWithRuns(prisma, {
      mode: "check_new",
      triggerType: "manual",
      sourceIds: [sourceId],
      idempotencyKey: `${suitePrefix}-b1`,
    })
    expect(batch.status).toBe("created")
    if (batch.status !== "created") return
    const runId = batch.sourceRunIds[0]!

    const lease = await acquireSourceRunLease(prisma, {
      sourceRunId: runId,
      workerId: `${suitePrefix}-worker-1`,
      leaseDurationMs: 60_000,
    })
    expect(lease.acquired).toBe(true)
    if (!lease.acquired) return

    await enqueueCrawlWorkItems(prisma, runId, [
      {
        itemKey: `${suitePrefix}-item-1`,
        operation: "fetch_detail",
        maxAttempts: 3,
      },
      {
        itemKey: `${suitePrefix}-item-2`,
        operation: "fetch_detail",
        maxAttempts: 3,
      },
    ])

    // Claim with valid lease and matching token
    const claimed = await claimWorkItems(prisma, {
      sourceRunId: runId,
      expectedSourceRunLeaseToken: lease.leaseToken,
      limit: 1,
    })
    expect(claimed).toHaveLength(1)
    expect([
      `${suitePrefix}-item-1`,
      `${suitePrefix}-item-2`,
    ]).toContain(claimed[0]!.itemKey)
    expect(claimed[0]!.attempt).toBe(1)
    expect(claimed[0]!.leaseToken).toBeDefined()

    // Claim with mismatched fencing token is rejected
    const rejectedByToken = await claimWorkItems(prisma, {
      sourceRunId: runId,
      expectedSourceRunLeaseToken: "wrong-fencing-token",
      limit: 1,
    })
    expect(rejectedByToken).toHaveLength(0)

    // Expire the run lease in DB
    await prisma.crawlSourceRun.update({
      where: { id: runId },
      data: { leaseExpiresAt: new Date(Date.now() - 30_000) },
    })

    // Claim when parent run lease has expired is rejected
    const rejectedByExpiry = await claimWorkItems(prisma, {
      sourceRunId: runId,
      expectedSourceRunLeaseToken: lease.leaseToken,
      limit: 1,
    })
    expect(rejectedByExpiry).toHaveLength(0)
  })

  it("heartbeatRun extends lease with matching token and rejects stale token", async () => {
    const batch = await createCrawlBatchWithRuns(prisma, {
      mode: "check_new",
      triggerType: "manual",
      sourceIds: [sourceId],
      idempotencyKey: `${suitePrefix}-b2`,
    })
    expect(batch.status).toBe("created")
    if (batch.status !== "created") return
    const runId = batch.sourceRunIds[0]!

    const lease = await acquireSourceRunLease(prisma, {
      sourceRunId: runId,
      workerId: `${suitePrefix}-worker-hb`,
      leaseDurationMs: 10_000,
    })
    expect(lease.acquired).toBe(true)
    if (!lease.acquired) return

    const now = new Date()
    const renewed = await heartbeatRun(prisma, runId, lease.leaseToken, 45_000, now)
    expect(renewed).toBe(true)

    const updatedRun = await prisma.crawlSourceRun.findUnique({
      where: { id: runId },
      select: { heartbeatAt: true, leaseExpiresAt: true },
    })
    expect(updatedRun?.heartbeatAt).toBeDefined()
    expect(updatedRun?.leaseExpiresAt?.getTime()).toBe(now.getTime() + 45_000)

    // Stale token rejected
    const staleResult = await heartbeatRun(prisma, runId, "stale-token-xyz", 45_000, now)
    expect(staleResult).toBe(false)

    // Default duration (omitted) defaults to 60,000ms
    const defaultRenewed = await heartbeatRun(prisma, runId, lease.leaseToken, undefined, now)
    expect(defaultRenewed).toBe(true)
    const runDefaultDuration = await prisma.crawlSourceRun.findUnique({
      where: { id: runId },
      select: { leaseExpiresAt: true },
    })
    expect(runDefaultDuration?.leaseExpiresAt?.getTime()).toBe(now.getTime() + 60_000)

    // Terminal run (failed) rejected
    await prisma.crawlSourceRun.update({
      where: { id: runId },
      data: { status: "failed" },
    })
    const terminalResult = await heartbeatRun(prisma, runId, lease.leaseToken, 45_000, now)
    expect(terminalResult).toBe(false)
  })

  it("reapExpiredLeases recovers expired items and runs, transitioning to failed when reaching attempt ceiling", async () => {
    const batch = await createCrawlBatchWithRuns(prisma, {
      mode: "check_new",
      triggerType: "manual",
      sourceIds: [sourceId],
      idempotencyKey: `${suitePrefix}-b3`,
    })
    expect(batch.status).toBe("created")
    if (batch.status !== "created") return
    const runId = batch.sourceRunIds[0]!

    const pastDate = new Date(Date.now() - 120_000)
    const futureDate = new Date(Date.now() + 120_000)

    // Set run to running with expired lease
    await prisma.crawlSourceRun.update({
      where: { id: runId },
      data: {
        status: "running",
        leaseToken: "expired-run-lease",
        leaseExpiresAt: pastDate,
      },
    })

    // Create 3 items:
    // Item 1: attempt 1 / maxAttempts 3 (under ceiling -> retry_wait)
    // Item 2: attempt 3 / maxAttempts 3 (at ceiling -> failed)
    // Item 3: attempt 1 / maxAttempts 3 (active unexpired lease -> untouched)
    const itemUnder = await prisma.crawlWorkItem.create({
      data: {
        sourceRunId: runId,
        itemKey: `${suitePrefix}-item-under`,
        operation: "fetch_detail",
        status: "running",
        attempt: 1,
        maxAttempts: 3,
        leaseToken: "lease-item-1",
        leaseExpiresAt: pastDate,
      },
    })

    const itemAtCeiling = await prisma.crawlWorkItem.create({
      data: {
        sourceRunId: runId,
        itemKey: `${suitePrefix}-item-ceiling`,
        operation: "fetch_detail",
        status: "running",
        attempt: 3,
        maxAttempts: 3,
        leaseToken: "lease-item-2",
        leaseExpiresAt: pastDate,
      },
    })

    const itemActive = await prisma.crawlWorkItem.create({
      data: {
        sourceRunId: runId,
        itemKey: `${suitePrefix}-item-active`,
        operation: "fetch_detail",
        status: "running",
        attempt: 1,
        maxAttempts: 3,
        leaseToken: "lease-item-active",
        leaseExpiresAt: futureDate,
      },
    })

    const now = new Date()
    const reapRes = await reapExpiredLeases(prisma, now)

    expect(reapRes.reapedRuns).toBeGreaterThanOrEqual(1)
    expect(reapRes.reapedItems).toBeGreaterThanOrEqual(2)

    // Verify itemUnder transitioned to retry_wait with backoff
    const itemUnderDb = await prisma.crawlWorkItem.findUnique({
      where: { id: itemUnder.id },
    })
    expect(itemUnderDb?.status).toBe("retry_wait")
    expect(itemUnderDb?.errorCode).toBe("LEASE_EXPIRED")
    expect(itemUnderDb?.leaseToken).toBeNull()
    expect(itemUnderDb?.leaseExpiresAt).toBeNull()
    expect(itemUnderDb?.nextAttemptAt.getTime()).toBeGreaterThanOrEqual(
      now.getTime() + 5_000
    )

    // Verify itemAtCeiling transitioned to failed
    const itemCeilingDb = await prisma.crawlWorkItem.findUnique({
      where: { id: itemAtCeiling.id },
    })
    expect(itemCeilingDb?.status).toBe("failed")
    expect(itemCeilingDb?.errorCode).toBe("LEASE_EXPIRED_MAX_ATTEMPTS")
    expect(itemCeilingDb?.leaseToken).toBeNull()
    expect(itemCeilingDb?.leaseExpiresAt).toBeNull()
    expect(itemCeilingDb?.finishedAt).toBeDefined()

    // Verify itemActive was NOT reaped
    const itemActiveDb = await prisma.crawlWorkItem.findUnique({
      where: { id: itemActive.id },
    })
    expect(itemActiveDb?.status).toBe("running")
    expect(itemActiveDb?.leaseToken).toBe("lease-item-active")

    // Verify expired run was transitioned to failed
    const runDb = await prisma.crawlSourceRun.findUnique({
      where: { id: runId },
    })
    expect(runDb?.status).toBe("failed")
    expect(runDb?.errorCode).toBe("LEASE_EXPIRED")
    expect(runDb?.leaseToken).toBeNull()
    expect(runDb?.leaseExpiresAt).toBeNull()
    expect(runDb?.finishedAt).toBeDefined()

    // Verify batch was rolled up atomically to failed and finishedAt was set
    const batchDb = await prisma.crawlBatch.findUnique({
      where: { id: batch.batchId },
    })
    expect(batchDb?.status).toBe("failed")
    expect(batchDb?.finishedAt).toBeDefined()
  })

  it("heartbeatWorkItem and completeCrawlWorkItem reject items whose lease expired even before reaper runs in PostgreSQL", async () => {
    const batch = await createCrawlBatchWithRuns(prisma, {
      mode: "check_new",
      triggerType: "manual",
      sourceIds: [sourceId],
      idempotencyKey: `${suitePrefix}-b-fencing-expiry`,
    })
    expect(batch.status).toBe("created")
    if (batch.status !== "created") return
    const runId = batch.sourceRunIds[0]!

    const lease = await acquireSourceRunLease(prisma, {
      sourceRunId: runId,
      workerId: `${suitePrefix}-worker-expiry`,
      leaseDurationMs: 60_000,
    })
    expect(lease.acquired).toBe(true)
    if (!lease.acquired) return

    await enqueueCrawlWorkItems(prisma, runId, [
      {
        itemKey: `${suitePrefix}-item-pre-reap-expired`,
        operation: "download_media",
        maxAttempts: 3,
      },
    ])

    const claimed = await claimWorkItems(prisma, {
      sourceRunId: runId,
      expectedSourceRunLeaseToken: lease.leaseToken,
      limit: 1,
    })
    expect(claimed).toHaveLength(1)
    const claimedItem = claimed[0]!

    // Force item lease to be expired in the past, but DO NOT run reaper yet
    const pastDate = new Date(Date.now() - 10_000)
    await prisma.crawlWorkItem.update({
      where: { id: claimedItem.id },
      data: { leaseExpiresAt: pastDate },
    })

    // Verify the item is still in 'running' status (reaper has not touched it)
    const itemBefore = await prisma.crawlWorkItem.findUnique({
      where: { id: claimedItem.id },
    })
    expect(itemBefore?.status).toBe("running")
    expect(itemBefore?.leaseToken).toBe(claimedItem.leaseToken)

    const now = new Date()

    // 1. heartbeatWorkItem MUST reject because leaseExpiresAt < now
    const hbResult = await heartbeatWorkItem(
      prisma,
      claimedItem.id,
      claimedItem.leaseToken,
      60_000,
      now
    )
    expect(hbResult).toBe(false)

    // 2. completeCrawlWorkItem MUST reject because leaseExpiresAt < now
    const completeResult = await completeCrawlWorkItem(prisma, {
      workItemId: claimedItem.id,
      leaseToken: claimedItem.leaseToken,
      status: "succeeded",
      now,
    })
    expect(completeResult.updated).toBe(false)

    // 3. Verify item in DB was NOT marked succeeded
    const itemAfter = await prisma.crawlWorkItem.findUnique({
      where: { id: claimedItem.id },
    })
    expect(itemAfter?.status).toBe("running")
  })

  it("reapExpiredLeases reconciles stalled running batches whose runs are already finished", async () => {
    const batch = await createCrawlBatchWithRuns(prisma, {
      mode: "check_new",
      triggerType: "manual",
      sourceIds: [sourceId],
      idempotencyKey: `${suitePrefix}-b-reconcile`,
    })
    expect(batch.status).toBe("created")
    if (batch.status !== "created") return
    const runId = batch.sourceRunIds[0]!

    // Mark the run as failed, but leave the batch as 'running' (simulating past failure to update batch)
    await prisma.crawlSourceRun.update({
      where: { id: runId },
      data: {
        status: "failed",
        errorCode: "MANUAL_FAIL",
        finishedAt: new Date(),
      },
    })
    await prisma.crawlBatch.update({
      where: { id: batch.batchId },
      data: { status: "running", finishedAt: null },
    })

    // Run reaper: reconciliation should detect the running batch with all terminal runs and roll it up
    await reapExpiredLeases(prisma, new Date())

    const batchAfter = await prisma.crawlBatch.findUnique({
      where: { id: batch.batchId },
    })
    expect(batchAfter?.status).toBe("failed")
    expect(batchAfter?.finishedAt).toBeDefined()
  })

  it("reapExpiredLeases does not update or dispatch events for active running batches across multiple poll cycles", async () => {
    const hub = getRealtimeHub()
    const receivedEvents: unknown[] = []
    const now = new Date("2026-11-14T12:00:00Z")

    const created = await createCrawlBatchWithRuns(prisma, {
      mode: "check_new",
      triggerType: "manual",
      sourceIds: [sourceId],
      idempotencyKey: `${suitePrefix}-b-no-dup-poll`,
    })
    expect(created.status).toBe("created")
    if (created.status !== "created") return
    const batchId = created.batchId

    // Set batch to running and its run to running with a valid active lease in future
    await prisma.crawlBatch.update({
      where: { id: batchId },
      data: { status: "running" },
    })
    await prisma.crawlSourceRun.updateMany({
      where: { batchId },
      data: {
        status: "running",
        leaseExpiresAt: new Date(now.getTime() + 120_000), // lease valid for next 2 minutes
        leaseToken: "active-poll-token",
      },
    })

    const initialBatch = await prisma.crawlBatch.findUniqueOrThrow({
      where: { id: batchId },
      select: { status: true, updatedAt: true },
    })

    const unsub = hub.subscribe("crawl_batch", batchId, (evt) => {
      receivedEvents.push(evt)
    })

    try {
      // Simulate 3 consecutive 5-second polling reaper cycles
      for (let i = 0; i < 3; i++) {
        const reapTime = new Date(now.getTime() + i * 5_000)
        await reapExpiredLeases(prisma, reapTime)
      }

      // Verify batch remains running
      const finalBatch = await prisma.crawlBatch.findUniqueOrThrow({
        where: { id: batchId },
        select: { status: true, updatedAt: true },
      })
      expect(finalBatch.status).toBe("running")
      expect(finalBatch.updatedAt.getTime()).toBe(initialBatch.updatedAt.getTime())

      // Verify ZERO events were dispatched during repeated polling!
      expect(receivedEvents).toHaveLength(0)
    } finally {
      unsub()
    }
  })

  it("reapExpiredLeases excludes empty running batches and fairly reconciles >20 stalled batches across multiple cycles without starvation", async () => {
    const emptyBatchIds: string[] = []
    const validBatchIds: string[] = []
    const now = new Date("2026-11-14T14:00:00Z")

    try {
      // 1. Create 5 empty running batches without any source runs (older createdAt)
      for (let i = 0; i < 5; i++) {
        const b = await prisma.crawlBatch.create({
          data: {
            mode: "check_new",
            triggerType: "manual",
            status: "running",
            idempotencyKey: `${suitePrefix}-empty-${i}-${randomUUID()}`,
            createdAt: new Date(now.getTime() - 200_000 + i * 1_000),
          },
        })
        emptyBatchIds.push(b.id)
      }

      // 2. Create 25 valid batches whose runs are all completed, but batches stalled in 'running'
      for (let i = 0; i < 25; i++) {
        const created = await createCrawlBatchWithRuns(prisma, {
          mode: "check_new",
          triggerType: "manual",
          sourceIds: [sourceId],
          idempotencyKey: `${suitePrefix}-stalled-25-${i}-${randomUUID()}`,
        })
        expect(created.status).toBe("created")
        if (created.status !== "created") continue
        const bId = created.batchId
        validBatchIds.push(bId)

        // Run is terminal
        await prisma.crawlSourceRun.updateMany({
          where: { batchId: bId },
          data: {
            status: i % 2 === 0 ? "succeeded" : "failed",
            finishedAt: new Date(now.getTime() - 50_000),
            leaseToken: null,
            leaseExpiresAt: null,
          },
        })

        // Batch stalled in running, createdAt strictly ordered for FIFO fairness
        await prisma.crawlBatch.update({
          where: { id: bId },
          data: {
            status: "running",
            finishedAt: null,
            createdAt: new Date(now.getTime() - 100_000 + i * 1_000),
          },
        })
      }

      expect(validBatchIds).toHaveLength(25)

      // Verify before reap: all 5 empty + 25 valid batches are 'running'
      const emptyBefore = await prisma.crawlBatch.findMany({
        where: { id: { in: emptyBatchIds } },
        select: { status: true },
      })
      expect(emptyBefore.every((b) => b.status === "running")).toBe(true)

      const validBefore = await prisma.crawlBatch.findMany({
        where: { id: { in: validBatchIds } },
        select: { status: true },
      })
      expect(validBefore.every((b) => b.status === "running")).toBe(true)

      // -------------------------------------------------------------
      // REAP CYCLE 1:
      // Empty batches MUST be skipped by `sourceRuns: { some: {} }`.
      // Exactly 20 oldest valid batches must be reconciled (due to take: 20).
      // 5 remaining valid batches remain 'running'.
      // -------------------------------------------------------------
      await reapExpiredLeases(prisma, now)

      // Empty batches still untouched (running)
      const emptyAfterCycle1 = await prisma.crawlBatch.findMany({
        where: { id: { in: emptyBatchIds } },
        select: { status: true },
      })
      expect(emptyAfterCycle1.every((b) => b.status === "running")).toBe(true)

      // First 20 valid batches should now be terminal
      const first20 = validBatchIds.slice(0, 20)
      const first20Batches = await prisma.crawlBatch.findMany({
        where: { id: { in: first20 } },
        select: { status: true },
      })
      expect(first20Batches.every((b) => ["succeeded", "failed"].includes(b.status))).toBe(true)

      // Last 5 valid batches should still be running (waiting for next cycle)
      const last5 = validBatchIds.slice(20)
      const last5BatchesCycle1 = await prisma.crawlBatch.findMany({
        where: { id: { in: last5 } },
        select: { status: true },
      })
      expect(last5BatchesCycle1.every((b) => b.status === "running")).toBe(true)

      // -------------------------------------------------------------
      // REAP CYCLE 2:
      // The remaining 5 valid batches are now reconciled.
      // -------------------------------------------------------------
      await reapExpiredLeases(prisma, new Date(now.getTime() + 5_000))

      // Now all 25 valid batches are terminal
      const allValidAfterCycle2 = await prisma.crawlBatch.findMany({
        where: { id: { in: validBatchIds } },
        select: { status: true },
      })
      expect(allValidAfterCycle2.every((b) => ["succeeded", "failed"].includes(b.status))).toBe(true)

      // Empty batches still remain running and never starved the queue
      const emptyAfterCycle2 = await prisma.crawlBatch.findMany({
        where: { id: { in: emptyBatchIds } },
        select: { status: true },
      })
      expect(emptyAfterCycle2.every((b) => b.status === "running")).toBe(true)
    } finally {
      // Cleanup test batches
      if (validBatchIds.length > 0) {
        await prisma.crawlSourceRun.deleteMany({
          where: { batchId: { in: validBatchIds } },
        })
        await prisma.crawlBatch.deleteMany({
          where: { id: { in: validBatchIds } },
        })
      }
      if (emptyBatchIds.length > 0) {
        await prisma.crawlBatch.deleteMany({
          where: { id: { in: emptyBatchIds } },
        })
      }
    }
  })
})
