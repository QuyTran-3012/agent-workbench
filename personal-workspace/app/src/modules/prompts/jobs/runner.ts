import "server-only"

import { randomUUID } from "node:crypto"
import * as fs from "node:fs"
import type { Prisma, PrismaClient } from "@/generated/prisma/client"

import {
  PROMPT_PROTOCOL_VERSION,
  type AdapterOutputFrame,
  type AdapterRequest,
  type CrawlMode,
  type CrawlPhase,
  type CrawlRunStatus,
  type PromptSourceKey,
} from "../contracts"
import {
  acquireSourceRunLease,
  assertActiveSourceRunLeaseTx,
  claimCrawlWorkItems,
  completeCrawlWorkItem,
  enqueueCrawlWorkItems,
  heartbeatWorkItem,
  LeaseLostError,
  updateSourceRunWithFencing,
  type FencedCrawlEventInput,
  type FencedRunCounters,
  type FencedSourceUpdateInput,
} from "../data/crawl-repo"
import { notifyPipelineEvent } from "@/modules/realtime/postgres-notifier"
import { getRealtimeHub } from "@/modules/realtime/event-hub"
import { updateMediaAssetStatusAndRollup } from "../data/media-repo"
import { normalizeAdapterPromptItem } from "../data/normalize"
import {
  ingestNormalizedOutcome,
  upsertNormalizedPrompt,
} from "../data/prompts-repo"
import type { CrawlWorkOperation } from "../data/types"
import { executeLegacyImport } from "../import/execute"
import {
  computeManifestSha256,
  loadVerifiedPersistedLegacyManifest,
} from "../import/manifest"
import type {
  LegacyImportCheckpoint,
  LegacyImportCheckpointCounters,
  LegacyImportManifest,
  LegacyStorageAdapter,
} from "../import/types"
import { downloadRemoteMediaToStaging } from "../media/downloader"
import {
  copyMediaToManagedStorage,
  getPromptLegacyRoot,
  resolveLegacyMediaFilePath,
  resolveStagingMediaFilePath,
  type MediaDecoderMode,
} from "../media/storage"
import {
  resolveBrowserProfileDir,
  resolveStagingDir,
  spawnAdapterSubprocess,
  type SpawnAdapterOptions,
  type SpawnAdapterResult,
} from "./protocol"

export type AdapterErrorFrame = Extract<AdapterOutputFrame, { type: "error" }>

export type HeartbeatRunInput = {
  sourceRunId: string
  leaseToken: string
  leaseDurationMs?: number
  counters?: FencedRunCounters
  cursorJson?: Record<string, unknown> | null
  checkpointJson?: Record<string, unknown> | null
  phase?: CrawlPhase
  now?: Date
}

/**
 * Sends a fencing-protected heartbeat update for the active source run lease.
 */
export async function heartbeatRun(
  db: PrismaClient,
  input: HeartbeatRunInput
): Promise<{ applied: boolean }> {
  return updateSourceRunWithFencing(db, {
    sourceRunId: input.sourceRunId,
    leaseToken: input.leaseToken,
    leaseDurationMs: input.leaseDurationMs ?? 60_000,
    counters: input.counters,
    cursorJson: input.cursorJson,
    checkpointJson: input.checkpointJson,
    phase: input.phase,
    now: input.now,
  })
}

export type RunSourcePipelineInput = {
  sourceRunId: string
  workerId: string
  signal?: AbortSignal
  onProgress?: (counters: FencedRunCounters) => void
  leaseDurationMs?: number
  heartbeatIntervalMs?: number
  spawnAdapter?: (options: SpawnAdapterOptions) => Promise<SpawnAdapterResult>
  customStagingRoot?: string
  customBrowserProfileRoot?: string
  mediaRoot?: string
  legacyRoot?: string
  manifestsRoot?: string
  chunkSize?: number
  manifest?: LegacyImportManifest
  storage?: LegacyStorageAdapter
  fetchFn?: typeof fetch
  resolveIps?: (hostname: string) => Promise<string[]>
  decoderMode?: MediaDecoderMode
  limits?: {
    maxItems?: number
    maxPages?: number
  }
  timeoutSec?: number
}

type ExecutionState = "ok" | "cancelled" | "lease_lost"

export type RollupBatchSignal = {
  scope: "crawl_batch"
  channelId: string
  eventType: "status_change" | "completed"
  timestamp: string
}

export type RollupBatchOptions = {
  deferDispatch?: boolean
}

export type RollupBatchResult = {
  updated: boolean
  previousStatus: string | null
  newStatus: CrawlRunStatus
  signal: RollupBatchSignal | null
}

export async function rollupBatchStatus(
  db: PrismaClient | Prisma.TransactionClient,
  batchId: string,
  options?: RollupBatchOptions
): Promise<RollupBatchResult> {
  if (!db?.crawlSourceRun?.findMany || !db?.crawlBatch?.update) {
    return {
      updated: false,
      previousStatus: null,
      newStatus: "queued",
      signal: null,
    }
  }

  let currentStatus: string | null = null
  if (typeof db.crawlBatch?.findUnique === "function") {
    const current = await db.crawlBatch.findUnique({
      where: { id: batchId },
      select: { status: true },
    })
    currentStatus = current?.status ?? null
  }

  const runs = await db.crawlSourceRun.findMany({
    where: { batchId },
    select: { status: true },
  })
  if (runs.length === 0) {
    return {
      updated: false,
      previousStatus: currentStatus,
      newStatus: (currentStatus as CrawlRunStatus) ?? "queued",
      signal: null,
    }
  }

  const hasPending = runs.some((r) =>
    ["queued", "running", "cancelling"].includes(r.status)
  )

  let newStatus: CrawlRunStatus
  let isTerminal = false

  if (hasPending) {
    newStatus = "running"
  } else {
    isTerminal = true
    const allSucceeded = runs.every((r) => r.status === "succeeded")
    const allFailed = runs.every((r) => r.status === "failed")
    const allCancelled = runs.every((r) => r.status === "cancelled")
    const anyWaiting = runs.some((r) => r.status === "waiting_for_user")

    if (allSucceeded) {
      newStatus = "succeeded"
    } else if (allFailed) {
      newStatus = "failed"
    } else if (allCancelled) {
      newStatus = "cancelled"
    } else if (anyWaiting) {
      newStatus = "waiting_for_user"
    } else {
      newStatus = "partial"
    }
  }

  // Only update DB and dispatch event if status actually changed!
  if (currentStatus !== null && currentStatus === newStatus) {
    return {
      updated: false,
      previousStatus: currentStatus,
      newStatus,
      signal: null,
    }
  }

  const updateData: { status: string; finishedAt?: Date } = { status: newStatus }
  if (isTerminal && newStatus !== "waiting_for_user") {
    updateData.finishedAt = new Date()
  }

  await db.crawlBatch.update({
    where: { id: batchId },
    data: updateData,
  })

  const eventType =
    isTerminal && newStatus !== "waiting_for_user"
      ? ("completed" as const)
      : ("status_change" as const)

  const signal: RollupBatchSignal = {
    scope: "crawl_batch",
    channelId: batchId,
    eventType,
    timestamp: new Date().toISOString(),
  }

  if (!options?.deferDispatch) {
    if (typeof db.$executeRawUnsafe === "function") {
      await notifyPipelineEvent(db, signal).catch(() => {})
    }
    getRealtimeHub().dispatch(signal)
  }

  return {
    updated: true,
    previousStatus: currentStatus,
    newStatus,
    signal,
  }
}

