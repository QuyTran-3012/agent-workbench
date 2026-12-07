import "server-only"

import type { PgBoss, Job } from "pg-boss"
import type { PrismaClient } from "@/generated/prisma/client"
import { prisma as defaultDb } from "@/server/db"
import {
  AI_OFFICE_QUEUE,
  type AiOfficeJobPayload,
} from "@/server/job-queue/types"
import { getAiOfficeWorkOptions } from "@/server/job-queue/registry"
import path from "node:path"
import { createFakeStageRunner, DEFAULT_FAKE_SCRIPT } from "./adapters/fake"
import { createRealStageRunner } from "./adapters/real-runner"
import { DEFAULT_ARTIFACTS_ROOT } from "./artifacts"
import { isRealSandboxIsolationVerified, runPlanningPipeline, PlanningStageError } from "./planning"
import { runTaskPipeline } from "./pipeline"
import { runReaperPass } from "./reaper"
import { reapStaleDeployments, runApprovedReleases } from "./deploy"
import { runDeployCommand } from "./process"
import { runCliHealthCheck } from "./cli-health"
import type { AiOfficeCliCheckPayload, AiOfficeCliUsagePayload, AiOfficePlanningPayload } from "./queue"
import { refreshCliUsage } from "./cli-usage"
import {
  AI_OFFICE_MAINTENANCE_QUEUE,
  runMaintenancePass,
  type MaintenanceJobPayload,
} from "./maintenance"
import { TelegramPoller } from "./telegram/poller"
import { HttpTelegramTransport } from "./telegram/transport"
import type { TelegramTransport } from "./telegram/types"
import {
  getTelegramConfigFromEnv,
  registerTelegramPollerStatusGetter,
  unregisterTelegramPollerStatusGetter,
} from "./telegram/status"

export interface AiOfficeWorkerOptions {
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
  enableMaintenance?: boolean
  maintenanceCron?: string
}

export interface WorkerInstance {
  stop: () => Promise<void>
}

/**
 * Worker implementation for AI Office.
 * Processes jobs from the 'ai-office' queue using the fake adapter,
 * maintains at-least-once durability, supervisor reaping, and maintenance runs.
 */
