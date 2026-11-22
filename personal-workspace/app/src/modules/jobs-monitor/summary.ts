import "server-only"

import type { JobsSummary } from "./types"
import { listJobs } from "./list"
import { isWorkerDown, listWorkers } from "./workers"

export async function getJobsSummary(now: Date): Promise<JobsSummary> {
  const since24h = new Date(now.getTime() - 24 * 60 * 60 * 1000)

  const [runningPage, queuePage, historyPage, workers] = await Promise.all([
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
        view: "queue",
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
        status: "failed",
        from: since24h,
        to: null,
        limit: 500,
        after: null,
      },
      now,
    ),
    listWorkers(now),
  ])

  let running = 0
  let stale = 0
  for (const row of runningPage.rows) {
    if (row.status === "running") {
      running++
    }
    if (row.stale !== null) {
      stale++
    }
  }

  const queued = queuePage.rows.filter((r) => r.status === "queued").length

  const failedLast24h = historyPage.rows.filter((r) => {
    if (r.status !== "failed" || !r.finishedAt) return false
    const finishedMs = new Date(r.finishedAt).getTime()
    return finishedMs >= since24h.getTime() && finishedMs <= now.getTime()
  }).length

  const workersDown = workers.filter((w) => isWorkerDown(w.state)).length

  return {
    running,
    queued,
    stale,
    failedLast24h,
    workersDown,
  }
}
