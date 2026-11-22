import "server-only"

import { Prisma } from "@/generated/prisma/client"
import { prisma } from "@/server/db"
import { redactSecrets } from "@/modules/ai-office/adapters/claude"
import type { JobsAdapter, JobsFilter, JobRow } from "./types"
import {
  compareRows,
  jobTitle,
  normalizeStatus,
  QUEUE_SERVICE,
  sourceOfStudioType,
  viewOf,
} from "./registry"
import { detectStale } from "./stale"

interface StudioJobRawRow {
  id: string
  type: string
  lane: string
  status: string
  attempts: number | null
  error: string | null
  heartbeat_at: Date | string | null
  started_at: Date | string | null
  finished_at: Date | string | null
  created_at: Date | string
  boss_job_id: string | null
  video_id: string | null
  boss_queue: string | null
  boss_state: string | null
  video_name: string | null
}

function cleanError(raw: string | null | undefined): string | null {
  if (!raw) return null
  const firstLine = raw.split(/\r?\n/)[0] ?? ""
  const redacted = redactSecrets(firstLine)
  return redacted.length > 300 ? redacted.slice(0, 300) : redacted
}

function toIsoString(val: unknown): string | null {
  if (!val) return null
  if (val instanceof Date) return val.toISOString()
  if (typeof val === "string") {
    const d = new Date(val)
    return Number.isNaN(d.getTime()) ? val : d.toISOString()
  }
  return null
}

function mapRawToJobRow(row: StudioJobRawRow, now: Date): JobRow {
  const source = sourceOfStudioType(row.type)
  const status = normalizeStatus(source, row.status)
  const createdAt = toIsoString(row.created_at) ?? new Date().toISOString()
  const startedAt = toIsoString(row.started_at)
  const finishedAt = toIsoString(row.finished_at)
  const heartbeatAt = toIsoString(row.heartbeat_at)

  const startedAtMs = startedAt ? new Date(startedAt).getTime() : null
  const createdAtMs = new Date(createdAt).getTime()
  const finishedAtMs = finishedAt ? new Date(finishedAt).getTime() : null

  const waitMs =
    startedAtMs !== null && !Number.isNaN(createdAtMs)
      ? startedAtMs - createdAtMs
      : null
  const durationMs =
    startedAtMs !== null
      ? (finishedAtMs ?? now.getTime()) - startedAtMs
      : null

  const queue = row.boss_queue ?? row.lane ?? null
  const worker = queue ? (QUEUE_SERVICE[queue] ?? null) : null

  const stale = detectStale(
    {
      status,
      type: row.type,
      heartbeatAt,
      startedAt,
      bossState: row.boss_state ?? null,
    },
    now,
  )

  const target = row.video_name
    ? {
        label: row.video_name,
        href: row.video_id ? `/youtube/videos/${row.video_id}` : null,
      }
    : null

  return {
    key: `${source}:${row.id}`,
    id: row.id,
    source,
    type: row.type,
    title: jobTitle(source, row.type),
    status,
    rawStatus: row.status,
    stale,
    target,
    queue,
    worker,
    progress: null,
    attempts: row.attempts != null ? Number(row.attempts) : null,
    createdAt,
    startedAt,
    finishedAt,
    heartbeatAt,
    waitMs,
    durationMs,
    error: cleanError(row.error),
    ai: null,
  }
}

