import "server-only"

import type { Prisma, PrismaClient } from "@/generated/prisma/client"
import { redactLogMessage } from "../contracts"
import { listCrawlEvents as repoListCrawlEvents } from "../data/crawl-repo"
import {
  clampPromptPage,
  clampPromptPageSize,
  type CrawlEventLevel,
  type CrawlMode,
  type CrawlPhase,
  type CrawlRunStatus,
  type CrawlTriggerType,
  type CrawlWorkItemStatus,
  type CrawlWorkOperation,
} from "../data/types"

export type ListCrawlBatchesFilter = {
  page?: number
  pageSize?: number
  mode?: CrawlMode
  status?: CrawlRunStatus
  sourceId?: string
}

export type CrawlBatchSummaryItem = {
  id: string
  mode: CrawlMode
  triggerType: CrawlTriggerType
  status: CrawlRunStatus
  idempotencyKey: string | null
  scheduledSlot: string | null
  cancelRequestedAt: string | null
  cancelRequestedById: string | null
  discoveredCount: number
  processedCount: number
  createdCount: number
  updatedCount: number
  unchangedCount: number
  needsReviewCount: number
  mediaReadyCount: number
  mediaPendingCount: number
  mediaMissingCount: number
  mediaFailedCount: number
  errorCount: number
  restrictedCount: number
  startedAt: string | null
  finishedAt: string | null
  createdAt: string
  updatedAt: string
  triggeredBy: {
    id: string
    name: string | null
    email: string
  } | null
  sourceRuns: Array<{
    id: string
    sourceId: string
    sourceKey: string
    sourceDisplayName: string
    mode: CrawlMode
    status: CrawlRunStatus
    phase: CrawlPhase
    scheduledSlot: string | null
    discoveredCount: number
    processedCount: number
    createdCount: number
    updatedCount: number
    unchangedCount: number
    needsReviewCount: number
    mediaReadyCount: number
    mediaPendingCount: number
    mediaMissingCount: number
    mediaFailedCount: number
    errorCount: number
    restrictedCount: number
    errorCode: string | null
    errorSummary: string | null
    startedAt: string | null
    finishedAt: string | null
  }>
}

export type ListCrawlBatchesResult = {
  items: CrawlBatchSummaryItem[]
  total: number
  page: number
  pageSize: number
  totalPages: number
}

/**
 * Returns a stable paginated list of crawl batches (clamp page, pageSize max 50, sort createdAt DESC).
 * Includes associated source runs and their individual counter rollups.
 */
export async function listCrawlBatches(
  db: PrismaClient,
  filters: ListCrawlBatchesFilter = {}
): Promise<ListCrawlBatchesResult> {
  const page = clampPromptPage(filters.page)
  const pageSize = clampPromptPageSize(filters.pageSize)

  const where: Prisma.CrawlBatchWhereInput = {
    ...(filters.mode ? { mode: filters.mode } : {}),
    ...(filters.status ? { status: filters.status } : {}),
    ...(filters.sourceId
      ? {
          sourceRuns: {
            some: {
              sourceId: filters.sourceId,
            },
          },
        }
      : {}),
  }

  const total = await db.crawlBatch.count({ where })
  const rows = await db.crawlBatch.findMany({
    where,
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    skip: (page - 1) * pageSize,
    take: pageSize,
    include: {
      sourceRuns: {
        include: {
          source: {
            select: {
              id: true,
              key: true,
              name: true,
            },
          },
        },
        orderBy: { createdAt: "asc" },
      },
      triggeredBy: {
        select: {
          id: true,
          name: true,
          email: true,
        },
      },
    },
  })

  const items: CrawlBatchSummaryItem[] = rows.map((batch) => ({
    id: batch.id,
    mode: batch.mode as CrawlMode,
    triggerType: batch.triggerType as CrawlTriggerType,
    status: batch.status as CrawlRunStatus,
    idempotencyKey: batch.idempotencyKey,
    scheduledSlot: batch.scheduledSlot?.toISOString() ?? null,
    cancelRequestedAt: batch.cancelRequestedAt?.toISOString() ?? null,
    cancelRequestedById: batch.cancelRequestedById,
    discoveredCount: batch.discoveredCount,
    processedCount: batch.processedCount,
    createdCount: batch.createdCount,
    updatedCount: batch.updatedCount,
    unchangedCount: batch.unchangedCount,
    needsReviewCount: batch.needsReviewCount,
    mediaReadyCount: batch.mediaReadyCount,
    mediaPendingCount: batch.mediaPendingCount,
    mediaMissingCount: batch.mediaMissingCount,
    mediaFailedCount: batch.mediaFailedCount,
    errorCount: batch.errorCount,
    restrictedCount: batch.restrictedCount,
    startedAt: batch.startedAt?.toISOString() ?? null,
    finishedAt: batch.finishedAt?.toISOString() ?? null,
    createdAt: batch.createdAt.toISOString(),
    updatedAt: batch.updatedAt.toISOString(),
    triggeredBy: batch.triggeredBy,
    sourceRuns: batch.sourceRuns.map((run) => ({
      id: run.id,
      sourceId: run.sourceId,
      sourceKey: run.source.key,
      sourceDisplayName: run.source.name,
      mode: run.mode as CrawlMode,
      status: run.status as CrawlRunStatus,
      phase: run.phase as CrawlPhase,
      scheduledSlot: run.scheduledSlot?.toISOString() ?? null,
      discoveredCount: run.discoveredCount,
      processedCount: run.processedCount,
      createdCount: run.createdCount,
      updatedCount: run.updatedCount,
      unchangedCount: run.unchangedCount,
      needsReviewCount: run.needsReviewCount,
      mediaReadyCount: run.mediaReadyCount,
      mediaPendingCount: run.mediaPendingCount,
      mediaMissingCount: run.mediaMissingCount,
      mediaFailedCount: run.mediaFailedCount,
      errorCount: run.errorCount,
      restrictedCount: run.restrictedCount,
      errorCode: run.errorCode,
      errorSummary: run.errorSummary,
      startedAt: run.startedAt?.toISOString() ?? null,
      finishedAt: run.finishedAt?.toISOString() ?? null,
    })),
  }))

  return {
    items,
    total,
    page,
    pageSize,
    totalPages: Math.max(1, Math.ceil(total / pageSize)),
  }
}

