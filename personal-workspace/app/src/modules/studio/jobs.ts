import { randomUUID } from "node:crypto"
import type { Prisma, PrismaClient, StudioJob } from "@/generated/prisma/client"
import type { PgBoss } from "pg-boss"
import { startJobQueue, getBossManager } from "@/server/job-queue/client"
import { enqueueJobInTx } from "@/server/job-queue/producer"
import {
  STUDIO_AI_QUEUE,
  STUDIO_MUSE_SESSION_QUEUE,
  STUDIO_MUSE_CLIPS_QUEUE,
  STUDIO_RENDER_QUEUE,
  STUDIO_TTS_QUEUE,
  type StudioTtsJobPayload,
  type StudioRenderJobPayload,
  type StudioAiJobPayload,
  type StudioMuseSessionJobPayload,
  type StudioMuseClipsJobPayload,
  type StudioQueueName,
  type PrismaTransactionLike,
} from "@/server/job-queue/types"

export type JobType =
  | "ai_script"
  | "ai_check"
  | "philo_script"
  | "philo_tts"
  | "philo_image"
  | "muse_login"
  | "muse_check"
  | "tiktok_login"
  | "tiktok_check"
  | "tiktok_publish"
  | "muse_clips"
  | "muse_demo_render"
export type JobLane = "main" | "login" | "render" | "ai" | "tts"

export const LANE_OF: Record<JobType, JobLane> = {
  ai_script: "ai",
  ai_check: "ai",
  philo_script: "ai",
  philo_tts: "tts",
  philo_image: "tts",
  muse_clips: "main",
  muse_login: "login",
  muse_check: "login",
  tiktok_login: "login",
  tiktok_check: "login",
  tiktok_publish: "login",
  muse_demo_render: "render",
}

export type JobLogEntry = {
  at: string
  msg: string
}

export type FinishJobResult =
  | { ok: true }
  | { ok: false; reason: "CANCELLED" | "STALE" | "NOT_FOUND" | "ALREADY_COMPLETED" }

export type EnqueueJobInput = {
  userId: string
  type: JobType
  videoId?: string
  payload?: Record<string, unknown>
  executionToken?: string
  videoUpdate?: {
    allowedStatuses?: string[]
    targetStatus?: string
    extraData?: Record<string, unknown>
  }
}

type RawStudioJobRow = {
  id: string
  userId?: string
  user_id?: string
  videoId?: string | null
  video_id?: string | null
  type: string
  lane: string
  status: string
  payload: Prisma.JsonValue
  result: Prisma.JsonValue | null
  log: Prisma.JsonValue
  error: string | null
  attempts: number | string
  cancelRequested?: boolean
  cancel_requested?: boolean
  executionToken?: string | null
  execution_token?: string | null
  bossJobId?: string | null
  boss_job_id?: string | null
  bossRetryCount?: number
  boss_retry_count?: number
  heartbeatAt?: Date | string | null
  heartbeat_at?: Date | string | null
  startedAt?: Date | string | null
  started_at?: Date | string | null
  finishedAt?: Date | string | null
  finished_at?: Date | string | null
  createdAt?: Date | string
  created_at?: Date | string
}

