import "server-only"

import { randomUUID } from "node:crypto"
import { Prisma, type PrismaClient } from "@/generated/prisma/client"

import { redactLogMessage } from "../contracts"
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
} from "./types"

type DbOrTx = PrismaClient | Prisma.TransactionClient

async function runInTx<T>(
  db: DbOrTx,
  fn: (tx: Prisma.TransactionClient) => Promise<T>
): Promise<T> {
  if ("$transaction" in db && typeof db.$transaction === "function") {
    return db.$transaction(fn)
  }
  return fn(db as Prisma.TransactionClient)
}

export type LeaseLostReason =
  | "RUN_NOT_FOUND"
  | "LEASE_MISMATCH"
  | "LEASE_EXPIRED"
  | "RUN_NOT_ACTIVE"

export class LeaseLostError extends Error {
  readonly code = "RUN_LEASE_LOST" as const
  readonly reason: LeaseLostReason

  constructor(reason: LeaseLostReason, message?: string) {
    super(message ?? `Source run lease lost: ${reason}`)
    this.name = "LeaseLostError"
    this.reason = reason
    Object.setPrototypeOf(this, new.target.prototype)
  }
}

/**
 * Acquires a PostgreSQL `FOR UPDATE` row lock on `crawl_source_runs` inside the
 * active transaction and verifies `leaseToken`, `leaseExpiresAt >= now`, and active status.
 * Serializes against concurrent `acquireSourceRunLease` / `reapExpiredLeases` / cancellation.
 */
export async function assertActiveSourceRunLeaseTx(
  tx: DbOrTx,
  input: {
    sourceRunId: string
    leaseToken: string
    now?: Date
    allowCancelling?: boolean
  }
): Promise<{
  id: string
  batchId: string
  sourceId: string
  status: CrawlRunStatus
  leaseExpiresAt: Date
}> {
  const now = input.now ?? new Date()
  const rows = await tx.$queryRaw<
    Array<{
      id: string
      batch_id: string
      source_id: string
      status: string
      lease_token: string | null
      lease_expires_at: Date | null
    }>
  >`
    SELECT
      "id",
      "batch_id",
      "source_id",
      "status",
      "lease_token",
      "lease_expires_at"
    FROM "crawl_source_runs"
    WHERE "id" = ${input.sourceRunId}
    FOR UPDATE
  `

  const row = rows[0]
  if (!row) {
    throw new LeaseLostError("RUN_NOT_FOUND")
  }

  const allowedStatuses = input.allowCancelling
    ? new Set(["running", "waiting_for_user", "cancelling"])
    : new Set(["running", "waiting_for_user"])

  if (!allowedStatuses.has(row.status)) {
    throw new LeaseLostError(
      "RUN_NOT_ACTIVE",
      `Run status '${row.status}' is not active for lease write`
    )
  }

  if (!row.lease_token || row.lease_token !== input.leaseToken) {
    throw new LeaseLostError("LEASE_MISMATCH")
  }

  if (!row.lease_expires_at || row.lease_expires_at.getTime() < now.getTime()) {
    throw new LeaseLostError("LEASE_EXPIRED")
  }

  return {
    id: row.id,
    batchId: row.batch_id,
    sourceId: row.source_id,
    status: row.status as CrawlRunStatus,
    leaseExpiresAt: row.lease_expires_at,
  }
}

const NON_RETRYABLE_ERROR_CODES = new Set([
  "PARSE_ERROR",
  "CLOUDFLARE_CHALLENGE",
  "WAITING_FOR_USER",
  "SSRF_BLOCKED",
  "PATH_TRAVERSAL_BLOCKED",
  "CANCELLED",
])

function isUniqueConstraintError(err: unknown): boolean {
  if (!err || typeof err !== "object") return false
  const anyErr = err as {
    code?: unknown
    message?: unknown
    cause?: { code?: unknown }
    meta?: {
      code?: unknown
      driverAdapterError?: { cause?: { code?: unknown } }
    }
  }
  if (anyErr.code === "P2002") return true
  if (
    anyErr.cause?.code === "23505" ||
    anyErr.meta?.code === "23505" ||
    anyErr.meta?.driverAdapterError?.cause?.code === "23505"
  ) {
    return true
  }
  return (
    anyErr.code === "P2010" &&
    typeof anyErr.message === "string" &&
    (anyErr.message.includes("23505") ||
      anyErr.message.toLowerCase().includes("unique constraint"))
  )
}

