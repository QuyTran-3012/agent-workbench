import "server-only"

import { subscribePipeline } from "./event-hub"
import type { PipelineRealtimeNotification } from "./contracts"

export type PipelineSnapshotResult<T = unknown> = {
  data: T
  isTerminal: boolean
}

export type CreatePipelineSSEOptions<T = unknown> = {
  req: Request
  scope: string
  channelId: string
  fetchSnapshot: () => Promise<PipelineSnapshotResult<T> | null>
  throttleMs?: number
  heartbeatMs?: number
  fallbackPollMs?: number
}

/**
 * Creates a standard Server-Sent Events (SSE) Response stream for real-time pipeline monitoring.
 * Features:
 * - Immediate initial snapshot frame (`event: init`)
 * - PostgreSQL LISTEN/NOTIFY event-driven push via RealtimeEventHub
 * - Throttling/coalescing (max 1 frame per second by default) to protect client rendering
 * - Periodic keep-alive comments to prevent proxy/browser timeout
 * - Resilient fallback polling (every 5s) for eventual consistency if notifications drop
 * - Clean teardown of timers, listeners, and stream on client abort/disconnect
 * - Automatic close on terminal job status (`event: complete`)
 */
export function createPipelineSSEStream<T = unknown>(
  options: CreatePipelineSSEOptions<T>
): Response {
  const {
    req,
    scope,
    channelId,
    fetchSnapshot,
    throttleMs = 1_000,
    heartbeatMs = 15_000,
    fallbackPollMs = 5_000,
  } = options

  const encoder = new TextEncoder()
  let isClosed = false
  let unsubscribe: (() => void) | null = null
  let heartbeatTimer: NodeJS.Timeout | null = null
  let fallbackTimer: NodeJS.Timeout | null = null
  let throttleTimer: NodeJS.Timeout | null = null
  let isFetching = false
  let hasPendingUpdate = false

  const cleanup = () => {
    if (isClosed) return
    isClosed = true

    if (unsubscribe) {
      try {
        unsubscribe()
      } catch {
        // ignore
      }
      unsubscribe = null
    }

    if (heartbeatTimer) {
      clearInterval(heartbeatTimer)
      heartbeatTimer = null
    }
    if (fallbackTimer) {
      clearInterval(fallbackTimer)
      fallbackTimer = null
    }
    if (throttleTimer) {
      clearTimeout(throttleTimer)
      throttleTimer = null
    }
  }

  const stream = new ReadableStream({
    async start(controller) {
      const sendEvent = (event: string, data: unknown) => {
        if (isClosed) return
        try {
          const payload = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`
          controller.enqueue(encoder.encode(payload))
        } catch {
          cleanup()
        }
      }

      const sendComment = (comment: string) => {
        if (isClosed) return
        try {
          controller.enqueue(encoder.encode(`: ${comment}\n\n`))
        } catch {
          cleanup()
        }
      }

      const closeStream = () => {
        cleanup()
        try {
          controller.close()
        } catch {
          // already closed
        }
      }

      // Handle client abort / tab close
      if (req.signal.aborted) {
        closeStream()
        return
      }
      req.signal.addEventListener("abort", () => {
        closeStream()
      })

      // Fetch and emit initial snapshot
      let initialSnapshot: PipelineSnapshotResult<T> | null = null
      try {
        initialSnapshot = await fetchSnapshot()
      } catch (err) {
        sendEvent("error", {
          message: err instanceof Error ? err.message : "Failed to load snapshot",
        })
        closeStream()
        return
      }

      if (!initialSnapshot) {
        sendEvent("error", { message: "NOT_FOUND" })
        closeStream()
        return
      }

      sendEvent("init", initialSnapshot.data)

      // If job is already in a terminal state, emit complete and close immediately
      if (initialSnapshot.isTerminal) {
        sendEvent("complete", initialSnapshot.data)
        closeStream()
        return
      }

      // Worker function to fetch latest snapshot from DB and emit update
      const executeUpdate = async () => {
        if (isClosed || isFetching) return
        isFetching = true
        hasPendingUpdate = false

        try {
          const snapshot = await fetchSnapshot()
          if (!snapshot) {
            closeStream()
            return
          }

          sendEvent("update", snapshot.data)

          if (snapshot.isTerminal) {
            sendEvent("complete", snapshot.data)
            closeStream()
            return
          }
        } catch (err) {
          console.warn(
            `[realtime-sse] Snapshot update error for ${scope}:${channelId}`,
            err instanceof Error ? err.message : String(err)
          )
        } finally {
          isFetching = false
          // If another signal arrived while fetching, schedule one more throttled update
          if (hasPendingUpdate && !isClosed) {
            scheduleThrottledUpdate()
          }
        }
      }

      const scheduleThrottledUpdate = () => {
        if (isClosed) return
        if (throttleTimer) {
          hasPendingUpdate = true
          return
        }

        throttleTimer = setTimeout(() => {
          throttleTimer = null
          executeUpdate().catch(() => {})
        }, throttleMs)
      }

      // Subscribe to PostgreSQL NOTIFY / in-process events
      unsubscribe = subscribePipeline(scope, channelId, (_notification: PipelineRealtimeNotification) => {
        scheduleThrottledUpdate()
      })

      // Heartbeat comment to keep HTTP connection alive through proxies
      heartbeatTimer = setInterval(() => {
        sendComment("keepalive")
      }, heartbeatMs)

      // Fallback periodic poll to guarantee eventual consistency (especially if worker hasn't restarted yet)
      fallbackTimer = setInterval(() => {
        scheduleThrottledUpdate()
      }, fallbackPollMs)
    },

    cancel() {
      cleanup()
    },
  })

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform, no-store",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  })
}
