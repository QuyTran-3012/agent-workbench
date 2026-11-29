import "server-only"

import type { Prisma } from "@/generated/prisma/client"
import { prisma } from "@/server/db"

export type DeployPushStatus = "pushed" | "merged_only" | "failed" | "none"
export type DeployStageStatus = "deployed" | "failed" | "skipped" | "none"
export type DeployHistoryStatusFilter = "all" | "deployed" | "failed" | "skipped"

export interface DeployHistoryRow {
  id: string
  at: string
  projectKey: string
  taskKey: string
  taskTitle: string
  branch: string
  sha: string
  shortSha: string
  push: DeployPushStatus
  deploy: DeployStageStatus
  port?: number
  projectName?: string
  reason?: string
  durationMs?: number
}

export interface DeployHistorySummary {
  total: number
  deployed: number
  failed: number
  latestAt?: string
  latestDeploy?: DeployStageStatus
  latestPush?: DeployPushStatus
}

export interface DeployHistoryEventInput {
  id: bigint | number | string
  projectId: string
  taskId?: string | null
  runId?: string | null
  type: string
  payload: unknown
  createdAt: Date | string
  projectKey?: string | null
  taskKey?: string | null
  taskTitle?: string | null
}

export interface ListDeployHistoryParams {
  projectId?: string
  status?: DeployHistoryStatusFilter | string
  limit?: number
}

export interface DeployHistoryDbClient {
  aiOfficeEvent: {
    findMany: (args: Prisma.AiOfficeEventFindManyArgs) => Promise<
      Array<{
        id: bigint | number | string
        projectId: string
        taskId: string | null
        runId: string | null
        type: string
        payload: unknown
        createdAt: Date
        project?: { key: string } | null
        task?: { key: string; title: string } | null
      }>
    >
  }
}

const MAX_REASON_LENGTH = 500
const SHORT_SHA_LENGTH = 7

export const DEPLOY_EVENT_TYPES = [
  "task.integrated",
  "task.deployed",
  "task.deployment_failed",
  "stage.skipped",
  "run.started",
  "run.completed",
  "run.failed",
] as const

interface MutableDeployRow extends DeployHistoryRow {
  atMs: number
  sortId: bigint | number | string
  pushStartedAtMs?: number
  pushEndedAtMs?: number
  deployStartedAtMs?: number
  deployEndedAtMs?: number
}

function asPayload(raw: unknown): Record<string, unknown> {
  return typeof raw === "object" && raw !== null && !Array.isArray(raw)
    ? (raw as Record<string, unknown>)
    : {}
}

function nonEmptyStr(value: unknown): string | undefined {
  return typeof value === "string" && value.trim().length > 0 ? value.trim() : undefined
}

function truncateReason(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined
  const trimmed = value.trim()
  if (!trimmed) return undefined
  return trimmed.slice(0, MAX_REASON_LENGTH)
}

function eventTimeMs(value: Date | string): number {
  const ms = value instanceof Date ? value.getTime() : Date.parse(String(value))
  return Number.isNaN(ms) ? 0 : ms
}

function toIsoString(value: Date | string): string {
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? new Date(0).toISOString() : value.toISOString()
  }
  const parsed = new Date(value)
  return Number.isNaN(parsed.getTime()) ? String(value) : parsed.toISOString()
}

function compareEventIds(a: bigint | number | string, b: bigint | number | string): number {
  const sa = String(a)
  const sb = String(b)
  if (/^\d+$/.test(sa) && /^\d+$/.test(sb)) {
    const ba = BigInt(sa)
    const bb = BigInt(sb)
    if (ba < bb) return -1
    if (ba > bb) return 1
    return 0
  }
  return sa.localeCompare(sb)
}

function computeDurationMs(row: MutableDeployRow): number | undefined {
  const pushDuration =
    row.pushStartedAtMs !== undefined && row.pushEndedAtMs !== undefined
      ? Math.max(0, row.pushEndedAtMs - row.pushStartedAtMs)
      : undefined
  const deployDuration =
    row.deployStartedAtMs !== undefined && row.deployEndedAtMs !== undefined
      ? Math.max(0, row.deployEndedAtMs - row.deployStartedAtMs)
      : undefined

  if (pushDuration === undefined && deployDuration === undefined) {
    return undefined
  }
  return (pushDuration ?? 0) + (deployDuration ?? 0)
}