export async function enqueueJob(
  db: PrismaClient | Prisma.TransactionClient,
  input: EnqueueJobInput,
  options?: {
    boss?: PgBoss
  }
): Promise<{ id: string; executionToken?: string; bossJobId?: string }> {
  const isAiJob = input.type === "ai_script" || input.type === "ai_check" || input.type === "philo_script"
  const isMuseSessionJob = input.type === "muse_login" || input.type === "muse_check"
  const isMuseClipsJob = input.type === "muse_clips"
  const isRenderJob = input.type === "muse_demo_render"
  const isTtsJob = input.type === "philo_tts" || input.type === "philo_image"
  const isBossJob = isAiJob || isMuseSessionJob || isMuseClipsJob || isRenderJob || isTtsJob
  const lane = LANE_OF[input.type] ?? (isAiJob ? "ai" : isMuseSessionJob ? "login" : "main")
  const generationToken = input.executionToken ?? randomUUID()

  // Khởi tạo pg-boss TRƯỚC transaction DB để tránh schema initialization / network latency dưới lock
  const boss = isBossJob ? (options?.boss ?? (await startJobQueue())) : undefined

  const executeInTx = async (tx: Prisma.TransactionClient | PrismaClient) => {
    if (input.videoId && isAiJob) {
      const allowedStatuses = input.videoUpdate?.allowedStatuses ?? [
        "draft",
        "awaiting_review",
        "editing",
      ]
      const targetStatus =
        input.videoUpdate?.targetStatus ??
        ((input.type === "ai_script" || input.type === "philo_script") ? "writing_script" : undefined)

      if (targetStatus) {
        const updateRes = await tx.studioVideo.updateMany({
          where: {
            id: input.videoId,
            userId: input.userId,
            status: { in: allowedStatuses },
          },
          data: {
            status: targetStatus,
            ...(isAiJob ? { executionToken: generationToken } : {}),
            ...(input.videoUpdate?.extraData ?? {}),
          },
        })
        if (updateRes.count === 0) {
          throw new Error("VIDEO_BUSY_OR_INVALID")
        }
      } else if (isAiJob) {
        await tx.studioVideo.updateMany({
          where: { id: input.videoId, userId: input.userId },
          data: { executionToken: generationToken },
        })
      }

      // Guard chống hai job chạy đồng thời cho cùng video
      const activeJob = await tx.studioJob.findFirst({
        where: {
          videoId: input.videoId,
          userId: input.userId,
          status: { in: ["queued", "running"] },
        },
      })
      if (activeJob) {
        throw new Error("JOB_ALREADY_EXISTS")
      }
    }

    if (input.videoId && isMuseClipsJob) {
      if ("$queryRaw" in tx && typeof tx.$queryRaw === "function") {
        await tx.$queryRaw`
          SELECT id FROM studio_videos
          WHERE id = ${input.videoId} AND user_id = ${input.userId}
          FOR UPDATE
        `
      }
      const activeJob = await tx.studioJob.findFirst({
        where: {
          videoId: input.videoId,
          userId: input.userId,
          type: "muse_clips",
          status: { in: ["queued", "running"] },
        },
      })
      if (activeJob) {
        throw new Error("JOB_ALREADY_EXISTS")
      }
      await tx.studioVideo.updateMany({
        where: { id: input.videoId, userId: input.userId },
        data: { executionToken: generationToken },
      })
    }

    if (input.videoId && isTtsJob) {
      // Một video chỉ có một job đang chạy: đọc giọng không được chen vào render hay job khác.
      if ("$queryRaw" in tx && typeof tx.$queryRaw === "function") {
        await tx.$queryRaw`
          SELECT id FROM studio_videos
          WHERE id = ${input.videoId} AND user_id = ${input.userId}
          FOR UPDATE
        `
      }
      const activeJob = await tx.studioJob.findFirst({
        where: {
          videoId: input.videoId,
          userId: input.userId,
          status: { in: ["queued", "running"] },
        },
      })
      if (activeJob) {
        throw new Error("JOB_ALREADY_EXISTS")
      }
    }

    const job = await tx.studioJob.create({
      data: {
        userId: input.userId,
        type: input.type,
        lane,
        videoId: input.videoId ?? null,
        payload: (input.payload ?? {}) as Prisma.InputJsonValue,
        status: "queued",
        log: [],
        executionToken: isBossJob ? generationToken : null,
      },
      select: { id: true },
    })

    let bossJobId: string | undefined = undefined

    if (isBossJob) {
      if (!boss) {
        throw new Error("Job queue is not initialized")
      }
      if (!("$queryRawUnsafe" in tx) || typeof tx.$queryRawUnsafe !== "function") {
        throw new Error("Database transaction client does not support raw query operations")
      }

      if (isAiJob) {
        const aiPayload: StudioAiJobPayload = {
          payloadVersion: 1,
          jobId: job.id,
          videoId: input.videoId ?? "",
          userId: input.userId,
          task: input.type === "philo_script" ? "philo_generate" : input.type === "ai_script" ? "generate" : "check",
          generationToken,
          createdAt: new Date().toISOString(),
          options: input.payload,
        }
        bossJobId = await enqueueJobInTx(
          tx as PrismaTransactionLike,
          boss,
          STUDIO_AI_QUEUE,
          aiPayload
        )
      } else if (isMuseSessionJob) {
        const sessionPayload: StudioMuseSessionJobPayload = {
          payloadVersion: 1,
          jobId: job.id,
          accountId: String((input.payload as Record<string, unknown>)?.accountId ?? ""),
          action: input.type === "muse_login" ? "login" : "check",
          generationToken,
          createdAt: new Date().toISOString(),
          options: input.payload,
        }
        bossJobId = await enqueueJobInTx(
          tx as PrismaTransactionLike,
          boss,
          STUDIO_MUSE_SESSION_QUEUE,
          sessionPayload
        )
      } else if (isRenderJob) {
        bossJobId = await enqueueJobInTx(
          tx as PrismaTransactionLike,
          boss,
          STUDIO_RENDER_QUEUE,
          buildRenderPayload(
            job.id,
            input.videoId ?? null,
            (input.payload ?? {}) as Record<string, unknown>,
            generationToken
          )
        )
      } else if (isTtsJob) {
        const ttsPayload: StudioTtsJobPayload = {
          payloadVersion: 1,
          jobId: job.id,
          videoId: input.videoId ?? "",
          sceneIds: Array.isArray((input.payload as Record<string, unknown>)?.sceneIds)
            ? ((input.payload as Record<string, unknown>).sceneIds as string[])
            : [],
          generationToken,
          createdAt: new Date().toISOString(),
        }
        bossJobId = await enqueueJobInTx(
          tx as PrismaTransactionLike,
          boss,
          STUDIO_TTS_QUEUE,
          ttsPayload
        )
      } else if (isMuseClipsJob) {
        const clipsPayload: StudioMuseClipsJobPayload = {
          payloadVersion: 1,
          jobId: job.id,
          accountId: String((input.payload as Record<string, unknown>)?.accountId ?? ""),
          videoId: input.videoId ?? "",
          sceneIndices: [],
          sceneIds: Array.isArray((input.payload as Record<string, unknown>)?.sceneIds)
            ? ((input.payload as Record<string, unknown>)?.sceneIds as string[])
            : undefined,
          generationToken,
          createdAt: new Date().toISOString(),
          options: input.payload,
        }
        bossJobId = await enqueueJobInTx(
          tx as PrismaTransactionLike,
          boss,
          STUDIO_MUSE_CLIPS_QUEUE,
          clipsPayload
        )
      }

      if (bossJobId) {
        await tx.studioJob.update({
          where: { id: job.id },
          data: { bossJobId },
        })
      }
    }

    return {
      id: job.id,
      executionToken: isBossJob ? generationToken : undefined,
      bossJobId,
    }
  }

  if ("$transaction" in db && typeof db.$transaction === "function") {
    return (db as PrismaClient).$transaction(async (tx) => executeInTx(tx))
  } else {
    return executeInTx(db)
  }
}

export async function claimJob(
  db: PrismaClient,
  lane: JobLane
): Promise<StudioJob | null> {
  const rows = await db.$queryRaw<RawStudioJobRow[]>`
    UPDATE studio_jobs
    SET status = 'running',
        attempts = attempts + 1,
        started_at = now(),
        heartbeat_at = now()
    WHERE id = (
      SELECT id FROM studio_jobs
      WHERE lane = ${lane} AND status = 'queued' AND boss_job_id IS NULL AND type NOT IN ('ai_script', 'ai_check', 'philo_script', 'philo_tts', 'philo_image', 'muse_login', 'muse_check', 'muse_clips')
      ORDER BY created_at ASC
      FOR UPDATE SKIP LOCKED
      LIMIT 1
    )
    RETURNING
      id,
      user_id AS "userId",
      video_id AS "videoId",
      type,
      lane,
      status,
      payload,
      result,
      log,
      error,
      attempts,
      cancel_requested AS "cancelRequested",
      execution_token AS "executionToken",
      boss_job_id AS "bossJobId",
      boss_retry_count AS "bossRetryCount",
      heartbeat_at AS "heartbeatAt",
      started_at AS "startedAt",
      finished_at AS "finishedAt",
      created_at AS "createdAt"
  `

  if (!rows || rows.length === 0) {
    return null
  }

  const row = rows[0]
  const heartbeatRaw = row.heartbeatAt ?? row.heartbeat_at
  const startedRaw = row.startedAt ?? row.started_at
  const finishedRaw = row.finishedAt ?? row.finished_at
  const createdRaw = row.createdAt ?? row.created_at ?? Date.now()

  return {
    id: row.id,
    userId: row.userId ?? row.user_id ?? "",
    videoId: row.videoId ?? row.video_id ?? null,
    type: row.type,
    lane: row.lane,
    status: row.status,
    payload: row.payload,
    result: row.result ?? null,
    log: row.log,
    error: row.error ?? null,
    attempts: Number(row.attempts),
    cancelRequested: Boolean(row.cancelRequested ?? row.cancel_requested),
    executionToken: row.executionToken ?? row.execution_token ?? null,
    bossJobId: row.bossJobId ?? row.boss_job_id ?? null,
    bossRetryCount: row.bossRetryCount ?? row.boss_retry_count ?? -1,
    heartbeatAt: heartbeatRaw ? new Date(heartbeatRaw) : null,
    startedAt: startedRaw ? new Date(startedRaw) : null,
    finishedAt: finishedRaw ? new Date(finishedRaw) : null,
    createdAt: new Date(createdRaw),
  }
}

