import "dotenv/config"
import { randomUUID } from "node:crypto"
import type { PrismaClient } from "@/generated/prisma/client"
import { createDatabaseClient } from "@/server/db"
import {
  finishJob,
  migrateLegacyRenderJobs,
  reconcileStalledRenderJobs,
} from "@/modules/studio/jobs"
import { runDemoRenderJob } from "@/modules/studio/render-job"
import {
  createIsolatedBossManager,
  type BossManager,
} from "@/server/job-queue/client"
import { getQueueDefinition, getWorkOptionsForQueue } from "@/server/job-queue/registry"
import { STUDIO_RENDER_QUEUE, type StudioRenderJobPayload } from "@/server/job-queue/types"
import type { Job, PgBoss } from "pg-boss"

export type StudioRenderProcessOptions = {
  /** Abort khi worker tắt; dừng Remotion và để pg-boss retry. */
  signal?: AbortSignal
  /** Chỉ dùng trong test để thay Remotion. */
  runner?: typeof runDemoRenderJob
  beforeClaimHook?: (job: Job<StudioRenderJobPayload>) => Promise<void>
}

/**
 * Xử lý một attempt render. Kết quả nghiệp vụ (job + demo render) đã được ghi và fence
 * bằng attemptToken trong runDemoRenderJob; ở đây chỉ claim attempt và quyết định retry.
 * "completed" = pg-boss đóng job; throw = pg-boss retry (còn lượt) hoặc fail.
 */
export async function processStudioRenderJob(
  job: Job<StudioRenderJobPayload>,
  db: PrismaClient,
  options?: StudioRenderProcessOptions
): Promise<"completed" | "deadletter"> {
  const payload = job.data
  if (!payload?.jobId) return "deadletter"

  const attemptToken = randomUUID()
  if (options?.beforeClaimHook) await options.beforeClaimHook(job)

  const claim = await db.$transaction(async (tx) => {
    const rows = await tx.$queryRaw<
      Array<{
        id: string
        status: string
        cancel_requested: boolean
        boss_job_id: string | null
        boss_retry_count: number
      }>
    >`
      SELECT id, status, cancel_requested, boss_job_id, boss_retry_count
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
    const updated = await tx.studioJob.update({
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
    return { ok: true as const, job: updated }
  })

  if (!claim.ok) {
    if (claim.reason === "CANCELLED") {
      // Chưa attempt nào sở hữu job: đóng job không cần token, đồng bộ bản ghi demo.
      const row = await db.studioJob.findUnique({
        where: { id: payload.jobId },
        select: { payload: true },
      })
      const demoRenderId = (row?.payload as { demoRenderId?: unknown } | null)?.demoRenderId
      if (typeof demoRenderId === "string") {
        await db.studioDemoRender.updateMany({
          where: { id: demoRenderId, status: { in: ["queued", "rendering"] } },
          data: { status: "cancelled", error: "Cancelled by user", finishedAt: new Date() },
        })
      }
      await finishJob(db, payload.jobId, { status: "cancelled" })
    }
    return claim.reason === "NOT_FOUND" ? "deadletter" : "completed"
  }

  const runner = options?.runner ?? runDemoRenderJob
  try {
    await runner({
      db,
      job: claim.job,
      attemptToken,
      signal: options?.signal,
    })
    return "completed"
  } catch (err) {
    if (options?.signal?.aborted) throw err
    if (job.retryCount >= getQueueDefinition(STUDIO_RENDER_QUEUE).retryLimit) {
      const code = err instanceof Error ? err.message : "INTERNAL"
      await db.studioDemoRender.updateMany({
        where: { jobId: payload.jobId, status: { in: ["queued", "rendering"] } },
        data: { status: "failed", error: code, finishedAt: new Date() },
      })
      await finishJob(db, payload.jobId, { status: "failed", error: code }, attemptToken)
      return "deadletter"
    }
    throw err
  }
}

export interface StudioRenderWorkerHandle {
  boss: PgBoss
  db: PrismaClient
  workId: string
  stop: () => Promise<void>
}

export async function startStudioRenderWorker(config?: {
  boss?: PgBoss
  db?: PrismaClient
  connectionString?: string
  queueSchema?: string
  runner?: typeof runDemoRenderJob
  beforeClaimHook?: (job: Job<StudioRenderJobPayload>) => Promise<void>
}): Promise<StudioRenderWorkerHandle> {
  const connectionString = config?.connectionString ?? process.env.DATABASE_URL
  if (!connectionString) {
    throw new Error("DATABASE_URL is required to run the studio-render worker")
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

  const recoverLegacyRunning = process.env.STUDIO_RENDER_LEGACY_DRAINED === "true"
  const sweep = async () => {
    await migrateLegacyRenderJobs(db, boss, 20, recoverLegacyRunning)
    await reconcileStalledRenderJobs(db, boss)
  }
  await sweep().catch((err) => {
    console.error("[studio-render] Error migrating/reconciling on startup:", err)
  })

  let isStopping = false
  const reconcileTimer = setInterval(() => {
    if (isStopping) return
    sweep().catch((err) => console.error("[studio-render] Error in periodic reconcile:", err))
  }, 60_000)

  const abort = new AbortController()
  const inFlight = new Set<Promise<"completed" | "deadletter">>()

  const workId = await boss.work<StudioRenderJobPayload>(
    STUDIO_RENDER_QUEUE,
    { ...getWorkOptionsForQueue(STUDIO_RENDER_QUEUE), perJobResults: true as const },
    async (jobs) => {
      if (isStopping) throw new Error("Worker is stopping")
      const list = Array.isArray(jobs) ? jobs : [jobs]
      return Promise.all(
        list.map(async (job) => {
          const execution = processStudioRenderJob(job, db, {
            signal: abort.signal,
            runner: config?.runner,
            beforeClaimHook: config?.beforeClaimHook,
          })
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
    // Dừng Remotion ngay để giải phóng slot; job còn running sẽ được pg-boss retry.
    abort.abort()
    await boss.offWork(STUDIO_RENDER_QUEUE, { id: workId, wait: true })
    if (inFlight.size > 0) await Promise.allSettled(Array.from(inFlight))
    if (manager) await manager.stop().catch(() => {})
    else if (!config?.boss) await boss.stop().catch(() => {})
    if (!config?.db) await db.$disconnect().catch(() => {})
  }

  return { boss, db, workId, stop }
}

export async function main() {
  console.info("[studio-render] Dedicated Studio render worker starting...")
  let handle: StudioRenderWorkerHandle | null = null

  const shutdown = async (signal: string) => {
    console.info(`[studio-render] Received ${signal}, graceful shutdown requested...`)
    if (handle) {
      await handle.stop()
      handle = null
    }
    console.info("[studio-render] Graceful shutdown complete")
    process.exit(0)
  }
  process.on("SIGINT", () => shutdown("SIGINT"))
  process.on("SIGTERM", () => shutdown("SIGTERM"))

  handle = await startStudioRenderWorker()
  console.info("[studio-render] Listening on queue 'studio-render'")
}

if (
  import.meta.url === `file://${process.argv[1]}` ||
  process.argv[1]?.endsWith("studio-render.ts")
) {
  main().catch((err) => {
    console.error("[studio-render] Fatal worker crash:", err)
    process.exit(1)
  })
}