/**
 * Groups pipeline integration, push, and deployment events into one deploy-history
 * row per `task.integrated` occurrence, returned newest first.
 */
export function groupDeployEvents(
  events: readonly DeployHistoryEventInput[]
): DeployHistoryRow[] {
  const sorted = events.slice().sort((a, b) => {
    const dt = eventTimeMs(a.createdAt) - eventTimeMs(b.createdAt)
    if (dt !== 0) return dt
    return compareEventIds(a.id, b.id)
  })

  const pendingPushStartByTask = new Map<string, number>()
  const activeRowByTask = new Map<string, MutableDeployRow>()
  const rows: MutableDeployRow[] = []

  for (const event of sorted) {
    const taskMapKey = event.taskId ?? `__project_${event.projectId}`
    const payload = asPayload(event.payload)
    const stage = nonEmptyStr(payload.stage)
    const timeMs = eventTimeMs(event.createdAt)
    const active = activeRowByTask.get(taskMapKey)

    switch (event.type) {
      case "run.started": {
        if (stage === "push") {
          pendingPushStartByTask.set(taskMapKey, timeMs)
        } else if (stage === "deployment" && active && active.deployStartedAtMs === undefined) {
          active.deployStartedAtMs = timeMs
        }
        break
      }

      case "task.integrated": {
        const branch = nonEmptyStr(payload.branch) ?? ""
        const sha = nonEmptyStr(payload.sha) ?? ""
        const shortSha = sha ? sha.slice(0, SHORT_SHA_LENGTH) : ""
        const merged = payload.merged === true
        const pushed = payload.pushed === true
        const pushError = truncateReason(payload.pushError)

        let push: DeployPushStatus = "none"
        if (pushed) {
          push = "pushed"
        } else if (merged) {
          push = "merged_only"
        } else if (pushError) {
          push = "failed"
        }

        const pushStartedAtMs = pendingPushStartByTask.get(taskMapKey)
        pendingPushStartByTask.delete(taskMapKey)

        const row: MutableDeployRow = {
          id: String(event.id),
          at: toIsoString(event.createdAt),
          atMs: timeMs,
          sortId: event.id,
          projectKey: event.projectKey ?? "",
          taskKey: event.taskKey ?? "",
          taskTitle: event.taskTitle ?? "",
          branch,
          sha,
          shortSha,
          push,
          deploy: "none",
          ...(pushError ? { reason: pushError } : {}),
          pushStartedAtMs,
        }
        rows.push(row)
        activeRowByTask.set(taskMapKey, row)
        break
      }

      case "run.completed": {
        if (!active) break
        if (stage === "push") {
          if (active.push === "none") active.push = "pushed"
          if (active.pushStartedAtMs === undefined && pendingPushStartByTask.has(taskMapKey)) {
            active.pushStartedAtMs = pendingPushStartByTask.get(taskMapKey)
            pendingPushStartByTask.delete(taskMapKey)
          }
          active.pushEndedAtMs = timeMs
        } else if (stage === "deployment") {
          active.deployEndedAtMs = timeMs
          if (payload.skipped === true && active.deploy === "none") {
            active.deploy = "skipped"
          }
        }
        break
      }

      case "run.failed": {
        if (stage === "push") {
          if (active) {
            if (active.push === "none") active.push = "failed"
            if (!active.reason) {
              const reason = truncateReason(payload.reason)
              if (reason) active.reason = reason
            }
            active.pushEndedAtMs = timeMs
          } else {
            pendingPushStartByTask.delete(taskMapKey)
          }
        } else if (stage === "deployment" && active) {
          if (active.deploy === "none") active.deploy = "failed"
          const reason = truncateReason(payload.reason)
          if (reason && !active.reason) active.reason = reason
          active.deployEndedAtMs = timeMs
        }
        break
      }

      case "task.deployed": {
        if (!active) break
        active.deploy = "deployed"
        if (typeof payload.port === "number" && Number.isFinite(payload.port)) {
          active.port = payload.port
        }
        const projectName = nonEmptyStr(payload.projectName)
        if (projectName) active.projectName = projectName
        const deployedSha = nonEmptyStr(payload.sha)
        if (deployedSha && !active.sha) {
          active.sha = deployedSha
          active.shortSha = deployedSha.slice(0, SHORT_SHA_LENGTH)
        }
        break
      }

      case "task.deployment_failed": {
        if (!active) break
        active.deploy = "failed"
        const reason = truncateReason(payload.reason)
        if (reason) active.reason = reason
        break
      }

      case "stage.skipped": {
        if (stage === "deployment" && active) {
          active.deploy = "skipped"
          const reason = truncateReason(payload.reason)
          if (reason) active.reason = reason
        }
        break
      }
    }
  }

  return rows
    .sort((a, b) => {
      const dt = b.atMs - a.atMs
      if (dt !== 0) return dt
      return compareEventIds(b.sortId, a.sortId)
    })
    .map((row) => {
      const durationMs = computeDurationMs(row)
      const result: DeployHistoryRow = {
        id: row.id,
        at: row.at,
        projectKey: row.projectKey,
        taskKey: row.taskKey,
        taskTitle: row.taskTitle,
        branch: row.branch,
        sha: row.sha,
        shortSha: row.shortSha,
        push: row.push,
        deploy: row.deploy,
      }
      if (row.port !== undefined) result.port = row.port
      if (row.projectName !== undefined) result.projectName = row.projectName
      if (row.reason !== undefined) result.reason = row.reason
      if (durationMs !== undefined) result.durationMs = durationMs
      return result
    })
}