export async function heartbeat(
  db: PrismaClient,
  jobId: string,
  executionToken?: string
): Promise<void> {
  if (executionToken) {
    await db.studioJob.updateMany({
      where: {
        id: jobId,
        executionToken,
        status: "running",
      },
      data: { heartbeatAt: new Date() },
    })
  } else {
    await db.studioJob.updateMany({
      where: {
        id: jobId,
        status: "running",
      },
      data: { heartbeatAt: new Date() },
    })
  }
}

export async function appendLog(
  db: PrismaClient,
  jobId: string,
  msg: string,
  executionToken?: string
): Promise<void> {
  const entryAt = new Date().toISOString()
  await db.$executeRaw`
    UPDATE studio_jobs
    SET log = (
      SELECT COALESCE(jsonb_agg(elem ORDER BY idx ASC), '[]'::jsonb)
      FROM (
        SELECT elem, idx
        FROM jsonb_array_elements(
          COALESCE(
            CASE WHEN jsonb_typeof(log) = 'array' THEN log ELSE '[]'::jsonb END,
            '[]'::jsonb
          ) || jsonb_build_array(jsonb_build_object('at', ${entryAt}::text, 'msg', ${msg}::text))
        ) WITH ORDINALITY AS t(elem, idx)
        ORDER BY idx DESC
        LIMIT 1000
      ) sub
    )
    WHERE id = ${jobId}
      AND (${executionToken}::text IS NULL OR execution_token = ${executionToken})
  `
}

export async function finishJob(
  db: PrismaClient | Prisma.TransactionClient,
  jobId: string,
  outcome:
    | { status: "succeeded"; result?: Record<string, unknown> }
    | { status: "failed"; error: string }
    | { status: "cancelled" },
  executionToken?: string
): Promise<FinishJobResult> {
  const finishedAt = new Date()
  const tokenFilter = executionToken !== undefined ? { executionToken } : {}
  const client = db as PrismaClient

  // Older non-AI callers may use a minimal repository double with only update().
  if (executionToken === undefined && typeof client.studioJob.updateMany !== "function" && typeof client.studioJob.findUnique !== "function") {
    await client.studioJob.update({
      where: { id: jobId },
      data: {
        status: outcome.status,
        finishedAt,
        ...(outcome.status === "failed" ? { error: outcome.error } : {}),
        ...(outcome.status === "succeeded" && outcome.result !== undefined ? { result: outcome.result as Prisma.InputJsonValue } : {}),
      },
    })
    return { ok: true }
  }

  if (outcome.status === "succeeded") {
    // finishJob thành công PHẢI kiểm tra cancel_requested = false trong cùng thao tác
    const targetFilter = {
      id: jobId,
      status: { in: ["queued", "running"] },
      cancelRequested: false,
      ...tokenFilter,
    }

    if (client.studioJob && typeof client.studioJob.updateMany === "function") {
      const res = await client.studioJob.updateMany({
        where: targetFilter,
        data: {
          status: "succeeded",
          finishedAt,
          ...(outcome.result !== undefined
            ? { result: outcome.result as Prisma.InputJsonValue }
            : {}),
        },
      })
      if (res.count > 0) return { ok: true }
    } else {
      // Mock update fallback
      const cur = await client.studioJob.findUnique({
        where: { id: jobId },
      })
      if (
        cur &&
        (cur.status === "queued" || cur.status === "running") &&
        !cur.cancelRequested &&
        (!executionToken || cur.executionToken === executionToken)
      ) {
        await client.studioJob.update({
          where: { id: jobId },
          data: {
            status: "succeeded",
            finishedAt,
            ...(outcome.result !== undefined
              ? { result: outcome.result as Prisma.InputJsonValue }
              : {}),
          },
        })
        return { ok: true }
      }
    }

    // Nếu không cập nhật được, điều tra lý do cụ thể
    if (client.studioJob && typeof client.studioJob.findUnique === "function") {
      const cur = await client.studioJob.findUnique({
        where: { id: jobId },
        select: { status: true, cancelRequested: true, executionToken: true },
      })
      if (!cur) return { ok: false, reason: "NOT_FOUND" }
      if (cur.cancelRequested || cur.status === "cancelled") return { ok: false, reason: "CANCELLED" }
      if (executionToken && cur.executionToken !== executionToken) return { ok: false, reason: "STALE" }
    }
    return { ok: false, reason: "ALREADY_COMPLETED" }
  }

  if (outcome.status === "failed") {
    const targetFilter = {
      id: jobId,
      status: { in: ["queued", "running"] },
      ...tokenFilter,
    }

    if (client.studioJob && typeof client.studioJob.updateMany === "function") {
      const res = await client.studioJob.updateMany({
        where: targetFilter,
        data: {
          status: "failed",
          finishedAt,
          error: outcome.error,
        },
      })
      if (res.count > 0) return { ok: true }
    } else {
      const cur = await client.studioJob.findUnique({
        where: { id: jobId },
      })
      if (
        cur &&
        (cur.status === "queued" || cur.status === "running") &&
        (!executionToken || cur.executionToken === executionToken)
      ) {
        await client.studioJob.update({
          where: { id: jobId },
          data: {
            status: "failed",
            finishedAt,
            error: outcome.error,
          },
        })
        return { ok: true }
      }
    }

    if (client.studioJob && typeof client.studioJob.findUnique === "function") {
      const cur = await client.studioJob.findUnique({
        where: { id: jobId },
        select: { status: true, cancelRequested: true, executionToken: true },
      })
      if (!cur) return { ok: false, reason: "NOT_FOUND" }
      if (cur.cancelRequested || cur.status === "cancelled") return { ok: false, reason: "CANCELLED" }
      if (executionToken && cur.executionToken !== executionToken) return { ok: false, reason: "STALE" }
    }
    return { ok: false, reason: "ALREADY_COMPLETED" }
  }

  // outcome.status === "cancelled"
  const targetFilter = {
    id: jobId,
    status: { in: ["queued", "running"] },
    ...tokenFilter,
  }

  if (client.studioJob && typeof client.studioJob.updateMany === "function") {
    const res = await client.studioJob.updateMany({
      where: targetFilter,
      data: {
        status: "cancelled",
        finishedAt,
        cancelRequested: true,
      },
    })
    if (res.count > 0) return { ok: true }
  } else {
    const cur = await client.studioJob.findUnique({
      where: { id: jobId },
    })
    if (
      cur &&
      (cur.status === "queued" || cur.status === "running") &&
      (!executionToken || cur.executionToken === executionToken)
    ) {
      await client.studioJob.update({
        where: { id: jobId },
        data: {
          status: "cancelled",
          finishedAt,
          cancelRequested: true,
        },
      })
      return { ok: true }
    }
  }

  return { ok: false, reason: "ALREADY_COMPLETED" }
}