export type CrawlBatchDetailResult = {
  id: string
  mode: CrawlMode
  triggerType: CrawlTriggerType
  status: CrawlRunStatus
  idempotencyKey: string | null
  scheduledSlot: string | null
  cancelRequestedAt: string | null
  cancelRequestedById: string | null
  errorSummary: string | null
  requestJson: Record<string, unknown> | null
  startedAt: string | null
  finishedAt: string | null
  createdAt: string
  updatedAt: string
  triggeredBy: {
    id: string
    name: string | null
    email: string
  } | null
  cancelRequestedBy: {
    id: string
    name: string | null
    email: string
  } | null
  sourceRuns: Array<{
    id: string
    sourceId: string
    sourceKey: string
    sourceDisplayName: string
    mode: CrawlMode
    status: CrawlRunStatus
    phase: CrawlPhase
    scheduledSlot: string | null
    discoveredCount: number
    processedCount: number
    createdCount: number
    updatedCount: number
    unchangedCount: number
    needsReviewCount: number
    mediaReadyCount: number
    mediaPendingCount: number
    mediaMissingCount: number
    mediaFailedCount: number
    errorCount: number
    restrictedCount: number
    errorCode: string | null
    errorSummary: string | null
    startedAt: string | null
    finishedAt: string | null
    heartbeatAt: string | null
    createdAt: string
    updatedAt: string
  }>
  progress: {
    totalRuns: number
    completedRuns: number
    activeRuns: number
    percent: number
    isTerminal: boolean
  }
  aggregatedCounters: {
    discoveredCount: number
    processedCount: number
    createdCount: number
    updatedCount: number
    unchangedCount: number
    needsReviewCount: number
    mediaReadyCount: number
    mediaPendingCount: number
    mediaMissingCount: number
    mediaFailedCount: number
    errorCount: number
    restrictedCount: number
  }
}

/**
 * Returns detail of a specific crawl batch:
 * Includes all runs, aggregated counters across all runs, and overall progress stats.
 */
