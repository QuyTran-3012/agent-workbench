import { afterEach, describe, expect, it, vi } from "vitest"
import { runAllStore } from "./run-all-store"
import type { PlanTaskItem } from "./run-all-plan"

function deferred<T>() {
  let resolve!: (value: T) => void
  let reject!: (reason?: unknown) => void
  const promise = new Promise<T>((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}

describe("runAllStore", () => {
  afterEach(() => {
    runAllStore.stop("plan-a")
    runAllStore.stop("plan-b")
    runAllStore.stop("plan-ctx")
    runAllStore.stop("plan-dup")
    runAllStore.stop("plan-unload")
    vi.unstubAllGlobals()
  })

  it("tracks running state, message, tasks, and stops via AbortController", async () => {
    const task: PlanTaskItem = {
      id: "t1",
      key: "TASK-1",
      title: "Task 1",
      phase: "implementation",
      assignedRole: "developer",
      priority: "high",
      state: "APPROVED",
      version: 1,
    }
    const pendingFetch = deferred<Response>()
    let capturedSignal: AbortSignal | undefined

    const mockFetch = vi.fn((_url: RequestInfo | URL, init?: RequestInit) => {
      capturedSignal = init?.signal ?? undefined
      return pendingFetch.promise
    })

    const notifications: number[] = []
    const unsubscribe = runAllStore.subscribe(() => {
      notifications.push(notifications.length + 1)
    })

    const runPromise = runAllStore.start("plan-a", {
      fetchImpl: mockFetch as unknown as typeof fetch,
      intervalMs: 0,
    })

    expect(runAllStore.getSnapshot("plan-a").running).toBe(true)
    expect(runAllStore.getSnapshot("plan-a").controller).not.toBeNull()
    expect(runAllStore.getRunningPlanIdSnapshot()).toBe("plan-a")
    expect(capturedSignal?.aborted).toBe(false)

    // Stop aborts controller and notifies immediately
    runAllStore.stop("plan-a")
    expect(capturedSignal?.aborted).toBe(true)
    expect(runAllStore.getSnapshot("plan-a").running).toBe(false)
    expect(runAllStore.getSnapshot("plan-a").controller).toBeNull()
    expect(runAllStore.getRunningPlanIdSnapshot()).toBeNull()
    expect(notifications.length).toBeGreaterThan(0)

    pendingFetch.resolve({
      ok: true,
      json: async () => ({ ok: true, data: { status: "active", tasks: [task] } }),
    } as Response)
    await runPromise
    unsubscribe()
  })

  it("keeps running after subscribers unsubscribe and re-subscribe (context change)", async () => {
    const pendingFetch = deferred<Response>()
    let capturedSignal: AbortSignal | undefined
    const mockFetch = vi.fn((_url: RequestInfo | URL, init?: RequestInit) => {
      capturedSignal = init?.signal ?? undefined
      return pendingFetch.promise
    })

    const unsub1 = runAllStore.subscribe(() => {})
    const runPromise = runAllStore.start("plan-ctx", {
      fetchImpl: mockFetch as unknown as typeof fetch,
      intervalMs: 0,
    })

    // Simulate switching away from request context (component unmounts & unsubscribes)
    unsub1()

    expect(capturedSignal?.aborted).toBe(false)
    expect(runAllStore.getSnapshot("plan-ctx").running).toBe(true)
    expect(runAllStore.getSnapshot("plan-ctx").message).toContain("Đang chạy plan")

    // Simulate switching back to request context (re-subscribes)
    const unsub2 = runAllStore.subscribe(() => {})
    expect(runAllStore.getSnapshot("plan-ctx").running).toBe(true)

    runAllStore.stop("plan-ctx")
    pendingFetch.resolve({
      ok: true,
      json: async () => ({ ok: true, data: { status: "active", tasks: [] } }),
    } as Response)
    await runPromise
    unsub2()
  })

  it("ignores a second start for the same plan while already running", async () => {
    const pendingFetch = deferred<Response>()
    const mockFetch = vi.fn(() => pendingFetch.promise)
    const secondFetch = vi.fn()

    const p1 = runAllStore.start("plan-dup", {
      fetchImpl: mockFetch as unknown as typeof fetch,
      intervalMs: 0,
    })
    const p2 = runAllStore.start("plan-dup", {
      fetchImpl: secondFetch as unknown as typeof fetch,
      intervalMs: 0,
    })

    await p2
    expect(mockFetch).toHaveBeenCalledTimes(1)
    expect(secondFetch).not.toHaveBeenCalled()

    runAllStore.stop("plan-dup")
    pendingFetch.resolve({
      ok: true,
      json: async () => ({ ok: true, data: { status: "active", tasks: [] } }),
    } as Response)
    await p1
  })

  it("aborts active run-all controllers on window beforeunload", async () => {
    const listeners = new Map<string, EventListener>()
    vi.stubGlobal("window", {
      addEventListener: (type: string, fn: EventListener) => {
        listeners.set(type, fn)
      },
    })

    const pendingFetch = deferred<Response>()
    let capturedSignal: AbortSignal | undefined
    const mockFetch = vi.fn((_url: RequestInfo | URL, init?: RequestInit) => {
      capturedSignal = init?.signal ?? undefined
      return pendingFetch.promise
    })

    const p = runAllStore.start("plan-unload", {
      fetchImpl: mockFetch as unknown as typeof fetch,
      intervalMs: 0,
    })

    expect(capturedSignal?.aborted).toBe(false)
    const beforeUnload = listeners.get("beforeunload")
    expect(beforeUnload).toBeDefined()
    beforeUnload?.(new Event("beforeunload"))

    expect(capturedSignal?.aborted).toBe(true)
    expect(runAllStore.getSnapshot("plan-unload").running).toBe(false)

    pendingFetch.resolve({
      ok: true,
      json: async () => ({ ok: true, data: { status: "active", tasks: [] } }),
    } as Response)
    await p
  })
})
