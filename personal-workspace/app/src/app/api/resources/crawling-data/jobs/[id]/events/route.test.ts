import { afterAll, beforeEach, describe, expect, it, vi } from "vitest"
import { NextRequest } from "next/server"
import { GET } from "./route"
import * as accessModule from "@/modules/prompts/access"
import * as queriesModule from "@/modules/prompts/jobs/queries"
import { getRealtimeHub } from "@/modules/realtime/event-hub"

describe("Crawl Job Realtime SSE Route (GET /api/resources/crawling-data/jobs/[id]/events)", () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  afterAll(async () => {
    await getRealtimeHub().close()
  })

  it("returns 401 UNAUTHENTICATED when user is not signed in", async () => {
    vi.spyOn(accessModule, "authorizePromptsRead").mockResolvedValue({
      ok: false,
      code: "UNAUTHENTICATED",
    })

    const req = new NextRequest("http://localhost/api/resources/crawling-data/jobs/test-id/events")
    const res = await GET(req, { params: Promise.resolve({ id: "test-id" }) })

    expect(res.status).toBe(401)
    const json = await res.json()
    expect(json.error).toBe("UNAUTHENTICATED")
  })

  it("returns 403 FORBIDDEN when user lacks catalog permissions", async () => {
    vi.spyOn(accessModule, "authorizePromptsRead").mockResolvedValue({
      ok: false,
      code: "FORBIDDEN",
    })

    const req = new NextRequest("http://localhost/api/resources/crawling-data/jobs/test-id/events")
    const res = await GET(req, { params: Promise.resolve({ id: "test-id" }) })

    expect(res.status).toBe(403)
    const json = await res.json()
    expect(json.error).toBe("FORBIDDEN")
  })

  it("returns 200 text/event-stream for authorized user and emits initial snapshot", async () => {
    vi.spyOn(accessModule, "authorizePromptsRead").mockResolvedValue({
      ok: true,
      viewer: {
        id: "user-1",
        name: "Test User",
        email: "test@example.com",
        role: "user",
        isAdmin: false,
        banned: false,
        image: null,
        modules: ["resources"],
      },
    })

    const mockBatch: any = {
      id: "batch-live-1",
      mode: "discover_new",
      triggerType: "manual",
      status: "running",
      progress: {
        totalRuns: 1,
        completedRuns: 0,
        activeRuns: 1,
        percent: 50,
        isTerminal: false,
      },
      aggregatedCounters: {
        discoveredCount: 10,
        processedCount: 5,
        createdCount: 5,
        updatedCount: 0,
        unchangedCount: 0,
        needsReviewCount: 0,
        mediaReadyCount: 0,
        mediaPendingCount: 0,
        mediaMissingCount: 0,
        mediaFailedCount: 0,
      },
      sourceRuns: [],
    }

    vi.spyOn(queriesModule, "getCrawlBatchDetail").mockResolvedValue(mockBatch)

    const ac = new AbortController()
    const req = new NextRequest("http://localhost/api/resources/crawling-data/jobs/batch-live-1/events", {
      signal: ac.signal,
    })

    const res = await GET(req, { params: Promise.resolve({ id: "batch-live-1" }) })

    expect(res.status).toBe(200)
    expect(res.headers.get("Content-Type")).toBe("text/event-stream; charset=utf-8")
    expect(res.headers.get("Cache-Control")).toContain("no-cache")

    const reader = res.body?.getReader()
    const decoder = new TextDecoder()
    const firstChunk = await reader?.read()
    const text = decoder.decode(firstChunk?.value)

    expect(text).toContain("event: init")
    expect(text).toContain('"id":"batch-live-1"')
    expect(text).toContain('"status":"running"')

    reader?.releaseLock()
    ac.abort()
  })

  it("immediately emits complete frame if job is already in terminal state", async () => {
    vi.spyOn(accessModule, "authorizePromptsRead").mockResolvedValue({
      ok: true,
      viewer: {
        id: "user-1",
        name: "Test User",
        email: "test@example.com",
        role: "user",
        isAdmin: false,
        banned: false,
        image: null,
        modules: ["resources"],
      },
    })

    const mockFinishedBatch: any = {
      id: "batch-finished",
      mode: "discover_new",
      triggerType: "manual",
      status: "succeeded",
      progress: {
        totalRuns: 1,
        completedRuns: 1,
        activeRuns: 0,
        percent: 100,
        isTerminal: true,
      },
      aggregatedCounters: {
        discoveredCount: 10,
        processedCount: 10,
        createdCount: 10,
        updatedCount: 0,
        unchangedCount: 0,
        needsReviewCount: 0,
        mediaReadyCount: 0,
        mediaPendingCount: 0,
        mediaMissingCount: 0,
        mediaFailedCount: 0,
      },
      sourceRuns: [],
    }

    vi.spyOn(queriesModule, "getCrawlBatchDetail").mockResolvedValue(mockFinishedBatch)

    const ac = new AbortController()
    const req = new NextRequest("http://localhost/api/resources/crawling-data/jobs/batch-finished/events", {
      signal: ac.signal,
    })

    const res = await GET(req, { params: Promise.resolve({ id: "batch-finished" }) })
    expect(res.status).toBe(200)

    const reader = res.body?.getReader()
    const decoder = new TextDecoder()
    let combined = ""
    while (true) {
      const { done, value } = (await reader?.read()) || { done: true }
      if (done) break
      combined += decoder.decode(value)
    }

    expect(combined).toContain("event: init")
    expect(combined).toContain("event: complete")
    expect(combined).toContain('"status":"succeeded"')

    reader?.releaseLock()
    ac.abort()
  })
})