export async function processMediaWorkItems(options: {
  db: PrismaClient
  runId: string
  leaseToken: string
  stagingDir: string
  counters: FencedRunCounters
  checkExecutionState: () => Promise<ExecutionState>
  notifyProgress: () => void
  signal?: AbortSignal
  mediaRoot?: string
  legacyRoot?: string
  fetchFn?: typeof fetch
  resolveIps?: (hostname: string) => Promise<string[]>
  decoderMode?: MediaDecoderMode
}): Promise<{ cancelled: boolean; leaseLost: boolean }> {
  const phaseRes = await updateSourceRunWithFencing(options.db, {
    sourceRunId: options.runId,
    leaseToken: options.leaseToken,
    phase: "media",
  })
  if (!phaseRes.applied) {
    return { cancelled: false, leaseLost: true }
  }

  while (true) {
    const state = await options.checkExecutionState()
    if (state !== "ok") {
      return {
        cancelled: state === "cancelled",
        leaseLost: state === "lease_lost",
      }
    }

    // Claim 1 item at a time so work begins immediately after lease acquisition,
    // avoiding later items expiring before processing begins.
    const claimed = await claimCrawlWorkItems(options.db, {
      sourceRunId: options.runId,
      expectedSourceRunLeaseToken: options.leaseToken,
      limit: 1,
    })

    if (claimed.length === 0) {
      break
    }

    const item = claimed[0]!
    const loopState = await options.checkExecutionState()
    if (loopState !== "ok") {
      return {
        cancelled: loopState === "cancelled",
        leaseLost: loopState === "lease_lost",
      }
    }

    const payload = item.payloadJson
    let tempFileToCleanup: string | null = null
    let itemHeartbeatTimer: NodeJS.Timeout | null = null

    try {
      // Keep work item lease fresh during slow media processing
      itemHeartbeatTimer = setInterval(async () => {
        try {
          await heartbeatWorkItem(options.db, {
            workItemId: item.id,
            leaseToken: item.leaseToken,
            leaseDurationMs: 60_000,
          })
        } catch {
          // ignore transient heartbeat error
        }
      }, 15_000)

      let sourceFilePath = ""
      let sourceRootForCopy = options.stagingDir

      if (payload?.stagedRelativePath) {
        sourceFilePath = resolveStagingMediaFilePath(
          payload.stagedRelativePath as string,
          options.stagingDir
        )
        sourceRootForCopy = options.stagingDir
      } else if (payload?.legacyRelativePath) {
        const legRoot = options.legacyRoot ?? getPromptLegacyRoot()
        sourceFilePath = resolveLegacyMediaFilePath(
          payload.legacyRelativePath as string,
          legRoot
        )
        sourceRootForCopy = legRoot
      } else if (payload?.remoteUrl) {
        const remoteUrl = payload.remoteUrl as string
        const sourceKey = payload.sourceKey as PromptSourceKey
        const dlRelPath = `dl-${randomUUID()}.media`
        const dlResult = await downloadRemoteMediaToStaging({
          sourceKey,
          remoteUrl,
          stagingDir: options.stagingDir,
          stagedRelativePath: dlRelPath,
          expectedMime: (payload?.expectedMime as string) ?? null,
          signal: options.signal,
          resolveIps: options.resolveIps,
          fetchFn: options.fetchFn,
          decoderMode: options.decoderMode,
        })
        sourceFilePath = dlResult.stagedFilePath
        tempFileToCleanup = dlResult.stagedFilePath
        sourceRootForCopy = options.stagingDir
      }

      if (!sourceFilePath || !fs.existsSync(sourceFilePath)) {
        throw new Error(`SOURCE_FILE_NOT_FOUND`)
      }

      const copyRes = await copyMediaToManagedStorage({
        sourceFilePath,
        sourceRoot: sourceRootForCopy,
        storageKey: payload?.storageKey as string,
        expectedMime: (payload?.expectedMime as string) ?? null,
        expectedSha256: (payload?.expectedSha256 as string) ?? null,
        customRoot: options.mediaRoot,
        decoderMode: options.decoderMode,
      })

      // Re-check lease & commit ready status atomically inside the SAME transaction
      let itemCompleted = false
      await options.db.$transaction(async (tx) => {
        await assertActiveSourceRunLeaseTx(tx, {
          sourceRunId: options.runId,
          leaseToken: options.leaseToken,
        })
        const completeRes = await completeCrawlWorkItem(tx, {
          workItemId: item.id,
          leaseToken: item.leaseToken,
          status: "succeeded",
          resultJson: {
            byteSize: Number(copyRes.byteSize),
            sha256: copyRes.sha256,
          },
        })
        if (!completeRes.updated) {
          // Fenced completion was rejected: item lease lost / taken over / reaped!
          return
        }
        itemCompleted = true
        if (payload?.assetId) {
          await updateMediaAssetStatusAndRollup(tx, {
            assetId: payload.assetId as string,
            status: "ready",
            byteSize: copyRes.byteSize,
            sha256: copyRes.sha256,
            mimeType: copyRes.detectedMime,
          })
        }
      })

      // Never increase success counters if fenced completion was rejected
      if (itemCompleted) {
        options.counters.mediaReadyCount =
          (options.counters.mediaReadyCount ?? 0) + 1
        if ((options.counters.mediaPendingCount ?? 0) > 0) {
          options.counters.mediaPendingCount!--
        }
      }
    } catch (err) {
      if (err instanceof LeaseLostError) {
        return { cancelled: false, leaseLost: true }
      }

      const errMsg = err instanceof Error ? err.message : String(err)
      let failureRecorded = false

      try {
        await options.db.$transaction(async (tx) => {
          await assertActiveSourceRunLeaseTx(tx, {
            sourceRunId: options.runId,
            leaseToken: options.leaseToken,
          })
          const completeRes = await completeCrawlWorkItem(tx, {
            workItemId: item.id,
            leaseToken: item.leaseToken,
            status: "failed",
            errorCode: "MEDIA_COPY_FAILED",
            errorMessage: errMsg,
          })
          if (!completeRes.updated) {
            return
          }
          failureRecorded = true
          if (payload?.assetId) {
            await updateMediaAssetStatusAndRollup(tx, {
              assetId: payload.assetId as string,
              status: "failed",
              error: errMsg,
            })
          }
        })
      } catch (failErr) {
        if (failErr instanceof LeaseLostError) {
          return { cancelled: false, leaseLost: true }
        }
      }

      if (failureRecorded) {
        options.counters.mediaFailedCount =
          (options.counters.mediaFailedCount ?? 0) + 1
        if ((options.counters.mediaPendingCount ?? 0) > 0) {
          options.counters.mediaPendingCount!--
        }
        options.counters.errorCount = (options.counters.errorCount ?? 0) + 1
      }
    } finally {
      if (itemHeartbeatTimer) {
        clearInterval(itemHeartbeatTimer)
      }
      if (tempFileToCleanup && fs.existsSync(tempFileToCleanup)) {
        await fs.promises.unlink(tempFileToCleanup).catch(() => {})
      }
    }

    options.notifyProgress()
  }

  return { cancelled: false, leaseLost: false }
}

