import "dotenv/config"
import { randomUUID } from "node:crypto"
import type { PrismaClient } from "@/generated/prisma/client"
import { createDatabaseClient } from "@/server/db"
import {
  appendLog,
  finishJob,
  heartbeat,
  isCancelRequested,
  migrateLegacyAiJobs,
  reconcileStalledAiJobs,
} from "@/modules/studio/jobs"
import { runPhiloScriptJob } from "@/modules/studio/philosophy/script-job"
import {
  runAiCheckJob,
  runScriptJob,
  type ScriptJobContext,
} from "@/modules/studio/script-job"
import {
  createIsolatedBossManager,
  type BossManager,
} from "@/server/job-queue/client"
import { getWorkOptionsForQueue, getQueueDefinition } from "@/server/job-queue/registry"
import {
  STUDIO_AI_QUEUE,
  type StudioAiJobPayload,
} from "@/server/job-queue/types"
import { fromPrisma, type Job, type PgBoss } from "pg-boss"

export function isPermanentError(err: unknown): boolean {
  if (!err) return false
  const code =
    typeof err === "object" && "code" in err && typeof (err as { code: unknown }).code === "string"
      ? (err as { code: string }).code
      : ""

  const permanentCodes = [
    "NO_AI_KEY",
    "VIDEO_NOT_FOUND",
    "INVALID_JOB",
    "CANCELLED",
    "STALE_EXECUTION",
    "FORBIDDEN",
    "UNAUTHORIZED",
    "INVALID_MODEL",
    "UNKNOWN_TASK",
    "AI_BAD_JSON",
    "SCRIPT_TEXT_CHANGED",
    "AI_HTTP_400",
    "AI_HTTP_401",
    "AI_HTTP_403",
  ]
  if (permanentCodes.includes(code)) return true

  if (err instanceof Error) {
    const msg = err.message.toLowerCase()
    if (
      msg.includes("api key") ||
      msg.includes("unauthorized") ||
      msg.includes("forbidden") ||
      msg.includes("401") ||
      msg.includes("403") ||
      msg.includes("bad request") ||
      msg.includes("400")
    ) {
      return true
    }
  }

  return false
}

export function extractErrorCode(err: unknown): string {
  if (
    err &&
    typeof err === "object" &&
    "code" in err &&
    typeof (err as { code: unknown }).code === "string"
  ) {
    return (err as { code: string }).code
  }
  if (err instanceof Error) {
    return err.message
  }
  return "INTERNAL"
}

export type StudioAiProcessOptions = {
  beforeProcessHook?: (job: Job<StudioAiJobPayload>) => Promise<void>
  fetchImpl?: typeof fetch
  cancelledPredicate?: () => boolean
  boss?: PgBoss
}

export async function completeStudioAiJob(
  db: PrismaClient,
  boss: PgBoss,
  job: Job<StudioAiJobPayload>,
  attemptToken: string,
  result: Record<string, unknown>
) {
  return db.$transaction(async (tx) => {
    const finished = await finishJob(tx, job.data.jobId, { status: "succeeded", result }, attemptToken)
    if (!finished.ok) return finished
    const settled = await boss.complete(
      STUDIO_AI_QUEUE,
      { id: job.id, retryCount: job.retryCount },
      undefined,
      { db: fromPrisma(tx) }
    )
    if (settled.affected !== 1) throw new Error("QUEUE_SETTLEMENT_LOST")
    return finished
  })
}