export async function getCrawlBatchDetail(
  db: PrismaClient,
  batchId: string
): Promise<CrawlBatchDetailResult | null> {
  const batch = await db.crawlBatch.findUnique({
    where: { id: batchId },
    include: {
      sourceRuns: {
        include: {
          source: {
            select: {
              id: true,
              key: true,
              name: true,
            },
          },
        },
        orderBy: { createdAt: "asc" },
      },
      triggeredBy: {
        select: { id: true, name: true, email: true },
      },
      cancelRequestedBy: {
        select: { id: true, name: true, email: true },
      },
    },
  })

  if (!batch) return null

  const aggregatedCounters = {
    discoveredCount: 0,
    processedCount: 0,
    createdCount: 0,
    updatedCount: 0,
    unchangedCount: 0,
    needsReviewCount: 0,
    mediaReadyCount: 0,
    mediaPendingCount: 0,
    mediaMissingCount: 0,
    mediaFailedCount: 0,
    errorCount: 0,
    restrictedCount: 0,
  }

  let completedRuns = 0
  let activeRuns = 0

  for (const r of batch.sourceRuns) {
    aggregatedCounters.discoveredCount += r.discoveredCount
    aggregatedCounters.processedCount += r.processedCount
    aggregatedCounters.createdCount += r.createdCount
    aggregatedCounters.updatedCount += r.updatedCount
    aggregatedCounters.unchangedCount += r.unchangedCount
    aggregatedCounters.needsReviewCount += r.needsReviewCount
    aggregatedCounters.mediaReadyCount += r.mediaReadyCount
    aggregatedCounters.mediaPendingCount += r.mediaPendingCount
    aggregatedCounters.mediaMissingCount += r.mediaMissingCount
    aggregatedCounters.mediaFailedCount += r.mediaFailedCount
    aggregatedCounters.errorCount += r.errorCount
    aggregatedCounters.restrictedCount += r.restrictedCount

    if (["succeeded", "partial", "failed", "cancelled"].includes(r.status)) {
      completedRuns++
    } else {
      activeRuns++
    }
  }

  const totalRuns = batch.sourceRuns.length
  const isTerminal = ["succeeded", "partial", "failed", "cancelled"].includes(
    batch.status
  )
  const percent =
    totalRuns > 0 ? Math.round((completedRuns / totalRuns) * 100) : 0

  return {
    id: batch.id,
    mode: batch.mode as CrawlMode,
    triggerType: batch.triggerType as CrawlTriggerType,
    status: batch.status as CrawlRunStatus,
    idempotencyKey: batch.idempotencyKey,
    scheduledSlot: batch.scheduledSlot?.toISOString() ?? null,
    cancelRequestedAt: batch.cancelRequestedAt?.toISOString() ?? null,
    cancelRequestedById: batch.cancelRequestedById,
    errorSummary: batch.errorSummary,
    requestJson: (batch.requestJson as Record<string, unknown> | null) ?? null,
    startedAt: batch.startedAt?.toISOString() ?? null,
    finishedAt: batch.finishedAt?.toISOString() ?? null,
    createdAt: batch.createdAt.toISOString(),
    updatedAt: batch.updatedAt.toISOString(),
    triggeredBy: batch.triggeredBy,
    cancelRequestedBy: batch.cancelRequestedBy,
    sourceRuns: batch.sourceRuns.map((run) => ({
      id: run.id,
      sourceId: run.sourceId,
      sourceKey: run.source.key,
      sourceDisplayName: run.source.name,
      mode: run.mode as CrawlMode,
      status: run.status as CrawlRunStatus,
      phase: run.phase as CrawlPhase,
      scheduledSlot: run.scheduledSlot?.toISOString() ?? null,
      discoveredCount: run.discoveredCount,
      processedCount: run.processedCount,
      createdCount: run.createdCount,
      updatedCount: run.updatedCount,
      unchangedCount: run.unchangedCount,
      needsReviewCount: run.needsReviewCount,
      mediaReadyCount: run.mediaReadyCount,
      mediaPendingCount: run.mediaPendingCount,
      mediaMissingCount: run.mediaMissingCount,
      mediaFailedCount: run.mediaFailedCount,
      errorCount: run.errorCount,
      restrictedCount: run.restrictedCount,
      errorCode: run.errorCode,
      errorSummary: run.errorSummary,
      startedAt: run.startedAt?.toISOString() ?? null,
      finishedAt: run.finishedAt?.toISOString() ?? null,
      heartbeatAt: run.heartbeatAt?.toISOString() ?? null,
      createdAt: run.createdAt.toISOString(),
      updatedAt: run.updatedAt.toISOString(),
    })),
    progress: {
      totalRuns,
      completedRuns,
      activeRuns,
      percent,
      isTerminal,
    },
    aggregatedCounters,
  }
}

