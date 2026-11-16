import "server-only"

import { EventEmitter } from "node:events"
import pg from "pg"
const { Client } = pg
import { NOTIFY_CHANNEL, getEventsAfter } from "./events"
import type { EventRecord } from "./types"

export interface AiOfficeCloneNotification {
  id: string
  projectId: string
  taskId?: string | null
  type: string
}

interface HubGlobal {
  __aiOfficeCloneEventHub?: AiOfficeCloneEventHub
}

const hubGlobal = globalThis as unknown as HubGlobal

export class AiOfficeCloneEventHub {
  private emitter = new EventEmitter()
  private pgClient: pg.Client | null = null
  private isConnecting = false
  private isListening = false
  private isClosed = false
  private reconnectTimer: NodeJS.Timeout | null = null

  constructor() {
    this.emitter.setMaxListeners(500)
  }

  public async ensurePgListener(): Promise<void> {
    if (this.isListening || this.isConnecting || this.isClosed) {
      return
    }

    const databaseUrl = process.env.DATABASE_URL
    if (!databaseUrl) {
      return
    }

    this.isConnecting = true
    try {
      const client = new Client({ connectionString: databaseUrl })
      await client.connect()

      client.on("notification", (msg) => {
        if (msg.channel === NOTIFY_CHANNEL && msg.payload) {
          try {
            const data = JSON.parse(msg.payload) as AiOfficeCloneNotification
            this.dispatch(data)
          } catch {
            // ignore malformed notification payload
          }
        }
      })

      client.on("error", (err) => {
        console.warn("[ai-office-clone:sse] PG listener error:", err.message)
        this.handlePgDisconnect()
      })

      client.on("end", () => {
        this.handlePgDisconnect()
      })

      await client.query(`LISTEN ${NOTIFY_CHANNEL}`)
      this.pgClient = client
      this.isListening = true
      this.isConnecting = false
    } catch {
      this.isConnecting = false
      this.isListening = false
      this.scheduleReconnect()
    }
  }

  private handlePgDisconnect(): void {
    this.isListening = false
    this.isConnecting = false
    this.pgClient = null
    this.scheduleReconnect()
  }

  private scheduleReconnect(): void {
    if (this.isClosed || this.reconnectTimer) return
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null
      void this.ensurePgListener()
    }, 3_000)
  }

  public dispatch(notification: AiOfficeCloneNotification): void {
    this.emitter.emit("notification", notification)
    this.emitter.emit(`project:${notification.projectId}`, notification)
  }

  public subscribeProject(
    projectId: string,
    listener: (notification: AiOfficeCloneNotification) => void
  ): () => void {
    void this.ensurePgListener()
    const eventName = `project:${projectId}`
    this.emitter.on(eventName, listener)

    return () => {
      this.emitter.off(eventName, listener)
    }
  }

  public close(): void {
    this.isClosed = true
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer)
      this.reconnectTimer = null
    }
    if (this.pgClient) {
      try {
        void this.pgClient.end()
      } catch {
        // ignore
      }
      this.pgClient = null
    }
    this.isListening = false
    this.isConnecting = false
    this.emitter.removeAllListeners()
  }
}

export function getAiOfficeCloneEventHub(): AiOfficeCloneEventHub {
  if (!hubGlobal.__aiOfficeCloneEventHub) {
    hubGlobal.__aiOfficeCloneEventHub = new AiOfficeCloneEventHub()
  }
  return hubGlobal.__aiOfficeCloneEventHub
}

export interface CreateAiOfficeCloneSSEOptions {
  req: Request
  projectId: string
  taskId?: string | null
  lastEventId?: string | null
  heartbeatMs?: number
  fallbackPollMs?: number
  hub?: AiOfficeCloneEventHub
}

/**
 * Creates a Server-Sent Events (SSE) Response stream for AI Office Clone.
 * Reads event IDs from notifications / DB, replays missed events from Last-Event-ID,
 * deduplicates frames, sends periodic heartbeats, and frees resources on disconnect.
 */
export function createAiOfficeCloneSSEStream(
  options: CreateAiOfficeCloneSSEOptions
): Response {
  const {
    req,
    projectId,
    taskId,
    lastEventId: initialLastEventId,
    heartbeatMs = 15_000,
    fallbackPollMs = 5_000,
    hub = getAiOfficeCloneEventHub(),
  } = options

  const encoder = new TextEncoder()
  let isClosed = false
  let unsubscribe: (() => void) | null = null
  let heartbeatTimer: NodeJS.Timeout | null = null
  let fallbackTimer: NodeJS.Timeout | null = null
  let isFetching = false

  let lastSentId: bigint | null = null
  if (initialLastEventId) {
    try {
      lastSentId = BigInt(initialLastEventId)
    } catch {
      lastSentId = null
    }
  }

  const seenIds = new Set<string>()

  const cleanup = () => {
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
  }

  const stream = new ReadableStream({
    async start(controller) {
      const sendEvent = (event: EventRecord) => {
        if (isClosed) return
        if (seenIds.has(event.id)) return
        seenIds.add(event.id)

        try {
          const currentId = BigInt(event.id)
          if (lastSentId === null || currentId > lastSentId) {
            lastSentId = currentId
          }

          const payload = `id: ${event.id}\nevent: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`
          controller.enqueue(encoder.encode(payload))
        } catch {
          cleanup()
        }
      }

      const sendHeartbeat = () => {
        if (isClosed) return
        try {
          controller.enqueue(encoder.encode(`: heartbeat\n\n`))
        } catch {
          cleanup()
        }
      }

      const fetchAndSendEvents = async () => {
        if (isClosed || isFetching) return
        isFetching = true
        try {
          // Pass taskId directly to DB query so cursor advances across other tasks without stalling
          const events = await getEventsAfter(projectId, lastSentId, 100, taskId)
          for (const ev of events) {
            sendEvent(ev)
          }
          if (events.length > 0) {
            const batchLastId = BigInt(events[events.length - 1].id)
            if (lastSentId === null || batchLastId > lastSentId) {
              lastSentId = batchLastId
            }
          }
        } catch (err) {
          console.warn("[ai-office-clone:sse] Error fetching events:", err)
        } finally {
          isFetching = false
        }
      }

      // 1. Initial replay of missed events after Last-Event-ID
      await fetchAndSendEvents()

      // 2. Subscribe to live notifications for this project
      unsubscribe = hub.subscribeProject(projectId, (notification) => {
        if (taskId && notification.taskId && notification.taskId !== taskId) {
          return
        }
        void fetchAndSendEvents()
      })

      // 3. Setup periodic keep-alive heartbeat comments
      heartbeatTimer = setInterval(sendHeartbeat, heartbeatMs)

      // 4. Setup periodic fallback polling for eventual consistency
      fallbackTimer = setInterval(() => {
        void fetchAndSendEvents()
      }, fallbackPollMs)

      // 5. Cleanup on client disconnect
      if (req.signal.aborted) {
        cleanup()
      } else {
        req.signal.addEventListener("abort", () => {
          cleanup()
          try {
            controller.close()
          } catch {
            // ignore
          }
        })
      }
    },
    cancel() {
      cleanup()
    },
  })

  return new Response(stream, {
    status: 200,
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  })
}
