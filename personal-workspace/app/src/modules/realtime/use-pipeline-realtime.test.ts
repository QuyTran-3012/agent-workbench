import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import React from "react"
import { usePipelineRealtime } from "./use-pipeline-realtime"

type MockEvent = { data: string }

class MockEventSource {
  static instances: MockEventSource[] = []
  url: string
  readyState: number = 0 // 0 = CONNECTING, 1 = OPEN, 2 = CLOSED
  onopen: (() => void) | null = null
  onerror: (() => void) | null = null
  private listeners: Map<string, ((ev: MockEvent) => void)[]> = new Map()

  constructor(url: string) {
    this.url = url
    MockEventSource.instances.push(this)
  }

  addEventListener(type: string, listener: (ev: MockEvent) => void) {
    if (!this.listeners.has(type)) {
      this.listeners.set(type, [])
    }
    this.listeners.get(type)!.push(listener)
  }

  removeEventListener(type: string, listener: (ev: MockEvent) => void) {
    const list = this.listeners.get(type)
    if (list) {
      this.listeners.set(
        type,
        list.filter((l) => l !== listener)
      )
    }
  }

  emit(type: string, data: unknown) {
    const list = this.listeners.get(type) || []
    for (const listener of list) {
      listener({ data: typeof data === "string" ? data : JSON.stringify(data) })
    }
  }

  simulateOpen() {
    this.readyState = 1
    this.onopen?.()
  }

  simulateError() {
    this.readyState = 2
    this.onerror?.()
  }

  close = vi.fn(() => {
    this.readyState = 2
  })
}

function createHookRunner<TProps, TResult>(
  hook: (props: TProps) => TResult,
  initialProps: TProps
) {
  const states: unknown[] = []
  const refs: Array<{ current: unknown }> = []
  const effects: Array<{ deps?: unknown[]; cleanup?: (() => void) | null }> = []
  let currentResult: TResult
  let currentProps = initialProps
  let isRendering = false
  let isRunningEffects = false
  let pendingRender = false

  const reactInternals = (
    React as unknown as {
      __CLIENT_INTERNALS_DO_NOT_USE_OR_WARN_USERS_THEY_CANNOT_UPGRADE: {
        H: unknown
      }
    }
  ).__CLIENT_INTERNALS_DO_NOT_USE_OR_WARN_USERS_THEY_CANNOT_UPGRADE

  function render() {
    if (isRendering || isRunningEffects) {
      pendingRender = true
      return
    }
    isRendering = true
    let stateIndex = 0
    let refIndex = 0
    let effectIndex = 0

    const effectsToRun: Array<{
      idx: number
      effect: () => void | (() => void)
      deps?: unknown[]
      prevCleanup?: (() => void) | null
    }> = []

    const prevDispatcher = reactInternals.H
    reactInternals.H = {
      useState: (init: unknown) => {
        const idx = stateIndex++
        if (states.length <= idx) {
          states[idx] = typeof init === "function" ? (init as () => unknown)() : init
        }
        const setState = (newVal: unknown) => {
          const next =
            typeof newVal === "function"
              ? (newVal as (prev: unknown) => unknown)(states[idx])
              : newVal
          if (states[idx] !== next) {
            states[idx] = next
            if (isRendering || isRunningEffects) {
              pendingRender = true
            } else {
              render()
            }
          }
        }
        return [states[idx], setState]
      },

      useRef: (init: unknown) => {
        const idx = refIndex++
        if (refs.length <= idx) {
          refs[idx] = { current: init }
        }
        return refs[idx]
      },

      useCallback: <F>(fn: F) => fn,

      useEffect: (effect: () => void | (() => void), deps?: unknown[]) => {
        const idx = effectIndex++
        const prev = effects[idx]
        const hasChanged = !prev || !deps || deps.some((d, i) => d !== prev.deps?.[i])
        if (hasChanged) {
          effectsToRun.push({ idx, effect, deps, prevCleanup: prev?.cleanup })
        }
      },
    }

    try {
      currentResult = hook(currentProps)
    } finally {
      reactInternals.H = prevDispatcher
      isRendering = false
    }

    isRunningEffects = true
    try {
      for (const { idx, effect, deps, prevCleanup } of effectsToRun) {
        if (prevCleanup) {
          try {
            prevCleanup()
          } catch {
            // ignore
          }
        }
        const cleanup = effect()
        effects[idx] = { deps, cleanup: typeof cleanup === "function" ? cleanup : null }
      }
    } finally {
      isRunningEffects = false
    }

    if (pendingRender) {
      pendingRender = false
      render()
    }

    return currentResult
  }

  function setProps(newProps: TProps) {
    currentProps = newProps
    return render()
  }

  function unmount() {
    for (const eff of effects) {
      if (eff && eff.cleanup) {
        try {
          eff.cleanup()
        } catch {
          // ignore
        }
      }
    }
  }

  render()
  return {
    get current() {
      return currentResult
    },
    setProps,
    unmount,
  }
}

