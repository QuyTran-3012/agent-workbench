import "dotenv/config"
import { randomUUID } from "node:crypto"
import type { PrismaClient } from "@/generated/prisma/client"
import { createDatabaseClient } from "@/server/db"
import {
  appendLog,
  finishJob,
  heartbeat,
  isCancelRequested,
  reconcileStalledTtsJobs,
} from "@/modules/studio/jobs"
import { runPhiloImageJob } from "@/modules/studio/philosophy/image-job"
import { runPhiloTtsJob } from "@/modules/studio/philosophy/tts-job"
import { createIsolatedBossManager, type BossManager } from "@/server/job-queue/client"
import { getQueueDefinition, getWorkOptionsForQueue } from "@/server/job-queue/registry"
import { STUDIO_TTS_QUEUE, type StudioTtsJobPayload } from "@/server/job-queue/types"
import { fromPrisma, type Job, type PgBoss } from "pg-boss"

const PERMANENT_CODES = new Set([
  "CIT_UNAVAILABLE",
  "CIT_BAD_RESPONSE",
  "ELEVEN_NO_KEY",
  "ELEVEN_UNAVAILABLE",
  "ELEVEN_BAD_RESPONSE",
  "VIDEO_NOT_FOUND",
  "NO_VOICE",
  "NO_IMAGE_MODEL",
  "INVALID_JOB",
  "CANCELLED",
])

function errorCode(err: unknown): string {
  if (err && typeof err === "object" && "code" in err && typeof (err as { code: unknown }).code === "string") {
    return (err as { code: string }).code
  }
  return err instanceof Error ? err.message : "INTERNAL"
}

function isPermanent(code: string): boolean {
  return PERMANENT_CODES.has(code) || /^(CIT|ELEVEN)_HTTP_4\d\d$/.test(code) || /^IMAGE_/.test(code) || code === "NO_VISUAL"
}

export type StudioTtsProcessOptions = {
  fetchImpl?: typeof fetch
  boss: PgBoss
}

export async function processStudioTtsJob(
  job: Job<StudioTtsJobPayload>,
  db: PrismaClient,
  options: StudioTtsProcessOptions
): Promise<"completed" | "deadletter"> {
  const payload = job.data
  if (!payload?.jobId) return "deadletter"

  const attemptToken = randomUUID()
  const claim = await db.$transaction(async (tx) => {
    const rows = await tx.$queryRaw<
      Array<{
        id: string
        user_id: string
        video_id: string | null
        type: string
        status: string
        cancel_requested: boolean
        boss_job_id: string | null
        boss_retry_count: number
      }>
    >`
      SELECT id, user_id, video_id, type, status, cancel_requested, boss_job_id, boss_retry_count
      FROM studio_jobs
      WHERE id = ${payload.jobId}
      FOR UPDATE
    `
    const row = rows[0]
    if (!row) return { ok: false as const, reason: "NOT_FOUND" as const }
    if (row.cancel_requested || row.status === "cancelled") {
      return { ok: false as const, reason: "CANCELLED" as const }
    }
    if (
      row.boss_job_id !== job.id ||
      !["queued", "running"].includes(row.status) ||
      row.boss_retry_count >= job.retryCount
    ) {
      return { ok: false as const, reason: "ALREADY_COMPLETED" as const }
    }
    const now = new Date()
    await tx.studioJob.update({
      where: { id: row.id },
      data: {
        status: "running",
        attempts: { increment: 1 },
        executionToken: attemptToken,
        bossRetryCount: job.retryCount,
        startedAt: now,
        heartbeatAt: now,
      },
    })
    return { ok: true as const, userId: row.user_id, videoId: row.video_id, type: row.type }
  })

  if (!claim.ok) {
    if (claim.reason === "CANCELLED") await finishJob(db, payload.jobId, { status: "cancelled" })
    return claim.reason === "NOT_FOUND" ? "deadletter" : "completed"
  }

  const beat = () => heartbeat(db, payload.jobId, attemptToken)
  const heartbeatTimer = setInterval(() => {
    beat().catch((err) => console.error(`[studio-tts] Heartbeat failed for ${payload.jobId}:`, err))
  }, 15_000)

  // Hủy phải ngắt cuộc gọi CIT đang chờ (tối đa 300s): kiểm tra cờ hủy mỗi 2s và abort fetch.
  const cancelAbort = new AbortController()
  const cancelPoll = setInterval(() => {
    isCancelRequested(db, payload.jobId)
      .then((c) => {
        if (c) cancelAbort.abort()
      })
      .catch(() => {})
  }, 2_000)
  const baseFetch = options.fetchImpl ?? fetch
  const cancelAwareFetch = ((input, init) =>
    baseFetch(input, {
      ...init,
      signal: init?.signal ? AbortSignal.any([init.signal, cancelAbort.signal]) : cancelAbort.signal,
    })) as typeof fetch

  const ctx = {
    db,
    job: { id: payload.jobId, userId: claim.userId, videoId: claim.videoId, sceneIds: payload.sceneIds ?? [] },
    log: (msg: string) => appendLog(db, payload.jobId, msg, attemptToken),
    cancelled: async () => {
      if (await isCancelRequested(db, payload.jobId)) return true
      if (job.signal?.aborted) throw new Error("ATTEMPT_EXPIRED")
      return false
    },
    heartbeat: beat,
  }

  try {
    const result =
      claim.type === "philo_image"
        ? await runPhiloImageJob(ctx, cancelAwareFetch)
        : await runPhiloTtsJob(ctx, cancelAwareFetch)
    if (await ctx.cancelled()) {
      await finishJob(db, payload.jobId, { status: "cancelled" }, attemptToken)
      return "completed"
    }
    const finished = await db.$transaction(async (tx) => {
      const fin = await finishJob(tx, payload.jobId, { status: "succeeded", result }, attemptToken)
      if (!fin.ok) return fin
      const settled = await options.boss.complete(
        STUDIO_TTS_QUEUE,
        { id: job.id, retryCount: job.retryCount },
        undefined,
        { db: fromPrisma(tx) }
      )
      if (settled.affected !== 1) throw new Error("QUEUE_SETTLEMENT_LOST")
      return fin
    })
    if (!finished.ok) {
      if (finished.reason === "CANCELLED") await finishJob(db, payload.jobId, { status: "cancelled" }, attemptToken)
      console.warn(`[studio-tts] Finish job did not complete: ${finished.reason}`)
    }
    return "completed"
  } catch (err: unknown) {
    const code = errorCode(err)
    if (code === "CANCELLED" || (await isCancelRequested(db, payload.jobId).catch(() => false))) {
      await finishJob(db, payload.jobId, { status: "cancelled" }, attemptToken)
      return "completed"
    }
    if (isPermanent(code) || job.retryCount >= getQueueDefinition(STUDIO_TTS_QUEUE).retryLimit) {
      await finishJob(db, payload.jobId, { status: "failed", error: code }, attemptToken)
      return "deadletter"
    }
    await appendLog(db, payload.jobId, `Lỗi tạm thời (${code}). Sẽ thử lại sau...`, attemptToken)
    throw err
  } finally {
    clearInterval(cancelPoll)
    clearInterval(heartbeatTimer)
  }
}