export function isDeployRowFailed(row: Pick<DeployHistoryRow, "push" | "deploy">): boolean {
  return (
    row.deploy === "failed" ||
    row.push === "failed" ||
    (row.push === "merged_only" && row.deploy === "none")
  )
}

export function filterDeployHistoryRows(
  rows: readonly DeployHistoryRow[],
  status?: DeployHistoryStatusFilter | string
): DeployHistoryRow[] {
  if (!status || status === "all") return rows.slice()
  if (status === "deployed") return rows.filter((r) => r.deploy === "deployed")
  if (status === "failed") return rows.filter(isDeployRowFailed)
  if (status === "skipped") return rows.filter((r) => r.deploy === "skipped")
  return rows.slice()
}

export function summarizeDeployHistory(
  rows: readonly DeployHistoryRow[]
): DeployHistorySummary {
  let deployed = 0
  let failed = 0
  for (const row of rows) {
    if (row.deploy === "deployed") deployed += 1
    if (isDeployRowFailed(row)) failed += 1
  }
  const latest = rows[0]
  return {
    total: rows.length,
    deployed,
    failed,
    ...(latest
      ? {
          latestAt: latest.at,
          latestDeploy: latest.deploy,
          latestPush: latest.push,
        }
      : {}),
  }
}

export async function listDeployHistory(
  params?: ListDeployHistoryParams,
  db: DeployHistoryDbClient = prisma
): Promise<DeployHistoryRow[]> {
  const limit = Math.max(1, Math.min(params?.limit ?? 50, 200))
  const take = Math.min(Math.max(limit * 20, 500), 5000)

  const rawEvents = await db.aiOfficeEvent.findMany({
    where: {
      type: { in: [...DEPLOY_EVENT_TYPES] },
      ...(params?.projectId ? { projectId: params.projectId } : {}),
    },
    orderBy: { id: "desc" },
    take,
    select: {
      id: true,
      projectId: true,
      taskId: true,
      runId: true,
      type: true,
      payload: true,
      createdAt: true,
      project: { select: { key: true } },
      task: { select: { key: true, title: true } },
    },
  })

  const grouped = groupDeployEvents(
    rawEvents
      .slice()
      .reverse()
      .map((ev) => ({
        id: ev.id,
        projectId: ev.projectId,
        taskId: ev.taskId,
        runId: ev.runId,
        type: ev.type,
        payload: ev.payload,
        createdAt: ev.createdAt,
        projectKey: ev.project?.key ?? "",
        taskKey: ev.task?.key ?? "",
        taskTitle: ev.task?.title ?? "",
      }))
  )

  return filterDeployHistoryRows(grouped, params?.status).slice(0, limit)
}