async function finalizeRunStatus(opts: {
  db: PrismaClient
  run: { id: string; batchId: string }
  source: { id: string }
  leaseToken: string
  counters: FencedRunCounters
  errorFrame: (AdapterOutputFrame & { type: "error" }) | null
  subResult?: SpawnAdapterResult
  subError?: unknown
  mode: CrawlMode
}): Promise<{ status: CrawlRunStatus; applied: boolean }> {
  const { db, run, source, leaseToken, counters, errorFrame, subResult, subError } =
    opts

  let finalStatus: CrawlRunStatus = "succeeded"
  let errorCode: string | null = null
  let errorSummary: string | null = null

  if (
    errorFrame?.requiresUserAction ||
    errorFrame?.code === "CLOUDFLARE_CHALLENGE" ||
    errorFrame?.code === "WAITING_FOR_USER"
  ) {
    finalStatus = "waiting_for_user"
    errorCode = errorFrame.code
    errorSummary =
      errorFrame.message ||
      "Cloudflare challenge detected, waiting for user action"
  } else if (errorFrame) {
    errorCode = errorFrame.code
    errorSummary = errorFrame.message
    if (
      (counters.processedCount ?? 0) > 0 ||
      (counters.discoveredCount ?? 0) > 0
    ) {
      finalStatus = "partial"
    } else {
      finalStatus = "failed"
    }
  } else if (subError) {
    const errWithCode = subError as { code?: string; message?: string }
    errorCode = errWithCode?.code || "SUBPROCESS_PROTOCOL_ERROR"
    errorSummary =
      subError instanceof Error ? subError.message : String(subError)
    if (
      (counters.processedCount ?? 0) > 0 ||
      (counters.discoveredCount ?? 0) > 0
    ) {
      finalStatus = "partial"
    } else {
      finalStatus = "failed"
    }
  } else if (subResult && subResult.exitCode !== 0) {
    errorCode = "SUBPROCESS_EXIT_ERROR"
    errorSummary =
      subResult.stderr.trim() ||
      `Subprocess exited with code ${subResult.exitCode}`
    if (
      (counters.processedCount ?? 0) > 0 ||
      (counters.discoveredCount ?? 0) > 0
    ) {
      finalStatus = "partial"
    } else {
      finalStatus = "failed"
    }
  } else if (
    (counters.errorCount ?? 0) > 0 ||
    (counters.mediaFailedCount ?? 0) > 0
  ) {
    if (
      (counters.createdCount ?? 0) > 0 ||
      (counters.updatedCount ?? 0) > 0 ||
      (counters.unchangedCount ?? 0) > 0 ||
      (counters.mediaReadyCount ?? 0) > 0
    ) {
      finalStatus = "partial"
      errorSummary = `Run finished with ${counters.errorCount ?? 0} errors and ${counters.mediaFailedCount ?? 0} media failures`
    } else {
      finalStatus = "failed"
      errorSummary = `Run failed with ${counters.errorCount ?? 0} errors`
    }
  } else {
    finalStatus = "succeeded"
  }

  const now = new Date()
  let sourceUpdate: FencedSourceUpdateInput
  if (finalStatus === "succeeded") {
    sourceUpdate = {
      sourceId: source.id,
      lastCheckedAt: now,
      lastSuccessfulSyncAt: now,
      ...((counters.createdCount ?? 0) > 0 ? { lastNewFoundAt: now } : {}),
      lastErrorSummary: null,
    }
  } else if (finalStatus === "partial") {
    sourceUpdate = {
      sourceId: source.id,
      lastCheckedAt: now,
      ...((counters.createdCount ?? 0) > 0 ? { lastNewFoundAt: now } : {}),
      lastErrorSummary: errorSummary,
    }
  } else {
    // Strictly preserve: Never display "0 new" on failure, never mark sync successful
    sourceUpdate = {
      sourceId: source.id,
      lastCheckedAt: now,
      lastErrorSummary: errorSummary ?? "Discovery failed",
    }
  }

  const event: FencedCrawlEventInput | null =
    errorCode ||
    finalStatus === "failed" ||
    finalStatus === "waiting_for_user"
      ? {
          batchId: run.batchId,
          sourceRunId: run.id,
          sourceId: source.id,
          level: finalStatus === "waiting_for_user" ? "warn" : "error",
          eventCode: errorCode ?? "RUN_FAILED",
          message: errorSummary ?? "Run completed with failure",
          detailsJson: {
            mode: opts.mode,
            finalStatus,
            counters,
          },
        }
      : null

  const finRes = await updateSourceRunWithFencing(db, {
    sourceRunId: run.id,
    leaseToken,
    status: finalStatus,
    counters,
    errorCode,
    errorSummary,
    sourceUpdate,
    event,
  })

  return { status: finalStatus, applied: finRes.applied }
}

/**
 * Executes a full pipeline run for a claimed CrawlSourceRun across its lifecycle.
 */
