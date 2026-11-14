import "dotenv/config"

import { randomUUID } from "node:crypto"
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

  if (typeof process !== "undefined" && !options.singlePass) {
    process.on("SIGINT", onSigint)
    process.on("SIGTERM", onSigterm)
  }
  if (options.signal) {
    if (options.signal.aborted) {
      onAbortSignal()
    } else {
      options.signal.addEventListener("abort", onAbortSignal, { once: true })
    }
  }

  let consecutiveDbErrors = 0
  const baseBackoffMs = options.baseBackoffMs ?? Math.min(pollIntervalMs, 1_000)
  const maxBackoffMs = options.maxBackoffMs ?? Math.max(pollIntervalMs, 30_000)

  try {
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
              })

            activePipelines.add(pipelinePromise)
          }
        }

        // Successfully polled: reset transient DB error counter
        consecutiveDbErrors = 0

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
    if (typeof process !== "undefined" && !options.singlePass) {
      process.off("SIGINT", onSigint)
      process.off("SIGTERM", onSigterm)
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

    if (!options.db || options.disconnectOnExit) {
      await db.$disconnect().catch(() => {})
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
  startPromptWorker({ singlePass }).catch((err) => {
    console.error("[prompt-worker] Fatal error:", err)
    process.exit(1)
  })
}