export function sanitizeCrawlDetails(
  value: unknown,
  depth = 0
): Prisma.InputJsonValue | undefined {
  if (value === undefined || value === null) return undefined
  if (depth > 8) return "[TRUNCATED]"
  if (typeof value === "string") return redactLogMessage(value)
  if (typeof value === "number" || typeof value === "boolean") return value
  if (value instanceof Date) return value.toISOString()
  if (Array.isArray(value)) {
    return value.map((item) =>
      item === undefined || item === null
        ? null
        : (sanitizeCrawlDetails(item, depth + 1) ?? null)
    )
  }
  if (typeof value === "object") {
    const out: Record<string, Prisma.InputJsonValue | null> = {}
    for (const [key, v] of Object.entries(value as Record<string, unknown>)) {
      if (v === undefined) continue
      const lowerKey = key.toLowerCase()
      if (
        lowerKey === "cookie" ||
        lowerKey === "authorization" ||
        lowerKey === "password" ||
        lowerKey === "secret" ||
        lowerKey === "token"
      ) {
        out[key] = "[REDACTED]"
        continue
      }
      out[key] =
        v === null ? null : (sanitizeCrawlDetails(v, depth + 1) ?? null)
    }
    return out
  }
  return redactLogMessage(String(value))
}

export type CreateCrawlBatchInput = {
  mode: CrawlMode
  triggerType: CrawlTriggerType
  triggeredById?: string | null
  sourceIds: string[]
  idempotencyKey?: string | null
  scheduledSlot?: Date | null
  requestJson?: Record<string, unknown> | null
}

export type CreateCrawlBatchResult =
  | {
      status: "created"
      batchId: string
      sourceRunIds: string[]
    }
  | {
      status: "duplicate_idempotency"
      existingBatchId: string
    }
  | {
      status: "duplicate_scheduled_slot"
      existingSourceRunId: string
    }

/**
 * Atomically creates a crawl batch and one source run per selected source,
 * enforcing idempotency keys and unique `(sourceId, scheduledSlot)` catch-up locks.
 */