export type CrawlSourceRunDetailResult = {
  id: string
  batchId: string
  sourceId: string
  sourceKey: string
  sourceDisplayName: string
  mode: CrawlMode
  status: CrawlRunStatus
  phase: CrawlPhase
  scheduledSlot: string | null
  cursorJson: Record<string, unknown> | null
  checkpointJson: Record<string, unknown> | null
  leaseToken: string | null
  leaseExpiresAt: string | null
  heartbeatAt: string | null
  workerId: string | null
  counters: {
    discoveredCount: number
    processedCount: number
    createdCount: number
    updatedCount: number
    unchangedCount: number
    needsReviewCount: number
    mediaReadyCount: number
    mediaPendingCount: number
    mediaMissingCount: number
    mediaFailedCount: number
    errorCount: number
    restrictedCount: number
  }
  errorCode: string | null
  errorSummary: string | null
  startedAt: string | null
  finishedAt: string | null
  createdAt: string
  updatedAt: string
  batch: {
    id: string
    mode: CrawlMode
    triggerType: CrawlTriggerType
    status: CrawlRunStatus
  }
  workItemStats: {
    queued: number
    running: number
    retry_wait: number
    succeeded: number
    failed: number
    cancelled: number
    total: number
  }
  recentWorkItems: Array<{
    id: string
    itemKey: string
    sourceIdentity: string | null
    targetUrl: string | null
    operation: CrawlWorkOperation
    status: CrawlWorkItemStatus
    attempt: number
    maxAttempts: number
    nextAttemptAt: string
    errorCode: string | null
    errorMessage: string | null
    payloadJson: Record<string, unknown> | null
    resultJson: Record<string, unknown> | null
    startedAt: string | null
    finishedAt: string | null
    createdAt: string
    updatedAt: string
  }>
}

/**
 * Returns detail of 1 CrawlSourceRun:
 * Phase, cursor, checkpoint, counters, status breakdown, and recent work items.
 */
export async function getCrawlSourceRunDetail(
  db: PrismaClient,
  sourceRunId: string
): Promise<CrawlSourceRunDetailResult | null> {
  const run = await db.crawlSourceRun.findUnique({
    where: { id: sourceRunId },
    include: {
      source: {
        select: {
          id: true,
          key: true,
          name: true,
        },
      },
      batch: {
        select: {
          id: true,
          mode: true,
          triggerType: true,
          status: true,
        },
      },
    },
  })

  if (!run) return null

  // Fetch recent work items
  const recentWorkItems = await db.crawlWorkItem.findMany({
    where: { sourceRunId },
    orderBy: [{ updatedAt: "desc" }, { createdAt: "desc" }],
    take: 50,
  })

  // Aggregate work item counts by status
  const groupedCounts = await db.crawlWorkItem.groupBy({
    by: ["status"],
    where: { sourceRunId },
    _count: { id: true },
  })

  const workItemStats = {
    queued: 0,
    running: 0,
    retry_wait: 0,
    succeeded: 0,
    failed: 0,
    cancelled: 0,
    total: 0,
  }

  for (const group of groupedCounts) {
    const key = group.status as keyof typeof workItemStats
    if (key in workItemStats && key !== "total") {
      workItemStats[key] = group._count.id
    }
    workItemStats.total += group._count.id
  }

  return {
    id: run.id,
    batchId: run.batchId,
    sourceId: run.sourceId,
    sourceKey: run.source.key,
    sourceDisplayName: run.source.name,
    mode: run.mode as CrawlMode,
    status: run.status as CrawlRunStatus,
    phase: run.phase as CrawlPhase,
    scheduledSlot: run.scheduledSlot?.toISOString() ?? null,
    cursorJson: (run.cursorJson as Record<string, unknown> | null) ?? null,
    checkpointJson:
      (run.checkpointJson as Record<string, unknown> | null) ?? null,
    leaseToken: run.leaseToken,
    leaseExpiresAt: run.leaseExpiresAt?.toISOString() ?? null,
    heartbeatAt: run.heartbeatAt?.toISOString() ?? null,
    workerId: run.workerId,
    counters: {
      discoveredCount: run.discoveredCount,
      processedCount: run.processedCount,
      createdCount: run.createdCount,
      updatedCount: run.updatedCount,
      unchangedCount: run.unchangedCount,
      needsReviewCount: run.needsReviewCount,
      mediaReadyCount: run.mediaReadyCount,
      mediaPendingCount: run.mediaPendingCount,
      mediaMissingCount: run.mediaMissingCount,
      mediaFailedCount: run.mediaFailedCount,
      errorCount: run.errorCount,
      restrictedCount: run.restrictedCount,
    },
    errorCode: run.errorCode,
    errorSummary: run.errorSummary,
    startedAt: run.startedAt?.toISOString() ?? null,
    finishedAt: run.finishedAt?.toISOString() ?? null,
    createdAt: run.createdAt.toISOString(),
    updatedAt: run.updatedAt.toISOString(),
    batch: {
      id: run.batch.id,
      mode: run.batch.mode as CrawlMode,
      triggerType: run.batch.triggerType as CrawlTriggerType,
      status: run.batch.status as CrawlRunStatus,
    },
    workItemStats,
    recentWorkItems: recentWorkItems.map((item) => ({
      id: item.id,
      itemKey: item.itemKey,
      sourceIdentity: item.sourceIdentity,
      targetUrl: item.targetUrl,
      operation: item.operation as CrawlWorkOperation,
      status: item.status as CrawlWorkItemStatus,
      attempt: item.attempt,
      maxAttempts: item.maxAttempts,
      nextAttemptAt: item.nextAttemptAt.toISOString(),
      errorCode: item.errorCode,
      errorMessage: item.errorMessage,
      payloadJson: (item.payloadJson as Record<string, unknown> | null) ?? null,
      resultJson: (item.resultJson as Record<string, unknown> | null) ?? null,
      startedAt: item.startedAt?.toISOString() ?? null,
      finishedAt: item.finishedAt?.toISOString() ?? null,
      createdAt: item.createdAt.toISOString(),
      updatedAt: item.updatedAt.toISOString(),
    })),
  }
}