export async function startAiOfficeWorker(
  options: AiOfficeWorkerOptions = {}
): Promise<WorkerInstance> {
  const db = options.db ?? defaultDb
  const boss = options.boss
  const reaperIntervalMs = options.reaperIntervalMs ?? 10_000
  const heartbeatTimeoutMs = options.heartbeatTimeoutMs ?? 60_000

  let isStopping = false
  let reaperTimer: NodeJS.Timeout | null = null
  let deploying = false
  const activeTaskRuns = new Set<string>()

  // Set once the Telegram transport exists; planning results are reported through it.
  let notify: ((chatIds: number[], text: string) => Promise<void>) | null = null
  let notifyAllowlist: number[] = []

  const NL = String.fromCharCode(10)
  const processPlanningJob = async (data: AiOfficePlanningPayload) => {
    const req = await db.aiOfficeRequest.findUnique({
      where: { id: data.requestId },
      select: { title: true, createdBy: true },
    })
    const creator = /^telegram:(\d+)$/.exec(req?.createdBy ?? "")
    const creatorId = creator ? Number(creator[1]) : null
    const chats = creatorId !== null && notifyAllowlist.includes(creatorId) ? [creatorId] : notifyAllowlist
    const say = (text: string) => notify?.(chats, text).catch(() => undefined)
    try {
      const result = await runPlanningPipeline(data.requestId, {
        db,
        actorId: data.actorId,
        runner: isRealSandboxIsolationVerified() ? createRealStageRunner() : createFakeStageRunner(DEFAULT_FAKE_SCRIPT),
        artifactsRoot: DEFAULT_ARTIFACTS_ROOT,
        worktreesRoot: process.env.AI_OFFICE_WORKTREES_DIR ?? path.join(DEFAULT_ARTIFACTS_ROOT, "worktrees"),
        signal: options.signal ?? new AbortController().signal,
      })
      const list = result.createdTasks.map((t) => `• ${t.key} ${t.title}`).join(NL)
      await say([`✅ Plan v${result.planVersion} cho "${req?.title ?? data.requestId}" (${result.createdTasks.length} task):`, list, "", "Duyệt bằng /approve."].join(NL))
    } catch (err) {
      const stage = err instanceof PlanningStageError ? err.stage : "planning"
      const reason = err instanceof PlanningStageError ? err.reason : err instanceof Error ? err.message : String(err)
      console.error("[ai-office:worker] planning failed:", err)
      await say([`❌ Lập plan lỗi ở giai đoạn ${stage}: ${reason.slice(0, 300)}`, "", `Chạy lại: /approve_draft_plan ${data.requestId.slice(0, 8)}`].join(NL))
    }
  }

  // Process a single job (a task run, a planning run or a CLI health check)
  const processJob = async (job: Job<AiOfficeJobPayload | AiOfficeCliCheckPayload | AiOfficeCliUsagePayload | AiOfficePlanningPayload>) => {
    const data = job.data
    if ("kind" in data && data.kind === "planning") {
      await processPlanningJob(data)
      return
    }
    if ("kind" in data && data.kind === "cli-usage") {
      await refreshCliUsage(db)
      return
    }
    // Handle CLI health check job
    if ("cli" in data && "kind" in data) {
      try {
        await runCliHealthCheck(data.cli, data.kind, { db })
      } catch (err) {
        console.error(`[ai-office:worker] CLI check failed for ${data.cli}:`, err)
        throw err
      }
      return
    }

    // shortcut: in-memory guard, one worker process only; use a DB lease if the worker is ever scaled out.
    if (activeTaskRuns.has(data.taskRunId)) {
      console.warn(`[ai-office:worker] Task run ${data.taskRunId} is already running; skipping redelivered job ${job.id}`)
      return
    }
    activeTaskRuns.add(data.taskRunId)
    try {
      // The real runner only when a verified sandbox exists (never today); fake chain otherwise.
      const runner = isRealSandboxIsolationVerified() ? createRealStageRunner() : createFakeStageRunner(DEFAULT_FAKE_SCRIPT)

      const result = await runTaskPipeline(db, {
        taskRunId: data.taskRunId,
        runner,
        artifactsRoot: DEFAULT_ARTIFACTS_ROOT,
        worktreesRoot: process.env.AI_OFFICE_WORKTREES_DIR ?? path.join(DEFAULT_ARTIFACTS_ROOT, "worktrees"),
        signal: options.signal ?? new AbortController().signal,
      })

      options.onJobComplete?.(data.taskId, result.finalState)
    } catch (err) {
      // pg-boss keeps no error text for a retried job, so without this line the cause is lost.
      console.error(`[ai-office:worker] task run ${data.taskRunId} threw:`, err)
      options.onJobError?.(data.taskId, err)
      throw err
    } finally {
      activeTaskRuns.delete(data.taskRunId)
    }
  }

  const isMaintenanceEnabled =
    options.enableMaintenance ??
    false

  // Register worker on pg-boss if available
  if (boss) {
    const workOptions = getAiOfficeWorkOptions()
    if (options.concurrency) {
      workOptions.localConcurrency = options.concurrency
    }

    await boss.work<AiOfficeJobPayload | AiOfficeCliCheckPayload | AiOfficeCliUsagePayload | AiOfficePlanningPayload>(
      AI_OFFICE_QUEUE,
      workOptions,
      async ([job]) => {
        if (!job) return
        await processJob(job)
      }
    )

    // Maintenance queue worker (creates queue, schedules daily run, and registers work handler)
    if (isMaintenanceEnabled) {
      const maintenanceCron =
        options.maintenanceCron ??
        process.env.AI_OFFICE_MAINTENANCE_CRON ??
        "0 3 * * *"

      await boss.createQueue(AI_OFFICE_MAINTENANCE_QUEUE, {
        retryLimit: 1,
        retryDelay: 30,
        retryBackoff: false,
        expireInSeconds: 1800,
      })

      await boss.schedule(
        AI_OFFICE_MAINTENANCE_QUEUE,
        maintenanceCron,
        {
          payloadVersion: 1,
          jobId: "maintenance-scheduled",
          createdAt: new Date().toISOString(),
          action: "retention_dry_run",
        }
      )

      await boss.work<MaintenanceJobPayload>(
        AI_OFFICE_MAINTENANCE_QUEUE,
        { localConcurrency: 1 },
        async ([job]) => {
          if (!job) return
          try {
            await runMaintenancePass(db)
          } catch (err) {
            console.error("[ai-office:worker] Maintenance job failed:", err)
            throw err
          }
        }
      )
    }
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
          .catch((err) => console.error("[ai-office:deploy] Deploy pass failed:", err))
          .finally(() => (deploying = false))
      }
    } catch (err) {
      console.error("[ai-office:reaper] Reaper pass failed:", err)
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
      notifyAllowlist = telegramConfig.allowlist
      notify = async (chatIds, text) => {
        for (const id of chatIds) await transport.sendMessage({ chat_id: id, text })
      }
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
        await boss.offWork(AI_OFFICE_QUEUE)
      } catch {
        // ignore
      }
      if (isMaintenanceEnabled) {
        try {
          await boss.unschedule(AI_OFFICE_MAINTENANCE_QUEUE)
        } catch {
          // ignore
        }
        try {
          await boss.offWork(AI_OFFICE_MAINTENANCE_QUEUE)
        } catch {
          // ignore
        }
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
