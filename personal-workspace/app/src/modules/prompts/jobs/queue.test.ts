import { randomUUID } from "node:crypto"
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest"

import { prisma } from "@/server/db"

import {
  acquireSourceRunLease,
  createCrawlBatchWithRuns,
  enqueueCrawlWorkItems,
} from "../data/crawl-repo"
import { ensurePromptSources } from "../data/sources"
import {
  calcRetryBackoff,
  claimWorkItems,
  heartbeatRun,
  MAX_JITTER_MS,
  reapExpiredLeases,
} from "./queue"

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
            updateMany: async () => ({ count: 2 }),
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
  })
})
