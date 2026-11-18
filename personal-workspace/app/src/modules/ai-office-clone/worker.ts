import "server-only"

import type { PgBoss, Job } from "pg-boss"
import type { PrismaClient } from "@/generated/prisma/client"
import { prisma as defaultDb } from "@/server/db"
import {
  AI_OFFICE_CLONE_QUEUE,
  type AiOfficeCloneJobPayload,
} from "@/server/job-queue/types"
import { getAiOfficeCloneWorkOptions } from "@/server/job-queue/registry"
import path from "node:path"
import { createFakeStageRunner, DEFAULT_FAKE_SCRIPT } from "./adapters/fake"
import { createRealStageRunner } from "./adapters/real-runner"
import { DEFAULT_ARTIFACTS_ROOT } from "./artifacts"
import { isRealSandboxIsolationVerified } from "./planning"
import { runTaskPipeline } from "./pipeline"
import { runReaperPass } from "./reaper"
import { reapStaleDeployments, runApprovedReleases } from "./deploy"
import { runDeployCommand } from "./process"
import { runCliHealthCheck } from "./cli-health"
import type { AiOfficeCloneCliCheckPayload } from "./queue"
import { TelegramPoller } from "./telegram/poller"
import { HttpTelegramTransport } from "./telegram/transport"
import type { TelegramTransport } from "./telegram/types"
import {
  getTelegramConfigFromEnv,
  registerTelegramPollerStatusGetter,
  unregisterTelegramPollerStatusGetter,
} from "./telegram/status"

export interface AiOfficeCloneWorkerOptions {
  db?: PrismaClient
  boss?: PgBoss
  concurrency?: number
  reaperIntervalMs?: number
  heartbeatTimeoutMs?: number
  singlePass?: boolean
  signal?: AbortSignal
  onJobComplete?: (taskId: string, status: string) => void
  onJobError?: (taskId: string, error: unknown) => void
  telegramTransport?: TelegramTransport
  enableTelegram?: boolean
}

export interface WorkerInstance {
  stop: () => Promise<void>
}

/**
 * Worker implementation for AI Office Clone.
 * Processes jobs from the 'ai-office-clone' queue using the fake adapter,
 * maintaining at-least-once durability and supervisor reaping.
 */
export async function startAiOfficeCloneWorker(
  options: AiOfficeCloneWorkerOptions = {}
): Promise<WorkerInstance> {
  const db = options.db ?? defaultDb
  const boss = options.boss
  const reaperIntervalMs = options.reaperIntervalMs ?? 10_000
  const heartbeatTimeoutMs = options.heartbeatTimeoutMs ?? 60_000

  let isStopping = false
  let reaperTimer: NodeJS.Timeout | null = null
  let deploying = false

  // Process a single job (either a task run or a CLI health check)
  const processJob = async (job: Job<AiOfficeCloneJobPayload | AiOfficeCloneCliCheckPayload>) => {
    const data = job.data
    // Handle CLI health check job
    if ("cli" in data && "kind" in data) {
      try {
        await runCliHealthCheck(data.cli, data.kind, { db })
      } catch (err) {
        console.error(`[ai-office-clone:worker] CLI check failed for ${data.cli}:`, err)
        throw err
      }
      return
    }

    try {
      // The real runner only when a verified sandbox exists (never today); fake chain otherwise.
      const runner = isRealSandboxIsolationVerified() ? createRealStageRunner() : createFakeStageRunner(DEFAULT_FAKE_SCRIPT)

      const result = await runTaskPipeline(db, {
        taskRunId: data.taskRunId,
        runner,
        artifactsRoot: DEFAULT_ARTIFACTS_ROOT,
        worktreesRoot: process.env.AI_OFFICE_CLONE_WORKTREES_DIR ?? path.join(DEFAULT_ARTIFACTS_ROOT, "worktrees"),
        signal: options.signal ?? new AbortController().signal,
      })

      options.onJobComplete?.(data.taskId, result.finalState)
    } catch (err) {
      options.onJobError?.(data.taskId, err)
      throw err
    }
  }

  // Register worker on pg-boss if available
  if (boss) {
    const workOptions = getAiOfficeCloneWorkOptions()
    if (options.concurrency) {
      workOptions.localConcurrency = options.concurrency
    }

    await boss.work<AiOfficeCloneJobPayload | AiOfficeCloneCliCheckPayload>(
      AI_OFFICE_CLONE_QUEUE,
      workOptions,
      async ([job]) => {
        if (!job) return
        await processJob(job)
      }
    )
  }

  // Periodic supervisor reaper pass
  const runReaper = async () => {
    if (isStopping) return
    try {
      await runReaperPass(db, boss, {
        heartbeatTimeoutMs,
      })
      await reapStaleDeployments(db)
      if (!deploying) {
        deploying = true
        runApprovedReleases(db, runDeployCommand)
          .catch((err) => console.error("[ai-office-clone:deploy] Deploy pass failed:", err))
          .finally(() => (deploying = false))
      }
    } catch (err) {
      console.error("[ai-office-clone:reaper] Reaper pass failed:", err)
    }
  }

  // Initial reaper pass on startup (recovers unenqueued tasks from past crash windows)
  await runReaper()

  if (!options.singlePass) {
    reaperTimer = setInterval(runReaper, reaperIntervalMs)
  }

  // Initialize Telegram Poller if enabled (disabled by default)
  let telegramPoller: TelegramPoller | null = null
  const telegramConfig = getTelegramConfigFromEnv()
  if (options.enableTelegram !== undefined) {
    telegramConfig.disabled = !options.enableTelegram
  }

  if (!telegramConfig.disabled) {
    const transport =
      options.telegramTransport ??
      (telegramConfig.botToken ? new HttpTelegramTransport(telegramConfig.botToken) : null)

    if (transport) {
      telegramPoller = new TelegramPoller({
        db,
        transport,
        config: telegramConfig,
      })
      registerTelegramPollerStatusGetter(() => telegramPoller!.getStatus())
      await telegramPoller.start()
    }
  }

  const stop = async () => {
    if (isStopping) return
    isStopping = true

    if (telegramPoller) {
      unregisterTelegramPollerStatusGetter()
      await telegramPoller.stop()
      telegramPoller = null
    }

    if (reaperTimer) {
      clearInterval(reaperTimer)
      reaperTimer = null
    }

    if (boss) {
      try {
        await boss.offWork(AI_OFFICE_CLONE_QUEUE)
      } catch {
        // ignore
      }
    }
  }

  if (options.signal) {
    options.signal.addEventListener("abort", () => {
      void stop()
    })
  }

  return { stop }
}
