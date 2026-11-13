import "server-only"

import { Prisma, type PrismaClient } from "@/generated/prisma/client"
import { canManagePrompts } from "../access"
import {
  appendCrawlEvent,
  createCrawlBatchWithRuns,
  type CreateCrawlBatchResult,
} from "../data/crawl-repo"
import { notifyPipelineEvent } from "@/modules/realtime/postgres-notifier"
import { getRealtimeHub } from "@/modules/realtime/event-hub"
import type {
  CrawlMode,
  CrawlRunStatus,
  CrawlTriggerType,
} from "../data/types"

async function emitBatchRealtimeSignal(
  db: PrismaClient,
  batchId: string,
  eventType: "status_change" | "progress" | "event" | "completed" = "status_change"
): Promise<void> {
  const notif = {
    scope: "crawl_batch",
    channelId: batchId,
    eventType,
    timestamp: new Date().toISOString(),
  }
  await notifyPipelineEvent(db, notif).catch(() => {})
  getRealtimeHub().dispatch(notif)
}

async function assertAdminActor(
  db: PrismaClient,
  actorId?: string | null
): Promise<void> {
  if (!actorId) return
  const user = await db.user.findUnique({
    where: { id: actorId },
    select: { role: true, banned: true },
  })
  if (!user || !canManagePrompts(user)) {
    throw new Error("FORBIDDEN_PROMPTS_ADMIN_REQUIRED")
  }
}

export type CreateCrawlBatchInput = {
  mode: CrawlMode
  triggerType: CrawlTriggerType
  sourceIds: string[]
  triggeredById?: string | null
  idempotencyKey?: string | null
  scheduledSlot?: Date | null
  requestJson?: Record<string, unknown> | null
}

/**
 * Creates a new crawl batch with associated source runs.
 * Requires admin authorization when triggered by a user.
 * Records a "BATCH_CREATED" CrawlEvent upon creation.
 */
export async function createCrawlBatch(
  db: PrismaClient,
  input: CreateCrawlBatchInput
): Promise<CreateCrawlBatchResult> {
  await assertAdminActor(db, input.triggeredById)

  const result = await createCrawlBatchWithRuns(db, {
    mode: input.mode,
    triggerType: input.triggerType,
    sourceIds: input.sourceIds,
    triggeredById: input.triggeredById,
    idempotencyKey: input.idempotencyKey,
    scheduledSlot: input.scheduledSlot,
    requestJson: input.requestJson,
  })

  if (result.status === "created") {
    await appendCrawlEvent(db, {
      batchId: result.batchId,
      level: "info",
      eventCode: "BATCH_CREATED",
      message: `Batch ${result.batchId} created with mode ${input.mode} and ${result.sourceRunIds.length} source run(s)`,
      detailsJson: {
        batchId: result.batchId,
        mode: input.mode,
        triggerType: input.triggerType,
        triggeredById: input.triggeredById ?? null,
        sourceIds: input.sourceIds,
        sourceRunIds: result.sourceRunIds,
      },
    })
  }

  return result
}

export type CancelCrawlBatchResult = {
  status: "cancelled"
  batchId: string
  cancelledRunIds: string[]
  cancelledWorkItemCount: number
}

/**
 * Cancels a crawl batch:
 * 1. Transitions CrawlBatch.status to "cancelling" then "cancelled".
 * 2. Cancels all associated active CrawlSourceRuns (queued/running/waiting_for_user).
 * 3. Cancels all pending work items (queued/retry_wait) belonging to those runs.
 * 4. Logs a "BATCH_CANCELLED" CrawlEvent.
 */
