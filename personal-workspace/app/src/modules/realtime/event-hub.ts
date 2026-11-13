import "server-only"

import { EventEmitter } from "node:events"
import pg from "pg"
const { Client } = pg

import {
  REALTIME_PG_CHANNEL,
  deserializeRealtimeNotification,
  type PipelineRealtimeNotification,
} from "./contracts"

type RealtimeListener = (notification: PipelineRealtimeNotification) => void

interface RealtimeHubGlobal {
  __pipelineRealtimeHub?: RealtimeEventHub
}

const hubGlobal = globalThis as unknown as RealtimeHubGlobal

export class RealtimeEventHub {
  private emitter = new EventEmitter()
  private pgClient: pg.Client | null = null
  private isConnecting = false
  private isListening = false
  private reconnectTimer: NodeJS.Timeout | null = null
  private subscriberCounts = new Map<string, number>()
  private isClosed = false

  constructor() {
    this.emitter.setMaxListeners(200)
  }

  private getChannelKey(scope: string, channelId: string): string {
    return `${scope}:${channelId}`
  }

  /**
   * Initializes or re-initializes the dedicated PostgreSQL LISTEN client.
   */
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
        if (msg.channel === REALTIME_PG_CHANNEL && msg.payload) {
          const notification = deserializeRealtimeNotification(msg.payload)
          if (notification) {
            this.dispatch(notification)
          }
        }
      })

      client.on("error", (err) => {
        console.warn("[realtime-hub] PostgreSQL listener client error:", err.message)
        this.handlePgDisconnect()
      })

      client.on("end", () => {
        this.handlePgDisconnect()
      })

      await client.query(`LISTEN ${REALTIME_PG_CHANNEL}`)
      this.pgClient = client
      this.isListening = true
      this.isConnecting = false
    } catch (err) {
      this.isConnecting = false
      this.isListening = false
      this.scheduleReconnect()
    }
  }

  private handlePgDisconnect(): void {
    this.isListening = false
    this.isConnecting = false
    if (this.pgClient) {
      try {
        this.pgClient.removeAllListeners()
        this.pgClient.end().catch(() => {})
      } catch {
        // ignore
      }
      this.pgClient = null
    }
    if (!this.isClosed) {
      this.scheduleReconnect()
    }
  }

  private scheduleReconnect(): void {
    if (this.reconnectTimer || this.isClosed) return
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null
      this.ensurePgListener().catch(() => {})
    }, 3_000)
  }

  /**
   * Dispatches an event locally to in-process subscribers.
   */
  public dispatch(notification: PipelineRealtimeNotification): void {
    const key = this.getChannelKey(notification.scope, notification.channelId)
    this.emitter.emit(key, notification)
    this.emitter.emit("*", notification)
  }

  /**
   * Subscribes to events for a specific scope & channelId.
   * Returns an unsubscribe function.
   */
  public subscribe(
    scope: string,
    channelId: string,
    listener: RealtimeListener
  ): () => void {
    const key = this.getChannelKey(scope, channelId)
    this.emitter.on(key, listener)

    const currentCount = this.subscriberCounts.get(key) ?? 0
    this.subscriberCounts.set(key, currentCount + 1)

    // Ensure dedicated PG listener is connected if not already
    this.ensurePgListener().catch(() => {})

    return () => {
      this.emitter.off(key, listener)
      const count = (this.subscriberCounts.get(key) ?? 1) - 1
      if (count <= 0) {
        this.subscriberCounts.delete(key)
      } else {
        this.subscriberCounts.set(key, count)
      }
    }
  }

  public getSubscriberCount(scope: string, channelId: string): number {
    return this.subscriberCounts.get(this.getChannelKey(scope, channelId)) ?? 0
  }

  /**
   * Closes the hub connection and tears down timers (used during tests or shutdown).
   */
  public async close(): Promise<void> {
    this.isClosed = true
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer)
      this.reconnectTimer = null
    }
    this.emitter.removeAllListeners()
    this.subscriberCounts.clear()
    if (this.pgClient) {
      try {
        await this.pgClient.end()
      } catch {
        // ignore
      }
      this.pgClient = null
    }
    this.isListening = false
    this.isConnecting = false
  }
}

export function getRealtimeHub(): RealtimeEventHub {
  if (!hubGlobal.__pipelineRealtimeHub) {
    hubGlobal.__pipelineRealtimeHub = new RealtimeEventHub()
  }
  return hubGlobal.__pipelineRealtimeHub
}

/**
 * Convenience helper to subscribe to a specific pipeline entity.
 */
export function subscribePipeline(
  scope: string,
  channelId: string,
  listener: RealtimeListener
): () => void {
  return getRealtimeHub().subscribe(scope, channelId, listener)
}
