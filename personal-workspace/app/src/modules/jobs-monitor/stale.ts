import type { JobStatus, StaleReason } from "./types"
import { isTerminal, normalizeBossState, staleThresholdMs } from "./registry"

export interface DetectStaleInput {
  status: JobStatus
  type: string
  heartbeatAt: string | null
  startedAt: string | null
  bossState: string | null
}

/**
 * Pure helper detecting stale jobs.
 *
 * Rules:
 * 1. queue-mismatch: bossState is not null and normalizeBossState disagrees with the job:
 *    - job terminal while boss is queued or running
 *    - job running while boss is terminal
 *    Boss queued with job queued or boss running with job running is normal.
 * 2. heartbeat: status is running and (now - (heartbeatAt ?? startedAt)) > staleThresholdMs(type).
 *    A running job with neither timestamp is heartbeat stale.
 * 3. queue-mismatch takes precedence over heartbeat.
 */
export function detectStale(input: DetectStaleInput, now: Date): StaleReason | null {
  if (input.bossState !== null) {
    const bossStatus = normalizeBossState(input.bossState)
    const bossQueuedOrRunning = bossStatus === "queued" || bossStatus === "running"
    const bossTerminal = isTerminal(bossStatus)
    const jobTerminal = isTerminal(input.status)

    if (jobTerminal && bossQueuedOrRunning) {
      return "queue-mismatch"
    }
    if (input.status === "running" && bossTerminal) {
      return "queue-mismatch"
    }
  }

  if (input.status === "running") {
    const tsStr = input.heartbeatAt ?? input.startedAt
    if (!tsStr) {
      return "heartbeat"
    }
    const ts = new Date(tsStr).getTime()
    if (Number.isNaN(ts) || now.getTime() - ts > staleThresholdMs(input.type)) {
      return "heartbeat"
    }
  }

  return null
}
