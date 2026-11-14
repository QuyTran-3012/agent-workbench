import type { Prisma, PrismaClient, StudioJob } from "@/generated/prisma/client"

export type JobType =
  | "ai_script"
  | "ai_check"
  | "muse_login"
  | "muse_check"
  | "muse_clips"
  | "muse_demo_render"
export type JobLane = "main" | "login" | "render"

export const LANE_OF: Record<JobType, JobLane> = {
  ai_script: "main",
  ai_check: "main",
  muse_clips: "main",
  muse_login: "login",
  muse_check: "login",
  muse_demo_render: "render",
}

export type JobLogEntry = {
  at: string
  msg: string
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
  db: PrismaClient,
  input: {
    userId: string
    type: JobType
    videoId?: string
    payload?: Record<string, unknown>
  }
): Promise<{ id: string }> {
  const lane = LANE_OF[input.type] ?? "main"
  const job = await db.studioJob.create({
    data: {
      userId: input.userId,
      type: input.type,
      lane,
      videoId: input.videoId ?? null,
      payload: (input.payload ?? {}) as Prisma.InputJsonValue,
      status: "queued",
      log: [],
    },
    select: { id: true },
  })
  return { id: job.id }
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
      WHERE lane = ${lane} AND status = 'queued'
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
    heartbeatAt: heartbeatRaw ? new Date(heartbeatRaw) : null,
    startedAt: startedRaw ? new Date(startedRaw) : null,
    finishedAt: finishedRaw ? new Date(finishedRaw) : null,
    createdAt: new Date(createdRaw),
  }
}

export async function heartbeat(
  db: PrismaClient,
  jobId: string
): Promise<void> {
  await db.studioJob.update({
    where: { id: jobId },
    data: { heartbeatAt: new Date() },
  })
}

export async function appendLog(
  db: PrismaClient,
  jobId: string,
  msg: string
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
        LIMIT 200
      ) sub
    )
    WHERE id = ${jobId}
  `
}

export async function finishJob(
  db: PrismaClient,
  jobId: string,
  outcome:
    | { status: "succeeded"; result?: Record<string, unknown> }
    | { status: "failed"; error: string }
    | { status: "cancelled" }
): Promise<void> {
  const finishedAt = new Date()
  if (typeof db.studioJob?.updateMany === "function") {
    if (outcome.status === "succeeded") {
      await db.studioJob.updateMany({
        where: { id: jobId, status: { in: ["queued", "running"] } },
        data: {
          status: "succeeded",
          finishedAt,
          ...(outcome.result !== undefined
            ? { result: outcome.result as Prisma.InputJsonValue }
            : {}),
        },
      })
    } else if (outcome.status === "failed") {
      await db.studioJob.updateMany({
        where: { id: jobId, status: { in: ["queued", "running"] } },
        data: {
          status: "failed",
          finishedAt,
          error: outcome.error,
        },
      })
    } else {
      await db.studioJob.updateMany({
        where: { id: jobId, status: { in: ["queued", "running"] } },
        data: {
          status: "cancelled",
          finishedAt,
        },
      })
    }
  } else {
    // Fallback nếu mock chỉ cung cấp update
    if (outcome.status === "succeeded") {
      await db.studioJob.update({
        where: { id: jobId },
        data: {
          status: "succeeded",
          finishedAt,
          ...(outcome.result !== undefined
            ? { result: outcome.result as Prisma.InputJsonValue }
            : {}),
        },
      })
    } else if (outcome.status === "failed") {
      await db.studioJob.update({
        where: { id: jobId },
        data: {
          status: "failed",
          finishedAt,
          error: outcome.error,
        },
      })
    } else {
      await db.studioJob.update({
        where: { id: jobId },
        data: {
          status: "cancelled",
          finishedAt,
        },
      })
    }
  }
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
        AND type = 'muse_login'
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
        AND type <> 'muse_login'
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
        AND type <> 'muse_login'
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
      SET locked_by_job_id = NULL, locked_at = NULL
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
  jobId: string
): Promise<boolean> {
  return await db.$transaction(async (tx) => {
    const rows = await tx.$queryRaw<
      Array<{ id: string; status: string; cancel_requested: boolean }>
    >`
      SELECT id, status, cancel_requested
      FROM studio_jobs
      WHERE id = ${jobId} AND user_id = ${userId}
      FOR UPDATE
    `
    if (!rows || rows.length === 0) return false
    const job = rows[0]

    if (job.status === "queued") {
      await tx.studioJob.update({
        where: { id: jobId },
        data: {
          status: "cancelled",
          cancelRequested: true,
          finishedAt: new Date(),
        },
      })
      return true
    }

    if (job.status === "running") {
      await tx.studioJob.update({
        where: { id: jobId },
        data: {
          cancelRequested: true,
        },
      })
      return true
    }

    return false
  })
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
