import { describe, expect, it, vi } from "vitest"
import {
  deserializeRealtimeNotification,
  serializeRealtimeNotification,
  type PipelineRealtimeNotification,
} from "./contracts"
import { RealtimeEventHub } from "./event-hub"
import { notifyPipelineEvent } from "./postgres-notifier"

describe("Pipeline Realtime Contracts & Serialization", () => {
  it("serializes and deserializes valid notification objects", () => {
    const notif: PipelineRealtimeNotification = {
      scope: "crawl_batch",
      channelId: "batch-123",
      eventType: "status_change",
      timestamp: "2026-11-13T20:00:00.000Z",
      meta: { step: 1 },
    }

    const raw = serializeRealtimeNotification(notif)
    expect(typeof raw).toBe("string")

    const parsed = deserializeRealtimeNotification(raw)
    expect(parsed).toEqual(notif)
  })

  it("handles malformed JSON gracefully", () => {
    expect(deserializeRealtimeNotification("")).toBeNull()
    expect(deserializeRealtimeNotification("invalid-json")).toBeNull()
    expect(deserializeRealtimeNotification(JSON.stringify({ invalid: true }))).toBeNull()
  })
})

describe("RealtimeEventHub In-Process Subscriptions", () => {
  it("routes events to specific subscribers and cleans up on unsubscribe", async () => {
    const hub = new RealtimeEventHub()
    const received: PipelineRealtimeNotification[] = []

    const unsub = hub.subscribe("crawl_batch", "batch-1", (notif) => {
      received.push(notif)
    })

    expect(hub.getSubscriberCount("crawl_batch", "batch-1")).toBe(1)

    // Dispatch matching event
    hub.dispatch({
      scope: "crawl_batch",
      channelId: "batch-1",
      eventType: "progress",
      timestamp: new Date().toISOString(),
    })

    // Dispatch event for different channel
    hub.dispatch({
      scope: "crawl_batch",
      channelId: "batch-2",
      eventType: "progress",
      timestamp: new Date().toISOString(),
    })

    expect(received).toHaveLength(1)
    expect(received[0]?.channelId).toBe("batch-1")

    // Unsubscribe and verify no more events received
    unsub()
    expect(hub.getSubscriberCount("crawl_batch", "batch-1")).toBe(0)

    hub.dispatch({
      scope: "crawl_batch",
      channelId: "batch-1",
      eventType: "status_change",
      timestamp: new Date().toISOString(),
    })

    expect(received).toHaveLength(1)
    await hub.close()
  })
})

describe("PostgreSQL Notifier", () => {
  it("executes pg_notify with serialized payload", async () => {
    const executeRawMock = vi.fn().mockResolvedValue(1)
    const mockDb = { $executeRawUnsafe: executeRawMock }

    const notif: PipelineRealtimeNotification = {
      scope: "crawl_batch",
      channelId: "batch-test",
      eventType: "status_change",
      timestamp: "2026-11-13T20:00:00.000Z",
    }

    const success = await notifyPipelineEvent(mockDb, notif)
    expect(success).toBe(true)
    expect(executeRawMock).toHaveBeenCalledTimes(1)
    expect(executeRawMock.mock.calls[0]?.[0]).toBe("SELECT pg_notify($1, $2)")
    expect(executeRawMock.mock.calls[0]?.[1]).toBe("personal_workspace_realtime")
    expect(executeRawMock.mock.calls[0]?.[2]).toContain("batch-test")
  })

  it("fails safe when database query throws without bubbling exception", async () => {
    const executeRawMock = vi.fn().mockRejectedValue(new Error("PG_CONNECTION_ERROR"))
    const mockDb = { $executeRawUnsafe: executeRawMock }

    const notif: PipelineRealtimeNotification = {
      scope: "crawl_batch",
      channelId: "batch-test",
      eventType: "status_change",
      timestamp: "2026-11-13T20:00:00.000Z",
    }

    const success = await notifyPipelineEvent(mockDb, notif)
    expect(success).toBe(false)
  })

  it("rejects payloads that exceed PostgreSQL size safety limits", async () => {
    const executeRawMock = vi.fn()
    const mockDb = { $executeRawUnsafe: executeRawMock }

    const largeData = "x".repeat(8500)
    const notif: PipelineRealtimeNotification = {
      scope: "crawl_batch",
      channelId: "batch-large",
      eventType: "progress",
      timestamp: "2026-11-13T20:00:00.000Z",
      meta: { large: largeData },
    }

    const success = await notifyPipelineEvent(mockDb, notif)
    expect(success).toBe(false)
    expect(executeRawMock).not.toHaveBeenCalled()
  })
})