export async function requeueStale(
  db: PrismaClient,
  olderThanMs = 120_000
): Promise<number> {
  const threshold = new Date(Date.now() - olderThanMs)
  return await db.$transaction(async (tx) => {
    const staleLoginCount = await tx.$executeRaw`
      UPDATE studio_jobs
      SET status = 'failed',
          error = 'STALE',
          finished_at = now()
      WHERE status = 'running'
        AND type IN ('muse_login', 'tiktok_publish')
        AND boss_job_id IS NULL
        AND (
          (heartbeat_at IS NOT NULL AND heartbeat_at < ${threshold})
          OR (heartbeat_at IS NULL AND started_at IS NOT NULL AND started_at < ${threshold})
        )
    `

    const queuedCount = await tx.$executeRaw`
      UPDATE studio_jobs
      SET status = 'queued',
          heartbeat_at = NULL
      WHERE status = 'running'
        AND type NOT IN ('muse_login', 'tiktok_publish', 'ai_script', 'ai_check', 'philo_script', 'philo_tts', 'philo_image')
        AND boss_job_id IS NULL
        AND (
          (heartbeat_at IS NOT NULL AND heartbeat_at < ${threshold})
          OR (heartbeat_at IS NULL AND started_at IS NOT NULL AND started_at < ${threshold})
        )
        AND attempts < 3
    `

    const failedCount = await tx.$executeRaw`
      UPDATE studio_jobs
      SET status = 'failed',
          error = 'STALE',
          finished_at = now()
      WHERE status = 'running'
        AND type NOT IN ('muse_login', 'tiktok_publish', 'ai_script', 'ai_check', 'philo_script', 'philo_tts', 'philo_image')
        AND boss_job_id IS NULL
        AND (
          (heartbeat_at IS NOT NULL AND heartbeat_at < ${threshold})
          OR (heartbeat_at IS NULL AND started_at IS NOT NULL AND started_at < ${threshold})
        )
        AND attempts >= 3
    `

    // Đồng bộ các demo render liên kết với các job muse_demo_render vừa bị đánh dấu failed do STALE
    await tx.$executeRaw`
      UPDATE studio_demo_renders
      SET status = 'failed',
          error = 'STALE',
          finished_at = now()
      WHERE status IN ('queued', 'rendering')
        AND job_id IN (
          SELECT id FROM studio_jobs
          WHERE type = 'muse_demo_render' AND status = 'failed' AND error = 'STALE'
        )
    `

    // Nếu job render được requeue, đưa demoRender về queued
    await tx.$executeRaw`
      UPDATE studio_demo_renders
      SET status = 'queued',
          progress = 0
      WHERE status = 'rendering'
        AND job_id IN (
          SELECT id FROM studio_jobs
          WHERE type = 'muse_demo_render' AND status = 'queued'
        )
    `

    await tx.$executeRaw`
      UPDATE studio_muse_accounts
      SET locked_by_job_id = NULL, locked_by_attempt_token = NULL, locked_at = NULL
      WHERE locked_by_job_id IS NOT NULL
        AND NOT EXISTS (
          SELECT 1 FROM studio_jobs
          WHERE id = locked_by_job_id AND status = 'running'
        )
    `

    return (
      Number(staleLoginCount) + Number(queuedCount) + Number(failedCount)
    )
  })
}