export const studioAdapter: JobsAdapter = {
  async list(filter: JobsFilter, now: Date): Promise<JobRow[]> {
    // If the caller requested crawl or ai-office sources, studio adapter matches zero rows
    if (filter.source === "crawl" || filter.source === "ai-office") {
      return []
    }

    const whereConditions: Prisma.Sql[] = []

    // 1. Source filter derived from studio job type
    if (filter.source === "muse") {
      whereConditions.push(Prisma.sql`studio_jobs.type LIKE 'muse\\_%'`)
    } else if (filter.source === "tiktok") {
      whereConditions.push(Prisma.sql`studio_jobs.type LIKE 'tiktok\\_%'`)
    } else if (filter.source === "studio") {
      whereConditions.push(
        Prisma.sql`studio_jobs.type NOT LIKE 'muse\\_%' AND studio_jobs.type NOT LIKE 'tiktok\\_%'`,
      )
    }

    // 2. Type filter
    if (filter.type) {
      whereConditions.push(Prisma.sql`studio_jobs.type = ${filter.type}`)
    }

    // 3. View filter (SQL candidate selection)
    // Running view: select running rows plus non-queued/non-running rows with a bossState of
    // queued/running to catch potential queue-mismatch stale jobs. viewOf executes final filtering.
    if (filter.view === "running") {
      whereConditions.push(Prisma.sql`(
        studio_jobs.status = 'running'
        OR (
          studio_jobs.status NOT IN ('queued', 'running')
          AND pgboss.job.state::text IN ('created', 'retry', 'active')
        )
        OR studio_jobs.status NOT IN ('queued', 'running', 'succeeded', 'failed', 'cancelled')
      )`)
    } else if (filter.view === "queue") {
      whereConditions.push(Prisma.sql`studio_jobs.status = 'queued'`)
    } else if (filter.view === "history") {
      whereConditions.push(
        Prisma.sql`studio_jobs.status IN ('succeeded', 'failed', 'cancelled')`,
      )
    }

    // 4. Status filter
    if (filter.status) {
      if (filter.status === "partial") {
        return []
      }
      if (filter.status === "unknown") {
        whereConditions.push(
          Prisma.sql`studio_jobs.status NOT IN ('queued', 'running', 'succeeded', 'failed', 'cancelled')`,
        )
      } else {
        whereConditions.push(Prisma.sql`studio_jobs.status = ${filter.status}`)
      }
    }

    // 5. Sort time expression according to view
    const sortTimeExpr =
      filter.view === "running"
        ? Prisma.sql`COALESCE(studio_jobs.started_at, studio_jobs.created_at)`
        : filter.view === "history"
        ? Prisma.sql`COALESCE(studio_jobs.finished_at, studio_jobs.created_at)`
        : Prisma.sql`studio_jobs.created_at`

    if (filter.from) {
      whereConditions.push(Prisma.sql`${sortTimeExpr} >= ${filter.from}`)
    }
    if (filter.to) {
      whereConditions.push(Prisma.sql`${sortTimeExpr} <= ${filter.to}`)
    }

    // 6. Keyset cursor filter (SQL level)
    if (filter.after) {
      const afterDate = new Date(filter.after.t)
      whereConditions.push(Prisma.sql`(
        ${sortTimeExpr} < ${afterDate}
        OR (${sortTimeExpr} = ${afterDate} AND studio_jobs.id < ${filter.after.id})
      )`)
    }

    const whereClause =
      whereConditions.length > 0
        ? Prisma.sql`WHERE ${Prisma.join(whereConditions, " AND ")}`
        : Prisma.empty

    // Upper bound for the SQL LIMIT before final in-memory filtering (viewOf, status, and keyset cursor).
    // Because the running view selects a generous candidate set that may include rows pruned by viewOf
    // or status normalisation in TypeScript, (limit + 1) * 4 ensures sufficient candidates are fetched
    // without unbounded memory consumption.
    const sqlLimit = (filter.limit + 1) * 4

    const rawRows = await prisma.$queryRaw<StudioJobRawRow[]>`
      SELECT
        studio_jobs.id,
        studio_jobs.type,
        studio_jobs.lane,
        studio_jobs.status,
        studio_jobs.attempts,
        studio_jobs.error,
        studio_jobs.heartbeat_at,
        studio_jobs.started_at,
        studio_jobs.finished_at,
        studio_jobs.created_at,
        studio_jobs.boss_job_id,
        studio_jobs.video_id,
        pgboss.job.name AS boss_queue,
        pgboss.job.state::text AS boss_state,
        studio_videos.name AS video_name
      FROM studio_jobs
      LEFT JOIN pgboss.job ON studio_jobs.boss_job_id ~ '^[0-9a-fA-F-]{36}$'
        AND pgboss.job.id = studio_jobs.boss_job_id::uuid
      LEFT JOIN studio_videos ON studio_videos.id = studio_jobs.video_id
      ${whereClause}
      ORDER BY ${sortTimeExpr} DESC, studio_jobs.id DESC
      LIMIT ${sqlLimit}
    `

    const mappedRows = rawRows.map((row) => mapRawToJobRow(row, now))

    // TypeScript stage filtering
    let filtered = mappedRows.filter((row) => viewOf(row).includes(filter.view))

    if (filter.status) {
      filtered = filtered.filter((row) => row.status === filter.status)
    }

    if (filter.after) {
      const cursorObj = {
        id: filter.after.id,
        createdAt: filter.after.t,
        startedAt: filter.after.t,
        finishedAt: filter.after.t,
      }
      filtered = filtered.filter((row) => compareRows(row, cursorObj, filter.view) > 0)
    }

    filtered.sort((a, b) => compareRows(a, b, filter.view))

    return filtered.slice(0, filter.limit + 1)
  },
}
