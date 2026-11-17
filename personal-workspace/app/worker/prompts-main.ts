import "dotenv/config"

import { randomUUID } from "node:crypto"
import * as os from "node:os"
import * as path from "node:path"
import { fileURLToPath } from "node:url"
import type { PrismaClient } from "@/generated/prisma/client"
import { createDatabaseClient } from "@/server/db"

import { reapExpiredLeases } from "@/modules/prompts/jobs/queue"
import {
  runSourcePipeline,
  type RunSourcePipelineInput,
} from "@/modules/prompts/jobs/runner"
import { closeMediaVerifierPool } from "@/modules/prompts/media/storage"
import type { CrawlRunStatus } from "@/modules/prompts/contracts"
import { PromptScheduler } from "@/modules/prompts/scheduler"
import {
  recordWorkerHeartbeat,
  markWorkerOffline,
  type WorkerLivenessRecord,
} from "@/modules/prompts/jobs/worker-heartbeat"

export type PromptWorkerOptions = {
  db?: PrismaClient
  workerId?: string
  singlePass?: boolean
  pollIntervalMs?: number
  concurrency?: number
  enableScheduler?: boolean
  signal?: AbortSignal
  runPipeline?: (
    db: PrismaClient,
    input: RunSourcePipelineInput
  ) => Promise<CrawlRunStatus>
  disconnectOnExit?: boolean
  manifestsRoot?: string
  legacyRoot?: string
  mediaRoot?: string
  customStagingRoot?: string
  baseBackoffMs?: number
  maxBackoffMs?: number
  maxConsecutiveErrors?: number
  onPollError?: (err: unknown, consecutive: number) => void
  heartbeatIntervalMs?: number
  heartbeatTimeoutMs?: number
  maxInFlightHeartbeats?: number
  onHeartbeatSkipped?: (inFlightCount: number) => void
  disconnectTimeoutMs?: number
  simulateFatalError?: boolean
  disableHeartbeat?: boolean
}

export type PromptWorkerState = {
  workerId: string
  running: boolean
  activeRunsCount: number
}

const sleepWakeCallbacks = new Set<() => void>()

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    let timer: NodeJS.Timeout | null = null
    const onWake = () => {
      if (timer) clearTimeout(timer)
      sleepWakeCallbacks.delete(onWake)
      resolve()
    }
    sleepWakeCallbacks.add(onWake)
    timer = setTimeout(() => {
      sleepWakeCallbacks.delete(onWake)
      resolve()
    }, ms)
  })
}

export interface WithTimeoutResult<T> {
  timedOut: boolean
  value?: T
}

/**
 * Executes a promise with a bounded timeout and immediate timer cleanup.
 * - If the promise settles before ms: the timer is immediately cleared via clearTimeout.
 *   No timeout warning or callback is executed.
 * - If the timeout fires before settlement: onTimeout callback is executed, and
 *   the result indicates timedOut: true.
 * - Suppresses unhandled rejections if the promise rejects after timeout.
 */
export function withTimeout<T>(
  promiseOrFn: Promise<T> | ((signal: AbortSignal) => Promise<T>),
  ms: number,
  onTimeout?: () => void
): Promise<WithTimeoutResult<T>> {
  const controller = new AbortController()
  let timer: NodeJS.Timeout | null = null
  let isSettled = false

  const promise =
    typeof promiseOrFn === "function" ? promiseOrFn(controller.signal) : promiseOrFn

  // Suppress unhandled rejection if the underlying promise rejects after timeout has already resolved
  promise.catch(() => {})

  const timeoutPromise = new Promise<WithTimeoutResult<T>>((resolve) => {
    timer = setTimeout(() => {
      if (!isSettled) {
        isSettled = true
        timer = null
        controller.abort()
        onTimeout?.()
        resolve({ timedOut: true })
      }
    }, ms)
  })

  return Promise.race([
    promise.then((value) => {
      if (!isSettled) {
        isSettled = true
        if (timer) {
          clearTimeout(timer)
          timer = null
        }
        return { timedOut: false, value }
      }
      return { timedOut: true }
    }),
    timeoutPromise,
  ]).catch((err) => {
    if (!isSettled) {
      isSettled = true
      if (timer) {
        clearTimeout(timer)
        timer = null
      }
    }
    throw err
  })
}

