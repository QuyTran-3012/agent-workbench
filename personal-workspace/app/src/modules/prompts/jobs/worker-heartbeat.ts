import "server-only"

import type { Prisma, PrismaClient } from "@/generated/prisma/client"

export type WorkerStatusType = "idle" | "running" | "offline"

export const DEFAULT_WORKER_HEARTBEAT_TIMEOUT_MS = 30_000
export const MAX_HEARTBEAT_RETENTION_MS = 24 * 60 * 60 * 1000 // 24 hours
export const MAX_STORED_HEARTBEATS = 50

export type RecordHeartbeatInput = {
  workerId: string
  status?: "idle" | "running" | "offline"
  activeRunsCount?: number
  hostname?: string | null
  pid?: number | null
  metadata?: Record<string, unknown> | null
  heartbeatAt?: Date
  allowOfflineOverwrite?: boolean
  signal?: AbortSignal
}

export type WorkerLivenessRecord = {
  workerId: string
  hostname: string | null
  pid: number | null
  status: string
  activeRunsCount: number
  lastHeartbeatAt: Date
  startedAt: Date
  metadataJson: unknown
}

export type CrawlerWorkerOverview = {
  status: WorkerStatusType
  activeRunsCount: number
  dbRunningRunsCount: number
  staleRunsCount: number
  heartbeatAt: string | null
  workerId: string | null
  isAlive: boolean
  aliveWorkersCount: number
  record?: WorkerLivenessRecord | null
}

/**
 * Pure resolver for worker status based on process liveness of alive workers.
 * Stale or orphaned crawlSourceRun rows in the database MUST NEVER make an idle
 * living worker report "running".
 */
export function resolveWorkerStatusFromLiveness(params: {
  isAlive: boolean
  aliveWorkers?: Array<{ status: string; activeRunsCount?: number }>
  workerProcessStatus?: string | null
  activeRunsCount?: number
}): WorkerStatusType {
  if (!params.isAlive) {
    return "offline"
  }

  // If explicit alive workers list is provided, inspect all currently alive workers
  if (params.aliveWorkers) {
    if (params.aliveWorkers.length === 0) {
      return "offline"
    }
    const isAnyRunning = params.aliveWorkers.some(
      (w) => w.status === "running" || (w.activeRunsCount ?? 0) > 0
    )
    return isAnyRunning ? "running" : "idle"
  }

  // Fallback for single worker signature
  if (params.workerProcessStatus === "running" || (params.activeRunsCount ?? 0) > 0) {
    return "running"
  }

  return "idle"
}

/**
 * Prunes stale worker heartbeats to ensure bounded table size.
 */
export async function pruneStaleHeartbeats(
  db: PrismaClient,
  retentionMs = MAX_HEARTBEAT_RETENTION_MS
): Promise<number> {
  if (!db.crawlWorkerHeartbeat?.deleteMany) {
    return 0
  }
  const cutoff = new Date(Date.now() - retentionMs)
  const result = await db.crawlWorkerHeartbeat.deleteMany({
    where: {
      lastHeartbeatAt: {
        lt: cutoff,
      },
    },
  }).catch(() => ({ count: 0 }))
  return result.count
}

/**
 * Records or refreshes a worker process heartbeat with storage-level fencing.
 * - Protects against race conditions: delayed heartbeats arriving after shutdown
 *   CANNOT overwrite "offline" status.
 * - Protects against out-of-order execution: older heartbeats CANNOT overwrite newer timestamps.
 * - Startup heartbeats with allowOfflineOverwrite CANNOT overwrite an offline record that was
 *   marked offline at or after the heartbeat timestamp.
 * - Keeps heartbeat storage bounded.
 */