export async function createCrawlBatchWithRuns(
  db: PrismaClient,
  input: CreateCrawlBatchInput
): Promise<CreateCrawlBatchResult> {
  if (input.sourceIds.length === 0) {
    throw new Error("CRAWL_BATCH_REQUIRES_SOURCE")
  }
  const uniqueSourceIds = Array.from(new Set(input.sourceIds))
  const sanitizedRequest = input.mode === "retry_media"
    ? sanitizeCrawlDetails({ ...input.requestJson, retryMediaSnapshot: true })
    : input.requestJson ? sanitizeCrawlDetails(input.requestJson) : undefined

  try {
    return await db.$transaction(async (tx) => {
      const batch = await tx.crawlBatch.create({
        data: {
          mode: input.mode,
          triggerType: input.triggerType,
          triggeredById: input.triggeredById ?? null,
          status: "queued",
          idempotencyKey: input.idempotencyKey ?? null,
          scheduledSlot: input.scheduledSlot ?? null,
          requestJson: sanitizedRequest,
        },
        select: { id: true },
      })

      const sourceRunIds: string[] = []
      for (const sourceId of uniqueSourceIds) {
        const run = await tx.crawlSourceRun.create({
          data: {
            batchId: batch.id,
            sourceId,
            mode: input.mode,
            status: "queued",
            phase: input.mode === "retry_media" ? "media" : "discovery",
            scheduledSlot: input.scheduledSlot ?? null,
          },
          select: { id: true },
        })
        sourceRunIds.push(run.id)
        if (input.mode === "retry_media") {
          const source = await tx.promptSource.findUniqueOrThrow({ where: { id: sourceId }, select: { key: true } })
          const failedMedia = await tx.promptMedia.findMany({
            where: {
              revision: { prompt: { sourceId } },
              status: "failed",
              assetId: { not: null },
              OR: [{ remoteUrl: { not: null } }, { legacyRelativePath: { not: null } }],
            },
            include: {
              asset: true,
              revision: { select: { promptId: true, prompt: { select: { sourceIdentity: true } } } },
            },
          })
          if (failedMedia.length) {
            await tx.crawlWorkItem.createMany({
              data: failedMedia.filter((pm) => pm.asset !== null).map((pm) => ({
                sourceRunId: run.id,
                itemKey: `${pm.revision.promptId}:${pm.mediaKey}`,
                sourceIdentity: pm.revision.prompt.sourceIdentity,
                targetUrl: pm.remoteUrl ?? pm.rawRemoteUrl,
                operation: "download_media",
                payloadJson: {
                  promptId: pm.revision.promptId, revisionId: pm.revisionId,
                  mediaKey: pm.mediaKey, assetId: pm.asset!.id,
                  storageKey: pm.asset!.storageKey, remoteUrl: pm.remoteUrl,
                  rawRemoteUrl: pm.rawRemoteUrl, legacyRelativePath: pm.legacyRelativePath,
                  expectedMime: pm.expectedMime, sourceKey: source.key,
                },
              })),
              skipDuplicates: true,
            })
          }
        }
      }

      return { status: "created", batchId: batch.id, sourceRunIds }
    })
  } catch (err) {
    if (!isUniqueConstraintError(err)) throw err

    if (input.idempotencyKey) {
      const existingBatch = await db.crawlBatch.findUnique({
        where: { idempotencyKey: input.idempotencyKey },
        select: { id: true },
      })
      if (existingBatch) {
        return {
          status: "duplicate_idempotency",
          existingBatchId: existingBatch.id,
        }
      }
    }

    if (input.scheduledSlot) {
      for (const sourceId of uniqueSourceIds) {
        const existingRun = await db.crawlSourceRun.findUnique({
          where: {
            sourceId_scheduledSlot: {
              sourceId,
              scheduledSlot: input.scheduledSlot,
            },
          },
          select: { id: true },
        })
        if (existingRun) {
          return {
            status: "duplicate_scheduled_slot",
            existingSourceRunId: existingRun.id,
          }
        }
      }
    }

    throw err
  }
}

export type AcquireLeaseResult =
  | { acquired: true; leaseToken: string; leaseExpiresAt: Date }
  | {
      acquired: false
      reason: "NOT_FOUND" | "SOURCE_BUSY" | "ALREADY_CLAIMED" | "TERMINAL"
    }

/**
 * Claims execution of a queued or stale-leased `CrawlSourceRun` using a fresh
 * fencing token. Enforces the partial unique index allowing at most one active
 * pipeline per source across concurrent workers.
 */
export async function acquireSourceRunLease(
  db: PrismaClient,
  input: {
    sourceRunId: string
    workerId: string
    leaseDurationMs?: number
    now?: Date
  }
): Promise<AcquireLeaseResult> {
  const now = input.now ?? new Date()
  const leaseMs = Math.max(5_000, input.leaseDurationMs ?? 60_000)
  const leaseExpiresAt = new Date(now.getTime() + leaseMs)
  const leaseToken = randomUUID()

  try {
    const claimed = await db.$queryRaw<{ id: string }[]>`
      UPDATE "crawl_source_runs"
      SET
        "status" = 'running',
        "lease_token" = ${leaseToken},
        "lease_expires_at" = ${leaseExpiresAt},
        "heartbeat_at" = ${now},
        "worker_id" = ${input.workerId},
        "started_at" = COALESCE("started_at", ${now}),
        "updated_at" = ${now}
      WHERE "id" = ${input.sourceRunId}
        AND (
          "status" = 'queued'
          OR (
            "status" IN ('running', 'waiting_for_user')
            AND ("lease_expires_at" IS NULL OR "lease_expires_at" < ${now})
          )
        )
      RETURNING "id"
    `

    if (claimed.length > 0) {
      return { acquired: true, leaseToken, leaseExpiresAt }
    }

    const row = await db.crawlSourceRun.findUnique({
      where: { id: input.sourceRunId },
      select: { status: true },
    })
    if (!row) return { acquired: false, reason: "NOT_FOUND" }
    if (
      row.status === "queued" ||
      row.status === "running" ||
      row.status === "waiting_for_user" ||
      row.status === "cancelling"
    ) {
      return { acquired: false, reason: "ALREADY_CLAIMED" }
    }
    return { acquired: false, reason: "TERMINAL" }
  } catch (err) {
    if (isUniqueConstraintError(err)) {
      return { acquired: false, reason: "SOURCE_BUSY" }
    }
    throw err
  }
}

