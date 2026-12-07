import "server-only"

import type { ServiceState } from "@/modules/runtime-ops/types"
import { getRuntimeSnapshot } from "@/modules/runtime-ops/repository"
import type { JobRow, WorkerRow } from "./types"
import { QUEUE_SERVICE } from "./registry"
import { listJobs } from "./list"

export function isWorkerDown(state: ServiceState): boolean {
  return state !== "running" && state !== "starting" && state !== "completed"
}

function rowMatchesService(row: JobRow, serviceId: string): boolean {
  if (row.worker === serviceId) {
    return true
  }
  if (row.worker === null && row.queue !== null && QUEUE_SERVICE[row.queue] === serviceId) {
    return true
  }
  return false
}

export async function listWorkers(now: Date): Promise<WorkerRow[]> {
  const queueServiceValues = new Set(Object.values(QUEUE_SERVICE))

  const [snapshot, runningPage, historyPage] = await Promise.all([
    getRuntimeSnapshot(now),
    listJobs(
      {
        view: "running",
        source: null,
        type: null,
        status: null,
        from: null,
        to: null,
        limit: 500,
        after: null,
      },
      now,
    ),
    listJobs(
      {
        view: "history",
        source: null,
        type: null,
        status: null,
        from: null,
        to: null,
        limit: 200,
        after: null,
      },
      now,
    ),
  ])

  const workerServices = snapshot.services.filter(
    (s) => s.def.group === "worker" || queueServiceValues.has(s.def.id),
  )

  const rows: WorkerRow[] = workerServices.map((service) => {
    const serviceId = service.def.id
    const kind = service.def.kind
    const state: ServiceState = service.status?.state ?? "unknown"
    const detail = service.status?.detail ?? null
    const startedAt = service.status?.startedAt ?? null

    const runningRowsForService = runningPage.rows.filter(
      (r) => r.status === "running" && rowMatchesService(r, serviceId),
    )
    const runningJobs = runningRowsForService.length

    let lastHeartbeatAt: string | null = null
    for (const row of runningRowsForService) {
      if (row.heartbeatAt) {
        if (
          !lastHeartbeatAt ||
          new Date(row.heartbeatAt).getTime() > new Date(lastHeartbeatAt).getTime()
        ) {
          lastHeartbeatAt = row.heartbeatAt
        }
      }
    }

    let lastFinishedAt: string | null = null
    for (const row of historyPage.rows) {
      if (rowMatchesService(row, serviceId) && row.finishedAt) {
        if (
          !lastFinishedAt ||
          new Date(row.finishedAt).getTime() > new Date(lastFinishedAt).getTime()
        ) {
          lastFinishedAt = row.finishedAt
        }
      }
    }

    return {
      serviceId,
      kind,
      state,
      detail,
      startedAt,
      runningJobs,
      lastHeartbeatAt,
      lastFinishedAt,
    }
  })

  return rows
}