export async function recordWorkerHeartbeat(
  db: PrismaClient,
  input: RecordHeartbeatInput
): Promise<WorkerLivenessRecord> {
  if (input.signal?.aborted) {
    throw new Error("Heartbeat operation aborted")
  }

  const heartbeatAt = input.heartbeatAt ?? new Date()
  const status = input.status ?? "idle"
  const activeRunsCount = Math.max(0, input.activeRunsCount ?? 0)

  if (!db.crawlWorkerHeartbeat?.upsert && !db.crawlWorkerHeartbeat?.updateMany) {
    return {
      workerId: input.workerId,
      hostname: input.hostname ?? null,
      pid: input.pid ?? null,
      status,
      activeRunsCount,
      lastHeartbeatAt: heartbeatAt,
      startedAt: heartbeatAt,
      metadataJson: input.metadata ?? null,
    }
  }

  // 1. Storage-level conditional update fencing:
  // - For normal periodic heartbeats (!allowOfflineOverwrite):
  //   Refuse to overwrite if existing record is "offline" OR has a newer lastHeartbeatAt.
  // - For startup heartbeats (allowOfflineOverwrite):
  //   Allow reviving a previously offline worker ONLY IF lastHeartbeatAt <= heartbeatAt.
  //   If the record was marked offline at or after heartbeatAt (e.g. shutdown occurred
  //   while this startup heartbeat was delayed), the update is strictly rejected!
  if (db.crawlWorkerHeartbeat.updateMany) {
    const whereClause: Prisma.CrawlWorkerHeartbeatWhereInput = input.allowOfflineOverwrite
      ? {
          workerId: input.workerId,
          lastHeartbeatAt: { lte: heartbeatAt },
        }
      : {
          workerId: input.workerId,
          status: { not: "offline" },
          lastHeartbeatAt: { lte: heartbeatAt },
        }

    const updateResult = await db.crawlWorkerHeartbeat.updateMany({
      where: whereClause,
      data: {
        hostname: input.hostname !== undefined ? input.hostname : undefined,
        pid: input.pid !== undefined ? input.pid : undefined,
        status,
        activeRunsCount,
        lastHeartbeatAt: heartbeatAt,
        metadataJson: input.metadata ? (input.metadata as Prisma.InputJsonValue) : undefined,
      },
    })

    if (updateResult.count > 0) {
      await pruneStaleHeartbeats(db).catch(() => {})
      const updated = await db.crawlWorkerHeartbeat.findUnique({
        where: { workerId: input.workerId },
      })
      if (updated) return updated
    } else {
      // Record might already exist and be "offline", or have a newer timestamp.
      const existing = await db.crawlWorkerHeartbeat.findUnique({
        where: { workerId: input.workerId },
      })
      if (existing) {
        // Do NOT overwrite offline status or newer heartbeat with delayed data!
        return existing
      }
    }
  }

  // 2. Initial record creation when workerId does not exist yet.
  // Using create with catch ensures that if concurrent markWorkerOffline created the row
  // in the meantime, we do NOT overwrite its offline state.
  if (db.crawlWorkerHeartbeat.create) {
    try {
      const record = await db.crawlWorkerHeartbeat.create({
        data: {
          workerId: input.workerId,
          hostname: input.hostname ?? null,
          pid: input.pid ?? null,
          status,
          activeRunsCount,
          lastHeartbeatAt: heartbeatAt,
          startedAt: heartbeatAt,
          metadataJson: input.metadata ? (input.metadata as Prisma.InputJsonValue) : undefined,
        },
      })
      await pruneStaleHeartbeats(db).catch(() => {})
      return record
    } catch {
      const existing = await db.crawlWorkerHeartbeat.findUnique({
        where: { workerId: input.workerId },
      })
      if (existing) {
        return existing
      }
    }
  }

  // Fallback upsert only if create/updateMany are not available
  const record = await db.crawlWorkerHeartbeat.upsert({
    where: { workerId: input.workerId },
    create: {
      workerId: input.workerId,
      hostname: input.hostname ?? null,
      pid: input.pid ?? null,
      status,
      activeRunsCount,
      lastHeartbeatAt: heartbeatAt,
      startedAt: heartbeatAt,
      metadataJson: input.metadata ? (input.metadata as Prisma.InputJsonValue) : undefined,
    },
    update: {
      hostname: input.hostname !== undefined ? input.hostname : undefined,
      pid: input.pid !== undefined ? input.pid : undefined,
      status,
      activeRunsCount,
      lastHeartbeatAt: heartbeatAt,
      metadataJson: input.metadata ? (input.metadata as Prisma.InputJsonValue) : undefined,
    },
  })

  // Bounded maintenance: opportunistic pruning of stale records
  await pruneStaleHeartbeats(db).catch(() => {})

  return record
}

/**
 * Explicitly marks a worker as offline on clean shutdown.
 * Updates the existing worker record or upserts to guarantee that an offline record exists
 * with a fresh timestamp, establishing a storage barrier against any pending delayed heartbeats.
 */