export async function processStudioAiJob(
  job: Job<StudioAiJobPayload>,
  db: PrismaClient,
  options?: StudioAiProcessOptions
): Promise<"completed" | "deadletter"> {
  const payload = job.data
  if (!payload || !payload.jobId) {
    console.warn("[studio-ai] Received job with empty payload or jobId")
    return "deadletter"
  }

  // 1. Cấp attemptToken riêng biệt cho attempt hiện tại (fencing từng attempt)
  const attemptToken = randomUUID()

  // 2. Atomic claim / update attempt với row lock SELECT FOR UPDATE
  const claimResult = await db.$transaction(async (tx) => {
    let jobRows: Array<{
      id: string
      status: string
      cancel_requested: boolean
      video_id: string | null
      attempts: number
      execution_token: string | null
      boss_job_id: string | null
      boss_retry_count: number
    }> = []

    if ("$queryRaw" in tx && typeof tx.$queryRaw === "function") {
      jobRows = await tx.$queryRaw`
        SELECT id, status, cancel_requested, video_id, attempts, execution_token, boss_job_id, boss_retry_count
        FROM studio_jobs
        WHERE id = ${payload.jobId}
        FOR UPDATE
      `
    } else {
      const j = await tx.studioJob.findUnique({
        where: { id: payload.jobId },
      })
      if (j) {
        jobRows = [
          {
            id: j.id,
            status: j.status,
            cancel_requested: j.cancelRequested,
            video_id: j.videoId,
            attempts: j.attempts,
            execution_token: j.executionToken,
            boss_job_id: j.bossJobId,
            boss_retry_count: j.bossRetryCount ?? -1,
          },
        ]
      }
    }

    if (!jobRows || jobRows.length === 0) {
      return { ok: false, reason: "NOT_FOUND" as const }
    }
    const j = jobRows[0]
    if (j.cancel_requested || j.status === "cancelled") {
      return { ok: false, reason: "CANCELLED" as const }
    }
    if (j.boss_job_id !== job.id || !["queued", "running"].includes(j.status) || j.boss_retry_count >= job.retryCount) {
      return { ok: false, reason: "ALREADY_COMPLETED" as const }
    }

    const currentAttempts = Number(j.attempts) + 1
    const now = new Date()

    await tx.studioJob.update({
      where: { id: j.id },
      data: {
        status: "running",
        attempts: { increment: 1 },
        executionToken: attemptToken,
        bossRetryCount: job.retryCount,
        startedAt: now,
        heartbeatAt: now,
      },
    })

    if (j.video_id) {
      await tx.studioVideo.updateMany({
        where: { id: j.video_id },
        data: { executionToken: attemptToken },
      })
      // Lần thử trước có thể đã đặt video về draft khi gặp lỗi tạm thời; job còn chạy thì phải là writing_script.
      if (payload.task === "generate" || payload.task === "philo_generate") {
        await tx.studioVideo.updateMany({
          where: { id: j.video_id, status: "draft" },
          data: { status: "writing_script" },
        })
      }
    }

    return {
      ok: true as const,
      videoId: j.video_id,
      attempts: currentAttempts,
    }
  })

  if (!claimResult.ok) {
    if (claimResult.reason === "CANCELLED") {
      await finishJob(db, payload.jobId, { status: "cancelled" }, attemptToken)
    }
    return claimResult.reason === "NOT_FOUND" ? "deadletter" : "completed"
  }

  // 3. Heartbeat định kỳ có fencing attemptToken
  const heartbeatTimer = setInterval(() => {
    heartbeat(db, payload.jobId, attemptToken).catch((err) => {
      console.error(`[studio-ai] Heartbeat failed for ${payload.jobId}:`, err)
    })
  }, 15_000)

  // 4. Hook dependency injection cho test (thay thế testDelayMs trong payload production)
  if (options?.beforeProcessHook) {
    try {
      await options.beforeProcessHook(job)
    } catch (hookErr) {
      clearInterval(heartbeatTimer)
      throw hookErr
    }
  }

  const ctx: ScriptJobContext = {
    db,
    job: {
      id: payload.jobId,
      userId: payload.userId ?? "",
      videoId: payload.videoId ?? null,
      payload: payload.options,
    },
    executionToken: attemptToken,
    log: (msg: string) => appendLog(db, payload.jobId, msg, attemptToken),
    cancelled: async () => {
      if (Boolean(options?.cancelledPredicate?.()) || (await isCancelRequested(db, payload.jobId))) return true
      if (job.signal?.aborted) throw new Error("ATTEMPT_EXPIRED")
      return false
    },
  }

  // Hủy phải ngắt cuộc gọi AI đang chờ (tối đa 120s), nên kiểm tra cờ hủy mỗi 2s và abort fetch.
  const cancelAbort = new AbortController()
  const cancelPoll = setInterval(() => {
    isCancelRequested(db, payload.jobId)
      .then((c) => { if (c) cancelAbort.abort() })
      .catch(() => {})
  }, 2_000)
  const baseFetch = options?.fetchImpl ?? fetch
  const cancelAwareFetch = ((input, init) =>
    baseFetch(input, {
      ...init,
      signal: init?.signal ? AbortSignal.any([init.signal, cancelAbort.signal]) : cancelAbort.signal,
    })) as typeof fetch

  try {
    if (payload.task === "generate") {
      const result = await runScriptJob(ctx, cancelAwareFetch)
      if (await ctx.cancelled()) {
        await finishJob(db, payload.jobId, { status: "cancelled" }, attemptToken)
        return "completed"
      }
      if (!options?.boss) throw new Error("QUEUE_CLIENT_REQUIRED")
      const finishRes = await completeStudioAiJob(db, options.boss, job, attemptToken, result)
      if (!finishRes.ok) {
        if (finishRes.reason === "CANCELLED") await finishJob(db, payload.jobId, { status: "cancelled" }, attemptToken)
        console.warn(`[studio-ai] Finish job did not complete: ${finishRes.reason}`)
      }
    } else if (payload.task === "philo_generate") {
      const result = await runPhiloScriptJob(ctx, cancelAwareFetch)
      if (await ctx.cancelled()) {
        await finishJob(db, payload.jobId, { status: "cancelled" }, attemptToken)
        return "completed"
      }
      if (!options?.boss) throw new Error("QUEUE_CLIENT_REQUIRED")
      const finishRes = await completeStudioAiJob(db, options.boss, job, attemptToken, result)
      if (!finishRes.ok) {
        if (finishRes.reason === "CANCELLED") await finishJob(db, payload.jobId, { status: "cancelled" }, attemptToken)
        console.warn(`[studio-ai] Finish job did not complete: ${finishRes.reason}`)
      }
    } else if (payload.task === "check") {
      const result = await runAiCheckJob(ctx, cancelAwareFetch)
      if (await ctx.cancelled()) {
        await finishJob(db, payload.jobId, { status: "cancelled" }, attemptToken)
        return "completed"
      }
      if (!options?.boss) throw new Error("QUEUE_CLIENT_REQUIRED")
      const finishRes = await completeStudioAiJob(db, options.boss, job, attemptToken, result)
      if (!finishRes.ok) {
        if (finishRes.reason === "CANCELLED") await finishJob(db, payload.jobId, { status: "cancelled" }, attemptToken)
        console.warn(`[studio-ai] Finish job did not complete: ${finishRes.reason}`)
      }
    } else {
      await finishJob(
        db,
        payload.jobId,
        { status: "failed", error: "UNKNOWN_TASK" },
        attemptToken
      )
      return "deadletter"
    }
    return "completed"
  } catch (err: unknown) {
    const errorCode = extractErrorCode(err)

    if (errorCode === "CANCELLED" || (await ctx.cancelled())) {
      await finishJob(db, payload.jobId, { status: "cancelled" }, attemptToken)
      return "completed"
    }

    const isPermanent = isPermanentError(err)

    if (isPermanent) {
      await finishJob(
        db,
        payload.jobId,
        { status: "failed", error: errorCode },
        attemptToken
      )
      return "deadletter"
    }

    // retryLimit counts retries after the initial attempt.
    if (job.retryCount >= getQueueDefinition(STUDIO_AI_QUEUE).retryLimit) {
      await finishJob(
        db,
        payload.jobId,
        { status: "failed", error: errorCode },
        attemptToken
      )
      return "deadletter"
    }

    await appendLog(
      db,
      payload.jobId,
      `Lỗi tạm thời (${errorCode}): ${err instanceof Error ? err.message : String(err)}. Sẽ thử lại sau...`,
      attemptToken
    )
    throw err
  } finally {
    clearInterval(cancelPoll)
    clearInterval(heartbeatTimer)
  }
}

