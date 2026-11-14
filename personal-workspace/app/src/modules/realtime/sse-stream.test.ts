import { afterEach, describe, expect, it, vi } from "vitest"
import { createPipelineSSEStream } from "./sse-stream"
import { getRealtimeHub } from "./event-hub"

async function readStreamChunks(response: Response, maxChunks = 5): Promise<string[]> {
  const reader = response.body?.getReader()
  if (!reader) return []

  const decoder = new TextDecoder()
  const chunks: string[] = []

  try {
    while (chunks.length < maxChunks) {
      const { done, value } = await reader.read()
      if (done) break
      chunks.push(decoder.decode(value))
    }
  } catch {
    // reader cancelled or closed
  } finally {
    reader.releaseLock()
  }
  return chunks
}

describe("createPipelineSSEStream", () => {
  afterEach(async () => {
    await getRealtimeHub().close()
  })

  it("emits initial snapshot frame immediately", async () => {
    const ac = new AbortController()
    const req = new Request("http://localhost/api/events", { signal: ac.signal })

    const response = createPipelineSSEStream({
      req,
      scope: "crawl_batch",
      channelId: "batch-1",
      fetchSnapshot: async () => ({
        data: { id: "batch-1", status: "running" },
        isTerminal: false,
      }),
      heartbeatMs: 60_000,
    })

    expect(response.headers.get("Content-Type")).toBe("text/event-stream; charset=utf-8")
    expect(response.headers.get("Cache-Control")).toContain("no-cache")

    const chunks = await readStreamChunks(response, 1)
    expect(chunks[0]).toContain("event: init")
    expect(chunks[0]).toContain('"id":"batch-1"')
    expect(chunks[0]).toContain('"status":"running"')

    ac.abort()
  })

  it("immediately emits complete and closes stream if initial snapshot is terminal", async () => {
    const ac = new AbortController()
    const req = new Request("http://localhost/api/events", { signal: ac.signal })

    const response = createPipelineSSEStream({
      req,
      scope: "crawl_batch",
      channelId: "batch-done",
      fetchSnapshot: async () => ({
        data: { id: "batch-done", status: "succeeded" },
        isTerminal: true,
      }),
      heartbeatMs: 60_000,
    })

    const chunks = await readStreamChunks(response, 2)
    const combined = chunks.join("")
    expect(combined).toContain("event: init")
    expect(combined).toContain("event: complete")
    expect(combined).toContain('"status":"succeeded"')
  })

  it("handles client abort by cleaning up listeners and terminating stream", async () => {
    const ac = new AbortController()
    const req = new Request("http://localhost/api/events", { signal: ac.signal })

    const response = createPipelineSSEStream({
      req,
      scope: "crawl_batch",
      channelId: "batch-abort",
      fetchSnapshot: async () => ({
        data: { id: "batch-abort", status: "running" },
        isTerminal: false,
      }),
      heartbeatMs: 60_000,
    })

    // Confirm initial frame received
    const chunks = await readStreamChunks(response, 1)
    expect(chunks[0]).toContain("event: init")

    expect(getRealtimeHub().getSubscriberCount("crawl_batch", "batch-abort")).toBe(1)

    // Abort request
    ac.abort()

    // Allow event loop to process abort cleanup
    await new Promise((r) => setTimeout(r, 20))
    expect(getRealtimeHub().getSubscriberCount("crawl_batch", "batch-abort")).toBe(0)
  })

  it("handles abort during initial snapshot await without leaking listeners or timers", async () => {
    const ac = new AbortController()
    const req = new Request("http://localhost/api/events", { signal: ac.signal })

    let resolveSnapshot: (val: unknown) => void
    const pendingSnapshot = new Promise((resolve) => {
      resolveSnapshot = resolve
    })

    const fetchSnapshot = vi.fn().mockImplementation(() => pendingSnapshot)

    createPipelineSSEStream({
      req,
      scope: "crawl_batch",
      channelId: "batch-abort-during-await",
      fetchSnapshot,
      heartbeatMs: 60_000,
      fallbackPollMs: 60_000,
    })

    // Abort while fetchSnapshot is still pending
    ac.abort()

    // Now resolve fetchSnapshot afterwards
    resolveSnapshot!({
      data: { id: "batch-abort-during-await", status: "running" },
      isTerminal: false,
    })

    await new Promise((r) => setTimeout(r, 25))

    // Subscriber count must remain 0 because abort occurred during initial await
    expect(getRealtimeHub().getSubscriberCount("crawl_batch", "batch-abort-during-await")).toBe(0)
  })

  it("redacts internal error details when initial snapshot throws", async () => {
    const ac = new AbortController()
    const req = new Request("http://localhost/api/events", { signal: ac.signal })

    const response = createPipelineSSEStream({
      req,
      scope: "crawl_batch",
      channelId: "batch-err",
      fetchSnapshot: async () => {
        throw new Error("Internal PostgreSQL connection leaked credentials secret!")
      },
      heartbeatMs: 60_000,
    })

    const chunks = await readStreamChunks(response, 1)
    expect(chunks[0]).toContain("event: error")
    expect(chunks[0]).toContain('"message":"Failed to load snapshot"')
    expect(chunks[0]).not.toContain("Internal PostgreSQL connection")

    ac.abort()
  })

  it("throttles progress updates triggered by event notifications", async () => {
    const ac = new AbortController()
    const req = new Request("http://localhost/api/events", { signal: ac.signal })

    let counter = 0
    const fetchSnapshot = vi.fn().mockImplementation(async () => {
      counter++
      return {
        data: { id: "batch-throttle", counter, isTerminal: counter >= 3 },
        isTerminal: counter >= 3,
      }
    })

    const response = createPipelineSSEStream({
      req,
      scope: "crawl_batch",
      channelId: "batch-throttle",
      fetchSnapshot,
      throttleMs: 50, // Short throttle window for fast test
      heartbeatMs: 60_000,
      fallbackPollMs: 60_000,
    })

    // Read initial snapshot (counter = 1)
    const reader = response.body?.getReader()
    const decoder = new TextDecoder()
    const firstChunk = await reader?.read()
    expect(decoder.decode(firstChunk?.value)).toContain("event: init")
    expect(fetchSnapshot).toHaveBeenCalledTimes(1)

    // Dispatch multiple notifications rapid-fire
    const hub = getRealtimeHub()
    hub.dispatch({
      scope: "crawl_batch",
      channelId: "batch-throttle",
      eventType: "progress",
      timestamp: new Date().toISOString(),
    })
    hub.dispatch({
      scope: "crawl_batch",
      channelId: "batch-throttle",
      eventType: "progress",
      timestamp: new Date().toISOString(),
    })
    hub.dispatch({
      scope: "crawl_batch",
      channelId: "batch-throttle",
      eventType: "progress",
      timestamp: new Date().toISOString(),
    })

    // Wait for throttled execution (approx 80ms)
    await new Promise((r) => setTimeout(r, 80))

    // Read update frame
    const secondChunk = await reader?.read()
    const decodedSecond = decoder.decode(secondChunk?.value)
    expect(decodedSecond).toContain("event: update")

    reader?.releaseLock()
    ac.abort()
  })
})