export type FencedRunCounters = {
  discoveredCount?: number
  processedCount?: number
  createdCount?: number
  updatedCount?: number
  unchangedCount?: number
  needsReviewCount?: number
  mediaReadyCount?: number
  mediaPendingCount?: number
  mediaMissingCount?: number
  mediaFailedCount?: number
  errorCount?: number
  restrictedCount?: number
}

export type FencedSourceUpdateInput = {
  sourceId: string
  cursorJson?: Record<string, unknown> | null
  cursorUpdatedAt?: Date
  lastCheckedAt?: Date
  lastSuccessfulSyncAt?: Date
  lastNewFoundAt?: Date
  lastErrorSummary?: string | null
}

export type FencedCrawlEventInput = {
  batchId: string
  sourceRunId?: string | null
  sourceId?: string | null
  workItemId?: string | null
  level: CrawlEventLevel
  eventCode: string
  message: string
  detailsJson?: Record<string, unknown> | null
}

/**
 * Updates run phase/checkpoint/heartbeat/terminal status (plus optional source
 * summary/cursor and audit event) strictly verifying `leaseToken`, unexpired
 * `leaseExpiresAt >= now`, and active status inside a `FOR UPDATE` transaction.
 * If verification fails, ZERO writes occur (`applied: false`).
 */
export async function updateSourceRunWithFencing(
  db: DbOrTx,
  input: {
    sourceRunId: string
    leaseToken: string
    leaseDurationMs?: number
    now?: Date
    allowCancelling?: boolean
    phase?: CrawlPhase
    status?: CrawlRunStatus
    cursorJson?: Record<string, unknown> | null
    checkpointJson?: Record<string, unknown> | null
    counters?: FencedRunCounters
    errorCode?: string | null
    errorSummary?: string | null
    sourceUpdate?: FencedSourceUpdateInput | null
    event?: FencedCrawlEventInput | null
  }
): Promise<{ applied: boolean }> {
  const now = input.now ?? new Date()
  const isTerminal =
    input.status === "succeeded" ||
    input.status === "partial" ||
    input.status === "failed" ||
    input.status === "cancelled"
  const allowCancelling =
    input.allowCancelling === true ||
    input.status === "cancelled" ||
    input.status === "cancelling"

  const data: Prisma.CrawlSourceRunUpdateManyMutationInput = {
    heartbeatAt: now,
  }
  if (!isTerminal && input.leaseDurationMs) {
    data.leaseExpiresAt = new Date(now.getTime() + input.leaseDurationMs)
  }
  if (isTerminal) {
    data.finishedAt = now
    data.leaseToken = null
    data.leaseExpiresAt = null
  }
  if (input.phase !== undefined) data.phase = input.phase
  if (input.status !== undefined) data.status = input.status
  if (input.cursorJson !== undefined) {
    data.cursorJson =
      input.cursorJson === null
        ? Prisma.DbNull
        : (input.cursorJson as Prisma.InputJsonValue)
  }
  if (input.checkpointJson !== undefined) {
    data.checkpointJson =
      input.checkpointJson === null
        ? Prisma.DbNull
        : (input.checkpointJson as Prisma.InputJsonValue)
  }
  if (input.errorCode !== undefined) data.errorCode = input.errorCode
  if (input.errorSummary !== undefined) {
    data.errorSummary = input.errorSummary
      ? redactLogMessage(input.errorSummary)
      : null
  }
  if (input.counters) {
    Object.assign(data, input.counters)
  }

  return runInTx(db, async (tx) => {
    try {
      await assertActiveSourceRunLeaseTx(tx, {
        sourceRunId: input.sourceRunId,
        leaseToken: input.leaseToken,
        now,
        allowCancelling,
      })
    } catch (err) {
      if (err instanceof LeaseLostError) {
        return { applied: false }
      }
      throw err
    }

    const res = await tx.crawlSourceRun.updateMany({
      where: {
        id: input.sourceRunId,
        leaseToken: input.leaseToken,
        leaseExpiresAt: { gte: now },
        status: {
          in: allowCancelling
            ? ["running", "cancelling", "waiting_for_user"]
            : ["running", "waiting_for_user"],
        },
      },
      data,
    })

    if (res.count === 0) {
      return { applied: false }
    }

    if (input.sourceUpdate) {
      const su = input.sourceUpdate
      const sourceData: Prisma.PromptSourceUpdateInput = {}
      if (su.cursorJson !== undefined) {
        sourceData.cursorJson =
          su.cursorJson === null
            ? Prisma.DbNull
            : (su.cursorJson as Prisma.InputJsonValue)
        sourceData.cursorUpdatedAt = su.cursorUpdatedAt ?? now
      }
      if (su.lastCheckedAt !== undefined) {
        sourceData.lastCheckedAt = su.lastCheckedAt
      }
      if (su.lastSuccessfulSyncAt !== undefined) {
        sourceData.lastSuccessfulSyncAt = su.lastSuccessfulSyncAt
      }
      if (su.lastNewFoundAt !== undefined) {
        sourceData.lastNewFoundAt = su.lastNewFoundAt
      }
      if (su.lastErrorSummary !== undefined) {
        sourceData.lastErrorSummary = su.lastErrorSummary
          ? redactLogMessage(su.lastErrorSummary)
          : null
      }
      await tx.promptSource.update({
        where: { id: su.sourceId },
        data: sourceData,
      })
    }

    if (input.event) {
      await appendCrawlEvent(tx, input.event)
    }

    return { applied: true }
  })
}