export interface StudioAiWorkerHandle {
  boss: PgBoss
  db: PrismaClient
  workId: string
  stop: () => Promise<void>
}

export async function startStudioAiWorker(config?: {
  boss?: PgBoss
  db?: PrismaClient
  connectionString?: string
  queueSchema?: string
  beforeProcessHook?: (job: Job<StudioAiJobPayload>) => Promise<void>
  fetchImpl?: typeof fetch
}): Promise<StudioAiWorkerHandle> {
  const connectionString =
    config?.connectionString ?? process.env.DATABASE_URL
  if (!connectionString) {
    throw new Error("DATABASE_URL is required to run the studio-ai worker")
  }

  const db = config?.db ?? createDatabaseClient(connectionString)
  let boss: PgBoss
  let manager: BossManager | null = null

  if (config?.boss) {
    boss = config.boss
  } else {
    manager = createIsolatedBossManager({ connectionString, schema: config?.queueSchema })
    boss = await manager.start()
  }

  // Khởi động: di trú job cũ và đối soát các job kẹt
  const recoverLegacyRunning = process.env.STUDIO_AI_LEGACY_DRAINED === "true"
  await migrateLegacyAiJobs(db, boss, 20, recoverLegacyRunning).catch((err) => {
    console.error("[studio-ai] Error migrating legacy jobs on startup:", err)
  })
  await reconcileStalledAiJobs(db, boss).catch((err) => {
    console.error("[studio-ai] Error reconciling stalled jobs on startup:", err)
  })

  // Đối soát định kỳ mỗi 60 giây
  const reconcileTimer = setInterval(async () => {
    if (isStopping) return
    try {
      await migrateLegacyAiJobs(db, boss, 20, recoverLegacyRunning)
      await reconcileStalledAiJobs(db, boss)
    } catch (err) {
      console.error("[studio-ai] Error in periodic reconcile:", err)
    }
  }, 60_000)

  let isStopping = false
  const inFlightJobs = new Set<Promise<"completed" | "deadletter">>()

  const workOptions = { ...getWorkOptionsForQueue(STUDIO_AI_QUEUE), perJobResults: true as const }
  const workId = await boss.work<StudioAiJobPayload>(
    STUDIO_AI_QUEUE,
    workOptions,
    async (jobs) => {
      if (isStopping) {
        throw new Error("Worker is stopping")
      }
      const jobList = Array.isArray(jobs) ? jobs : [jobs]
      return Promise.all(
        jobList.map(async (job) => {
          const execution = processStudioAiJob(job, db, {
            beforeProcessHook: config?.beforeProcessHook,
            fetchImpl: config?.fetchImpl,
            boss,
          })
          inFlightJobs.add(execution)
          try {
            const status = await execution
            return { id: job.id, status }
          } finally {
            inFlightJobs.delete(execution)
          }
        })
      )
    }
  )

  const stop = async () => {
    isStopping = true
    clearInterval(reconcileTimer)
    await boss.offWork(STUDIO_AI_QUEUE, { id: workId, wait: true })
    if (inFlightJobs.size > 0) {
      await Promise.allSettled(Array.from(inFlightJobs))
    }
    if (manager) {
      await manager.stop().catch(() => {})
    } else if (!config?.boss) {
      await boss.stop().catch(() => {})
    }
    if (!config?.db) {
      await db.$disconnect().catch(() => {})
    }
  }

  return {
    boss,
    db,
    workId,
    stop,
  }
}

export async function main() {
  console.info("[studio-ai] Dedicated Studio AI worker starting...")
  let handle: StudioAiWorkerHandle | null = null

  const shutdown = async (signal: string) => {
    console.info(`[studio-ai] Received ${signal}, graceful shutdown requested...`)
    if (handle) {
      await handle.stop()
      handle = null
    }
    console.info("[studio-ai] Graceful shutdown complete")
    process.exit(0)
  }

  process.on("SIGINT", () => shutdown("SIGINT"))
  process.on("SIGTERM", () => shutdown("SIGTERM"))

  handle = await startStudioAiWorker()
  console.info("[studio-ai] Studio AI worker listening on queue 'studio-ai'")
}

if (
  import.meta.url === `file://${process.argv[1]}` ||
  process.argv[1]?.endsWith("studio-ai.ts")
) {
  main().catch((err) => {
    console.error("[studio-ai] Fatal worker crash:", err)
    process.exit(1)
  })
}
