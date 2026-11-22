import "server-only"

import { prisma } from "@/server/db"
import { redactSecrets } from "@/modules/ai-office/adapters/claude"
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
  sortTimeOf,
  STALE_HEARTBEAT_MS,
  viewOf,
} from "./registry"

export { STALE_HEARTBEAT_MS }

/** Upper bound of rows read per request; older history needs a date filter to be reached. */
const MAX_CANDIDATES = 500

/**
 * Pure function to determine stale state for a crawl batch.
 * `stale = "heartbeat"` when status is `running` and `now - (heartbeatAt ?? startedAt)` is greater than `STALE_HEARTBEAT_MS`.
 */
export function crawlStale(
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

function formatCrawlError(raw: string | null): string | null {
  if (!raw) return null
  const firstLine = raw.split(/\r?\n/)[0] ?? ""
  if (!firstLine) return null
  const redacted = redactSecrets(firstLine)
  return redacted.length > 300 ? redacted.slice(0, 300) : redacted
}

export const crawlAdapter: JobsAdapter = {
  async list(filter: JobsFilter, now: Date): Promise<JobRow[]> {
    if (filter.source !== null && filter.source !== "crawl") {
      return []
    }

    // Prisma query for crawl batches without requestJson
    // Bounded read: newest first, type filtered in the database. The view/status/date filters
    // below run in memory on at most MAX_CANDIDATES rows, so the cost does not grow with history.
    const batches = await prisma.crawlBatch.findMany({
      where: filter.type !== null ? { mode: filter.type } : undefined,
      orderBy: { createdAt: "desc" },
      take: MAX_CANDIDATES,
      select: {
        id: true,
        mode: true,
        status: true,
        discoveredCount: true,
        processedCount: true,
        errorCount: true,
        errorSummary: true,
        startedAt: true,
        finishedAt: true,
        createdAt: true,
        sourceRuns: {
          select: {
            workerId: true,
            heartbeatAt: true,
            createdAt: true,
          },
          orderBy: {
            createdAt: "desc",
          },
        },
      },
    })

    const rows: JobRow[] = batches.map((batch) => {
      const mode = batch.mode
      const rawStatus = batch.status
      const status = normalizeStatus("crawl", rawStatus)

      // Most recent workerId from source runs
      const worker = batch.sourceRuns.length > 0 ? (batch.sourceRuns[0]?.workerId ?? null) : null

      // Max heartbeatAt over sourceRuns
      let maxHeartbeatDate: Date | null = null
      for (const sr of batch.sourceRuns) {
        if (sr.heartbeatAt) {
          if (!maxHeartbeatDate || sr.heartbeatAt.getTime() > maxHeartbeatDate.getTime()) {
            maxHeartbeatDate = sr.heartbeatAt
          }
        }
      }

      const startedAtDate = batch.startedAt
      const finishedAtDate = batch.finishedAt
      const createdAtDate = batch.createdAt

      const stale = crawlStale(status, maxHeartbeatDate, startedAtDate, now)

      const waitMs =
        startedAtDate != null
          ? startedAtDate.getTime() - createdAtDate.getTime()
          : null

      const durationMs =
        startedAtDate != null
          ? (finishedAtDate ?? now).getTime() - startedAtDate.getTime()
          : null

      const error = formatCrawlError(batch.errorSummary)

      return {
        key: `crawl:${batch.id}`,
        id: batch.id,
        source: "crawl",
        type: mode,
        title: jobTitle("crawl", mode),
        status,
        rawStatus,
        stale,
        target: null,
        queue: "crawl",
        worker,
        progress: {
          done: batch.processedCount,
          total: batch.discoveredCount,
          failed: batch.errorCount,
        },
        attempts: null,
        createdAt: createdAtDate.toISOString(),
        startedAt: startedAtDate ? startedAtDate.toISOString() : null,
        finishedAt: finishedAtDate ? finishedAtDate.toISOString() : null,
        heartbeatAt: maxHeartbeatDate ? maxHeartbeatDate.toISOString() : null,
        waitMs,
        durationMs,
        error,
        ai: null,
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

      // A row comes strictly after the cursor if:
      // compareRows(row, cursorPseudoRow, filter.view) > 0
      // meaning row's sortTime < cursorTime OR (sortTime === cursorTime && row.id < cursorId)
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
