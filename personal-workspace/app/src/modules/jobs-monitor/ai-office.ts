import "server-only"

import { prisma } from "@/server/db"
import type {
  JobRow,
  JobsAdapter,
  JobsFilter,
  JobStatus,
  StaleReason,
} from "./types"
import {
  compareRows,
  jobTitle,
  normalizeStatus,
  QUEUE_SERVICE,
  sortTimeOf,
  STALE_HEARTBEAT_MS,
  viewOf,
} from "./registry"

export { STALE_HEARTBEAT_MS }

/** Upper bound of rows read per request; older history needs a date filter to be reached. */
const MAX_CANDIDATES = 500

/**
 * Pure function to determine stale state for an AI Office agent run.
 * `stale = "heartbeat"` when status is `running` and `now - (heartbeatAt ?? startedAt)` is greater than `STALE_HEARTBEAT_MS`.
 */
export function aiOfficeStale(
  status: JobStatus,
  heartbeatAt: Date | null,
  startedAt: Date | null,
  now: Date,
): StaleReason | null {
  if (status !== "running") {
    return null
  }
  const refTime = heartbeatAt ?? startedAt
  if (!refTime) {
    return null
  }
  if (now.getTime() - refTime.getTime() > STALE_HEARTBEAT_MS) {
    return "heartbeat"
  }
  return null
}

export const aiOfficeAdapter: JobsAdapter = {
  async list(filter: JobsFilter, now: Date): Promise<JobRow[]> {
    if (filter.source !== null && filter.source !== "ai-office") {
      return []
    }

    // Bounded read: newest first, type filtered in the database. The view/status/date filters
    // below run in memory on at most MAX_CANDIDATES rows, so the cost does not grow with history.
    const runs = await prisma.aiOfficeAgentRun.findMany({
      where: filter.type !== null ? { stage: filter.type } : undefined,
      orderBy: { createdAt: "desc" },
      take: MAX_CANDIDATES,
      select: {
        id: true,
        stage: true,
        cli: true,
        role: true,
        inputTokens: true,
        outputTokens: true,
        costUsd: true,
        heartbeatAt: true,
        status: true,
        errorKind: true,
        startedAt: true,
        endedAt: true,
        createdAt: true,
        taskRun: {
          select: {
            attempt: true,
            task: {
              select: {
                title: true,
              },
            },
          },
        },
      },
    })

    const rows: JobRow[] = runs.map((run) => {
      const stage = run.stage
      const rawStatus = run.status
      const status = normalizeStatus("ai-office", rawStatus)

      const startedAtDate = run.startedAt
      const finishedAtDate = run.endedAt
      const createdAtDate = run.createdAt
      const heartbeatAtDate = run.heartbeatAt

      const stale = aiOfficeStale(status, heartbeatAtDate, startedAtDate, now)

      const waitMs =
        startedAtDate != null
          ? startedAtDate.getTime() - createdAtDate.getTime()
          : null

      const durationMs =
        startedAtDate != null
          ? (finishedAtDate ?? now).getTime() - startedAtDate.getTime()
          : null

      // Target: look in src/app/(app)/ai-office/work/ for task detail route.
      // There is no /work/[id] route, so href = "/ai-office/work".
      // Runs without a task (request-level runs) have target = null.
      let target: { label: string; href: string | null } | null = null
      if (run.taskRun?.task?.title) {
        target = {
          label: run.taskRun.task.title,
          href: "/ai-office/work",
        }
      }

      const attempts = run.taskRun?.attempt ?? null

      const baseTitle = jobTitle("ai-office", stage)
      const title = `${baseTitle} (${run.cli}, ${run.role})`

      const worker = QUEUE_SERVICE["ai-office"] ?? "ai-office"

      return {
        key: `ai-office:${run.id}`,
        id: run.id,
        source: "ai-office",
        type: stage,
        title,
        status,
        rawStatus,
        stale,
        target,
        queue: "ai-office",
        worker,
        progress: null,
        attempts,
        createdAt: createdAtDate.toISOString(),
        startedAt: startedAtDate ? startedAtDate.toISOString() : null,
        finishedAt: finishedAtDate ? finishedAtDate.toISOString() : null,
        heartbeatAt: heartbeatAtDate ? heartbeatAtDate.toISOString() : null,
        waitMs,
        durationMs,
        error: run.errorKind ?? null,
        ai: {
          cli: run.cli,
          role: run.role,
          inputTokens: run.inputTokens ?? null,
          outputTokens: run.outputTokens ?? null,
          costUsd: run.costUsd ?? null,
        },
      }
    })

    // Filter in-memory by view, type, status, from/to
    const filtered = rows.filter((row) => {
      // view check
      const views = viewOf(row)
      if (!views.includes(filter.view)) {
        return false
      }

      // type check
      if (filter.type !== null && row.type !== filter.type) {
        return false
      }

      // status check
      if (filter.status !== null && row.status !== filter.status) {
        return false
      }

      // from/to check on sortTimeOf
      const sortTimeIso = sortTimeOf(row, filter.view)
      const sortTime = new Date(sortTimeIso).getTime()

      if (filter.from !== null && sortTime < filter.from.getTime()) {
        return false
      }
      if (filter.to !== null && sortTime > filter.to.getTime()) {
        return false
      }

      return true
    })

    // Sort rows descending
    filtered.sort((a, b) => compareRows(a, b, filter.view))

    // Keyset pagination after (cursor: { t, id })
    let startIndex = 0
    if (filter.after) {
      const cursorTime = filter.after.t
      const cursorId = filter.after.id

      startIndex = filtered.findIndex((row) => {
        const rowTime = sortTimeOf(row, filter.view)
        if (rowTime < cursorTime) {
          return true
        }
        if (rowTime === cursorTime && row.id < cursorId) {
          return true
        }
        return false
      })

      if (startIndex === -1) {
        return []
      }
    }

    // Return limit + 1 rows
    return filtered.slice(startIndex, startIndex + filter.limit + 1)
  },
}
