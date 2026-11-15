import "dotenv/config"
import { randomUUID } from "node:crypto"
import type { PrismaClient } from "@/generated/prisma/client"
import { createDatabaseClient } from "@/server/db"
import {
  appendLog,
  finishJob,
  heartbeat,
  isCancelRequested,
  migrateLegacyMuseSessionJobs,
  reconcileStalledMuseSessionJobs,
} from "@/modules/studio/jobs"
import {
  runMuseCheckJob,
  runMuseLoginJob,
  type JobContext,
} from "@/modules/studio/muse/login-job"
import { pythonMuse } from "@/modules/studio/muse/python-bridge"
import type { MuseBrowser } from "@/modules/studio/muse/types"
import {
  createIsolatedBossManager,
  type BossManager,
} from "@/server/job-queue/client"
import { getWorkOptionsForQueue, getQueueDefinition } from "@/server/job-queue/registry"
import {
  STUDIO_MUSE_SESSION_QUEUE,
  type StudioMuseSessionJobPayload,
} from "@/server/job-queue/types"
import { fromPrisma, type Job, type PgBoss } from "pg-boss"

export function isPermanentError(err: unknown): boolean {
  if (!err) return false
  const code =
    typeof err === "object" && "code" in err && typeof (err as { code: unknown }).code === "string"
      ? (err as { code: string }).code
      : ""

  const permanentCodes = [
    "NOT_FOUND",
    "INVALID_JOB",
    "CANCELLED",
    "STALE_EXECUTION",
    "FORBIDDEN",
    "UNAUTHORIZED",
    "UNKNOWN_ACTION",
  ]
  if (permanentCodes.includes(code)) return true

  if (err instanceof Error) {
    const msg = err.message.toLowerCase()
    if (
      msg.includes("not found") ||
      msg.includes("unauthorized") ||
      msg.includes("forbidden") ||
      msg.includes("unknown action")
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

export type StudioMuseSessionProcessOptions = {
  beforeProcessHook?: (job: Job<StudioMuseSessionJobPayload>) => Promise<void>
  browser?: MuseBrowser
  cancelledPredicate?: () => boolean
  boss?: PgBoss
  acquireMaxWaitMs?: number
}

export async function completeStudioMuseSessionJob(
  db: PrismaClient,
  boss: PgBoss,
  job: Job<StudioMuseSessionJobPayload>,
  attemptToken: string,
  result?: Record<string, unknown>
) {
  return db.$transaction(async (tx) => {
    const finished = await finishJob(
      tx,
      job.data.jobId,
      { status: "succeeded", result },
      attemptToken
    )
    if (!finished.ok) return finished
    const settled = await boss.complete(
      STUDIO_MUSE_SESSION_QUEUE,
      { id: job.id, retryCount: job.retryCount },
      undefined,
      { db: fromPrisma(tx) }
    )
    if (settled.affected !== 1) throw new Error("QUEUE_SETTLEMENT_LOST")
    return finished
  })
}

export async function processStudioMuseSessionJob(
  job: Job<StudioMuseSessionJobPayload>,
  db: PrismaClient,
  options?: StudioMuseSessionProcessOptions
): Promise<"completed" | "deadletter"> {
  const payload = job.data
  if (!payload || !payload.jobId) {
    console.warn("[studio-muse-session] Received job with empty payload or jobId")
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
      user_id: string
      attempts: number
      execution_token: string | null
      boss_job_id: string | null
      boss_retry_count: number
    }> = []

    if ("$queryRaw" in tx && typeof tx.$queryRaw === "function") {
      jobRows = await tx.$queryRaw`
        SELECT id, status, cancel_requested, user_id, attempts, execution_token, boss_job_id, boss_retry_count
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
            user_id: j.userId,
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
    if (
      j.boss_job_id !== job.id ||
      !["queued", "running"].includes(j.status) ||
      j.boss_retry_count >= job.retryCount
    ) {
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

    return {
      ok: true as const,
      userId: j.user_id,
      attempts: currentAttempts,
    }
  })

  if (!claimResult.ok) {
    if (claimResult.reason === "CANCELLED") {
      // No attempt owns the job yet (attemptToken was never stored), so settle it without a token.
      await finishJob(db, payload.jobId, { status: "cancelled" })
    }
    return claimResult.reason === "NOT_FOUND" ? "deadletter" : "completed"
  }

  // 3. Heartbeat định kỳ có fencing attemptToken
  const heartbeatTimer = setInterval(() => {
    heartbeat(db, payload.jobId, attemptToken).catch((err) => {
      console.error(
        `[studio-muse-session] Heartbeat failed for ${payload.jobId}:`,
        err
      )
    })
  }, 15_000)

  // 4. Hook dependency injection cho test
  if (options?.beforeProcessHook) {
    try {
      await options.beforeProcessHook(job)
    } catch (hookErr) {
      clearInterval(heartbeatTimer)
      throw hookErr
    }
  }

  const browser = options?.browser ?? pythonMuse
  const ctx: JobContext = {
    db,
    job: {
      id: payload.jobId,
      userId: claimResult.userId ?? "",
      payload: { accountId: payload.accountId },
      executionToken: attemptToken,
    },
    log: (msg: string) => appendLog(db, payload.jobId, msg, attemptToken),
    cancelled: async () => {
      if (
        Boolean(options?.cancelledPredicate?.()) ||
        (await isCancelRequested(db, payload.jobId))
      )
        return true
      if (job.signal?.aborted) throw new Error("ATTEMPT_EXPIRED")

      const current = await db.studioJob.findUnique({
        where: { id: payload.jobId },
        select: { executionToken: true, status: true },
      })
      if (current && current.executionToken && current.executionToken !== attemptToken) {
        throw new Error("ATTEMPT_EXPIRED")
      }
      return false
    },
  }

  try {
    let result: Record<string, unknown> | undefined = undefined

    if (payload.action === "login") {
      const loginRes = await runMuseLoginJob(ctx, browser, {
        acquireMaxWaitMs: options?.acquireMaxWaitMs,
      })
      if (loginRes.cancelled || (await ctx.cancelled?.())) {
        await finishJob(db, payload.jobId, { status: "cancelled" }, attemptToken)
        return "completed"
      }
      result = loginRes
    } else if (payload.action === "check") {
      const checkRes = await runMuseCheckJob(ctx, browser, {
        acquireMaxWaitMs: options?.acquireMaxWaitMs,
      })
      if (await ctx.cancelled?.()) {
        await finishJob(db, payload.jobId, { status: "cancelled" }, attemptToken)
        return "completed"
      }
      result = checkRes
    } else {
      await finishJob(
        db,
        payload.jobId,
        { status: "failed", error: "UNKNOWN_ACTION" },
        attemptToken
      )
      return "deadletter"
    }

    if (!options?.boss) throw new Error("QUEUE_CLIENT_REQUIRED")
    const finishRes = await completeStudioMuseSessionJob(
      db,
      options.boss,
      job,
      attemptToken,
      result
    )
    if (!finishRes.ok) {
      if (finishRes.reason === "CANCELLED") {
        await finishJob(db, payload.jobId, { status: "cancelled" }, attemptToken)
      }
      console.warn(
        `[studio-muse-session] Finish job did not complete: ${finishRes.reason}`
      )
    }

    return "completed"
  } catch (err: unknown) {
    const errorCode = extractErrorCode(err)

    if (errorCode === "CANCELLED" || (await ctx.cancelled?.())) {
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

    if (job.retryCount >= getQueueDefinition(STUDIO_MUSE_SESSION_QUEUE).retryLimit) {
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
    clearInterval(heartbeatTimer)
  }
}

export interface StudioMuseSessionWorkerHandle {
  boss: PgBoss
  db: PrismaClient
  workId: string
  stop: () => Promise<void>
}

export async function startStudioMuseSessionWorker(config?: {
  boss?: PgBoss
  db?: PrismaClient
  connectionString?: string
  queueSchema?: string
  beforeProcessHook?: (job: Job<StudioMuseSessionJobPayload>) => Promise<void>
  browser?: MuseBrowser
  acquireMaxWaitMs?: number
}): Promise<StudioMuseSessionWorkerHandle> {
  const connectionString =
    config?.connectionString ?? process.env.DATABASE_URL
  if (!connectionString) {
    throw new Error(
      "DATABASE_URL is required to run the studio-muse-session worker"
    )
  }

  const db = config?.db ?? createDatabaseClient(connectionString)
  let boss: PgBoss
  let manager: BossManager | null = null

  if (config?.boss) {
    boss = config.boss
  } else {
    manager = createIsolatedBossManager({
      connectionString,
      schema: config?.queueSchema,
    })
    boss = await manager.start()
  }

  // Khởi động: di trú job cũ và đối soát các job kẹt
  const recoverLegacyRunning = process.env.STUDIO_MUSE_LEGACY_DRAINED === "true"
  await migrateLegacyMuseSessionJobs(db, boss, 20, recoverLegacyRunning).catch(
    (err) => {
      console.error(
        "[studio-muse-session] Error migrating legacy jobs on startup:",
        err
      )
    }
  )
  await reconcileStalledMuseSessionJobs(db, boss).catch((err) => {
    console.error(
      "[studio-muse-session] Error reconciling stalled jobs on startup:",
      err
    )
  })

  // Đối soát định kỳ mỗi 60 giây
  const reconcileTimer = setInterval(async () => {
    if (isStopping) return
    try {
      await migrateLegacyMuseSessionJobs(db, boss, 20, recoverLegacyRunning)
      await reconcileStalledMuseSessionJobs(db, boss)
    } catch (err) {
      console.error("[studio-muse-session] Error in periodic reconcile:", err)
    }
  }, 60_000)

  let isStopping = false
  const inFlightJobs = new Set<Promise<"completed" | "deadletter">>()

  const workOptions = {
    ...getWorkOptionsForQueue(STUDIO_MUSE_SESSION_QUEUE),
    perJobResults: true as const,
  }

  const workId = await boss.work<StudioMuseSessionJobPayload>(
    STUDIO_MUSE_SESSION_QUEUE,
    workOptions,
    async (jobs) => {
      if (isStopping) {
        throw new Error("Worker is stopping")
      }
      const jobList = Array.isArray(jobs) ? jobs : [jobs]
      return Promise.all(
        jobList.map(async (job) => {
          const execution = processStudioMuseSessionJob(job, db, {
            beforeProcessHook: config?.beforeProcessHook,
            browser: config?.browser,
            acquireMaxWaitMs: config?.acquireMaxWaitMs,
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
    await boss.offWork(STUDIO_MUSE_SESSION_QUEUE, { id: workId, wait: true })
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
  console.info("[studio-muse-session] Dedicated Studio Muse Session worker starting...")
  let handle: StudioMuseSessionWorkerHandle | null = null

  const shutdown = async (signal: string) => {
    console.info(
      `[studio-muse-session] Received ${signal}, graceful shutdown requested...`
    )
    if (handle) {
      await handle.stop()
      handle = null
    }
    console.info("[studio-muse-session] Graceful shutdown complete")
    process.exit(0)
  }

  process.on("SIGINT", () => shutdown("SIGINT"))
  process.on("SIGTERM", () => shutdown("SIGTERM"))

  handle = await startStudioMuseSessionWorker()
  console.info(
    "[studio-muse-session] Studio Muse Session worker listening on queue 'studio-muse-session'"
  )
}

if (
  import.meta.url === `file://${process.argv[1]}` ||
  process.argv[1]?.endsWith("studio-muse-session.ts")
) {
  main().catch((err) => {
    console.error("[studio-muse-session] Fatal worker crash:", err)
    process.exit(1)
  })
}