export async function enqueueCrawlWorkItems(
  db: DbOrTx,
  sourceRunId: string,
  items: Array<{
    itemKey: string
    sourceIdentity?: string | null
    targetUrl?: string | null
    operation: CrawlWorkOperation
    maxAttempts?: number
    nextAttemptAt?: Date
    payloadJson?: Record<string, unknown> | null
  }>,
  lease?: { leaseToken: string; now?: Date }
): Promise<{ inserted: number }> {
  if (items.length === 0) return { inserted: 0 }
  return runInTx(db, async (tx) => {
    if (lease) {
      await assertActiveSourceRunLeaseTx(tx, {
        sourceRunId,
        leaseToken: lease.leaseToken,
        now: lease.now,
      })
    }
    const res = await tx.crawlWorkItem.createMany({
      data: items.map((item) => ({
        sourceRunId,
        itemKey: item.itemKey,
        sourceIdentity: item.sourceIdentity ?? null,
        targetUrl: item.targetUrl ?? null,
        operation: item.operation,
        status: "queued",
        maxAttempts: item.maxAttempts ?? 3,
        nextAttemptAt: item.nextAttemptAt ?? new Date(),
        payloadJson: item.payloadJson
          ? sanitizeCrawlDetails(item.payloadJson)
          : undefined,
      })),
      skipDuplicates: true,
    })
    return { inserted: res.count }
  })
}

export type ClaimedWorkItemRow = {
  id: string
  sourceRunId: string
  itemKey: string
  sourceIdentity: string | null
  targetUrl: string | null
  operation: CrawlWorkOperation
  attempt: number
  maxAttempts: number
  leaseToken: string
  payloadJson: Record<string, unknown> | null
}

export type ClaimCrawlWorkItemsInput = {
  sourceRunId?: string
  expectedSourceRunLeaseToken?: string
  limit?: number
  leaseDurationMs?: number
  now?: Date
}

/**
 * Claims ready work items non-blockingly using PostgreSQL `FOR UPDATE SKIP LOCKED`.
 * Strictly verifies the parent `CrawlSourceRun` is active ('running') with an
 * unexpired lease and matching fencing token, and enforces the retry attempt ceiling.
 */