describe("usePipelineRealtime Hook", () => {
  beforeEach(() => {
    MockEventSource.instances = []
    ;(globalThis as unknown as { EventSource: unknown }).EventSource = MockEventSource
  })

  afterEach(() => {
    delete (globalThis as unknown as { EventSource?: unknown }).EventSource
  })

  it("starts in connecting status and creates EventSource for active batch", () => {
    type TestData = { id: string; status: string; isDone: boolean }
    const runner = createHookRunner(usePipelineRealtime<TestData>, {
      endpoint: "/api/events/test-1",
      initialData: { id: "test-1", status: "running", isDone: false },
      isTerminal: (d) => d.isDone,
    })

    expect(runner.current.status).toBe("connecting")
    expect(MockEventSource.instances.length).toBe(1)
    expect(MockEventSource.instances[0].url).toBe("/api/events/test-1")

    // Open connection
    MockEventSource.instances[0].simulateOpen()
    expect(runner.current.status).toBe("connected")

    runner.unmount()
    expect(MockEventSource.instances[0].close).toHaveBeenCalled()
  })

  it("starts in completed status and skips EventSource if initialData is already terminal", () => {
    type TestData = { id: string; status: string; isDone: boolean }
    const runner = createHookRunner(usePipelineRealtime<TestData>, {
      endpoint: "/api/events/test-done",
      initialData: { id: "test-done", status: "succeeded", isDone: true },
      isTerminal: (d) => d.isDone,
    })

    expect(runner.current.status).toBe("completed")
    expect(MockEventSource.instances.length).toBe(0)
    runner.unmount()
  })

  it("handles batch retry: transitions from terminal state to active when initialData updates", () => {
    type TestData = { id: string; status: string; isDone: boolean }
    const runner = createHookRunner(usePipelineRealtime<TestData>, {
      endpoint: "/api/events/test-retry",
      initialData: { id: "test-retry", status: "failed", isDone: true },
      isTerminal: (d) => d.isDone,
    })

    expect(runner.current.status).toBe("completed")
    expect(MockEventSource.instances.length).toBe(0)

    // User retries batch: parent passes fresh initialData (status: queued, isDone: false)
    runner.setProps({
      endpoint: "/api/events/test-retry",
      initialData: { id: "test-retry", status: "queued", isDone: false },
      isTerminal: (d) => d.isDone,
    })

    // Hook must update data, set status to connecting, and open EventSource!
    expect(runner.current.data.status).toBe("queued")
    expect(runner.current.status).toBe("connecting")
    expect(MockEventSource.instances.length).toBe(1)

    runner.unmount()
  })

  it("allows manual reconnect from terminal state without browser reload", () => {
    type TestData = { id: string; status: string; isDone: boolean }
    const runner = createHookRunner(usePipelineRealtime<TestData>, {
      endpoint: "/api/events/test-reconnect",
      initialData: { id: "test-reconnect", status: "succeeded", isDone: true },
      isTerminal: (d) => d.isDone,
    })

    expect(runner.current.status).toBe("completed")
    expect(MockEventSource.instances.length).toBe(0)

    // Call reconnect()
    runner.current.reconnect()

    expect(runner.current.status).toBe("connecting")
    expect(MockEventSource.instances.length).toBe(1)
    expect(MockEventSource.instances[0].url).toBe("/api/events/test-reconnect")

    // EventSource connects and receives active state from server
    MockEventSource.instances[0].simulateOpen()
    MockEventSource.instances[0].emit("init", {
      id: "test-reconnect",
      status: "running",
      isDone: false,
    })

    expect(runner.current.status).toBe("connected")
    expect(runner.current.data.status).toBe("running")

    runner.unmount()
  })

  it("updates data on init and update events and terminates on complete", () => {
    type TestData = { id: string; count: number; isDone: boolean }
    const onUpdate = vi.fn()
    const onComplete = vi.fn()

    const runner = createHookRunner(usePipelineRealtime<TestData>, {
      endpoint: "/api/events/test-stream",
      initialData: { id: "test-stream", count: 0, isDone: false },
      isTerminal: (d) => d.isDone,
      onUpdate,
      onComplete,
    })

    const es = MockEventSource.instances[0]
    es.simulateOpen()

    // Receive init event
    es.emit("init", { id: "test-stream", count: 1, isDone: false })
    expect(runner.current.data.count).toBe(1)
    expect(onUpdate).toHaveBeenCalledWith({ id: "test-stream", count: 1, isDone: false })

    // Receive update event
    es.emit("update", { id: "test-stream", count: 2, isDone: false })
    expect(runner.current.data.count).toBe(2)

    // Receive complete event
    es.emit("complete", { id: "test-stream", count: 3, isDone: true })
    expect(runner.current.data.count).toBe(3)
    expect(runner.current.status).toBe("completed")
    expect(onComplete).toHaveBeenCalledWith({ id: "test-stream", count: 3, isDone: true })
    expect(es.close).toHaveBeenCalled()

    runner.unmount()
  })

  it("does not cause render loops or state thrashing when initialData reference changes while receiving SSE updates", () => {
    type TestData = { id: string; count: number; isDone: boolean }
    const runner = createHookRunner(usePipelineRealtime<TestData>, {
      endpoint: "/api/events/test-loop",
      initialData: { id: "test-loop", count: 0, isDone: false },
      isTerminal: (d) => d.isDone,
    })

    const es = MockEventSource.instances[0]
    es.simulateOpen()

    // Receive SSE frame updating count to 10
    es.emit("update", { id: "test-loop", count: 10, isDone: false })
    expect(runner.current.data.count).toBe(10)

    // Simulate parent re-rendering and passing a brand-new object reference for initialData with stale count: 0
    runner.setProps({
      endpoint: "/api/events/test-loop",
      initialData: { id: "test-loop", count: 0, isDone: false },
      isTerminal: (d) => d.isDone,
    })

    // Hook must preserve the active SSE data (10) and NOT revert back to stale initialData (0)
    expect(runner.current.data.count).toBe(10)

    // Receive another SSE frame updating count to 20
    es.emit("update", { id: "test-loop", count: 20, isDone: false })
    expect(runner.current.data.count).toBe(20)

    runner.unmount()
  })
})