export type ListCrawlEventsFilter = {
  batchId?: string
  sourceRunId?: string
  level?: CrawlEventLevel
  page?: number
  pageSize?: number
}

export type CrawlEventItem = {
  id: string
  batchId: string
  sourceRunId: string | null
  sourceId: string | null
  workItemId: string | null
  level: CrawlEventLevel
  eventCode: string
  message: string
  detailsJson: Record<string, unknown> | null
  createdAt: string
}

export type ListCrawlEventsResult = {
  items: CrawlEventItem[]
  total: number
  page: number
  pageSize: number
  totalPages: number
}

/**
 * Lists crawl events with pagination.
 * Reuses repo's listCrawlEvents where possible and ensures all returned log messages
 * have secrets, tokens, credentials, and sensitive data redacted via redactLogMessage.
 */
export async function listCrawlEvents(
  db: PrismaClient,
  filters: ListCrawlEventsFilter = {}
): Promise<ListCrawlEventsResult> {
  let effectiveBatchId = filters.batchId

  if (!effectiveBatchId && filters.sourceRunId) {
    const run = await db.crawlSourceRun.findUnique({
      where: { id: filters.sourceRunId },
      select: { batchId: true },
    })
    if (run) {
      effectiveBatchId = run.batchId
    }
  }

  if (effectiveBatchId) {
    const res = await repoListCrawlEvents(db, {
      batchId: effectiveBatchId,
      sourceRunId: filters.sourceRunId,
      level: filters.level,
      page: filters.page,
      pageSize: filters.pageSize,
    })

    return {
      ...res,
      items: res.items.map((item) => ({
        ...item,
        message: redactLogMessage(item.message),
      })),
    }
  }

  // Fallback when neither batchId nor sourceRunId was supplied (query across all events)
  const page = clampPromptPage(filters.page)
  const pageSize = clampPromptPageSize(filters.pageSize)
  const where: Prisma.CrawlEventWhereInput = {
    ...(filters.level ? { level: filters.level } : {}),
  }

  const total = await db.crawlEvent.count({ where })
  const rows = await db.crawlEvent.findMany({
    where,
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    skip: (page - 1) * pageSize,
    take: pageSize,
  })

  return {
    items: rows.map((row) => ({
      id: row.id,
      batchId: row.batchId,
      sourceRunId: row.sourceRunId,
      sourceId: row.sourceId,
      workItemId: row.workItemId,
      level: row.level as CrawlEventLevel,
      eventCode: row.eventCode,
      message: redactLogMessage(row.message),
      detailsJson: (row.detailsJson as Record<string, unknown> | null) ?? null,
      createdAt: row.createdAt.toISOString(),
    })),
    total,
    page,
    pageSize,
    totalPages: Math.max(1, Math.ceil(total / pageSize)),
  }
}

export type PruneOldCrawlEventsResult = {
  deletedCount: number
  cutoff: Date
}

/**
 * Deletes CrawlEvents older than retentionDays days (createdAt < now - retentionDays).
 * Strictly guarantees prompt, revision, source run, and batch records are NEVER touched.
 */
export async function pruneOldCrawlEvents(
  db: PrismaClient,
  retentionDays = 30,
  now = new Date()
): Promise<PruneOldCrawlEventsResult> {
  const days = Math.max(1, Math.trunc(retentionDays))
  const cutoff = new Date(now.getTime() - days * 24 * 60 * 60 * 1000)

  const res = await db.crawlEvent.deleteMany({
    where: {
      createdAt: {
        lt: cutoff,
      },
    },
  })

  return {
    deletedCount: res.count,
    cutoff,
  }
}
