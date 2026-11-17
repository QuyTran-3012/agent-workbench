import "dotenv/config"
import { randomUUID } from "node:crypto"
import type { PrismaClient } from "@/generated/prisma/client"
import { createDatabaseClient } from "@/server/db"
import {
  appendLog,
  finishJob,
  heartbeat,
  isCancelRequested,
  migrateLegacyMuseClipsJobs,
  reconcileStalledMuseClipsJobs,
} from "@/modules/studio/jobs"
import {
  runMuseClipsJob,
  type ClipsJobContext,
} from "@/modules/studio/muse/clips-job"
import { pythonMuse } from "@/modules/studio/muse/python-bridge"
import type { MuseBrowser } from "@/modules/studio/muse/types"
import {
  createIsolatedBossManager,
  type BossManager,
} from "@/server/job-queue/client"
import { getWorkOptionsForQueue, getQueueDefinition } from "@/server/job-queue/registry"
import {
  STUDIO_MUSE_CLIPS_QUEUE,
  type StudioMuseClipsJobPayload,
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
    "NO_MUSE_ACCOUNT",
    "DELIVERY_NOT_CONFIRMED",
    "INVALID_JOB",
    "CANCELLED",
    "STALE_EXECUTION",
    "FORBIDDEN",
    "UNAUTHORIZED",
    "VIDEO_NOT_FOUND",
    "ALL_ACCOUNTS_FAILED",
  ]
  if (permanentCodes.includes(code)) return true

  if (err instanceof Error) {
    const msg = err.message.toLowerCase()
    if (
      msg.includes("not found") ||
      msg.includes("no muse account") ||
      msg.includes("delivery_not_confirmed") ||
      msg.includes("unauthorized") ||
      msg.includes("forbidden")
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

export type StudioMuseClipsProcessOptions = {
  beforeClaimHook?: (job: Job<StudioMuseClipsJobPayload>) => Promise<void>
  beforeProcessHook?: (job: Job<StudioMuseClipsJobPayload>) => Promise<void>
  browser?: MuseBrowser
  cancelledPredicate?: () => boolean
  boss?: PgBoss
  sleepImpl?: (ms: number) => Promise<void>
  randomImpl?: () => number
  acquireMaxWaitMs?: number
}

export async function completeStudioMuseClipsJob(
  db: PrismaClient,
  boss: PgBoss,
  job: Job<StudioMuseClipsJobPayload>,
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
      STUDIO_MUSE_CLIPS_QUEUE,
      { id: job.id, retryCount: job.retryCount },
      undefined,
      { db: fromPrisma(tx) }
    )
    if (settled.affected !== 1) throw new Error("QUEUE_SETTLEMENT_LOST")
    return finished
  })
}