export async function claimCrawlWorkItems(
  db: PrismaClient,
  input: ClaimCrawlWorkItemsInput = {}
): Promise<ClaimedWorkItemRow[]> {
  const now = input.now ?? new Date()
  const limit = Math.max(1, Math.min(input.limit ?? 10, 100))
  const leaseMs = Math.max(5_000, input.leaseDurationMs ?? 60_000)
  const leaseExpiresAt = new Date(now.getTime() + leaseMs)
  const leaseToken = randomUUID()

  const reapFilter = input.sourceRunId
    ? Prisma.sql`AND "source_run_id" = ${input.sourceRunId}`
    : Prisma.empty

  // Reap any crashed/stale items whose attempts have reached or exceeded maxAttempts
  await db.$executeRaw`
    UPDATE "crawl_work_items"
    SET
      "status" = 'failed',
      "error_code" = 'LEASE_EXPIRED_MAX_ATTEMPTS',
      "error_message" = 'Lease expired after reaching maximum attempts',
      "lease_token" = NULL,
      "lease_expires_at" = NULL,
      "finished_at" = ${now},
      "updated_at" = ${now}
    WHERE "status" = 'running'
      AND "lease_expires_at" IS NOT NULL
      AND "lease_expires_at" < ${now}
      AND "attempt" >= "max_attempts"
      ${reapFilter}
  `

  const subqueryRunFilter = input.sourceRunId
    ? Prisma.sql`AND cwi."source_run_id" = ${input.sourceRunId}`
    : Prisma.empty

  const leaseTokenFilter = input.expectedSourceRunLeaseToken
    ? Prisma.sql`AND sr."lease_token" = ${input.expectedSourceRunLeaseToken}`
    : Prisma.empty

  const rows = await db.$queryRaw<
    Array<{
      id: string
      source_run_id: string
      item_key: string
      source_identity: string | null
      target_url: string | null
      operation: string
      attempt: number
      max_attempts: number
      lease_token: string
      payload_json: Record<string, unknown> | null
    }>
  >`
    WITH targets AS (
      SELECT cwi."id"
      FROM "crawl_work_items" AS cwi
      JOIN "crawl_source_runs" AS sr ON sr."id" = cwi."source_run_id"
      WHERE sr."status" = 'running'
        AND sr."lease_expires_at" IS NOT NULL
        AND sr."lease_expires_at" >= ${now}
        ${leaseTokenFilter}
        AND (
          (cwi."status" IN ('queued', 'retry_wait') AND cwi."next_attempt_at" <= ${now})
          OR (cwi."status" = 'running' AND cwi."lease_expires_at" IS NOT NULL AND cwi."lease_expires_at" < ${now})
        )
        AND cwi."attempt" < cwi."max_attempts"
        ${subqueryRunFilter}
      ORDER BY cwi."next_attempt_at" ASC, cwi."created_at" ASC, cwi."id" ASC
      LIMIT ${limit}
      FOR UPDATE OF cwi SKIP LOCKED
    )
    UPDATE "crawl_work_items" AS u
    SET
      "status" = 'running',
      "attempt" = u."attempt" + 1,
      "lease_token" = ${leaseToken},
      "lease_expires_at" = ${leaseExpiresAt},
      "started_at" = COALESCE(u."started_at", ${now}),
      "updated_at" = ${now}
    FROM targets
    WHERE u."id" = targets."id"
    RETURNING
      u."id",
      u."source_run_id",
      u."item_key",
      u."source_identity",
      u."target_url",
      u."operation",
      u."attempt",
      u."max_attempts",
      u."lease_token",
      u."payload_json"
  `

  return rows.map((row) => ({
    id: row.id,
    sourceRunId: row.source_run_id,
    itemKey: row.item_key,
    sourceIdentity: row.source_identity,
    targetUrl: row.target_url,
    operation: row.operation as CrawlWorkOperation,
    attempt: row.attempt,
    maxAttempts: row.max_attempts,
    leaseToken: row.lease_token,
    payloadJson: row.payload_json,
  }))
}

