import "server-only"

import { Prisma, type PrismaClient } from "@/generated/prisma/client"

import { notifyPipelineEvent } from "@/modules/realtime/postgres-notifier"
import { getRealtimeHub } from "@/modules/realtime/event-hub"
import {
  claimCrawlWorkItems,
  heartbeatWorkItem as heartbeatWorkItemRepo,
  updateSourceRunWithFencing,
  type ClaimCrawlWorkItemsInput,
  type ClaimedWorkItemRow,
} from "../data/crawl-repo"
import { rollupBatchStatus, type RollupBatchSignal } from "./runner"

export const DEFAULT_MAX_ATTEMPTS = 3
export const MAX_RETRY_BACKOFF_MS = 60_000
export const BASE_RETRY_BACKOFF_MS = 5_000
export const MAX_JITTER_MS = 1_000

export type ClaimWorkItemsInput = ClaimCrawlWorkItemsInput
export type ClaimedWorkItem = ClaimedWorkItemRow

export type ReapExpiredLeasesResult = {
  reapedRuns: number
  reapedItems: number
}

/**
 * Claims ready work items non-blockingly using PostgreSQL `FOR UPDATE SKIP LOCKED`.
 *
 * Reuses `claimCrawlWorkItems` from `../data/crawl-repo`, enforcing:
 * - Parent source run must be in 'running' status with an unexpired lease.
 * - Parent source run fencing token matches `expectedSourceRunLeaseToken` (if supplied).
 * - Retry attempt ceiling (`attempt < maxAttempts`), reaping any stale items that
 *   reached `maxAttempts` to terminal 'failed' status with `LEASE_EXPIRED_MAX_ATTEMPTS`.
 */
export async function claimWorkItems(
  db: PrismaClient,
  input: ClaimWorkItemsInput = {}
): Promise<ClaimedWorkItem[]> {
  return await claimCrawlWorkItems(db, input)
}

/**
 * Calculates the next attempt timestamp for a failed/retried item.
 *
 * If `retryAfterMs` is provided (e.g. from rate-limit or HTTP 429 response headers),
 * it schedules next attempt at `now + retryAfterMs` (clamped >= 0) without jitter.
 *
 * Otherwise, applies truncated exponential backoff with additive jitter:
 *   now + min(60_000, 5_000 * 2^(attempt - 1)) + jitter(0..1000ms)
 * Default maximum attempts ceiling across the pipeline is 3.
 */
export function calcRetryBackoff(
  attempt: number,
  retryAfterMs?: number | null,
  now?: Date
): Date {
  const baseTime = (now ?? new Date()).getTime()

  if (typeof retryAfterMs === "number" && !Number.isNaN(retryAfterMs)) {
    const delay = Math.max(0, retryAfterMs)
    return new Date(baseTime + delay)
  }

  const exp = Math.max(0, attempt - 1)
  const baseDelay = Math.min(
    MAX_RETRY_BACKOFF_MS,
    BASE_RETRY_BACKOFF_MS * Math.pow(2, exp)
  )
  const jitter = Math.floor(Math.random() * (MAX_JITTER_MS + 1))
  return new Date(baseTime + baseDelay + jitter)
}

/**
 * Extends lease expiration and updates `heartbeatAt` for an active crawl source run.
 * Strictly verifies the worker's `leaseToken` using `updateSourceRunWithFencing`.
 *
 * Returns `true` if the heartbeat and lease renewal was successfully applied.
 * Returns `false` if `leaseToken` did not match (lease preempted/taken over by another worker)
 * or if the run is no longer in an active non-terminal state.
 */
export async function heartbeatRun(
  db: PrismaClient,
  sourceRunId: string,
  leaseToken: string,
  leaseDurationMs?: number,
  now?: Date
): Promise<boolean> {
  const result = await updateSourceRunWithFencing(db, {
    sourceRunId,
    leaseToken,
    leaseDurationMs: leaseDurationMs ?? 60_000,
    now,
  })
  return result.applied
}

/**
 * Extends lease expiration for an active crawl work item.
 */
export async function heartbeatWorkItem(
  db: PrismaClient,
  workItemId: string,
  leaseToken: string,
  leaseDurationMs?: number,
  now?: Date
): Promise<boolean> {
  const result = await heartbeatWorkItemRepo(db, {
    workItemId,
    leaseToken,
    leaseDurationMs,
    now,
  })
  return result.applied
}

/**
 * Scans and reclaims crashed, stalled, or expired source runs and work items:
 * 1) Items:
 *    - `status = 'running'` and `leaseExpiresAt < now` and `attempt >= maxAttempts`:
 *      transitions to `status = 'failed'` with `errorCode = 'LEASE_EXPIRED_MAX_ATTEMPTS'`.
 *    - `status = 'running'` and `leaseExpiresAt < now` and `attempt < maxAttempts`:
 *      transitions to `status = 'retry_wait'`, clearing lease and calculating `nextAttemptAt`
 *      via `calcRetryBackoff(item.attempt, undefined, now)`.
 * 2) Runs:
 *    - `status = 'running'` and `leaseExpiresAt < now`:
 *      transitions to `status = 'failed'` with `errorCode = 'LEASE_EXPIRED'`.
 *
 * Returns `{ reapedRuns, reapedItems }`.
 */
