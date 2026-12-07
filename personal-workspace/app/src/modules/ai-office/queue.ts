import "server-only"

import type { PgBoss, SendOptions } from "pg-boss"
import {
  AI_OFFICE_QUEUE,
  type AiOfficeJobPayload,
} from "@/server/job-queue/types"
import { getBossManager } from "@/server/job-queue/client"

export async function getAiOfficeBoss(): Promise<PgBoss | null> {
  const databaseUrl = process.env.DATABASE_URL
  if (!databaseUrl) return null
  try {
    const manager = getBossManager({
      connectionString: databaseUrl,
      schema: "pgboss",
    })
    return await manager.start()
  } catch {
    return null
  }
}

/** One job runs the whole pipeline (up to 3 fix cycles, ~15 min each); a shorter expiry makes pg-boss redeliver it mid-run. */
export const AI_OFFICE_TASK_JOB_EXPIRE_SECONDS = 6 * 3600

export interface EnqueueResult {
  enqueued: boolean
  jobId?: string | null
  error?: string
}

export function buildAiOfficeJobPayload(params: {
  projectId: string
  taskId: string
  taskRunId: string
  attempt: number
  idempotencyKey: string
  stage?: string
}): AiOfficeJobPayload {
  return {
    payloadVersion: 1,
    jobId: params.taskRunId,
    createdAt: new Date().toISOString(),
    projectId: params.projectId,
    taskId: params.taskId,
    taskRunId: params.taskRunId,
    attempt: params.attempt,
    idempotencyKey: params.idempotencyKey,
    stage: params.stage,
  }
}

/**
 * Enqueue a task run to pg-boss on the dedicated ai-office queue.
 * Uses singletonKey based on idempotencyKey to prevent duplicate jobs.
 * If boss is unavailable or throws, returns enqueued: false so durable DB recovery (reaper)
 * can recover the job without losing state.
 */
export async function enqueueAiOfficeJob(
  boss: PgBoss | null | undefined,
  payload: AiOfficeJobPayload,
  options?: SendOptions
): Promise<EnqueueResult> {
  if (!boss) {
    return {
      enqueued: false,
      error: "PgBoss instance not provided or unavailable",
    }
  }

  try {
    const sendOptions: SendOptions = {
      singletonKey: payload.idempotencyKey,
      priority: 1,
      expireInSeconds: AI_OFFICE_TASK_JOB_EXPIRE_SECONDS,
      retryLimit: 3,
      retryDelay: 10,
      retryBackoff: true,
      ...options,
    }

    const jobId = await boss.send(
      AI_OFFICE_QUEUE,
      payload,
      sendOptions
    )

    return {
      enqueued: true,
      jobId,
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err)
    return {
      enqueued: false,
      error: message,
    }
  }
}
export interface AiOfficeCliCheckPayload {
  payloadVersion: 1
  jobId: string
  createdAt: string
  cli: "claude" | "agy" | "codex"
  kind: "quick" | "smoke"
}

export async function enqueueCliCheckJob(
  boss: PgBoss | null | undefined,
  payload: { cli: "claude" | "agy" | "codex"; kind: "quick" | "smoke" },
  options?: SendOptions
): Promise<EnqueueResult> {
  if (!boss) {
    return {
      enqueued: false,
      error: "PgBoss instance not provided or unavailable",
    }
  }

  const jobPayload: AiOfficeCliCheckPayload = {
    payloadVersion: 1,
    jobId: `cli-check-${payload.cli}-${Date.now()}`,
    createdAt: new Date().toISOString(),
    cli: payload.cli,
    kind: payload.kind,
  }

  try {
    const sendOptions: SendOptions = {
      singletonKey: `cli-check-${payload.cli}-${payload.kind}`,
      priority: payload.kind === "smoke" ? 2 : 1,
      expireInSeconds: payload.kind === "smoke" ? 180 : 30,
      retryLimit: 1,
      ...options,
    }

    const jobId = await boss.send(
      AI_OFFICE_QUEUE,
      jobPayload,
      sendOptions
    )

    if (!jobId) {
      return {
        enqueued: false,
        error: `A ${payload.kind} check for CLI '${payload.cli}' is already in progress`,
      }
    }

    return {
      enqueued: true,
      jobId,
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err)
    return {
      enqueued: false,
      error: message,
    }
  }
}

export interface AiOfficeCliUsagePayload {
  payloadVersion: 1
  kind: "cli-usage"
  createdAt: string
}

/** Ask the worker (which can run the CLIs on the host) to re-read the usage windows of all three CLIs. */
export async function enqueueCliUsageJob(
  boss: PgBoss | null | undefined,
  options?: SendOptions
): Promise<EnqueueResult> {
  if (!boss) return { enqueued: false, error: "PgBoss instance not provided or unavailable" }
  const payload: AiOfficeCliUsagePayload = {
    payloadVersion: 1,
    kind: "cli-usage",
    createdAt: new Date().toISOString(),
  }
  try {
    const jobId = await boss.send(AI_OFFICE_QUEUE, payload, {
      singletonKey: "cli-usage",
      expireInSeconds: 120,
      retryLimit: 0,
      ...options,
    })
    if (!jobId) return { enqueued: false, error: "A usage refresh is already in progress" }
    return { enqueued: true, jobId }
  } catch (err) {
    return { enqueued: false, error: err instanceof Error ? err.message : String(err) }
  }
}

export interface AiOfficePlanningPayload {
  payloadVersion: 1
  kind: "planning"
  requestId: string
  rewrite: boolean
  actorId: string
}

/** Queue a real AI planning run for a request; one at a time per request (singletonKey). */
export async function enqueuePlanningJob(
  boss: PgBoss | null | undefined,
  payload: { requestId: string; rewrite: boolean; actorId: string }
): Promise<EnqueueResult> {
  if (!boss) return { enqueued: false, error: "Hàng đợi (pg-boss) chưa sẵn sàng" }
  const jobPayload: AiOfficePlanningPayload = { payloadVersion: 1, kind: "planning", ...payload }
  try {
    const jobId = await boss.send(AI_OFFICE_QUEUE, jobPayload, {
      singletonKey: `planning-${payload.requestId}`,
      expireInSeconds: 3600,
      retryLimit: 0,
    })
    if (!jobId) return { enqueued: false, error: "Request này đang có job lập plan" }
    return { enqueued: true, jobId }
  } catch (err) {
    return { enqueued: false, error: err instanceof Error ? err.message : String(err) }
  }
}