export async function processStudioMuseClipsJob(
  job: Job<StudioMuseClipsJobPayload>,
  db: PrismaClient,
  options?: StudioMuseClipsProcessOptions
): Promise<"completed" | "deadletter"> {
  const payload = job.data
  if (!payload || !payload.jobId) {
    console.warn("[studio-muse-clips] Received job with empty payload or jobId")
    return "deadletter"
  }

  // 1. Cấp attemptToken riêng biệt cho attempt hiện tại (fencing từng attempt)
  const attemptToken = randomUUID()

  if (options?.beforeClaimHook) {
    await options.beforeClaimHook(job)
  }

  // 2. Atomic claim / update attempt với row lock SELECT FOR UPDATE
  const claimResult = await db.$transaction(async (tx) => {
    let jobRows: Array<{
      id: string
      status: string
      cancel_requested: boolean
      video_id: string | null
      user_id: string
      attempts: number
      execution_token: string | null
      boss_job_id: string | null
      boss_retry_count: number
      created_at: Date | string
    }> = []

    if ("$queryRaw" in tx && typeof tx.$queryRaw === "function") {
      jobRows = await tx.$queryRaw`
        SELECT id, status, cancel_requested, video_id, user_id, attempts, execution_token, boss_job_id, boss_retry_count, created_at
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
            user_id: j.userId,
            attempts: j.attempts,
            execution_token: j.executionToken,
            boss_job_id: j.bossJobId,
            boss_retry_count: j.bossRetryCount ?? -1,
            created_at: j.createdAt,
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

    // Bảo vệ video khỏi job xung đột: Tại một thời điểm tối đa 1 mutating job trên video
    if (j.video_id) {
      if ("$queryRaw" in tx && typeof tx.$queryRaw === "function") {
        await tx.$queryRaw`
          SELECT id FROM studio_videos
          WHERE id = ${j.video_id}
          FOR UPDATE
        `
      }
      const runningOtherJob = await tx.studioJob.findFirst({
        where: {
          videoId: j.video_id,
          id: { not: j.id },
          status: "running",
          type: "muse_clips",
        },
      })
      if (runningOtherJob) {
        return { ok: false, reason: "VIDEO_BUSY" as const }
      }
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
        data: {
          executionToken: attemptToken,
          status: "generating_clips",
        },
      })
    }

    return {
      ok: true as const,
      videoId: j.video_id,
      userId: j.user_id,
      attempts: currentAttempts,
      createdAt: new Date(j.created_at),
    }
  })

  if (!claimResult.ok) {
    if (claimResult.reason === "CANCELLED") {
      // No attempt owns the job yet (attemptToken was never stored), so settle it without a token.
      await finishJob(db, payload.jobId, { status: "cancelled" })
    }
    if (claimResult.reason === "VIDEO_BUSY") {
      // Nhường lượt: throw lỗi retryable để pg-boss lùi lại và thử lại sau
      throw Object.assign(new Error("VIDEO_BUSY"), { code: "VIDEO_BUSY" })
    }
    return claimResult.reason === "NOT_FOUND" ? "deadletter" : "completed"
  }

  // 3. Heartbeat định kỳ có fencing attemptToken
  const heartbeatTimer = setInterval(() => {
    heartbeat(db, payload.jobId, attemptToken).catch((err) => {
      console.error(
        `[studio-muse-clips] Heartbeat failed for ${payload.jobId}:`,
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
  const ctx: ClipsJobContext = {
    db,
    job: {
      id: payload.jobId,
      userId: claimResult.userId ?? "",
      videoId: claimResult.videoId,
      payload: payload.options ?? { sceneIds: payload.sceneIds },
      attempts: claimResult.attempts,
      createdAt: claimResult.createdAt,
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
    const result = await runMuseClipsJob(ctx, browser, {
      sleep: options?.sleepImpl,
      random: options?.randomImpl,
      acquireMaxWaitMs: options?.acquireMaxWaitMs,
    })

    if (await ctx.cancelled()) {
      await finishJob(db, payload.jobId, { status: "cancelled" }, attemptToken)
      return "completed"
    }

    if (!options?.boss) throw new Error("QUEUE_CLIENT_REQUIRED")
    const finishRes = await completeStudioMuseClipsJob(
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
        `[studio-muse-clips] Finish job did not complete: ${finishRes.reason}`
      )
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

    if (job.retryCount >= getQueueDefinition(STUDIO_MUSE_CLIPS_QUEUE).retryLimit) {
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

export interface StudioMuseClipsWorkerHandle {
  boss: PgBoss
  db: PrismaClient
  workId: string
  stop: () => Promise<void>
}

export async function startStudioMuseClipsWorker(config?: {
  boss?: PgBoss
  db?: PrismaClient
  connectionString?: string
  queueSchema?: string
  beforeClaimHook?: (job: Job<StudioMuseClipsJobPayload>) => Promise<void>
  beforeProcessHook?: (job: Job<StudioMuseClipsJobPayload>) => Promise<void>
  browser?: MuseBrowser
  sleepImpl?: (ms: number) => Promise<void>
  randomImpl?: () => number
  acquireMaxWaitMs?: number
}): Promise<StudioMuseClipsWorkerHandle> {
  const connectionString =
    config?.connectionString ?? process.env.DATABASE_URL
  if (!connectionString) {
    throw new Error(
      "DATABASE_URL is required to run the studio-muse-clips worker"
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
  await migrateLegacyMuseClipsJobs(db, boss, 20, recoverLegacyRunning).catch(
    (err) => {
      console.error(
        "[studio-muse-clips] Error migrating legacy jobs on startup:",
        err
      )
    }
  )
  await reconcileStalledMuseClipsJobs(db, boss).catch((err) => {
    console.error(
      "[studio-muse-clips] Error reconciling stalled jobs on startup:",
      err
    )
  })

  // Đối soát định kỳ mỗi 60 giây
  const reconcileTimer = setInterval(async () => {
    if (isStopping) return
    try {
      await migrateLegacyMuseClipsJobs(db, boss, 20, recoverLegacyRunning)
      await reconcileStalledMuseClipsJobs(db, boss)
    } catch (err) {
      console.error("[studio-muse-clips] Error in periodic reconcile:", err)
    }
  }, 60_000)

  let isStopping = false
  const inFlightJobs = new Set<Promise<"completed" | "deadletter">>()

  const workOptions = {
    ...getWorkOptionsForQueue(STUDIO_MUSE_CLIPS_QUEUE),
    perJobResults: true as const,
  }

  const workId = await boss.work<StudioMuseClipsJobPayload>(
    STUDIO_MUSE_CLIPS_QUEUE,
    workOptions,
    async (jobs) => {
      if (isStopping) {
        throw new Error("Worker is stopping")
      }
      const jobList = Array.isArray(jobs) ? jobs : [jobs]
      return Promise.all(
        jobList.map(async (job) => {
          const execution = processStudioMuseClipsJob(job, db, {
            beforeClaimHook: config?.beforeClaimHook,
            beforeProcessHook: config?.beforeProcessHook,
            browser: config?.browser,
            sleepImpl: config?.sleepImpl,
            randomImpl: config?.randomImpl,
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
    await boss.offWork(STUDIO_MUSE_CLIPS_QUEUE, { id: workId, wait: true })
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
  console.info("[studio-muse-clips] Dedicated Studio Muse Clips worker starting...")
  let handle: StudioMuseClipsWorkerHandle | null = null

  const shutdown = async (signal: string) => {
    console.info(
      `[studio-muse-clips] Received ${signal}, graceful shutdown requested...`
    )
    if (handle) {
      await handle.stop()
      handle = null
    }
    console.info("[studio-muse-clips] Graceful shutdown complete")
    process.exit(0)
  }

  process.on("SIGINT", () => shutdown("SIGINT"))
  process.on("SIGTERM", () => shutdown("SIGTERM"))

  handle = await startStudioMuseClipsWorker()
  console.info(
    "[studio-muse-clips] Studio Muse Clips worker listening on queue 'studio-muse-clips'"
  )
}

if (
  import.meta.url === `file://${process.argv[1]}` ||
  process.argv[1]?.endsWith("studio-muse-clips.ts")
) {
  main().catch((err) => {
    console.error("[studio-muse-clips] Fatal worker crash:", err)
    process.exit(1)
  })
}