export async function requestCancel(
  db: PrismaClient,
  userId: string,
  jobId: string,
  boss?: PgBoss
): Promise<boolean> {
  // 1. Transaction ngắn cập nhật DB và lấy thông tin bossJobId ra ngoài
  const cancelData = await db.$transaction(async (tx) => {
    const rows = await tx.$queryRaw<
      Array<{
        id: string
        status: string
        cancel_requested: boolean
        boss_job_id?: string | null
        type: string
        stale: boolean
      }>
    >`
      SELECT id, status, cancel_requested, boss_job_id, type,
        (COALESCE(heartbeat_at, started_at) < ${new Date(Date.now() - 60_000)}) AS stale
      FROM studio_jobs
      WHERE id = ${jobId} AND user_id = ${userId}
      FOR UPDATE
    `
    if (!rows || rows.length === 0) return null
    const job = rows[0]

    // Job "running" nhưng không còn heartbeat (đang chờ pg-boss thử lại): không có worker nào chốt trạng thái, nên chốt luôn.
    if (job.status === "queued" || (job.status === "running" && job.stale && job.boss_job_id)) {
      await tx.studioJob.update({
        where: { id: jobId },
        data: {
          status: "cancelled",
          cancelRequested: true,
          finishedAt: new Date(),
        },
      })
      return {
        cancelled: true,
        bossJobId: job.boss_job_id,
        type: job.type,
      }
    }

    if (job.status === "running") {
      await tx.studioJob.update({
        where: { id: jobId },
        data: {
          cancelRequested: true,
        },
      })
      return {
        cancelled: true,
        bossJobId: job.boss_job_id,
        type: job.type,
      }
    }

    return {
      cancelled: false,
      bossJobId: null,
      type: job.type,
    }
  })

  if (!cancelData || !cancelData.cancelled) {
    return false
  }

  // 2. Gọi pg-boss cancel NGOÀI transaction DB để tránh giữ DB lock dưới latency mạng
  if (cancelData.bossJobId) {
    try {
      const bossClient = boss ?? getBossManager().getClient()
      let queueName: StudioQueueName | null = null
      if (cancelData.type === "ai_script" || cancelData.type === "ai_check" || cancelData.type === "philo_script") {
        queueName = STUDIO_AI_QUEUE
      } else if (cancelData.type === "muse_login" || cancelData.type === "muse_check") {
        queueName = STUDIO_MUSE_SESSION_QUEUE
      } else if (cancelData.type === "muse_clips") {
        queueName = STUDIO_MUSE_CLIPS_QUEUE
      } else if (cancelData.type === "muse_demo_render") {
        queueName = STUDIO_RENDER_QUEUE
      } else if (cancelData.type === "philo_tts" || cancelData.type === "philo_image") {
        queueName = STUDIO_TTS_QUEUE
      }
      if (queueName) {
        // Job đang chờ pg-boss thử lại (vừa lỗi mạng) không có worker nào chốt cờ hủy: chốt luôn, khỏi chờ đối soát 2-3 phút.
        const queued = await bossClient.getJobById(queueName, cancelData.bossJobId)
        await bossClient.cancel(queueName, cancelData.bossJobId)
        if (queued && queued.state !== "active") {
          await db.studioJob.updateMany({
            where: { id: jobId, status: "running" },
            data: { status: "cancelled", finishedAt: new Date() },
          })
        }
      }
    } catch {
      // Bỏ qua lỗi pg-boss cancel; trạng thái DB cancel_requested/cancelled là nguồn chân lý
    }
  }

  return true
}

/**
 * Di trú idempotent các job AI cũ (queued nhưng chưa có boss_job_id) sang pg-boss.
 */
export async function migrateLegacyAiJobs(
  db: PrismaClient,
  boss: PgBoss,
  batchSize = 20,
  recoverStaleRunning = false
): Promise<number> {
  // Caller may enable recovery only after all legacy workers have stopped.
  const staleBefore = new Date(Date.now() - 120_000)
  return db.$transaction(async (tx) => {
    if (recoverStaleRunning) {
      await tx.studioJob.updateMany({
        where: {
          type: { in: ["ai_script", "ai_check", "philo_script"] }, status: "running", bossJobId: null,
          cancelRequested: true,
          OR: [{ heartbeatAt: { lt: staleBefore } }, { heartbeatAt: null, startedAt: { lt: staleBefore } }],
        },
        data: { status: "cancelled", finishedAt: new Date() },
      })
    }
    const rows = await tx.$queryRaw<
      Array<{
        id: string
        user_id: string
        video_id: string | null
        type: string
        payload: Prisma.JsonValue
        execution_token: string | null
      }>
    >`
      SELECT id, user_id, video_id, type, payload, execution_token
      FROM studio_jobs
      WHERE (status = 'queued' OR (
        ${recoverStaleRunning} AND status = 'running'
        AND COALESCE(heartbeat_at, started_at) < ${staleBefore}
      ))
        AND type IN ('ai_script', 'ai_check', 'philo_script')
        AND boss_job_id IS NULL
        AND cancel_requested = false
      ORDER BY created_at ASC
      FOR UPDATE SKIP LOCKED
      LIMIT ${batchSize}
    `
    let migratedCount = 0
    for (const row of rows) {
      const generationToken = row.execution_token ?? randomUUID()
      const aiPayload: StudioAiJobPayload = {
        payloadVersion: 1,
        jobId: row.id,
        videoId: row.video_id ?? "",
        userId: row.user_id,
        task: row.type === "philo_script" ? "philo_generate" : row.type === "ai_script" ? "generate" : "check",
        generationToken,
        createdAt: new Date().toISOString(),
        options:
          row.payload && typeof row.payload === "object"
            ? (row.payload as Record<string, unknown>)
            : {},
      }

      const bossJobId = await enqueueJobInTx(tx as PrismaTransactionLike, boss, STUDIO_AI_QUEUE, aiPayload)
      await tx.studioJob.update({
        where: { id: row.id },
        data: { bossJobId, executionToken: generationToken, lane: "ai", status: "queued", heartbeatAt: null, startedAt: null, bossRetryCount: -1 },
      })
      migratedCount++
    }
    return migratedCount
  })
}

/**
 * Đối soát các job AI running bị treo (heartbeat quá cũ) với pg-boss.
 */
export async function reconcileStalledAiJobs(
  db: PrismaClient,
  boss: PgBoss,
  olderThanMs = 120_000
): Promise<number> {
  const threshold = new Date(Date.now() - olderThanMs)
  const stalledJobs = await db.studioJob.findMany({
    where: {
      status: "running",
      type: { in: ["ai_script", "ai_check", "philo_script"] },
      OR: [
        { heartbeatAt: { not: null, lt: threshold } },
        { heartbeatAt: null, startedAt: { not: null, lt: threshold } },
      ],
    },
    select: {
      id: true,
      userId: true,
      type: true,
      payload: true,
      bossJobId: true,
      attempts: true,
      videoId: true,
      executionToken: true,
      cancelRequested: true,
    },
    take: 20,
  })

  let reconciledCount = 0
  for (const job of stalledJobs) {
    if (!job.bossJobId) continue
    const queueJob = await boss.getJobById(STUDIO_AI_QUEUE, job.bossJobId)
    // pg-boss owns retries and expiry. Never re-enqueue or mutate its tables here.
    if (queueJob && !["failed", "cancelled", "completed"].includes(queueJob.state)) continue
    const cancelled = job.cancelRequested || queueJob?.state === "cancelled"
    const result = await db.studioJob.updateMany({
      where: {
        id: job.id, status: "running", bossJobId: job.bossJobId,
        executionToken: job.executionToken,
        OR: [{ heartbeatAt: { not: null, lt: threshold } }, { heartbeatAt: null, startedAt: { not: null, lt: threshold } }],
      },
      data: {
        status: cancelled ? "cancelled" : "failed",
        error: cancelled ? null : !queueJob ? "QUEUE_MISSING" : queueJob.state === "completed" ? "QUEUE_COMPLETED_WITHOUT_RESULT" : "QUEUE_FAILED",
        finishedAt: new Date(),
      },
    })
    if (result.count > 0) reconciledCount++
  }
  return reconciledCount
}