export async function runSourcePipeline(
  db: PrismaClient,
  input: RunSourcePipelineInput
): Promise<CrawlRunStatus> {
  // Bước 1: Chiếm quyền thực thi (acquireSourceRunLease)
  const leaseDurationMs = input.leaseDurationMs ?? 60_000
  const leaseRes = await acquireSourceRunLease(db, {
    sourceRunId: input.sourceRunId,
    workerId: input.workerId,
    leaseDurationMs,
  })

  if (!leaseRes.acquired) {
    const currentRun = await db.crawlSourceRun.findUnique({
      where: { id: input.sourceRunId },
      select: { status: true },
    })
    return (currentRun?.status as CrawlRunStatus) ?? "failed"
  }

  const leaseToken = leaseRes.leaseToken

  // Bước 2: Đọc thông tin run và source
  const run = await db.crawlSourceRun.findUnique({
    where: { id: input.sourceRunId },
    include: {
      source: true,
      batch: true,
    },
  })

  if (!run || !run.source) {
    await updateSourceRunWithFencing(db, {
      sourceRunId: input.sourceRunId,
      leaseToken,
      status: "failed",
      errorCode: "SOURCE_NOT_FOUND",
      errorSummary: "Run or associated source does not exist",
    })
    return "failed"
  }

  const source = run.source
  const sourceKey = source.key as PromptSourceKey
  const mode = run.mode as CrawlMode

  if (run.batch && run.batch.status === "queued") {
    await db.crawlBatch
      .updateMany({
        where: { id: run.batchId, status: "queued" },
        data: { status: "running", startedAt: run.batch.startedAt ?? new Date() },
      })
      .catch(() => {})
  }

  const counters: FencedRunCounters = {
    discoveredCount: run.discoveredCount ?? 0,
    processedCount: run.processedCount ?? 0,
    createdCount: run.createdCount ?? 0,
    updatedCount: run.updatedCount ?? 0,
    unchangedCount: run.unchangedCount ?? 0,
    needsReviewCount: run.needsReviewCount ?? 0,
    mediaReadyCount: run.mediaReadyCount ?? 0,
    mediaPendingCount: run.mediaPendingCount ?? 0,
    mediaMissingCount: run.mediaMissingCount ?? 0,
    mediaFailedCount: run.mediaFailedCount ?? 0,
    errorCount: run.errorCount ?? 0,
    restrictedCount: run.restrictedCount ?? 0,
  }

  let lastProgressEmitTime = 0
  const notifyProgress = () => {
    input.onProgress?.({ ...counters })
    const nowMs = Date.now()
    if (nowMs - lastProgressEmitTime >= 1_000) {
      lastProgressEmitTime = nowMs
      const progressSignal = {
        scope: "crawl_batch",
        channelId: run.batchId,
        eventType: "progress" as const,
        timestamp: new Date().toISOString(),
      }
      notifyPipelineEvent(db, progressSignal).catch(() => {})
      getRealtimeHub().dispatch(progressSignal)
    }
  }

  // Bước 3: Coordinate AbortController, cancellation, and active lease fencing
  let isCancelled = false
  let leaseLost = false
  const runAbortController = new AbortController()

  const onParentAbort = () => {
    runAbortController.abort(input.signal?.reason ?? "ABORT_SIGNAL")
  }
  if (input.signal) {
    if (input.signal.aborted) {
      onParentAbort()
    } else {
      input.signal.addEventListener("abort", onParentAbort, { once: true })
    }
  }

  const markLeaseLost = () => {
    if (!leaseLost) {
      leaseLost = true
      runAbortController.abort("LEASE_LOST")
    }
  }

  const markCancelled = () => {
    if (!isCancelled) {
      isCancelled = true
      runAbortController.abort("CANCELLED")
    }
  }

  const checkExecutionState = async (): Promise<ExecutionState> => {
    if (leaseLost) return "lease_lost"
    if (isCancelled || input.signal?.aborted) {
      return "cancelled"
    }
    const checkRun = await db.crawlSourceRun.findUnique({
      where: { id: run.id },
      select: { status: true, leaseToken: true, leaseExpiresAt: true },
    })
    if (!checkRun) {
      markLeaseLost()
      return "lease_lost"
    }
    if (
      checkRun.status === "cancelling" ||
      checkRun.status === "cancelled"
    ) {
      if (!checkRun.leaseToken || checkRun.leaseToken === leaseToken) {
        markCancelled()
        return "cancelled"
      }
      markLeaseLost()
      return "lease_lost"
    }
    if (
      checkRun.leaseToken !== leaseToken ||
      !checkRun.leaseExpiresAt ||
      checkRun.leaseExpiresAt.getTime() < Date.now()
    ) {
      markLeaseLost()
      return "lease_lost"
    }
    return "ok"
  }

  const readCurrentRunStatus = async (fallback: CrawlRunStatus): Promise<CrawlRunStatus> => {
    const latest = await db.crawlSourceRun.findUnique({
      where: { id: run.id },
      select: { status: true },
    })
    return (latest?.status as CrawlRunStatus) ?? fallback
  }

  const heartbeatIntervalMs = input.heartbeatIntervalMs ?? 15_000
  let hbInFlight = false
  const heartbeatTimer = setInterval(async () => {
    if (hbInFlight || leaseLost || isCancelled) return
    hbInFlight = true
    try {
      const state = await checkExecutionState()
      if (state !== "ok") {
        clearInterval(heartbeatTimer)
        return
      }
      const hb = await heartbeatRun(db, {
        sourceRunId: run.id,
        leaseToken,
        leaseDurationMs,
        counters,
      })
      if (!hb.applied) {
        markLeaseLost()
        clearInterval(heartbeatTimer)
      }
    } catch {
      // transient heartbeat failure suppressed
    } finally {
      hbInFlight = false
    }
  }, heartbeatIntervalMs)

  try {
    const initialState = await checkExecutionState()
    if (initialState === "lease_lost") {
      return await readCurrentRunStatus("failed")
    }
    if (initialState === "cancelled") {
      const cancelRes = await updateSourceRunWithFencing(db, {
        sourceRunId: run.id,
        leaseToken,
        status: "cancelled",
        counters,
        allowCancelling: true,
        errorSummary: "Pipeline was cancelled before execution started",
      })
      if (cancelRes.applied) {
        await rollupBatchStatus(db, run.batchId)
      }
      return "cancelled"
    }

    // Bước 4: Xử lý theo 5 chế độ tại mục 6.1

    // 1) legacy_import
    if (mode === "legacy_import") {
      const initRes = await updateSourceRunWithFencing(db, {
        sourceRunId: run.id,
        leaseToken,
        phase: "normalization",
        status: "running",
      })
      if (!initRes.applied) {
        markLeaseLost()
        return await readCurrentRunStatus("failed")
      }

      const reqJson = (run.batch?.requestJson ?? null) as
        | {
            manifestId?: unknown
            manifestSha256?: unknown
            sourceSnapshotHash?: unknown
          }
        | null

      let manifest: LegacyImportManifest
      try {
        if (typeof reqJson?.manifestId === "string" && reqJson.manifestId) {
          manifest = await loadVerifiedPersistedLegacyManifest({
            manifestId: reqJson.manifestId,
            sourceKey,
            expectedManifestSha256:
              typeof reqJson.manifestSha256 === "string"
                ? reqJson.manifestSha256
                : undefined,
            expectedSourceSnapshotHash:
              typeof reqJson.sourceSnapshotHash === "string"
                ? reqJson.sourceSnapshotHash
                : undefined,
            legacyRoot: input.legacyRoot,
            manifestsRoot: input.manifestsRoot,
          })
        } else if (input.manifest) {
          const computed = computeManifestSha256(input.manifest.items)
          if (
            computed.toLowerCase() !==
            input.manifest.manifestSha256.toLowerCase()
          ) {
            throw new Error("MANIFEST_TAMPERED_OR_INVALID")
          }
          if (input.manifest.sourceKey !== sourceKey) {
            throw new Error("MANIFEST_SOURCE_MISMATCH")
          }
          manifest = input.manifest
        } else {
          throw new Error("LEGACY_IMPORT_MANIFEST_REQUIRED")
        }
      } catch (manifestErr) {
        const msg =
          manifestErr instanceof Error
            ? manifestErr.message
            : String(manifestErr)
        const now = new Date()
        const failRes = await updateSourceRunWithFencing(db, {
          sourceRunId: run.id,
          leaseToken,
          status: "failed",
          counters,
          errorCode: msg.split(":")[0] || "MANIFEST_INVALID",
          errorSummary: msg,
          sourceUpdate: {
            sourceId: source.id,
            lastCheckedAt: now,
            lastErrorSummary: msg,
          },
          event: {
            batchId: run.batchId,
            sourceRunId: run.id,
            sourceId: source.id,
            level: "error",
            eventCode: "LEGACY_MANIFEST_VERIFICATION_FAILED",
            message: msg,
          },
        })
        if (failRes.applied) {
          await rollupBatchStatus(db, run.batchId)
          return "failed"
        }
        return await readCurrentRunStatus("failed")
      }

      // Restore chunk checkpoint if resuming the exact verified manifest
      const savedCp = (run.checkpointJson ?? null) as Partial<LegacyImportCheckpoint> | null
      let startIndex = 0
      let initialCounters: Partial<LegacyImportCheckpointCounters> | undefined
      if (
        savedCp &&
        savedCp.kind === "legacy_import" &&
        savedCp.manifestId === manifest.manifestId &&
        savedCp.manifestSha256?.toLowerCase() ===
          manifest.manifestSha256.toLowerCase() &&
        typeof savedCp.nextIndex === "number" &&
        savedCp.nextIndex > 0
      ) {
        startIndex = Math.min(savedCp.nextIndex, manifest.items.length)
        initialCounters = savedCp.counters
      }

      const importResult = await executeLegacyImport(db, {
        manifest,
        sourceId: source.id,
        batchId: run.batchId,
        sourceRunId: run.id,
        leaseToken,
        legacyRoot: input.legacyRoot,
        mediaRoot: input.mediaRoot,
        storage: input.storage,
        chunkSize: input.chunkSize,
        startIndex,
        initialCounters,
        shouldAbort: async () => (await checkExecutionState()) !== "ok",
        onChunk: (prog) => {
          counters.discoveredCount = manifest.items.length
          counters.processedCount = prog.checkpoint.counters.totalProcessed
          counters.createdCount = prog.checkpoint.counters.createdCount
          counters.updatedCount = prog.checkpoint.counters.revisionCount
          counters.unchangedCount = prog.checkpoint.counters.unchangedCount
          counters.mediaReadyCount = prog.checkpoint.counters.mediaCopiedCount
          counters.mediaFailedCount = prog.checkpoint.counters.mediaFailedCount
          counters.mediaMissingCount = prog.checkpoint.counters.missingMediaCount
          counters.needsReviewCount = prog.checkpoint.counters.quarantinedCount
          counters.errorCount =
            prog.checkpoint.counters.mediaFailedCount +
            prog.checkpoint.counters.quarantinedCount
          notifyProgress()
        },
      })

      if (importResult.leaseLost) {
        markLeaseLost()
        return await readCurrentRunStatus("failed")
      }

      counters.discoveredCount = manifest.items.length
      counters.processedCount = importResult.totalProcessed
      counters.createdCount = importResult.createdCount
      counters.updatedCount = importResult.revisionCount
      counters.unchangedCount = importResult.unchangedCount
      counters.mediaReadyCount = importResult.mediaCopiedCount
      counters.mediaFailedCount = importResult.mediaFailedCount
      counters.mediaMissingCount = importResult.missingMediaCount
      counters.errorCount =
        importResult.mediaFailedCount + (importResult.quarantinedCount ?? 0)
      counters.needsReviewCount = importResult.quarantinedCount ?? 0
      notifyProgress()

      const postImportState = await checkExecutionState()
      if (postImportState === "lease_lost") {
        return await readCurrentRunStatus("failed")
      }
      if (importResult.cancelled || postImportState === "cancelled") {
        const cancelRes = await updateSourceRunWithFencing(db, {
          sourceRunId: run.id,
          leaseToken,
          status: "cancelled",
          counters,
          checkpointJson:
            importResult.checkpoint as unknown as Record<string, unknown>,
          allowCancelling: true,
          errorSummary: "Pipeline was cancelled during legacy import",
        })
        if (cancelRes.applied) {
          await rollupBatchStatus(db, run.batchId)
        }
        return "cancelled"
      }

      const finalStatus: CrawlRunStatus =
        importResult.mediaFailedCount > 0 ||
        (importResult.quarantinedCount ?? 0) > 0
          ? "partial"
          : "succeeded"

      const completedAt = new Date()
      const finishRes = await updateSourceRunWithFencing(db, {
        sourceRunId: run.id,
        leaseToken,
        status: finalStatus,
        counters,
        checkpointJson:
          importResult.checkpoint as unknown as Record<string, unknown>,
        sourceUpdate: {
          sourceId: source.id,
          lastCheckedAt: completedAt,
          lastSuccessfulSyncAt: completedAt,
          ...(importResult.createdCount > 0
            ? { lastNewFoundAt: completedAt }
            : {}),
          lastErrorSummary:
            finalStatus === "partial"
              ? "Completed with partial media/quarantine warnings"
              : null,
        },
      })

      if (!finishRes.applied) {
        markLeaseLost()
        return await readCurrentRunStatus("failed")
      }

      await rollupBatchStatus(db, run.batchId)
      return finalStatus
    }

    // 2) check_new
    if (mode === "check_new") {
      const initRes = await updateSourceRunWithFencing(db, {
        sourceRunId: run.id,
        leaseToken,
        phase: "discovery",
        status: "running",
      })
      if (!initRes.applied) {
        markLeaseLost()
        return await readCurrentRunStatus("failed")
      }

      const stagingDir = resolveStagingDir(
        sourceKey,
        run.id,
        input.customStagingRoot
      )
      const browserProfileDir = resolveBrowserProfileDir(
        sourceKey,
        input.customBrowserProfileRoot
      )

      const adapterRequest: AdapterRequest = {
        protocolVersion: PROMPT_PROTOCOL_VERSION,
        source: sourceKey,
        mode: "check_new",
        runId: run.id,
        batchId: run.batchId,
        leaseToken,
        cursor: (source.cursorJson as Record<string, unknown> | null) ?? null,
        limits: {
          maxItems: input.limits?.maxItems ?? 100,
          maxPages: input.limits?.maxPages ?? 10,
          downloadMedia: false,
        },
        stagingDir,
        browserProfileDir,
        timeoutSec: input.timeoutSec ?? 600,
      }

      const runState = {
        errorFrame: null as AdapterErrorFrame | null,
        subError: null as unknown,
      }
      const spawner = input.spawnAdapter ?? spawnAdapterSubprocess

      let subResult: SpawnAdapterResult | undefined
      try {
        subResult = await spawner({
          request: adapterRequest,
          signal: runAbortController.signal,
          onFrame: async (frame) => {
            if ((await checkExecutionState()) !== "ok") return

            if (frame.type === "item") {
              const itemIdentity = frame.item.sourceIdentity
              const existing = await db.promptEntry.findUnique({
                where: {
                  sourceId_sourceIdentity: {
                    sourceId: source.id,
                    sourceIdentity: itemIdentity,
                  },
                },
                select: { id: true },
              })

              counters.discoveredCount = (counters.discoveredCount ?? 0) + 1
              counters.processedCount = (counters.processedCount ?? 0) + 1

              if (!existing) {
                counters.createdCount = (counters.createdCount ?? 0) + 1
              } else {
                counters.unchangedCount = (counters.unchangedCount ?? 0) + 1
              }
              notifyProgress()
            } else if (frame.type === "checkpoint") {
              const cpRes = await updateSourceRunWithFencing(db, {
                sourceRunId: run.id,
                leaseToken,
                checkpointJson: frame.cursor,
              })
              if (!cpRes.applied) {
                markLeaseLost()
                return
              }
            } else if (frame.type === "error") {
              runState.errorFrame = frame
            }
          },
        })
      } catch (err) {
        if (err instanceof LeaseLostError) {
          markLeaseLost()
        } else {
          runState.subError = err
        }
      }

      const postState = await checkExecutionState()
      if (postState === "lease_lost") {
        return await readCurrentRunStatus("failed")
      }
      if (postState === "cancelled") {
        const cancelRes = await updateSourceRunWithFencing(db, {
          sourceRunId: run.id,
          leaseToken,
          status: "cancelled",
          counters,
          allowCancelling: true,
          errorSummary: "Pipeline was cancelled during check_new",
        })
        if (cancelRes.applied) {
          await rollupBatchStatus(db, run.batchId)
        }
        return "cancelled"
      }

      const finalized = await finalizeRunStatus({
        db,
        run,
        source,
        leaseToken,
        counters,
        errorFrame: runState.errorFrame,
        subResult,
        subError: runState.subError,
        mode: "check_new",
      })
      if (!finalized.applied) {
        return await readCurrentRunStatus("failed")
      }

      await rollupBatchStatus(db, run.batchId)
      return finalized.status
    }

    // 3) incremental_sync
    if (mode === "incremental_sync") {
      const initRes = await updateSourceRunWithFencing(db, {
        sourceRunId: run.id,
        leaseToken,
        phase: "discovery",
        status: "running",
      })
      if (!initRes.applied) {
        markLeaseLost()
        return await readCurrentRunStatus("failed")
      }

      const stagingDir = resolveStagingDir(
        sourceKey,
        run.id,
        input.customStagingRoot
      )
      const browserProfileDir = resolveBrowserProfileDir(
        sourceKey,
        input.customBrowserProfileRoot
      )

      const adapterRequest: AdapterRequest = {
        protocolVersion: PROMPT_PROTOCOL_VERSION,
        source: sourceKey,
        mode: "incremental_sync",
        runId: run.id,
        batchId: run.batchId,
        leaseToken,
        cursor: (source.cursorJson as Record<string, unknown> | null) ?? null,
        limits: {
          maxItems: input.limits?.maxItems ?? 100,
          maxPages: input.limits?.maxPages ?? 10,
          downloadMedia: source.downloadImagesOnSync,
        },
        stagingDir,
        browserProfileDir,
        timeoutSec: input.timeoutSec ?? 600,
      }

      const runState = {
        errorFrame: null as AdapterErrorFrame | null,
        subError: null as unknown,
      }
      const spawner = input.spawnAdapter ?? spawnAdapterSubprocess

      let subResult: SpawnAdapterResult | undefined
      try {
        subResult = await spawner({
          request: adapterRequest,
          signal: runAbortController.signal,
          onFrame: async (frame) => {
            if ((await checkExecutionState()) !== "ok") return

            if (frame.type === "item") {
              const outcome = normalizeAdapterPromptItem(frame.item, sourceKey)
              if (outcome.status === "quarantined") {
                try {
                  await ingestNormalizedOutcome(db, {
                    sourceId: source.id,
                    outcome,
                    batchId: run.batchId,
                    sourceRunId: run.id,
                    lease: { sourceRunId: run.id, leaseToken },
                    isBaselineImport: false,
                  })
                } catch (qErr) {
                  if (qErr instanceof LeaseLostError) {
                    markLeaseLost()
                    return
                  }
                  throw qErr
                }
                counters.errorCount = (counters.errorCount ?? 0) + 1
                counters.processedCount = (counters.processedCount ?? 0) + 1
                counters.needsReviewCount = (counters.needsReviewCount ?? 0) + 1
                notifyProgress()
                return
              }

              try {
                const txResult = await db.$transaction(async (tx) => {
                  const upsertRes = await upsertNormalizedPrompt(tx, {
                    sourceId: source.id,
                    data: outcome.data,
                    batchId: run.batchId,
                    sourceRunId: run.id,
                    lease: { sourceRunId: run.id, leaseToken },
                    isBaselineImport: false,
                  })

                  let insertedMediaCount = 0
                  if (upsertRes.action !== "quarantined" && upsertRes.revisionId) {
                    const mediaToEnqueue = []
                    for (const m of outcome.data.media) {
                      const pm = await tx.promptMedia.findFirst({
                        where: {
                          revisionId: upsertRes.revisionId,
                          mediaKey: m.mediaKey,
                        },
                        include: { asset: true },
                      })

                      const hasStaged = Boolean(m.stagedRelativePath)
                      const hasRemote = Boolean(m.remoteUrl)
                      const needsDownload =
                        pm?.asset &&
                        pm.asset.status !== "ready" &&
                        (hasStaged ||
                          (hasRemote && source.downloadImagesOnSync))

                      if (needsDownload && pm?.asset) {
                        mediaToEnqueue.push({
                          itemKey: `${upsertRes.promptId}:${m.mediaKey}`,
                          sourceIdentity: outcome.data.sourceIdentity,
                          targetUrl: m.remoteUrl ?? m.rawRemoteUrl ?? null,
                          operation: "download_media" as CrawlWorkOperation,
                          maxAttempts: 3,
                          payloadJson: {
                            promptId: upsertRes.promptId,
                            revisionId: upsertRes.revisionId,
                            mediaKey: m.mediaKey,
                            assetId: pm.asset.id,
                            storageKey: pm.asset.storageKey,
                            stagedRelativePath: m.stagedRelativePath,
                            remoteUrl: m.remoteUrl,
                            rawRemoteUrl: m.rawRemoteUrl,
                            expectedMime: m.expectedMime,
                            expectedSha256: m.sha256,
                            bytes: m.bytes,
                            sourceKey,
                          },
                        })
                      }
                    }

                    if (mediaToEnqueue.length > 0) {
                      const enqRes = await enqueueCrawlWorkItems(
                        tx,
                        run.id,
                        mediaToEnqueue,
                        { leaseToken }
                      )
                      insertedMediaCount = enqRes.inserted
                    }
                  }

                  return { upsertRes, insertedMediaCount }
                })

                const { upsertRes, insertedMediaCount } = txResult

                counters.discoveredCount = (counters.discoveredCount ?? 0) + 1
                counters.processedCount = (counters.processedCount ?? 0) + 1
                counters.mediaPendingCount =
                  (counters.mediaPendingCount ?? 0) + insertedMediaCount

                if (upsertRes.action === "created") {
                  counters.createdCount = (counters.createdCount ?? 0) + 1
                } else if (upsertRes.action === "updated_revision") {
                  counters.updatedCount = (counters.updatedCount ?? 0) + 1
                } else if (upsertRes.action === "unchanged") {
                  counters.unchangedCount = (counters.unchangedCount ?? 0) + 1
                } else if (upsertRes.action === "quarantined") {
                  counters.errorCount = (counters.errorCount ?? 0) + 1
                  counters.needsReviewCount =
                    (counters.needsReviewCount ?? 0) + 1
                }

                if (
                  upsertRes.action !== "quarantined" &&
                  outcome.data.identityReviewStatus === "needs_review"
                ) {
                  counters.needsReviewCount =
                    (counters.needsReviewCount ?? 0) + 1
                }

                notifyProgress()
              } catch (itemErr) {
                if (itemErr instanceof LeaseLostError) {
                  markLeaseLost()
                  return
                }
                throw itemErr
              }
            } else if (frame.type === "checkpoint") {
              // Fenced: BOTH CrawlSourceRun AND PromptSource.cursorJson advance inside ONE atomic tx!
              const cpRes = await updateSourceRunWithFencing(db, {
                sourceRunId: run.id,
                leaseToken,
                ...(frame.canAdvanceCursor
                  ? {
                      cursorJson: frame.cursor,
                      checkpointJson: frame.cursor,
                      sourceUpdate: {
                        sourceId: source.id,
                        cursorJson: frame.cursor,
                        cursorUpdatedAt: new Date(),
                      },
                    }
                  : {
                      checkpointJson: frame.cursor,
                    }),
              })
              if (!cpRes.applied) {
                markLeaseLost()
                return
              }
            } else if (frame.type === "error") {
              runState.errorFrame = frame
            }
          },
        })
      } catch (err) {
        if (err instanceof LeaseLostError) {
          markLeaseLost()
        } else {
          runState.subError = err
        }
      }

      const postSubState = await checkExecutionState()
      if (postSubState === "lease_lost") {
        return await readCurrentRunStatus("failed")
      }
      if (postSubState === "cancelled") {
        const cancelRes = await updateSourceRunWithFencing(db, {
          sourceRunId: run.id,
          leaseToken,
          status: "cancelled",
          counters,
          allowCancelling: true,
          errorSummary: "Pipeline was cancelled during incremental_sync",
        })
        if (cancelRes.applied) {
          await rollupBatchStatus(db, run.batchId)
        }
        return "cancelled"
      }

      if (
        runState.errorFrame?.code === "CLOUDFLARE_CHALLENGE" ||
        runState.errorFrame?.code === "WAITING_FOR_USER" ||
        ((runState.errorFrame || runState.subError) &&
          (counters.discoveredCount ?? 0) === 0 &&
          (!subResult || subResult.exitCode !== 0))
      ) {
        const finalized = await finalizeRunStatus({
          db,
          run,
          source,
          leaseToken,
          counters,
          errorFrame: runState.errorFrame,
          subResult,
          subError: runState.subError,
          mode: "incremental_sync",
        })
        if (!finalized.applied) {
          return await readCurrentRunStatus("failed")
        }
        await rollupBatchStatus(db, run.batchId)
        return finalized.status
      }

      // Claim và tải media work items qua đường guarded + fenced
      const mediaOutcome = await processMediaWorkItems({
        db,
        runId: run.id,
        leaseToken,
        stagingDir,
        counters,
        checkExecutionState,
        notifyProgress,
        signal: runAbortController.signal,
        mediaRoot: input.mediaRoot,
        legacyRoot: input.legacyRoot,
        fetchFn: input.fetchFn,
        resolveIps: input.resolveIps,
        decoderMode: input.decoderMode,
      })

      if (mediaOutcome.leaseLost) {
        markLeaseLost()
        return await readCurrentRunStatus("failed")
      }

      const postMediaState = await checkExecutionState()
      if (postMediaState === "lease_lost") {
        return await readCurrentRunStatus("failed")
      }
      if (mediaOutcome.cancelled || postMediaState === "cancelled") {
        const cancelRes = await updateSourceRunWithFencing(db, {
          sourceRunId: run.id,
          leaseToken,
          status: "cancelled",
          counters,
          allowCancelling: true,
          errorSummary: "Pipeline was cancelled during media download",
        })
        if (cancelRes.applied) {
          await rollupBatchStatus(db, run.batchId)
        }
        return "cancelled"
      }

      const finalized = await finalizeRunStatus({
        db,
        run,
        source,
        leaseToken,
        counters,
        errorFrame: runState.errorFrame,
        subResult,
        subError: runState.subError,
        mode: "incremental_sync",
      })
      if (!finalized.applied) {
        return await readCurrentRunStatus("failed")
      }

      await rollupBatchStatus(db, run.batchId)
      return finalized.status
    }

    // 4) reconcile_scan
    if (mode === "reconcile_scan") {
      const initRes = await updateSourceRunWithFencing(db, {
        sourceRunId: run.id,
        leaseToken,
        phase: "reconciliation",
        status: "running",
      })
      if (!initRes.applied) {
        markLeaseLost()
        return await readCurrentRunStatus("failed")
      }

      const stagingDir = resolveStagingDir(
        sourceKey,
        run.id,
        input.customStagingRoot
      )
      const browserProfileDir = resolveBrowserProfileDir(
        sourceKey,
        input.customBrowserProfileRoot
      )

      const adapterRequest: AdapterRequest = {
        protocolVersion: PROMPT_PROTOCOL_VERSION,
        source: sourceKey,
        mode: "reconcile_scan",
        runId: run.id,
        batchId: run.batchId,
        leaseToken,
        cursor: null,
        limits: {
          maxItems: input.limits?.maxItems ?? 200,
          maxPages: input.limits?.maxPages ?? 20,
          downloadMedia: false,
        },
        stagingDir,
        browserProfileDir,
        timeoutSec: input.timeoutSec ?? 600,
      }

      const runState = {
        errorFrame: null as AdapterErrorFrame | null,
        subError: null as unknown,
      }
      const spawner = input.spawnAdapter ?? spawnAdapterSubprocess

      let subResult: SpawnAdapterResult | undefined
      try {
        subResult = await spawner({
          request: adapterRequest,
          signal: runAbortController.signal,
          onFrame: async (frame) => {
            if ((await checkExecutionState()) !== "ok") return

            if (frame.type === "item") {
              const outcome = normalizeAdapterPromptItem(frame.item, sourceKey)
              if (outcome.status === "quarantined") {
                counters.errorCount = (counters.errorCount ?? 0) + 1
                counters.processedCount = (counters.processedCount ?? 0) + 1
                counters.needsReviewCount = (counters.needsReviewCount ?? 0) + 1
                notifyProgress()
                return
              }

              try {
                const upsertRes = await upsertNormalizedPrompt(db, {
                  sourceId: source.id,
                  data: outcome.data,
                  batchId: run.batchId,
                  sourceRunId: run.id,
                  lease: { sourceRunId: run.id, leaseToken },
                  isBaselineImport: false,
                })

                counters.discoveredCount = (counters.discoveredCount ?? 0) + 1
                counters.processedCount = (counters.processedCount ?? 0) + 1

                if (upsertRes.action === "created") {
                  counters.createdCount = (counters.createdCount ?? 0) + 1
                } else if (upsertRes.action === "updated_revision") {
                  counters.updatedCount = (counters.updatedCount ?? 0) + 1
                } else if (upsertRes.action === "unchanged") {
                  counters.unchangedCount = (counters.unchangedCount ?? 0) + 1
                }

                notifyProgress()
              } catch (itemErr) {
                if (itemErr instanceof LeaseLostError) {
                  markLeaseLost()
                  return
                }
                throw itemErr
              }
            } else if (frame.type === "checkpoint") {
              const cpRes = await updateSourceRunWithFencing(db, {
                sourceRunId: run.id,
                leaseToken,
                checkpointJson: frame.cursor,
              })
              if (!cpRes.applied) {
                markLeaseLost()
                return
              }
            } else if (frame.type === "error") {
              runState.errorFrame = frame
            }
          },
        })
      } catch (err) {
        if (err instanceof LeaseLostError) {
          markLeaseLost()
        } else {
          runState.subError = err
        }
      }

      const postState = await checkExecutionState()
      if (postState === "lease_lost") {
        return await readCurrentRunStatus("failed")
      }
      if (postState === "cancelled") {
        const cancelRes = await updateSourceRunWithFencing(db, {
          sourceRunId: run.id,
          leaseToken,
          status: "cancelled",
          counters,
          allowCancelling: true,
          errorSummary: "Pipeline was cancelled during reconcile_scan",
        })
        if (cancelRes.applied) {
          await rollupBatchStatus(db, run.batchId)
        }
        return "cancelled"
      }

      const finalized = await finalizeRunStatus({
        db,
        run,
        source,
        leaseToken,
        counters,
        errorFrame: runState.errorFrame,
        subResult,
        subError: runState.subError,
        mode: "reconcile_scan",
      })
      if (!finalized.applied) {
        return await readCurrentRunStatus("failed")
      }

      await rollupBatchStatus(db, run.batchId)
      return finalized.status
    }

    // 5) retry_media
    if (mode === "retry_media") {
      const initRes = await updateSourceRunWithFencing(db, {
        sourceRunId: run.id,
        leaseToken,
        phase: "media",
        status: "running",
      })
      if (!initRes.applied) {
        markLeaseLost()
        return await readCurrentRunStatus("failed")
      }

      const retryRequest = run.batch?.requestJson as { retryMediaSnapshot?: unknown } | null
      const failedMediaList = retryRequest?.retryMediaSnapshot === true ? [] : await db.promptMedia.findMany({
        where: {
          revision: {
            prompt: { sourceId: source.id },
          },
          status: { in: ["failed", "missing", "pending"] },
          OR: [
            { remoteUrl: { not: null } },
            { legacyRelativePath: { not: null } },
          ],
        },
        include: {
          asset: true,
          revision: {
            select: {
              promptId: true,
              prompt: { select: { sourceIdentity: true } },
            },
          },
        },
        take: input.limits?.maxItems ?? 500,
      })

      const workItemsToEnqueue = []
      for (const pm of failedMediaList) {
        if (!pm.asset) continue
        workItemsToEnqueue.push({
          itemKey: `${pm.revision.promptId}:${pm.mediaKey}`,
          sourceIdentity: pm.revision.prompt.sourceIdentity,
          targetUrl: pm.remoteUrl ?? pm.rawRemoteUrl ?? null,
          operation: "download_media" as CrawlWorkOperation,
          maxAttempts: 3,
          payloadJson: {
            promptId: pm.revision.promptId,
            revisionId: pm.revisionId,
            mediaKey: pm.mediaKey,
            assetId: pm.asset.id,
            storageKey: pm.asset.storageKey,
            remoteUrl: pm.remoteUrl,
            rawRemoteUrl: pm.rawRemoteUrl,
            legacyRelativePath: pm.legacyRelativePath,
            expectedMime: pm.expectedMime,
            sourceKey,
          },
        })
      }

      if (workItemsToEnqueue.length > 0) {
        try {
          const enq = await enqueueCrawlWorkItems(
            db,
            run.id,
            workItemsToEnqueue,
            { leaseToken }
          )
          counters.mediaPendingCount =
            (counters.mediaPendingCount ?? 0) + enq.inserted
          notifyProgress()
        } catch (enqErr) {
          if (enqErr instanceof LeaseLostError) {
            markLeaseLost()
            return await readCurrentRunStatus("failed")
          }
          throw enqErr
        }
      }

      const stagingDir = resolveStagingDir(
        sourceKey,
        run.id,
        input.customStagingRoot
      )
      const mediaOutcome = await processMediaWorkItems({
        db,
        runId: run.id,
        leaseToken,
        stagingDir,
        counters,
        checkExecutionState,
        notifyProgress,
        signal: runAbortController.signal,
        mediaRoot: input.mediaRoot,
        legacyRoot: input.legacyRoot,
        fetchFn: input.fetchFn,
        resolveIps: input.resolveIps,
        decoderMode: input.decoderMode,
      })

      if (mediaOutcome.leaseLost) {
        markLeaseLost()
        return await readCurrentRunStatus("failed")
      }

      const postMediaState = await checkExecutionState()
      if (postMediaState === "lease_lost") {
        return await readCurrentRunStatus("failed")
      }
      if (mediaOutcome.cancelled || postMediaState === "cancelled") {
        const cancelRes = await updateSourceRunWithFencing(db, {
          sourceRunId: run.id,
          leaseToken,
          status: "cancelled",
          counters,
          allowCancelling: true,
          errorSummary: "Pipeline was cancelled during retry_media",
        })
        if (cancelRes.applied) {
          await rollupBatchStatus(db, run.batchId)
        }
        return "cancelled"
      }

      let finalStatus: CrawlRunStatus = "succeeded"
      if ((counters.mediaFailedCount ?? 0) > 0) {
        finalStatus =
          (counters.mediaReadyCount ?? 0) > 0 ? "partial" : "failed"
      }

      const finishRes = await updateSourceRunWithFencing(db, {
        sourceRunId: run.id,
        leaseToken,
        status: finalStatus,
        counters,
        errorSummary:
          finalStatus === "failed"
            ? "All retried media downloads failed"
            : finalStatus === "partial"
              ? "Some retried media downloads failed"
              : null,
      })
      if (!finishRes.applied) {
        return await readCurrentRunStatus("failed")
      }

      await rollupBatchStatus(db, run.batchId)
      return finalStatus
    }

    // Default fallback
    const unsupportedRes = await updateSourceRunWithFencing(db, {
      sourceRunId: run.id,
      leaseToken,
      status: "failed",
      errorCode: "UNSUPPORTED_MODE",
      errorSummary: `Unsupported crawl mode: ${mode}`,
    })
    if (unsupportedRes.applied) {
      await rollupBatchStatus(db, run.batchId)
    }
    return "failed"
  } finally {
    clearInterval(heartbeatTimer)
    if (input.signal) {
      input.signal.removeEventListener("abort", onParentAbort)
    }
  }
}