export async function cancelCrawlBatch(
  db: PrismaClient,
  batchId: string,
  actorId?: string,
  reason?: string
): Promise<CancelCrawlBatchResult> {
  await assertAdminActor(db, actorId)

  const batch = await db.crawlBatch.findUnique({
    where: { id: batchId },
    select: { id: true, status: true },
  })
  if (!batch) {
    throw new Error("CRAWL_BATCH_NOT_FOUND")
  }

  const now = new Date()

  // Transition status to "cancelling"
  await db.crawlBatch.update({
    where: { id: batchId },
    data: {
      status: "cancelling",
      cancelRequestedAt: now,
      cancelRequestedById: actorId ?? null,
    },
  })

  // Find all runs belonging to this batch that are queued or running
  const activeRuns = await db.crawlSourceRun.findMany({
    where: {
      batchId,
      status: { in: ["queued", "running", "waiting_for_user"] },
    },
    select: { id: true },
  })
  const cancelledRunIds = activeRuns.map((r) => r.id)

  if (cancelledRunIds.length > 0) {
    await db.crawlSourceRun.updateMany({
      where: { id: { in: cancelledRunIds } },
      data: {
        status: "cancelled",
        finishedAt: now,
        leaseToken: null,
        leaseExpiresAt: null,
        errorSummary: reason ?? "Batch cancelled",
      },
    })
  }

  // Cancel all work items queued or in retry_wait belonging to these runs
  let cancelledWorkItemCount = 0
  if (cancelledRunIds.length > 0) {
    const itemRes = await db.crawlWorkItem.updateMany({
      where: {
        sourceRunId: { in: cancelledRunIds },
        status: { in: ["queued", "retry_wait"] },
      },
      data: {
        status: "cancelled",
        finishedAt: now,
        leaseToken: null,
        leaseExpiresAt: null,
        errorMessage: reason ?? "Batch cancelled",
      },
    })
    cancelledWorkItemCount = itemRes.count
  }

  // Transition CrawlBatch.status to "cancelled"
  await db.crawlBatch.update({
    where: { id: batchId },
    data: {
      status: "cancelled",
      finishedAt: now,
      errorSummary: reason ?? "Batch cancelled",
    },
  })

  // Append batch-level event
  await appendCrawlEvent(db, {
    batchId,
    level: "warn",
    eventCode: "BATCH_CANCELLED",
    message: reason
      ? `Batch ${batchId} cancelled: ${reason}`
      : `Batch ${batchId} cancelled by actor ${actorId ?? "system"}`,
    detailsJson: {
      batchId,
      actorId: actorId ?? null,
      reason: reason ?? null,
      cancelledRunIds,
      cancelledWorkItemCount,
    },
  })

  await emitBatchRealtimeSignal(db, batchId, "completed")

  return {
    status: "cancelled",
    batchId,
    cancelledRunIds,
    cancelledWorkItemCount,
  }
}

export type CancelSourceRunResult = {
  status: "cancelled"
  sourceRunId: string
  batchId: string
  cancelledWorkItemCount: number
}

/**
 * Cancels a single source run:
 * 1. Transitions CrawlSourceRun.status to "cancelling" then "cancelled".
 * 2. Cancels all pending work items (queued/retry_wait).
 * 3. Logs a "SOURCE_RUN_CANCELLED" CrawlEvent.
 * 4. Checks if all sibling runs in the batch have reached terminal status.
 */
export async function cancelSourceRun(
  db: PrismaClient,
  sourceRunId: string,
  actorId?: string,
  reason?: string
): Promise<CancelSourceRunResult> {
  await assertAdminActor(db, actorId)

  const run = await db.crawlSourceRun.findUnique({
    where: { id: sourceRunId },
    select: { id: true, batchId: true, sourceId: true, status: true },
  })
  if (!run) {
    throw new Error("CRAWL_SOURCE_RUN_NOT_FOUND")
  }

  const now = new Date()

  // Transition run to "cancelling"
  await db.crawlSourceRun.update({
    where: { id: sourceRunId },
    data: {
      status: "cancelling",
    },
  })

  // Cancel pending work items
  const itemRes = await db.crawlWorkItem.updateMany({
    where: {
      sourceRunId,
      status: { in: ["queued", "retry_wait"] },
    },
    data: {
      status: "cancelled",
      finishedAt: now,
      leaseToken: null,
      leaseExpiresAt: null,
      errorMessage: reason ?? "Source run cancelled",
    },
  })
  const cancelledWorkItemCount = itemRes.count

  // Transition run to "cancelled"
  await db.crawlSourceRun.update({
    where: { id: sourceRunId },
    data: {
      status: "cancelled",
      finishedAt: now,
      leaseToken: null,
      leaseExpiresAt: null,
      errorSummary: reason ?? "Source run cancelled",
    },
  })

  // Record event
  await appendCrawlEvent(db, {
    batchId: run.batchId,
    sourceRunId,
    sourceId: run.sourceId,
    level: "warn",
    eventCode: "SOURCE_RUN_CANCELLED",
    message: reason
      ? `Source run ${sourceRunId} cancelled: ${reason}`
      : `Source run ${sourceRunId} cancelled by actor ${actorId ?? "system"}`,
    detailsJson: {
      sourceRunId,
      actorId: actorId ?? null,
      reason: reason ?? null,
      cancelledWorkItemCount,
    },
  })

  // Check if all sibling runs are terminal; if so, finalize parent batch status
  const activeSiblings = await db.crawlSourceRun.count({
    where: {
      batchId: run.batchId,
      status: { in: ["queued", "running", "cancelling", "waiting_for_user"] },
    },
  })
  if (activeSiblings === 0) {
    const allSiblings = await db.crawlSourceRun.findMany({
      where: { batchId: run.batchId },
      select: { status: true },
    })
    const allCancelled = allSiblings.every((r) => r.status === "cancelled")
    const allSucceeded = allSiblings.every((r) => r.status === "succeeded")
    const anyFailed = allSiblings.some((r) => r.status === "failed")

    let finalBatchStatus: CrawlRunStatus = "cancelled"
    if (allCancelled) {
      finalBatchStatus = "cancelled"
    } else if (allSucceeded) {
      finalBatchStatus = "succeeded"
    } else if (anyFailed && !allSiblings.some((r) => r.status === "succeeded")) {
      finalBatchStatus = "failed"
    } else {
      finalBatchStatus = "partial"
    }

    await db.crawlBatch.update({
      where: { id: run.batchId },
      data: {
        status: finalBatchStatus,
        finishedAt: now,
      },
    })
  }

  await emitBatchRealtimeSignal(db, run.batchId, "status_change")

  return {
    status: "cancelled",
    sourceRunId,
    batchId: run.batchId,
    cancelledWorkItemCount,
  }
}