/**
 * Di trú idempotent các job Muse session cũ (queued nhưng chưa có boss_job_id) sang pg-boss.
 */
export async function migrateLegacyMuseSessionJobs(
  db: PrismaClient,
  boss: PgBoss,
  batchSize = 20,
  recoverStaleRunning = false
): Promise<number> {
  const staleBefore = new Date(Date.now() - 120_000)
  return db.$transaction(async (tx) => {
    if (recoverStaleRunning) {
      await tx.studioJob.updateMany({
        where: {
          type: { in: ["muse_login", "muse_check"] },
          status: "running",
          bossJobId: null,
          cancelRequested: true,
          OR: [
            { heartbeatAt: { lt: staleBefore } },
            { heartbeatAt: null, startedAt: { lt: staleBefore } },
          ],
        },
        data: { status: "cancelled", finishedAt: new Date() },
      })
    }
    const rows = await tx.$queryRaw<
      Array<{
        id: string
        user_id: string
        video_id: string | null
        type: string
        payload: Prisma.JsonValue
        execution_token: string | null
      }>
    >`
      SELECT id, user_id, video_id, type, payload, execution_token
      FROM studio_jobs
      WHERE (status = 'queued' OR (
        ${recoverStaleRunning} AND status = 'running'
        AND COALESCE(heartbeat_at, started_at) < ${staleBefore}
      ))
        AND type IN ('muse_login', 'muse_check')
        AND boss_job_id IS NULL
        AND cancel_requested = false
      ORDER BY created_at ASC
      FOR UPDATE SKIP LOCKED
      LIMIT ${batchSize}
    `
    let migratedCount = 0
    for (const row of rows) {
      const generationToken = row.execution_token ?? randomUUID()
      const payloadObj =
        row.payload && typeof row.payload === "object"
          ? (row.payload as Record<string, unknown>)
          : {}
      const sessionPayload: StudioMuseSessionJobPayload = {
        payloadVersion: 1,
        jobId: row.id,
        accountId: String(payloadObj.accountId ?? ""),
        action: row.type === "muse_login" ? "login" : "check",
        generationToken,
        createdAt: new Date().toISOString(),
        options: payloadObj,
      }

      const bossJobId = await enqueueJobInTx(
        tx as PrismaTransactionLike,
        boss,
        STUDIO_MUSE_SESSION_QUEUE,
        sessionPayload
      )
      await tx.studioJob.update({
        where: { id: row.id },
        data: {
          bossJobId,
          executionToken: generationToken,
          lane: "login",
          status: "queued",
          heartbeatAt: null,
          startedAt: null,
          bossRetryCount: -1,
        },
      })
      migratedCount++
    }
    return migratedCount
  })
}

/**
 * Đối soát các job Muse session running bị treo (heartbeat quá cũ) với pg-boss.
 */
export async function reconcileStalledMuseSessionJobs(
  db: PrismaClient,
  boss: PgBoss,
  olderThanMs = 120_000
): Promise<number> {
  const threshold = new Date(Date.now() - olderThanMs)
  const stalledJobs = await db.studioJob.findMany({
    where: {
      status: "running",
      type: { in: ["muse_login", "muse_check"] },
      OR: [
        { heartbeatAt: { not: null, lt: threshold } },
        { heartbeatAt: null, startedAt: { not: null, lt: threshold } },
      ],
    },
    select: {
      id: true,
      userId: true,
      type: true,
      payload: true,
      bossJobId: true,
      attempts: true,
      executionToken: true,
      cancelRequested: true,
    },
    take: 20,
  })

  let reconciledCount = 0
  for (const job of stalledJobs) {
    if (!job.bossJobId) continue
    const queueJob = await boss.getJobById(STUDIO_MUSE_SESSION_QUEUE, job.bossJobId)
    if (queueJob && !["failed", "cancelled", "completed"].includes(queueJob.state)) continue
    const cancelled = job.cancelRequested || queueJob?.state === "cancelled"
    const result = await db.studioJob.updateMany({
      where: {
        id: job.id,
        status: "running",
        bossJobId: job.bossJobId,
        executionToken: job.executionToken,
        OR: [
          { heartbeatAt: { not: null, lt: threshold } },
          { heartbeatAt: null, startedAt: { not: null, lt: threshold } },
        ],
      },
      data: {
        status: cancelled ? "cancelled" : "failed",
        error: cancelled
          ? null
          : !queueJob
            ? "QUEUE_MISSING"
            : queueJob.state === "completed"
              ? "QUEUE_COMPLETED_WITHOUT_RESULT"
              : "QUEUE_FAILED",
        finishedAt: new Date(),
      },
    })
    if (result.count > 0) {
      await db.$executeRaw`
        UPDATE studio_muse_accounts
        SET locked_by_job_id = NULL, locked_by_attempt_token = NULL, locked_at = NULL
        WHERE locked_by_job_id = ${job.id}
          AND (locked_by_attempt_token = ${job.executionToken} OR locked_by_attempt_token IS NULL)
      `
      reconciledCount++
    }
  }
  return reconciledCount
}

/**
 * Di trú idempotent các job Muse clips cũ (queued nhưng chưa có boss_job_id) sang pg-boss.
 */
