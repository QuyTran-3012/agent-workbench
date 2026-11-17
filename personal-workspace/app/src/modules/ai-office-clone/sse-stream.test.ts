import { describe, it, expect, vi, beforeEach, afterEach } from "vitest"
import {
  AiOfficeCloneEventHub,
  createAiOfficeCloneSSEStream,
} from "./sse-stream"
import * as eventsModule from "./events"
import type { EventRecord } from "./types"

describe("AI Office Clone SSE Stream & EventHub", () => {
  let hub: AiOfficeCloneEventHub

  beforeEach(() => {
    hub = new AiOfficeCloneEventHub()
  })

  afterEach(() => {
    hub.close()
  })

  it("dispatches notifications to project-specific listeners", () => {
    const listenerA = vi.fn()
    const listenerB = vi.fn()

    const unsubA = hub.subscribeProject("proj-A", listenerA)
    const unsubB = hub.subscribeProject("proj-B", listenerB)

    hub.dispatch({
      id: "10",
      projectId: "proj-A",
      type: "task.created",
    })

    expect(listenerA).toHaveBeenCalledTimes(1)
    expect(listenerA).toHaveBeenCalledWith(
      expect.objectContaining({ id: "10", projectId: "proj-A" })
    )
    expect(listenerB).not.toHaveBeenCalled()

    unsubA()
    unsubB()
  })

  it("creates an SSE stream that replays missed events after Last-Event-ID and deduplicates", async () => {
    const mockEvents: EventRecord[] = [
      {
        id: "101",
        projectId: "proj-1",
        taskId: "task-1",
        type: "task.created",
        payload: { title: "Test Task" },
        createdAt: new Date(),
      },
      {
        id: "102",
        projectId: "proj-1",
        taskId: "task-1",
        type: "task.started",
        payload: { attempt: 1 },
        createdAt: new Date(),
      },
    ]

    const getEventsSpy = vi
      .spyOn(eventsModule, "getEventsAfter")
      .mockResolvedValue(mockEvents)

    const controller = new AbortController()
    const req = new Request("http://localhost/api/ai-office-clone/events?projectId=proj-1", {
      headers: { "last-event-id": "100" },
      signal: controller.signal,
    })

    const response = createAiOfficeCloneSSEStream({
      req,
      projectId: "proj-1",
      lastEventId: "100",
      heartbeatMs: 100_000,
      fallbackPollMs: 100_000,
      hub,
    })

    expect(response.status).toBe(200)
    expect(response.headers.get("Content-Type")).toBe("text/event-stream; charset=utf-8")

    const reader = response.body?.getReader()
    expect(reader).toBeDefined()

    let text = ""
    const decoder = new TextDecoder()
    while (!text.includes("id: 102")) {
      const { value, done } = await reader!.read()
      if (done) break
      text += decoder.decode(value)
    }

    expect(text).toContain("id: 101")
    expect(text).toContain("event: task.created")
    expect(text).toContain("id: 102")
    expect(text).toContain("event: task.started")

    expect(getEventsSpy).toHaveBeenCalledWith("proj-1", BigInt(100), 100, undefined)

    // Abort and ensure clean teardown
    controller.abort()
    await reader!.cancel()
    getEventsSpy.mockRestore()
  })

  it("advances cursor past more than 100 events from other tasks and receives target task event without getting stuck", async () => {
    const otherEvents: EventRecord[] = Array.from({ length: 120 }, (_, i) => ({
      id: String(i + 1),
      projectId: "proj-1",
      taskId: `task-other-${i + 1}`,
      type: "task.updated",
      payload: {},
      createdAt: new Date(),
    }))
    const targetEvent: EventRecord = {
      id: "121",
      projectId: "proj-1",
      taskId: "task-target",
      type: "task.completed",
      payload: { done: true },
      createdAt: new Date(),
    }
    const allDbEvents = [...otherEvents, targetEvent]

    // Real DB behavior simulation: filters by taskId in DB query
    const getEventsSpy = vi
      .spyOn(eventsModule, "getEventsAfter")
      .mockImplementation(async (_proj, afterId, limit = 100, filterTaskId) => {
        let filtered = allDbEvents
        if (filterTaskId) {
          filtered = filtered.filter((e) => e.taskId === filterTaskId)
        }
        if (afterId !== null && afterId !== undefined) {
          filtered = filtered.filter((e) => BigInt(e.id) > BigInt(afterId))
        }
        return filtered.slice(0, limit)
      })

    const controller = new AbortController()
    const req = new Request("http://localhost/api/ai-office-clone/events?projectId=proj-1&taskId=task-target", {
      signal: controller.signal,
    })

    const response = createAiOfficeCloneSSEStream({
      req,
      projectId: "proj-1",
      taskId: "task-target",
      heartbeatMs: 100_000,
      fallbackPollMs: 100_000,
      hub,
    })

    expect(response.status).toBe(200)
    const reader = response.body?.getReader()
    expect(reader).toBeDefined()

    let text = ""
    const decoder = new TextDecoder()
    while (!text.includes("id: 121")) {
      const { value, done } = await reader!.read()
      if (done) break
      text += decoder.decode(value)
    }

    expect(text).toContain("id: 121")
    expect(text).toContain("event: task.completed")
    expect(getEventsSpy).toHaveBeenCalledWith("proj-1", null, 100, "task-target")

    controller.abort()
    await reader!.cancel()
    getEventsSpy.mockRestore()
  })

  it("filters live events strictly by requested project", async () => {
    const getEventsSpy = vi
      .spyOn(eventsModule, "getEventsAfter")
      .mockResolvedValue([])

    const controller = new AbortController()
    const req = new Request("http://localhost/api/ai-office-clone/events?projectId=proj-target", {
      signal: controller.signal,
    })

    const response = createAiOfficeCloneSSEStream({
      req,
      projectId: "proj-target",
      hub,
    })
    expect(response.status).toBe(200)

    // Dispatch event for a different project
    hub.dispatch({
      id: "999",
      projectId: "proj-other",
      type: "task.completed",
    })

    // getEventsSpy should only have been called for initial replay, not triggered by proj-other notification
    expect(getEventsSpy).toHaveBeenCalledTimes(1)
    expect(getEventsSpy).toHaveBeenCalledWith("proj-target", null, 100, undefined)

    controller.abort()
    getEventsSpy.mockRestore()
  })
})