export interface StudioTtsWorkerHandle {
  boss: PgBoss
  db: PrismaClient
  workId: string
  stop: () => Promise<void>
}

export async function startStudioTtsWorker(config?: {
  boss?: PgBoss
  db?: PrismaClient
  connectionString?: string
  queueSchema?: string
  fetchImpl?: typeof fetch
}): Promise<StudioTtsWorkerHandle> {
  const connectionString = config?.connectionString ?? process.env.DATABASE_URL
  if (!connectionString) throw new Error("DATABASE_URL is required to run the studio-tts worker")

  const db = config?.db ?? createDatabaseClient(connectionString)
  let boss: PgBoss
  let manager: BossManager | null = null
  if (config?.boss) {
    boss = config.boss
  } else {
    manager = createIsolatedBossManager({ connectionString, schema: config?.queueSchema })
    boss = await manager.start()
  }

  let isStopping = false
  const sweep = () => reconcileStalledTtsJobs(db, boss)
  await sweep().catch((err) => console.error("[studio-tts] Error reconciling on startup:", err))
  const reconcileTimer = setInterval(() => {
    if (isStopping) return
    sweep().catch((err) => console.error("[studio-tts] Error in periodic reconcile:", err))
  }, 60_000)

  const inFlight = new Set<Promise<"completed" | "deadletter">>()
  const workId = await boss.work<StudioTtsJobPayload>(
    STUDIO_TTS_QUEUE,
    { ...getWorkOptionsForQueue(STUDIO_TTS_QUEUE), perJobResults: true as const },
    async (jobs) => {
      if (isStopping) throw new Error("Worker is stopping")
      const list = Array.isArray(jobs) ? jobs : [jobs]
      return Promise.all(
        list.map(async (job) => {
          const execution = processStudioTtsJob(job, db, { boss, fetchImpl: config?.fetchImpl })
          inFlight.add(execution)
          try {
            return { id: job.id, status: await execution }
          } finally {
            inFlight.delete(execution)
          }
        })
      )
    }
  )

  const stop = async () => {
    isStopping = true
    clearInterval(reconcileTimer)
    await boss.offWork(STUDIO_TTS_QUEUE, { id: workId, wait: true })
    if (inFlight.size > 0) await Promise.allSettled(Array.from(inFlight))
    if (manager) await manager.stop().catch(() => {})
    else if (!config?.boss) await boss.stop().catch(() => {})
    if (!config?.db) await db.$disconnect().catch(() => {})
  }

  return { boss, db, workId, stop }
}

export async function main() {
  console.info("[studio-tts] Dedicated Studio TTS worker starting...")
  let handle: StudioTtsWorkerHandle | null = null

  const shutdown = async (signal: string) => {
    console.info(`[studio-tts] Received ${signal}, graceful shutdown requested...`)
    if (handle) {
      await handle.stop()
      handle = null
    }
    console.info("[studio-tts] Graceful shutdown complete")
    process.exit(0)
  }
  process.on("SIGINT", () => shutdown("SIGINT"))
  process.on("SIGTERM", () => shutdown("SIGTERM"))

  handle = await startStudioTtsWorker()
  console.info("[studio-tts] Listening on queue 'studio-tts'")
}

if (import.meta.url === `file://${process.argv[1]}` || process.argv[1]?.endsWith("studio-tts.ts")) {
  main().catch((err) => {
    console.error("[studio-tts] Fatal worker crash:", err)
    process.exit(1)
  })
}