export async function migrateLegacyMuseClipsJobs(
  db: PrismaClient,
  boss: PgBoss,
  batchSize = 20,
  recoverStaleRunning = false
): Promise<number> {
  const staleBefore = new Date(Date.now() - 120_000)
  return db.$transaction(async (tx) => {
    if (recoverStaleRunning) {
      await tx.studioJob.updateMany({
        where: {
          type: "muse_clips",
          status: "running",
          bossJobId: null,
          cancelRequested: true,
          OR: [
            { heartbeatAt: { lt: staleBefore } },
            { heartbeatAt: null, startedAt: { lt: staleBefore } },
          ],
        },
        data: { status: "cancelled", finishedAt: new Date() },
      })
    }
    const rows = await tx.$queryRaw<
      Array<{
        id: string
        user_id: string
        video_id: string | null
        type: string
        payload: Prisma.JsonValue
        execution_token: string | null
      }>
    >`
      SELECT id, user_id, video_id, type, payload, execution_token
      FROM studio_jobs
      WHERE (status = 'queued' OR (
        ${recoverStaleRunning} AND status = 'running'
        AND COALESCE(heartbeat_at, started_at) < ${staleBefore}
      ))
        AND type = 'muse_clips'
        AND boss_job_id IS NULL
        AND cancel_requested = false
      ORDER BY created_at ASC
      FOR UPDATE SKIP LOCKED
      LIMIT ${batchSize}
    `
    let migratedCount = 0
    for (const row of rows) {
      const generationToken = row.execution_token ?? randomUUID()
      const payloadObj =
        row.payload && typeof row.payload === "object"
          ? (row.payload as Record<string, unknown>)
          : {}
      const clipsPayload: StudioMuseClipsJobPayload = {
        payloadVersion: 1,
        jobId: row.id,
        accountId: String(payloadObj.accountId ?? ""),
        videoId: row.video_id ?? "",
        sceneIndices: [],
        sceneIds: Array.isArray(payloadObj.sceneIds)
          ? (payloadObj.sceneIds as string[])
          : undefined,
        generationToken,
        createdAt: new Date().toISOString(),
        options: payloadObj,
      }

      const bossJobId = await enqueueJobInTx(
        tx as PrismaTransactionLike,
        boss,
        STUDIO_MUSE_CLIPS_QUEUE,
        clipsPayload
      )
      await tx.studioJob.update({
        where: { id: row.id },
        data: {
          bossJobId,
          executionToken: generationToken,
          lane: "main",
          status: "queued",
          heartbeatAt: null,
          startedAt: null,
          bossRetryCount: -1,
        },
      })
      migratedCount++
    }
    return migratedCount
  })
}

/**
 * Đối soát các job Muse clips running bị treo (heartbeat quá cũ) với pg-boss.
 */
export async function reconcileStalledMuseClipsJobs(
  db: PrismaClient,
  boss: PgBoss,
  olderThanMs = 120_000
): Promise<number> {
  const threshold = new Date(Date.now() - olderThanMs)
  const stalledJobs = await db.studioJob.findMany({
    where: {
      status: "running",
      type: "muse_clips",
      OR: [
        { heartbeatAt: { not: null, lt: threshold } },
        { heartbeatAt: null, startedAt: { not: null, lt: threshold } },
      ],
    },
    select: {
      id: true,
      userId: true,
      type: true,
      payload: true,
      bossJobId: true,
      attempts: true,
      videoId: true,
      executionToken: true,
      cancelRequested: true,
    },
    take: 20,
  })

  let reconciledCount = 0
  for (const job of stalledJobs) {
    if (!job.bossJobId) continue
    const queueJob = await boss.getJobById(STUDIO_MUSE_CLIPS_QUEUE, job.bossJobId)
    if (queueJob && !["failed", "cancelled", "completed"].includes(queueJob.state)) continue
    const cancelled = job.cancelRequested || queueJob?.state === "cancelled"
    const result = await db.studioJob.updateMany({
      where: {
        id: job.id,
        status: "running",
        bossJobId: job.bossJobId,
        executionToken: job.executionToken,
        OR: [
          { heartbeatAt: { not: null, lt: threshold } },
          { heartbeatAt: null, startedAt: { not: null, lt: threshold } },
        ],
      },
      data: {
        status: cancelled ? "cancelled" : "failed",
        error: cancelled
          ? null
          : !queueJob
            ? "QUEUE_MISSING"
            : queueJob.state === "completed"
              ? "QUEUE_COMPLETED_WITHOUT_RESULT"
              : "QUEUE_FAILED",
        finishedAt: new Date(),
      },
    })
    if (result.count > 0) {
      await db.$executeRaw`
        UPDATE studio_muse_accounts
        SET locked_by_job_id = NULL, locked_by_attempt_token = NULL, locked_at = NULL
        WHERE locked_by_job_id = ${job.id}
          AND (locked_by_attempt_token = ${job.executionToken} OR locked_by_attempt_token IS NULL)
      `
      if (job.videoId) {
        await db.studioVideo.updateMany({
          where: { id: job.videoId, status: "generating_clips" },
          data: { status: "awaiting_review" },
        })
      }
      reconciledCount++
    }
  }
  return reconciledCount
}

function buildRenderPayload(
  jobId: string,
  videoId: string | null,
  payload: Record<string, unknown>,
  generationToken: string
): StudioRenderJobPayload {
  return {
    payloadVersion: 1,
    jobId,
    videoId: videoId ?? "",
    compositionId: "muse-stitched",
    generationToken,
    demoRenderId: typeof payload.demoRenderId === "string" ? payload.demoRenderId : undefined,
    snapshotId: typeof payload.snapshotId === "string" ? payload.snapshotId : undefined,
    createdAt: new Date().toISOString(),
  }
}

/**
 * Di trú idempotent các job render cũ (queued, chưa có boss_job_id) sang pg-boss.
 * Với recoverStaleRunning, job running cũ bị treo cũng được đưa về hàng đợi
 * (chỉ bật khi đã xác nhận worker Studio cũ đã dừng hẳn).
 */