export async function reapExpiredLeases(
  db: PrismaClient,
  now?: Date
): Promise<ReapExpiredLeasesResult> {
  const cutoff = now ?? new Date()
  const pendingSignals: RollupBatchSignal[] = []

  const runWithTx = async <T>(
    fn: (tx: PrismaClient | Prisma.TransactionClient) => Promise<T>
  ): Promise<T> => {
    if (typeof db.$transaction === "function") {
      return await db.$transaction(fn as (tx: Prisma.TransactionClient) => Promise<T>)
    }
    return await fn(db)
  }

  const reapResult = await runWithTx(async (tx) => {
    // 1. Find all expired running work items
    const expiredItems = await tx.crawlWorkItem.findMany({
      where: {
        status: "running",
        leaseExpiresAt: { not: null, lt: cutoff },
      },
      select: {
        id: true,
        attempt: true,
        maxAttempts: true,
      },
    })

    const failedItemIds: string[] = []
    const retryItems: Array<{ id: string; attempt: number }> = []

    for (const item of expiredItems) {
      if (item.attempt >= item.maxAttempts) {
        failedItemIds.push(item.id)
      } else {
        retryItems.push({ id: item.id, attempt: item.attempt })
      }
    }

    let reapedItems = 0

    // Transition exhausted items to failed
    if (failedItemIds.length > 0) {
      const res = await tx.crawlWorkItem.updateMany({
        where: {
          id: { in: failedItemIds },
          status: "running",
          leaseExpiresAt: { not: null, lt: cutoff },
        },
        data: {
          status: "failed",
          errorCode: "LEASE_EXPIRED_MAX_ATTEMPTS",
          errorMessage: "Lease expired after reaching maximum attempts",
          leaseToken: null,
          leaseExpiresAt: null,
          finishedAt: cutoff,
        },
      })
      reapedItems += res.count
    }

    // Transition eligible items to retry_wait with backoff
    for (const item of retryItems) {
      const nextAttemptAt = calcRetryBackoff(item.attempt, undefined, cutoff)
      const res = await tx.crawlWorkItem.updateMany({
        where: {
          id: item.id,
          status: "running",
          leaseExpiresAt: { not: null, lt: cutoff },
        },
        data: {
          status: "retry_wait",
          nextAttemptAt,
          leaseToken: null,
          leaseExpiresAt: null,
          errorCode: "LEASE_EXPIRED",
          errorMessage: "Lease expired, waiting for retry",
        },
      })
      reapedItems += res.count
    }

    // 2. Find and transition expired running runs to failed, then rollup affected batches
    const expiredRuns =
      typeof tx.crawlSourceRun?.findMany === "function"
        ? await tx.crawlSourceRun.findMany({
            where: {
              status: "running",
              leaseExpiresAt: { not: null, lt: cutoff },
            },
            select: {
              id: true,
              batchId: true,
            },
          })
        : []

    let reapedRuns = 0
    let affectedBatchIds: string[] = []
    if (expiredRuns.length > 0) {
      const expiredRunIds = expiredRuns.map((r) => r.id)
      const runRes = await tx.crawlSourceRun.updateMany({
        where: {
          id: { in: expiredRunIds },
          status: "running",
          leaseExpiresAt: { not: null, lt: cutoff },
        },
        data: {
          status: "failed",
          errorCode: "LEASE_EXPIRED",
          errorSummary: "Lease expired",
          leaseToken: null,
          leaseExpiresAt: null,
          finishedAt: cutoff,
        },
      })
      reapedRuns = runRes.count

      affectedBatchIds = Array.from(
        new Set(expiredRuns.map((r) => r.batchId).filter(Boolean))
      )

      // Atomically roll up batch status in the SAME transaction with deferDispatch: true.
      // If crawlBatch.update throws, the whole transaction rolls back,
      // so runs stay 'running' and will be reaped on next retry.
      // Signals are collected and only dispatched after tx commits!
      for (const batchId of affectedBatchIds) {
        const res = await rollupBatchStatus(tx as unknown as PrismaClient, batchId, {
          deferDispatch: true,
        })
        if (res.updated && res.signal) {
          pendingSignals.push(res.signal)
        }
      }
    }

    // 3. Stalled batch reconciliation (Bounded & Conditional):
    // Reconcile batches currently marked "running" that have NO pending/active runs
    // (i.e. all runs in the batch have reached terminal states, but batch status was never rolled up).
    // Batches with active runs (queued, running, cancelling) are strictly excluded by the relation filter.
    // Empty batches without source runs are strictly excluded via `some: {}` so they cannot starve valid batches.
    // Ordered by createdAt/id to guarantee fair FIFO progression across reap iterations.
    if (typeof tx.crawlBatch?.findMany === "function") {
      const stalledBatches = await tx.crawlBatch.findMany({
        where: {
          status: "running",
          sourceRuns: {
            some: {},
            none: {
              status: { in: ["queued", "running", "cancelling"] },
            },
          },
        },
        orderBy: [{ createdAt: "asc" }, { id: "asc" }],
        select: { id: true },
        take: 20, // Bounded: at most 20 stalled batches per reap cycle
      })
      for (const b of stalledBatches) {
        if (!affectedBatchIds.includes(b.id)) {
          const res = await rollupBatchStatus(tx as unknown as PrismaClient, b.id, {
            deferDispatch: true,
          })
          if (res.updated && res.signal) {
            pendingSignals.push(res.signal)
          }
        }
      }
    }

    return {
      reapedRuns,
      reapedItems,
    }
  })

  // 4. Dispatch signals ONLY AFTER the transaction has successfully committed!
  // If transaction rolled back due to error, runWithTx threw and this code is never reached.
  for (const signal of pendingSignals) {
    if (typeof db.$executeRawUnsafe === "function") {
      await notifyPipelineEvent(db, signal).catch(() => {})
    }
    getRealtimeHub().dispatch(signal)
  }

  return reapResult
}
