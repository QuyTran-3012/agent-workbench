import React, { act } from "react"
import { createRoot } from "react-dom/client"
import { renderToString } from "react-dom/server"
import { describe, expect, it, vi, beforeEach, afterEach } from "vitest"
import { WorkerStatusCard } from "./worker-status-card"

const mockRefresh = vi.fn()
vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: vi.fn(),
    refresh: mockRefresh,
  }),
}))

describe("WorkerStatusCard Component", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it("renders idle worker state in Vietnamese and English", () => {
    const viHtml = renderToString(
      <WorkerStatusCard
        status="idle"
        activeRunsCount={0}
        heartbeatAt="2026-11-14T10:00:00.000Z"
        workerId="prompts-worker-1"
        isVi={true}
        isAdmin={true}
      />
    )
    expect(viHtml).toContain("Sẵn sàng")
    expect(viHtml).toContain("Worker crawler đang chờ tác vụ mới")
    expect(viHtml).toContain("prompts-worker-1")

    const enHtml = renderToString(
      <WorkerStatusCard
        status="idle"
        activeRunsCount={0}
        heartbeatAt="2026-11-14T10:00:00.000Z"
        workerId="prompts-worker-1"
        isVi={false}
        isAdmin={true}
      />
    )
    expect(enHtml).toContain("Idle / Ready")
    expect(enHtml).toContain("Crawler worker is online and standby")
  })

  it("Problem 2: renders pure idle standby description without misleading stale subtraction claim", () => {
    const viHtml = renderToString(
      <WorkerStatusCard
        status="idle"
        activeRunsCount={0}
        staleRunsCount={3}
        heartbeatAt="2026-11-14T10:00:00.000Z"
        workerId="prompts-worker-idle"
        isVi={true}
        isAdmin={true}
      />
    )
    expect(viHtml).toContain("Sẵn sàng")
    expect(viHtml).toContain("Worker crawler đang chờ tác vụ mới")
    expect(viHtml).not.toContain("chờ dọn")

    const enHtml = renderToString(
      <WorkerStatusCard
        status="idle"
        activeRunsCount={0}
        staleRunsCount={2}
        heartbeatAt="2026-11-14T10:00:00.000Z"
        workerId="prompts-worker-idle"
        isVi={false}
        isAdmin={true}
      />
    )
    expect(enHtml).toContain("Idle / Ready")
    expect(enHtml).toContain("Crawler worker is online and standby")
    expect(enHtml).not.toContain("awaiting reap")
  })

  it("renders active running worker with task counts", () => {
    const viHtml = renderToString(
      <WorkerStatusCard
        status="running"
        activeRunsCount={3}
        heartbeatAt="2026-11-14T10:00:00.000Z"
        workerId="prompts-worker-running"
        isVi={true}
        isAdmin={true}
      />
    )
    expect(viHtml).toContain("Đang xử lý")
    expect(viHtml).toContain("Đang có 3 tác vụ crawl đang chạy")
    expect(viHtml).toContain("prompts-worker-running")

    const enHtml = renderToString(
      <WorkerStatusCard
        status="running"
        activeRunsCount={2}
        heartbeatAt="2026-11-14T10:00:00.000Z"
        workerId="prompts-worker-running"
        isVi={false}
        isAdmin={true}
      />
    )
    expect(enHtml).toContain("Running")
    expect(enHtml).toContain("2 crawl task(s) actively running")
  })

  it("renders multiple online workers indicator when aliveWorkersCount > 1", () => {
    const viHtml = renderToString(
      <WorkerStatusCard
        status="running"
        activeRunsCount={2}
        aliveWorkersCount={3}
        heartbeatAt="2026-11-14T10:00:00.000Z"
        workerId="prompts-worker-primary"
        isVi={true}
        isAdmin={true}
      />
    )
    expect(viHtml).toContain("3 workers trực tuyến")

    const enHtml = renderToString(
      <WorkerStatusCard
        status="idle"
        activeRunsCount={0}
        aliveWorkersCount={2}
        heartbeatAt="2026-11-14T10:00:00.000Z"
        workerId="prompts-worker-primary"
        isVi={false}
        isAdmin={true}
      />
    )
    expect(enHtml).toContain("2 online workers")
  })

  it("renders offline worker when process is dead", () => {
    const viHtml = renderToString(
      <WorkerStatusCard
        status="offline"
        activeRunsCount={0}
        heartbeatAt={null}
        workerId={null}
        isVi={true}
        isAdmin={true}
      />
    )
    expect(viHtml).toContain("Ngoại tuyến")
    expect(viHtml).toContain("Chưa phát hiện tín hiệu heartbeat từ background worker gần đây")
    expect(viHtml).toContain("Chưa có tín hiệu heartbeat")
  })

  it("renders offline status for dead worker with previous job records", () => {
    const viHtml = renderToString(
      <WorkerStatusCard
        status="offline"
        activeRunsCount={0}
        heartbeatAt="2026-11-14T08:00:00.000Z"
        workerId="prompts-worker-crashed"
        isVi={true}
        isAdmin={true}
      />
    )
    expect(viHtml).toContain("Ngoại tuyến")
    expect(viHtml).toContain("Chưa phát hiện tín hiệu heartbeat từ background worker gần đây")
    expect(viHtml).toContain("prompts-worker-crashed")

    const enHtml = renderToString(
      <WorkerStatusCard
        status="offline"
        activeRunsCount={0}
        heartbeatAt="2026-11-14T08:00:00.000Z"
        workerId="prompts-worker-crashed"
        isVi={false}
        isAdmin={true}
      />
    )
    expect(enHtml).toContain("Offline")
    expect(enHtml).toContain("No recent worker heartbeat detected")
  })

  it("shows workerId to admin but hides workerId from non-admin readers", () => {
    const adminHtml = renderToString(
      <WorkerStatusCard
        status="idle"
        activeRunsCount={0}
        heartbeatAt="2026-11-14T10:00:00.000Z"
        workerId="internal-secret-worker-id"
        isVi={true}
        isAdmin={true}
      />
    )
    expect(adminHtml).toContain("Worker ID:")
    expect(adminHtml).toContain("internal-secret-worker-id")

    const readerHtml = renderToString(
      <WorkerStatusCard
        status="idle"
        activeRunsCount={0}
        heartbeatAt="2026-11-14T10:00:00.000Z"
        workerId="internal-secret-worker-id"
        isVi={true}
        isAdmin={false}
      />
    )
    expect(readerHtml).not.toContain("Worker ID:")
    expect(readerHtml).not.toContain("internal-secret-worker-id")
  })

  it("Problem 3: mounts real WorkerStatusCard component, triggers router.refresh periodically, pauses when tab is hidden, and cleans up timer on unmount", () => {
    (globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true

    class MockElement {
      nodeType = 1
      tagName: string
      style = {}
      children: unknown[] = []
      ownerDocument: unknown
      constructor(tag: string, ownerDoc: unknown) {
        this.tagName = tag ? tag.toUpperCase() : "DIV"
        this.ownerDocument = ownerDoc
      }
      setAttribute() {}
      removeAttribute() {}
      appendChild(c: unknown) {
        this.children.push(c)
        return c
      }
      removeChild(c: unknown) {
        this.children = this.children.filter((x) => x !== c)
        return c
      }
      insertBefore(newChild: unknown, refNode: unknown) {
        const idx = this.children.indexOf(refNode)
        if (idx !== -1) {
          this.children.splice(idx, 0, newChild)
        } else {
          this.children.push(newChild)
        }
        return newChild
      }
      replaceChild(newChild: unknown, oldChild: unknown) {
        const idx = this.children.indexOf(oldChild)
        if (idx !== -1) {
          this.children[idx] = newChild
        }
        return newChild
      }
      addEventListener() {}
      removeEventListener() {}
    }

    class MockHTMLElement extends MockElement {}
    ;(globalThis as unknown as { Node: unknown }).Node = MockElement
    ;(globalThis as unknown as { Element: unknown }).Element = MockElement
    ;(globalThis as unknown as { HTMLElement: unknown }).HTMLElement = MockHTMLElement

    let currentVisibilityState: DocumentVisibilityState = "visible"
    const mockDoc = {
      nodeType: 9,
      createElement: (tag: string) => new MockHTMLElement(tag, mockDoc),
      createElementNS: (_ns: string, tag: string) => new MockElement(tag, mockDoc),
      createTextNode: (text: string) => ({
        nodeType: 3,
        nodeValue: text,
        ownerDocument: mockDoc,
      }),
      addEventListener: () => {},
      removeEventListener: () => {},
      activeElement: null,
      defaultView: globalThis,
      get visibilityState() {
        return currentVisibilityState
      },
    }

    ;(globalThis as unknown as { document: unknown }).document = mockDoc
    ;(globalThis as unknown as { window: unknown }).window = globalThis
    ;(globalThis as unknown as { HTMLIFrameElement: unknown }).HTMLIFrameElement = class {}
    ;(globalThis as unknown as { SVGElement: unknown }).SVGElement = class extends MockElement {}

    const container = mockDoc.createElement("div")
    const root = createRoot(container as unknown as HTMLElement)

    // 1. Mount actual WorkerStatusCard component with 100ms refresh interval
    act(() => {
      root.render(
        <WorkerStatusCard
          status="idle"
          activeRunsCount={0}
          isVi={true}
          autoRefreshIntervalMs={100}
        />
      )
    })

    expect(mockRefresh).not.toHaveBeenCalled()

    // 2. Advance 100ms -> router.refresh must be called once
    act(() => {
      vi.advanceTimersByTime(100)
    })
    expect(mockRefresh).toHaveBeenCalledTimes(1)

    // 3. Advance another 100ms -> router.refresh called twice
    act(() => {
      vi.advanceTimersByTime(100)
    })
    expect(mockRefresh).toHaveBeenCalledTimes(2)

    // 4. Switch tab to hidden -> router.refresh should NOT be called while hidden
    currentVisibilityState = "hidden"
    act(() => {
      vi.advanceTimersByTime(300)
    })
    expect(mockRefresh).toHaveBeenCalledTimes(2)

    // 5. Restore tab visibility -> router.refresh resumes calling
    currentVisibilityState = "visible"
    act(() => {
      vi.advanceTimersByTime(100)
    })
    expect(mockRefresh).toHaveBeenCalledTimes(3)

    // 6. Unmount component -> verify timer cleanup, no further calls
    act(() => {
      root.unmount()
    })
    act(() => {
      vi.advanceTimersByTime(500)
    })
    expect(mockRefresh).toHaveBeenCalledTimes(3)
  })
})