export async function migrateLegacyRenderJobs(
  db: PrismaClient,
  boss: PgBoss,
  batchSize = 20,
  recoverStaleRunning = false
): Promise<number> {
  const staleBefore = new Date(Date.now() - 120_000)
  return db.$transaction(async (tx) => {
    const rows = await tx.$queryRaw<
      Array<{
        id: string
        user_id: string
        video_id: string | null
        payload: Prisma.JsonValue
        execution_token: string | null
      }>
    >`
      SELECT id, user_id, video_id, payload, execution_token
      FROM studio_jobs
      WHERE (status = 'queued' OR (
        ${recoverStaleRunning} AND status = 'running'
        AND COALESCE(heartbeat_at, started_at) < ${staleBefore}
      ))
        AND type = 'muse_demo_render'
        AND boss_job_id IS NULL
        AND cancel_requested = false
      ORDER BY created_at ASC
      FOR UPDATE SKIP LOCKED
      LIMIT ${batchSize}
    `
    let migrated = 0
    for (const row of rows) {
      const token = row.execution_token ?? randomUUID()
      const payloadObj =
        row.payload && typeof row.payload === "object"
          ? (row.payload as Record<string, unknown>)
          : {}
      const bossJobId = await enqueueJobInTx(
        tx as PrismaTransactionLike,
        boss,
        STUDIO_RENDER_QUEUE,
        buildRenderPayload(row.id, row.video_id, payloadObj, token)
      )
      await tx.studioJob.update({
        where: { id: row.id },
        data: {
          bossJobId,
          executionToken: token,
          status: "queued",
          heartbeatAt: null,
          startedAt: null,
          bossRetryCount: -1,
        },
      })
      migrated++
    }
    return migrated
  })
}

/**
 * Đối soát job render running có heartbeat quá cũ mà pg-boss đã kết thúc/mất job:
 * đóng job và bản ghi demo ở trạng thái lỗi, để người dùng thấy kết quả thật.
 */
export async function reconcileStalledRenderJobs(
  db: PrismaClient,
  boss: PgBoss,
  olderThanMs = 120_000
): Promise<number> {
  const threshold = new Date(Date.now() - olderThanMs)
  const stalled = await db.studioJob.findMany({
    where: {
      status: "running",
      type: "muse_demo_render",
      OR: [
        { heartbeatAt: { not: null, lt: threshold } },
        { heartbeatAt: null, startedAt: { not: null, lt: threshold } },
      ],
    },
    select: {
      id: true,
      payload: true,
      bossJobId: true,
      executionToken: true,
      cancelRequested: true,
    },
    take: 20,
  })

  let count = 0
  for (const job of stalled) {
    if (!job.bossJobId) continue
    const queueJob = await boss.getJobById(STUDIO_RENDER_QUEUE, job.bossJobId)
    if (queueJob && !["failed", "cancelled", "completed"].includes(queueJob.state)) continue
    const cancelled = job.cancelRequested || queueJob?.state === "cancelled"
    const error = cancelled
      ? null
      : !queueJob
        ? "QUEUE_MISSING"
        : queueJob.state === "completed"
          ? "QUEUE_COMPLETED_WITHOUT_RESULT"
          : "QUEUE_FAILED"
    const result = await db.studioJob.updateMany({
      where: {
        id: job.id,
        status: "running",
        bossJobId: job.bossJobId,
        executionToken: job.executionToken,
        OR: [
          { heartbeatAt: { not: null, lt: threshold } },
          { heartbeatAt: null, startedAt: { not: null, lt: threshold } },
        ],
      },
      data: {
        status: cancelled ? "cancelled" : "failed",
        error,
        finishedAt: new Date(),
      },
    })
    if (result.count > 0) {
      const demoRenderId = (job.payload as { demoRenderId?: unknown } | null)?.demoRenderId
      if (typeof demoRenderId === "string") {
        await db.studioDemoRender.updateMany({
          where: { id: demoRenderId, status: { in: ["queued", "rendering"] } },
          data: {
            status: cancelled ? "cancelled" : "failed",
            error: cancelled ? "Cancelled by user" : error,
            finishedAt: new Date(),
          },
        })
      }
      count++
    }
  }
  return count
}

/**
 * Đối soát job đọc giọng running có heartbeat quá cũ mà pg-boss đã kết thúc/mất job,
 * để video không bị kẹt ở trạng thái bận.
 */
export async function reconcileStalledTtsJobs(
  db: PrismaClient,
  boss: PgBoss,
  olderThanMs = 120_000
): Promise<number> {
  const threshold = new Date(Date.now() - olderThanMs)
  const stale = [
    { heartbeatAt: { not: null, lt: threshold } },
    { heartbeatAt: null, startedAt: { not: null, lt: threshold } },
  ]
  const stalled = await db.studioJob.findMany({
    where: { status: "running", type: { in: ["philo_tts", "philo_image"] }, OR: stale },
    select: { id: true, bossJobId: true, executionToken: true, cancelRequested: true },
    take: 20,
  })
  let count = 0
  for (const job of stalled) {
    if (!job.bossJobId) continue
    const queueJob = await boss.getJobById(STUDIO_TTS_QUEUE, job.bossJobId)
    if (queueJob && !["failed", "cancelled", "completed"].includes(queueJob.state)) continue
    const cancelled = job.cancelRequested || queueJob?.state === "cancelled"
    const res = await db.studioJob.updateMany({
      where: {
        id: job.id, status: "running", bossJobId: job.bossJobId,
        executionToken: job.executionToken, OR: stale,
      },
      data: {
        status: cancelled ? "cancelled" : "failed",
        error: cancelled ? null : !queueJob ? "QUEUE_MISSING" : queueJob.state === "completed" ? "QUEUE_COMPLETED_WITHOUT_RESULT" : "QUEUE_FAILED",
        finishedAt: new Date(),
      },
    })
    count += res.count
  }
  return count
}

export async function isCancelRequested(
  db: PrismaClient,
  jobId: string
): Promise<boolean> {
  const job = await db.studioJob.findUnique({
    where: { id: jobId },
    select: { cancelRequested: true, status: true },
  })
  if (!job) return false
  return job.cancelRequested || job.status === "cancelled"
}

export async function getJobStatus(
  db: PrismaClient,
  userId: string,
  jobId: string
): Promise<{
  status: string
  error: string | null
  result: unknown
  log: unknown
} | null> {
  const job = await db.studioJob.findFirst({
    where: { id: jobId, userId },
    select: {
      status: true,
      error: true,
      result: true,
      log: true,
    },
  })
  if (!job) return null
  return {
    status: job.status,
    error: job.error,
    result: job.result,
    log: job.log,
  }
}