export type RetryFailedWorkItemsInput = {
  sourceRunId: string
  itemIds?: string[]
  actorId?: string
}

export type RetryFailedWorkItemsResult = {
  sourceRunId: string
  retriedCount: number
  batchId?: string
}

/**
 * Retries failed work items:
 * 1. Finds items with status === "failed" (optionally filtered by itemIds).
 * 2. Updates them to status: "queued", attempt: 0, nextAttemptAt: new Date(), clearing error fields.
 * 3. If source run was failed or partial, queues it for a worker to claim.
 * 4. Records an "ITEMS_RETRIED" event.
 */
export async function retryFailedWorkItems(
  db: PrismaClient,
  input: RetryFailedWorkItemsInput
): Promise<RetryFailedWorkItemsResult> {
  await assertAdminActor(db, input.actorId)

  const run = await db.crawlSourceRun.findUnique({
    where: { id: input.sourceRunId },
    select: { id: true, batchId: true, sourceId: true, status: true },
  })
  if (!run) {
    throw new Error("CRAWL_SOURCE_RUN_NOT_FOUND")
  }

  // Media retries are independent batches: preserve the original job and
  // snapshot exactly the failed work items the user selected.
  const failedItems = await db.crawlWorkItem.findMany({
    where: {
      sourceRunId: run.id,
      status: "failed",
      ...(input.itemIds?.length ? { id: { in: input.itemIds } } : {}),
    },
  })
  if (failedItems.length > 0 && failedItems.every((item) => item.operation === "download_media")) {
    return await db.$transaction(async (tx) => {
      const batch = await tx.crawlBatch.create({ data: {
        mode: "retry_media", triggerType: "manual", triggeredById: input.actorId ?? null,
        requestJson: { retryMediaSnapshot: true, originalBatchId: run.batchId },
      } })
      const retryRun = await tx.crawlSourceRun.create({ data: {
        batchId: batch.id, sourceId: run.sourceId, mode: "retry_media", phase: "media",
      } })
      await tx.crawlWorkItem.createMany({ data: failedItems.map((item) => ({
        sourceRunId: retryRun.id, itemKey: item.itemKey, sourceIdentity: item.sourceIdentity,
        targetUrl: item.targetUrl, operation: item.operation, maxAttempts: item.maxAttempts,
        payloadJson: item.payloadJson === null ? Prisma.DbNull : item.payloadJson as Prisma.InputJsonValue,
      })), skipDuplicates: true })
      return { sourceRunId: retryRun.id, batchId: batch.id, retriedCount: failedItems.length }
    }).then(async (res) => {
      await emitBatchRealtimeSignal(db, run.batchId, "status_change")
      if (res.batchId) {
        await emitBatchRealtimeSignal(db, res.batchId, "status_change")
      }
      return res
    })
  }

  const now = new Date()
  const whereClause: {
    sourceRunId: string
    status: "failed"
    id?: { in: string[] }
  } = {
    sourceRunId: input.sourceRunId,
    status: "failed",
    ...(input.itemIds && input.itemIds.length > 0
      ? { id: { in: input.itemIds } }
      : {}),
  }

  const retriedCount = await db.$transaction(async (tx) => {
    const updateRes = await tx.crawlWorkItem.updateMany({
      where: whereClause,
      data: {
        status: "queued",
        attempt: 0,
        nextAttemptAt: now,
        errorCode: null,
        errorMessage: null,
        leaseToken: null,
        leaseExpiresAt: null,
        finishedAt: null,
      },
    })
    const count = updateRes.count

    if (count > 0) {
      const requeued = await tx.crawlSourceRun.updateMany({
        where: { id: input.sourceRunId, status: { in: ["failed", "partial"] } },
        data: {
          status: "queued",
          leaseToken: null,
          leaseExpiresAt: null,
          heartbeatAt: null,
          workerId: null,
          finishedAt: null,
          errorCode: null,
          errorSummary: null,
        },
      })

      if (requeued.count > 0) {
        await tx.crawlBatch.updateMany({
          where: { id: run.batchId, status: { in: ["failed", "partial"] } },
          data: {
            status: "queued",
            finishedAt: null,
            errorSummary: null,
          },
        })
      }
    }
    return count
  })

  if (retriedCount > 0) {
    await appendCrawlEvent(db, {
      batchId: run.batchId,
      sourceRunId: input.sourceRunId,
      sourceId: run.sourceId,
      level: "info",
      eventCode: "ITEMS_RETRIED",
      message: `Retried ${retriedCount} failed work item(s) on run ${input.sourceRunId}`,
      detailsJson: {
        sourceRunId: input.sourceRunId,
        actorId: input.actorId ?? null,
        retriedCount,
        itemIds: input.itemIds ?? null,
      },
    })
  }

  if (retriedCount > 0) {
    await emitBatchRealtimeSignal(db, run.batchId, "status_change")
  }

  return {
    sourceRunId: input.sourceRunId,
    retriedCount,
  }
}