export function timeout(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

/**
 * Runs the prompt crawler background worker loop.
 */
export async function startPromptWorker(
  options: PromptWorkerOptions = {}
): Promise<void> {
  const databaseUrl = process.env.DATABASE_URL
  if (!databaseUrl && !options.db) {
    throw new Error("DATABASE_URL is required to run the prompt worker")
  }

  const db = options.db ?? createDatabaseClient(databaseUrl!)
  const workerId = options.workerId ?? `prompts-worker-${randomUUID().slice(0, 8)}`

  const envConcurrency = process.env.PROMPT_WORKER_CONCURRENCY
    ? parseInt(process.env.PROMPT_WORKER_CONCURRENCY, 10)
    : undefined
  const envPollInterval = process.env.PROMPT_WORKER_POLL_INTERVAL_MS
    ? parseInt(process.env.PROMPT_WORKER_POLL_INTERVAL_MS, 10)
    : undefined

  const pollIntervalMs = options.pollIntervalMs ?? envPollInterval ?? 5_000
  const maxConcurrency = Math.max(1, Math.min(options.concurrency ?? envConcurrency ?? 2, 4))

  console.info(`[prompt-worker] Starting worker ${workerId} (concurrency: ${maxConcurrency}, pollInterval: ${pollIntervalMs}ms)`)

  let shuttingDown = Boolean(options.signal?.aborted)
  const activeControllers = new Map<string, AbortController>()
  const activePipelines = new Set<Promise<unknown>>()
  const runPipelineFn = options.runPipeline ?? runSourcePipeline

  // Scheduler initialization if enabled (Asia/Ho_Chi_Minh default)
  const isSchedulerEnabled =
    options.enableScheduler ??
    (process.env.PROMPT_SCHEDULER_ENABLED === "true")
  let scheduler: PromptScheduler | null = null
  if (isSchedulerEnabled && !options.singlePass && !shuttingDown) {
    scheduler = new PromptScheduler(db, {
      timezone: process.env.PROMPT_SCHEDULER_TIMEZONE || "Asia/Ho_Chi_Minh",
    })
    scheduler.start()
    console.info(`[prompt-worker] Scheduler active (timezone: ${process.env.PROMPT_SCHEDULER_TIMEZONE || "Asia/Ho_Chi_Minh"})`)
  }

  const handleSignal = (signal: string) => {
    if (shuttingDown) return
    shuttingDown = true
    console.info(`[prompt-worker] Received ${signal}, graceful shutdown requested...`)
    if (heartbeatTimer) {
      clearInterval(heartbeatTimer)
      heartbeatTimer = null
    }
    if (scheduler) {
      scheduler.stop()
    }
    for (const controller of activeControllers.values()) {
      controller.abort()
    }
    for (const wake of sleepWakeCallbacks) {
      wake()
    }
  }

  const onSigint = () => handleSignal("SIGINT")
  const onSigterm = () => handleSignal("SIGTERM")
  const onAbortSignal = () => handleSignal("ABORT_SIGNAL")
  const onMessage = (msg: unknown) => {
    if (
      msg === "shutdown" ||
      (typeof msg === "object" && msg !== null && (msg as { type?: string }).type === "shutdown")
    ) {
      handleSignal("IPC_SHUTDOWN")
    }
  }

  // Register signal, IPC message, and abort handlers BEFORE initial heartbeat or polling begins
  if (typeof process !== "undefined" && !options.singlePass) {
    process.on("SIGINT", onSigint)
    process.on("SIGTERM", onSigterm)
    process.on("message", onMessage)
  }
  if (options.signal) {
    if (options.signal.aborted) {
      onAbortSignal()
    } else {
      options.signal.addEventListener("abort", onAbortSignal, { once: true })
    }
  }

  // Heartbeat initialization
  const envHeartbeatInterval = process.env.PROMPT_WORKER_HEARTBEAT_INTERVAL_MS
    ? parseInt(process.env.PROMPT_WORKER_HEARTBEAT_INTERVAL_MS, 10)
    : undefined
  const heartbeatIntervalMs =
    options.heartbeatIntervalMs ?? envHeartbeatInterval ?? Math.min(pollIntervalMs, 5_000)
  const heartbeatTimeoutMs = options.heartbeatTimeoutMs ?? 2_000
  const maxInFlightHeartbeats = Math.max(1, options.maxInFlightHeartbeats ?? 1)
  let heartbeatTimer: NodeJS.Timeout | null = null
  let inFlightHeartbeatCount = 0
  let inFlightQueryPromise: Promise<unknown> = Promise.resolve()
  let pendingHeartbeat: {
    statusOverride?: "idle" | "running" | "offline"
    isStartup?: boolean
  } | null = null

  const emitHeartbeat = (
    statusOverride?: "idle" | "running" | "offline",
    isStartup = false
  ): Promise<void> => {
    if (options.disableHeartbeat || (shuttingDown && !isStartup)) {
      return Promise.resolve()
    }

    // Limit actual in-flight DB queries. Promise.race only ceases waiting;
    // it does NOT cancel the underlying DB query. If multiple consecutive cycles
    // hang, starting additional queries accumulates in-flight DB operations.
    if (inFlightHeartbeatCount >= maxInFlightHeartbeats) {
      pendingHeartbeat = { statusOverride, isStartup }
      options.onHeartbeatSkipped?.(inFlightHeartbeatCount)
      console.warn(
        `[prompt-worker] Heartbeat write skipped: in-flight query limit reached (${inFlightHeartbeatCount}/${maxInFlightHeartbeats})`
      )
      return Promise.resolve()
    }

    inFlightHeartbeatCount++
    const currentStatus =
      statusOverride ?? (activeControllers.size > 0 ? "running" : "idle")
    const heartbeatAt = new Date()

    let queryPromise: Promise<WorkerLivenessRecord | null>
    try {
      queryPromise = recordWorkerHeartbeat(db, {
        workerId,
        status: currentStatus,
        activeRunsCount: activeControllers.size,
        pid: typeof process !== "undefined" ? process.pid : null,
        hostname:
          typeof os !== "undefined" && typeof os.hostname === "function"
            ? os.hostname()
            : null,
        heartbeatAt,
        allowOfflineOverwrite: isStartup,
      })
    } catch (err) {
      inFlightHeartbeatCount = Math.max(0, inFlightHeartbeatCount - 1)
      console.warn(`[prompt-worker] Transient heartbeat error:`, err)
      return Promise.resolve()
    }

    const settledQueryPromise = queryPromise
      .catch((err) => {
        // Transient heartbeat error suppressed to keep crawler resilient
        console.warn(`[prompt-worker] Transient heartbeat error:`, err)
        return null
      })
      .finally(() => {
        inFlightHeartbeatCount = Math.max(0, inFlightHeartbeatCount - 1)
        // If a heartbeat was requested while this query was in flight, resume now
        if (pendingHeartbeat && !shuttingDown) {
          const next = pendingHeartbeat
          pendingHeartbeat = null
          void emitHeartbeat(next.statusOverride, next.isStartup)
        }
      })

    inFlightQueryPromise = settledQueryPromise

    // Bounded wait for caller using withTimeout: cancels timer immediately if query finishes before deadline
    return withTimeout(
      settledQueryPromise,
      heartbeatTimeoutMs,
      () => {
        console.warn(
          `[prompt-worker] Heartbeat write timed out after ${heartbeatTimeoutMs}ms, skipping to keep worker reporting active`
        )
      }
    ).then(() => {})
  }

  // Initial process heartbeat with bounded wait so a hung DB cannot block startup
  if (!shuttingDown) {
    await emitHeartbeat("idle", true).catch((err) => {
      console.warn(`[prompt-worker] Initial heartbeat error:`, err)
    })
  }

  if (!options.singlePass && !shuttingDown) {
    heartbeatTimer = setInterval(() => {
      void emitHeartbeat()
    }, heartbeatIntervalMs)
  }

  let consecutiveDbErrors = 0
  const baseBackoffMs = options.baseBackoffMs ?? Math.min(pollIntervalMs, 1_000)
  const maxBackoffMs = options.maxBackoffMs ?? Math.max(pollIntervalMs, 30_000)

  try {
    if (options.simulateFatalError) {
      throw new Error("Simulated fatal error in prompt worker")
    }

    while (!shuttingDown) {
      try {
        // 1. Housekeeping: reap expired leases across crashes/network drops
        await reapExpiredLeases(db)

        if (shuttingDown) break

        // 2. Query claimable queued or stale-leased source runs
        // Mutex: partial unique index on DB ensures only 1 active run per source
        if (activeControllers.size < maxConcurrency) {
          const claimableRuns = await db.crawlSourceRun.findMany({
            where: {
              OR: [
                { status: "queued" },
                {
                  status: "running",
                  leaseExpiresAt: { lt: new Date() },
                },
              ],
            },
            orderBy: [
              { scheduledSlot: "asc" },
              { createdAt: "asc" },
              { id: "asc" },
            ],
            take: maxConcurrency - activeControllers.size,
            select: { id: true, sourceId: true, mode: true },
          })

          for (const run of claimableRuns) {
            if (shuttingDown) break
            if (activeControllers.has(run.id)) continue

            const controller = new AbortController()
            activeControllers.set(run.id, controller)

            // Track active pipeline promise so shutdown NEVER disconnects DB before drain
            const pipelinePromise = runPipelineFn(db, {
              sourceRunId: run.id,
              workerId,
              signal: controller.signal,
              manifestsRoot: options.manifestsRoot,
              legacyRoot: options.legacyRoot,
              mediaRoot: options.mediaRoot,
              customStagingRoot: options.customStagingRoot,
            })
              .catch((err) => {
                console.error(`[prompt-worker] Run ${run.id} pipeline failed:`, err)
              })
              .finally(() => {
                activeControllers.delete(run.id)
                activePipelines.delete(pipelinePromise)
                void emitHeartbeat()
              })

            activePipelines.add(pipelinePromise)
            void emitHeartbeat("running")
          }
        }

        // Successfully polled: reset transient DB error counter
        consecutiveDbErrors = 0
        void emitHeartbeat()

        if (options.singlePass) {
          // In singlePass mode, wait for all active runs to complete
          while (activePipelines.size > 0) {
            await Promise.allSettled(Array.from(activePipelines))
          }
          break
        }

        if (shuttingDown) break

        // Wait for next polling cycle or wake signal
        await sleep(pollIntervalMs)
      } catch (pollErr) {
        if (shuttingDown) break

        consecutiveDbErrors++
        options.onPollError?.(pollErr, consecutiveDbErrors)

        if (
          options.singlePass &&
          typeof options.maxConsecutiveErrors === "number" &&
          consecutiveDbErrors >= options.maxConsecutiveErrors
        ) {
          throw pollErr
        }

        const backoffDelay = Math.min(
          maxBackoffMs,
          baseBackoffMs * Math.pow(2, Math.min(consecutiveDbErrors - 1, 5))
        )
        console.warn(
          `[prompt-worker] Transient DB error in polling loop (consecutive: ${consecutiveDbErrors}): ${
            pollErr instanceof Error ? pollErr.message : String(pollErr)
          }. Retrying in ${backoffDelay}ms...`
        )

        // Wait with bounded backoff; sleep wakes immediately if shutdown is requested
        await sleep(backoffDelay)
      }
    }
  } finally {
    if (heartbeatTimer) {
      clearInterval(heartbeatTimer)
      heartbeatTimer = null
    }

    if (typeof process !== "undefined" && !options.singlePass) {
      process.off("SIGINT", onSigint)
      process.off("SIGTERM", onSigterm)
      process.off("message", onMessage)
    }
    if (options.signal) {
      options.signal.removeEventListener("abort", onAbortSignal)
    }

    // Ensure all active pipelines are aborted and completely drained BEFORE closing DB
    for (const controller of activeControllers.values()) {
      controller.abort()
    }
    if (scheduler) {
      await scheduler.stopAndWait().catch(() => {})
    }
    while (activePipelines.size > 0) {
      await Promise.allSettled(Array.from(activePipelines))
    }
    await closeMediaVerifierPool().catch(() => {})

    // Drain and wait for in-flight heartbeat query with bounded timeout
    // so a hung DB socket cannot prevent shutdown from completing
    const shutdownDrainTimeoutMs = Math.min(heartbeatTimeoutMs, 2_000)
    await withTimeout(
      inFlightQueryPromise.catch(() => {}),
      shutdownDrainTimeoutMs
    )

    if (!options.disableHeartbeat) {
      await withTimeout(
        markWorkerOffline(db, workerId).catch((err) => {
          console.warn(`[prompt-worker] Error marking worker offline on shutdown:`, err)
        }),
        shutdownDrainTimeoutMs,
        () => {
          console.warn(
            `[prompt-worker] Offline mark timed out after ${shutdownDrainTimeoutMs}ms, proceeding with shutdown`
          )
        }
      )
    }

    const disconnectTimeoutMs =
      options.disconnectTimeoutMs ?? Math.min(heartbeatTimeoutMs, 2_000)
    if (!options.db || options.disconnectOnExit) {
      await withTimeout(
        db.$disconnect().catch((err) => {
          console.warn(`[prompt-worker] Error during DB disconnect:`, err)
        }),
        disconnectTimeoutMs,
        () => {
          console.warn(
            `[prompt-worker] DB disconnect timed out after ${disconnectTimeoutMs}ms, proceeding with shutdown`
          )
        }
      )
    }
    console.info(`[prompt-worker] Worker ${workerId} stopped cleanly.`)
  }
}

// Entrypoint execution when invoked directly via node / tsx
if (
  typeof process !== "undefined" &&
  process.argv[1] &&
  fileURLToPath(import.meta.url) === path.resolve(process.argv[1])
) {
  const singlePass = process.argv.includes("--single-pass")
  const simulateFatalError = process.argv.includes("--simulate-fatal-error")
  startPromptWorker({ singlePass, simulateFatalError })
    .then(() => {
      process.exit(0)
    })
    .catch((err) => {
      console.error("[prompt-worker] Fatal error:", err)
      process.exit(1)
    })
}