export async function markWorkerOffline(
  db: PrismaClient,
  workerId: string
): Promise<void> {
  if (!db.crawlWorkerHeartbeat) {
    return
  }
  const now = new Date()
  if (db.crawlWorkerHeartbeat.updateMany) {
    const res = await db.crawlWorkerHeartbeat
      .updateMany({
        where: { workerId },
        data: {
          status: "offline",
          activeRunsCount: 0,
          lastHeartbeatAt: now,
        },
      })
      .catch(() => ({ count: 0 }))
    if (res.count > 0) {
      return
    }
  }

  if (db.crawlWorkerHeartbeat.upsert) {
    await db.crawlWorkerHeartbeat
      .upsert({
        where: { workerId },
        create: {
          workerId,
          status: "offline",
          activeRunsCount: 0,
          lastHeartbeatAt: now,
          startedAt: now,
        },
        update: {
          status: "offline",
          activeRunsCount: 0,
          lastHeartbeatAt: now,
        },
      })
      .catch(() => {})
  }
}

/**
 * Queries all currently alive workers and the latest heartbeat record.
 */
export async function getWorkerLiveness(
  db: PrismaClient,
  options?: { timeoutMs?: number }
): Promise<{
  isAlive: boolean
  aliveWorkers: WorkerLivenessRecord[]
  latestHeartbeat: WorkerLivenessRecord | null
}> {
  if (!db.crawlWorkerHeartbeat?.findMany || !db.crawlWorkerHeartbeat?.findFirst) {
    return {
      isAlive: false,
      aliveWorkers: [],
      latestHeartbeat: null,
    }
  }
  const timeoutMs = options?.timeoutMs ?? DEFAULT_WORKER_HEARTBEAT_TIMEOUT_MS
  const threshold = new Date(Date.now() - timeoutMs)

  const [aliveWorkers, latestHeartbeat] = await Promise.all([
    db.crawlWorkerHeartbeat.findMany({
      where: {
        lastHeartbeatAt: { gte: threshold },
        status: { not: "offline" },
      },
      orderBy: { lastHeartbeatAt: "desc" },
    }),
    db.crawlWorkerHeartbeat.findFirst({
      orderBy: { lastHeartbeatAt: "desc" },
    }),
  ])

  return {
    isAlive: aliveWorkers.length > 0,
    aliveWorkers,
    latestHeartbeat,
  }
}

/**
 * Resolves the crawler worker overview for the UI.
 * - Shows actual idle/running/offline state derived purely from alive workers' heartbeats.
 * - Stale crawl runs in DB from deceased workers do NOT cause live idle workers to show as "running".
 * - If worker died with stale running jobs in DB, reports "offline".
 * - Worker ID and detailed liveness records are visible to admins only.
 */
export async function resolveCrawlerWorkerOverview(
  db: PrismaClient,
  options?: {
    viewerIsAdmin?: boolean
    timeoutMs?: number
  }
): Promise<CrawlerWorkerOverview> {
  const timeoutMs = options?.timeoutMs ?? DEFAULT_WORKER_HEARTBEAT_TIMEOUT_MS
  const viewerIsAdmin = Boolean(options?.viewerIsAdmin)

  const [{ isAlive, aliveWorkers, latestHeartbeat }, dbRunningRunsCount] =
    await Promise.all([
      getWorkerLiveness(db, { timeoutMs }),
      db.crawlSourceRun.count({ where: { status: "running" } }).catch(() => 0),
    ])

  // Derive status purely from alive workers' heartbeat state
  const status = resolveWorkerStatusFromLiveness({
    isAlive,
    aliveWorkers,
  })

  // Calculate runs actively handled by alive workers
  const activeWorkerRunsCount = aliveWorkers.reduce(
    (acc, w) => acc + Math.max(0, w.activeRunsCount || 0),
    0
  )

  // Stale runs are runs marked running in DB that are not backed by any alive worker
  const staleRunsCount = Math.max(0, dbRunningRunsCount - activeWorkerRunsCount)

  // Display workerId & record details only for authorized admin viewers
  const activeWorker = aliveWorkers[0] ?? latestHeartbeat
  const workerId = viewerIsAdmin && activeWorker ? activeWorker.workerId : null
  const record = viewerIsAdmin && activeWorker ? activeWorker : null

  return {
    status,
    activeRunsCount: status === "running" ? Math.max(1, activeWorkerRunsCount) : 0,
    dbRunningRunsCount,
    staleRunsCount,
    heartbeatAt: activeWorker?.lastHeartbeatAt
      ? new Date(activeWorker.lastHeartbeatAt).toISOString()
      : null,
    workerId,
    isAlive,
    aliveWorkersCount: aliveWorkers.length,
    record,
  }
}