export type ResumeCrawlSourceRunResult = {
  sourceRunId: string
  batchId: string
  status: "queued"
}

/**
 * Re-queues an interrupted/cancelled/failed source run (typically `legacy_import`)
 * so the background worker picks it up again from its saved `checkpointJson`.
 */
export async function resumeCrawlSourceRun(
  db: PrismaClient,
  sourceRunId: string,
  actorId?: string
): Promise<ResumeCrawlSourceRunResult> {
  await assertAdminActor(db, actorId)

  const run = await db.crawlSourceRun.findUnique({
    where: { id: sourceRunId },
    select: {
      id: true,
      batchId: true,
      sourceId: true,
      mode: true,
      status: true,
      checkpointJson: true,
    },
  })
  if (!run) {
    throw new Error("CRAWL_SOURCE_RUN_NOT_FOUND")
  }
  if (run.status === "running" || run.status === "queued") {
    throw new Error(`RUN_NOT_RESUMABLE_FROM_STATUS_${run.status.toUpperCase()}`)
  }

  await db.$transaction(async (tx) => {
    await tx.crawlSourceRun.update({
      where: { id: sourceRunId },
      data: {
        status: "queued",
        leaseToken: null,
        leaseExpiresAt: null,
        finishedAt: null,
        errorCode: null,
        errorSummary: null,
      },
    })

    await tx.crawlBatch.update({
      where: { id: run.batchId },
      data: {
        status: "queued",
        finishedAt: null,
        errorSummary: null,
      },
    })

    await appendCrawlEvent(tx, {
      batchId: run.batchId,
      sourceRunId: run.id,
      sourceId: run.sourceId,
      level: "info",
      eventCode: "RUN_RESUMED",
      message: `Source run ${run.id} (${run.mode}) re-queued to resume from saved checkpoint`,
      detailsJson: {
        sourceRunId: run.id,
        mode: run.mode,
        actorId: actorId ?? null,
        hasCheckpoint: Boolean(run.checkpointJson),
      },
    })
  })

  await emitBatchRealtimeSignal(db, run.batchId, "status_change")

  return {
    sourceRunId: run.id,
    batchId: run.batchId,
    status: "queued",
  }
}