export async function completeCrawlWorkItem(
  db: DbOrTx,
  input: {
    workItemId: string
    leaseToken: string
    status: Exclude<CrawlWorkItemStatus, "queued" | "running">
    errorCode?: string | null
    errorMessage?: string | null
    retryAfterMs?: number | null
    resultJson?: Record<string, unknown> | null
    now?: Date
  }
): Promise<{ updated: boolean; effectiveStatus: CrawlWorkItemStatus }> {
  const now = input.now ?? new Date()
  const item = await db.crawlWorkItem.findUnique({
    where: { id: input.workItemId },
    select: {
      attempt: true,
      maxAttempts: true,
      leaseToken: true,
      leaseExpiresAt: true,
      status: true,
    },
  })
  if (
    !item ||
    item.status !== "running" ||
    item.leaseToken !== input.leaseToken ||
    !item.leaseExpiresAt ||
    item.leaseExpiresAt < now
  ) {
    return {
      updated: false,
      effectiveStatus: (item?.status as CrawlWorkItemStatus) ?? "failed",
    }
  }

  let effectiveStatus: CrawlWorkItemStatus = input.status
  let nextAttemptAt = now
  if (input.status === "retry_wait") {
    const nonRetryable =
      Boolean(
        input.errorCode && NON_RETRYABLE_ERROR_CODES.has(input.errorCode)
      ) || item.attempt >= item.maxAttempts
    if (nonRetryable) {
      effectiveStatus = "failed"
    } else {
      const backoffMs = Math.max(
        1_000,
        input.retryAfterMs ?? 5_000 * Math.pow(2, Math.max(0, item.attempt - 1))
      )
      nextAttemptAt = new Date(now.getTime() + backoffMs)
    }
  }

  const isTerminal = effectiveStatus !== "retry_wait"
  const res = await db.crawlWorkItem.updateMany({
    where: {
      id: input.workItemId,
      status: "running",
      leaseToken: input.leaseToken,
      leaseExpiresAt: { gte: now },
    },
    data: {
      status: effectiveStatus,
      nextAttemptAt,
      leaseToken: null,
      leaseExpiresAt: null,
      errorCode: input.errorCode ?? null,
      errorMessage: input.errorMessage
        ? redactLogMessage(input.errorMessage)
        : null,
      resultJson: input.resultJson
        ? sanitizeCrawlDetails(input.resultJson)
        : undefined,
      finishedAt: isTerminal ? now : null,
    },
  })
  return { updated: res.count > 0, effectiveStatus }
}

export async function heartbeatWorkItem(
  db: DbOrTx,
  input: {
    workItemId: string
    leaseToken: string
    leaseDurationMs?: number
    now?: Date
  }
): Promise<{ applied: boolean }> {
  const now = input.now ?? new Date()
  const leaseMs = Math.max(5_000, input.leaseDurationMs ?? 60_000)
  const leaseExpiresAt = new Date(now.getTime() + leaseMs)
  return runInTx(db, async (tx) => {
    const res = await tx.crawlWorkItem.updateMany({
      where: {
        id: input.workItemId,
        status: "running",
        leaseToken: input.leaseToken,
        leaseExpiresAt: { gte: now },
      },
      data: {
        leaseExpiresAt,
        updatedAt: now,
      },
    })
    return { applied: res.count > 0 }
  })
}

export async function appendCrawlEvent(
  db: DbOrTx,
  input: {
    batchId: string
    sourceRunId?: string | null
    sourceId?: string | null
    workItemId?: string | null
    level: CrawlEventLevel
    eventCode: string
    message: string
    detailsJson?: Record<string, unknown> | null
  }
) {
  return db.crawlEvent.create({
    data: {
      batchId: input.batchId,
      sourceRunId: input.sourceRunId ?? null,
      sourceId: input.sourceId ?? null,
      workItemId: input.workItemId ?? null,
      level: input.level,
      eventCode: input.eventCode,
      message: redactLogMessage(input.message),
      detailsJson: input.detailsJson
        ? sanitizeCrawlDetails(input.detailsJson)
        : undefined,
    },
  })
}

export async function listCrawlEvents(
  db: DbOrTx,
  query: {
    batchId: string
    sourceRunId?: string
    level?: CrawlEventLevel
    page?: number
    pageSize?: number
  }
) {
  const page = clampPromptPage(query.page)
  const pageSize = clampPromptPageSize(query.pageSize)
  const where: Prisma.CrawlEventWhereInput = {
    batchId: query.batchId,
    ...(query.sourceRunId ? { sourceRunId: query.sourceRunId } : {}),
    ...(query.level ? { level: query.level } : {}),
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
      message: row.message,
      detailsJson: (row.detailsJson as Record<string, unknown> | null) ?? null,
      createdAt: row.createdAt.toISOString(),
    })),
    total,
    page,
    pageSize,
    totalPages: Math.max(1, Math.ceil(total / pageSize)),
  }
}
