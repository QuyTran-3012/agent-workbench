import type { ServiceKind } from "@/modules/runtime-ops/types"
import type { ServiceState } from "@/modules/runtime-ops/types"

export type JobSource = "studio" | "muse" | "tiktok" | "crawl" | "ai-office"

/** Canonical status. The original value is always kept in `rawStatus`. */
export type JobStatus =
  | "queued"
  | "running"
  | "succeeded"
  | "partial"
  | "failed"
  | "cancelled"
  | "unknown"

export type JobView = "running" | "queue" | "history"

export type StaleReason = "heartbeat" | "queue-mismatch"

export interface JobRow {
  /** Unique across sources: `${source}:${id}`. */
  key: string
  id: string
  source: JobSource
  /** Raw type / mode / stage as stored. */
  type: string
  /** Human-readable label from the registry. */
  title: string
  status: JobStatus
  rawStatus: string
  stale: StaleReason | null
  target: { label: string; href: string | null } | null
  /** pg-boss queue or lane. */
  queue: string | null
  /** Service id (see registry `QUEUE_SERVICE`) or a crawl worker id. */
  worker: string | null
  progress: { done: number; total: number; failed: number } | null
  attempts: number | null
  createdAt: string
  startedAt: string | null
  finishedAt: string | null
  heartbeatAt: string | null
  waitMs: number | null
  durationMs: number | null
  /** First line of the error, redacted, at most 300 characters. */
  error: string | null
  ai: {
    cli: string
    role: string
    inputTokens: number | null
    outputTokens: number | null
    costUsd: number | null
  } | null
}

export interface JobCursor {
  /** ISO timestamp of the last row's sort time. */
  t: string
  id: string
}

export interface JobsFilter {
  view: JobView
  source: JobSource | null
  type: string | null
  status: JobStatus | null
  from: Date | null
  to: Date | null
  /** Page size requested by the caller; adapters return at most `limit + 1` rows. */
  limit: number
  after: JobCursor | null
}

export interface JobsAdapter {
  list(filter: JobsFilter, now: Date): Promise<JobRow[]>
}

export interface JobsPage {
  rows: JobRow[]
  nextCursor: string | null
}

export interface JobsSummary {
  running: number
  queued: number
  stale: number
  failedLast24h: number
  workersDown: number
}

export interface WorkerRow {
  serviceId: string
  kind: ServiceKind
  state: ServiceState
  detail: string | null
  startedAt: string | null
  runningJobs: number
  lastHeartbeatAt: string | null
  lastFinishedAt: string | null
}
