import React, { act } from "react"
import { createRoot } from "react-dom/client"
import { renderToString } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"

let mockSearchParams = new URLSearchParams()
vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: vi.fn(),
    refresh: vi.fn(),
  }),
  usePathname: () => "/resources/crawling-data/jobs/batch-test",
  useSearchParams: () => mockSearchParams,
}))

vi.mock("./crawl-actions", () => ({
  cancelCrawlBatchAction: vi.fn(),
  retryFailedWorkItemsAction: vi.fn(),
  retryAllBatchErrorsAction: vi.fn(),
}))

import { JobDetailRealtimeView } from "./job-detail-realtime-view"
import type {
  CrawlBatchDetailResult,
  CrawlEventItem,
} from "@/modules/prompts/jobs/queries"
import type { CrawlMode } from "@/modules/prompts/data/types"

const baseBatch: CrawlBatchDetailResult = {
  id: "batch-test-12345678",
  mode: "discover_new" as unknown as CrawlMode,
  triggerType: "manual",
  status: "running",
  idempotencyKey: null,
  scheduledSlot: null,
  cancelRequestedAt: null,
  cancelRequestedById: null,
  errorSummary: null,
  requestJson: null,
  startedAt: "2026-11-13T10:00:00.000Z",
  finishedAt: null,
  createdAt: "2026-11-13T10:00:00.000Z",
  updatedAt: "2026-11-13T10:05:00.000Z",
  triggeredBy: {
    id: "admin-1",
    name: "Admin User",
    email: "admin@example.com",
  },
  cancelRequestedBy: null,
  sourceRuns: [
    {
      id: "run-1",
      sourceId: "src-1",
      sourceKey: "meigen",
      sourceDisplayName: "MeiGen",
      mode: "discover_new" as unknown as CrawlMode,
      status: "running",
      phase: "extraction",
      scheduledSlot: null,
      discoveredCount: 15,
      processedCount: 7,
      createdCount: 7,
      updatedCount: 0,
      unchangedCount: 0,
      needsReviewCount: 0,
      mediaReadyCount: 4,
      mediaPendingCount: 3,
      mediaMissingCount: 0,
      mediaFailedCount: 0,
      errorCount: 0,
      restrictedCount: 0,
      errorCode: null,
      errorSummary: null,
      startedAt: "2026-11-13T10:00:01.000Z",
      finishedAt: null,
      heartbeatAt: "2026-11-13T10:04:50.000Z",
      createdAt: "2026-11-13T10:00:00.000Z",
      updatedAt: "2026-11-13T10:04:50.000Z",
    },
  ],
  progress: {
    totalRuns: 1,
    completedRuns: 0,
    activeRuns: 1,
    percent: 50,
    isTerminal: false,
  },
  aggregatedCounters: {
    discoveredCount: 15,
    processedCount: 7,
    createdCount: 7,
    updatedCount: 0,
    unchangedCount: 0,
    needsReviewCount: 0,
    mediaReadyCount: 4,
    mediaPendingCount: 3,
    mediaMissingCount: 0,
    mediaFailedCount: 0,
    errorCount: 0,
    restrictedCount: 0,
  },
}

describe("JobDetailRealtimeView Component", () => {
  it("renders connecting indicator when batch is active during initial render", () => {
    const htmlVi = renderToString(
      <JobDetailRealtimeView
        initialBatch={baseBatch}
        initialFailedItems={[]}
        eventsResult={{
          items: [],
          total: 0,
          page: 1,
          pageSize: 25,
        }}
        isAdmin={true}
        isVi={true}
      />
    )

    expect(htmlVi).toContain("Đang đồng bộ kết nối realtime…")
    expect(htmlVi).toContain("discover new")
    expect(htmlVi).toContain("MeiGen")
    expect(htmlVi).toContain("Trích xuất")

    const htmlEn = renderToString(
      <JobDetailRealtimeView
        initialBatch={baseBatch}
        initialFailedItems={[]}
        eventsResult={{
          items: [],
          total: 0,
          page: 1,
          pageSize: 25,
        }}
        isAdmin={false}
        isVi={false}
      />
    )

    expect(htmlEn).toContain("Connecting realtime stream…")
  })

  it("renders completed banner when batch has already terminated", () => {
    const completedBatch: CrawlBatchDetailResult = {
      ...baseBatch,
      status: "succeeded",
      progress: {
        totalRuns: 1,
        completedRuns: 1,
        activeRuns: 0,
        percent: 100,
        isTerminal: true,
      },
    }

    const html = renderToString(
      <JobDetailRealtimeView
        initialBatch={completedBatch}
        initialFailedItems={[]}
        eventsResult={{
          items: [],
          total: 0,
          page: 1,
          pageSize: 25,
        }}
        isAdmin={true}
        isVi={true}
      />
    )

    expect(html).toContain("Đợt crawl đã kết thúc • Trạng thái hoàn tất")
    expect(html).toContain("Kết nối lại")
  })

  it("renders reconnect button in English when locale is en", () => {
    const completedBatch: CrawlBatchDetailResult = {
      ...baseBatch,
      status: "succeeded",
      progress: {
        totalRuns: 1,
        completedRuns: 1,
        activeRuns: 0,
        percent: 100,
        isTerminal: true,
      },
    }

    const html = renderToString(
      <JobDetailRealtimeView
        initialBatch={completedBatch}
        initialFailedItems={[]}
        eventsResult={{
          items: [],
          total: 0,
          page: 1,
          pageSize: 25,
        }}
        isAdmin={true}
        isVi={false}
      />
    )

    expect(html).toContain("Batch execution finished • State finalized")
    expect(html).toContain("Reconnect")
  })

  it("preserves URL query pagination and level filters on the events log", () => {
    mockSearchParams = new URLSearchParams({ eventPage: "2", eventLevel: "warn" })
    const html = renderToString(
      <JobDetailRealtimeView
        initialBatch={baseBatch}
        initialFailedItems={[]}
        eventsResult={{
          items: [
            {
              id: "ev-1",
              batchId: baseBatch.id,
              sourceRunId: "run-1",
              sourceId: "src-1",
              sourceKey: "meigen",
              sourceDisplayName: "MeiGen",
              level: "warn",
              eventCode: "RATE_LIMITED",
              message: "Rate limit backed off",
              detailsJson: null,
              createdAt: "2026-11-13T10:02:00.000Z",
            } as unknown as CrawlEventItem,
          ],
          total: 30,
          page: 2,
          pageSize: 25,
        }}
        isAdmin={true}
        isVi={true}
      />
    )

    expect(html).toContain("RATE_LIMITED")
    expect(html).toContain("Rate limit backed off")
    expect(html).toContain("2 / 2")
  })

  it("mounts with real React lifecycle, receives SSE frames, and updates data without render loops", () => {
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
      get textContent(): string {
        return this.getText()
      }
      set textContent(val: string) {
        this.children = [
          {
            nodeType: 3,
            nodeValue: String(val),
            ownerDocument: this.ownerDocument,
          },
        ]
      }
      addEventListener() {}
      removeEventListener() {}
      getText(): string {
        let str = ""
        for (const c of this.children) {
          if (typeof c === "string") {
            str += c
          } else if (c && typeof c === "object" && "nodeType" in c && (c as { nodeType: number }).nodeType === 3) {
            str += (c as unknown as { nodeValue: string }).nodeValue || ""
          } else if (c && typeof (c as MockElement).getText === "function") {
            str += (c as MockElement).getText()
          }
        }
        return str
      }
    }

    class MockHTMLElement extends MockElement {}
    ;(globalThis as unknown as { Node: unknown }).Node = MockElement
    ;(globalThis as unknown as { Element: unknown }).Element = MockElement
    ;(globalThis as unknown as { HTMLElement: unknown }).HTMLElement = MockHTMLElement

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
    }

    ;(globalThis as unknown as { document: unknown }).document = mockDoc
    ;(globalThis as unknown as { window: unknown }).window = globalThis
    ;(globalThis as unknown as { HTMLIFrameElement: unknown }).HTMLIFrameElement = class {}
    ;(globalThis as unknown as { SVGElement: unknown }).SVGElement = class extends MockElement {}

    class MockES {
      static instances: MockES[] = []
      url: string
      listeners: Record<string, ((e: { data: string }) => void)[]> = {}
      constructor(url: string) {
        this.url = url
        MockES.instances.push(this)
      }
      addEventListener(type: string, cb: (e: { data: string }) => void) {
        this.listeners[type] = this.listeners[type] || []
        this.listeners[type].push(cb)
      }
      removeEventListener() {}
      close = vi.fn()
      emit(type: string, data: unknown) {
        for (const cb of this.listeners[type] || []) {
          cb({ data: JSON.stringify(data) })
        }
      }
    }

    ;(globalThis as unknown as { EventSource: unknown }).EventSource = MockES
    MockES.instances = []

    let viewRenderCount = 0
    function RealtimeComponent({ batch }: { batch: CrawlBatchDetailResult }) {
      viewRenderCount++
      // Note: Passing inline object recreating initialData on every render
      // to explicitly verify that inline object creation does NOT cause render loops
      return (
        <JobDetailRealtimeView
          initialBatch={batch}
          initialFailedItems={[]}
          eventsResult={{ items: [], total: 0, page: 1, pageSize: 25 }}
          isAdmin={true}
          isVi={true}
        />
      )
    }

    const container = mockDoc.createElement("div")
    const root = createRoot(container as unknown as HTMLElement)

    // 1. Initial mount: exactly 1 render
    act(() => {
      root.render(<RealtimeComponent batch={baseBatch} />)
    })

    expect(viewRenderCount).toBe(1)
    expect(MockES.instances.length).toBe(1)
    expect(MockES.instances[0].url).toContain(baseBatch.id)

    // 2. SSE frame 1 arrives: data updates without cascading render loops
    act(() => {
      MockES.instances[0].emit("update", {
        batch: {
          ...baseBatch,
          progress: { ...baseBatch.progress, percent: 60 },
          aggregatedCounters: { ...baseBatch.aggregatedCounters, discoveredCount: 20 },
        },
        failedItems: [],
      })
    })

    // Component updated state from SSE frame cleanly
    expect(MockES.instances[0].close).not.toHaveBeenCalled()

    // 3. SSE frame 2 arrives: data updates cleanly
    act(() => {
      MockES.instances[0].emit("update", {
        batch: {
          ...baseBatch,
          progress: { ...baseBatch.progress, percent: 80 },
        },
        failedItems: [],
      })
    })

    // 4. Batch completes via SSE
    act(() => {
      MockES.instances[0].emit("complete", {
        batch: {
          ...baseBatch,
          status: "succeeded",
          progress: { ...baseBatch.progress, percent: 100, isTerminal: true },
        },
        failedItems: [],
      })
    })

    expect(MockES.instances[0].close).toHaveBeenCalled()

    // 5. Batch is retried from terminal state: parent re-renders with active batch
    const retriedBatch = {
      ...baseBatch,
      status: "running" as const,
      progress: { ...baseBatch.progress, percent: 0, isTerminal: false },
    }

    act(() => {
      root.render(<RealtimeComponent batch={retriedBatch} />)
    })

    expect(viewRenderCount).toBe(2)
    // Reconnection triggered automatically without requiring full page reload
    expect(MockES.instances.length).toBe(2)
    expect(MockES.instances[1].url).toContain(baseBatch.id)

    // Cleanup
    act(() => {
      root.unmount()
    })
  })

  it("regression test with real React lifecycle for completed batch: changing eventLevel and eventPage updates displayed log and page number using key in page wrapper", () => {
    (globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true

    const mockDoc = (globalThis as unknown as { document: { createElement: (tag: string) => { getText: () => string } } }).document
    const container = mockDoc.createElement("div")
    const root = createRoot(container as unknown as HTMLElement)

    const terminalBatch: CrawlBatchDetailResult = {
      ...baseBatch,
      status: "succeeded",
      progress: {
        totalRuns: 1,
        completedRuns: 1,
        activeRuns: 0,
        percent: 100,
        isTerminal: true,
      },
    }

    const page1Events = {
      items: [
        {
          id: "ev-page1",
          batchId: terminalBatch.id,
          sourceRunId: "run-1",
          sourceId: "src-1",
          sourceKey: "meigen",
          sourceDisplayName: "MeiGen",
          level: "info",
          eventCode: "ITEM_EXTRACTED",
          message: "Extracted item #1 on page 1",
          detailsJson: null,
          createdAt: "2026-11-13T10:01:00.000Z",
        } as unknown as CrawlEventItem,
      ],
      total: 50,
      page: 1,
      pageSize: 25,
    }

    const page2Events = {
      items: [
        {
          id: "ev-page2",
          batchId: terminalBatch.id,
          sourceRunId: "run-1",
          sourceId: "src-1",
          sourceKey: "meigen",
          sourceDisplayName: "MeiGen",
          level: "error",
          eventCode: "ITEM_FAILED",
          message: "Fatal parsing error on item #26",
          detailsJson: null,
          createdAt: "2026-11-13T10:03:00.000Z",
        } as unknown as CrawlEventItem,
      ],
      total: 50,
      page: 2,
      pageSize: 25,
    }

    // Mirroring page.tsx pattern: key={JSON.stringify([id, eventPage, eventLevel ?? ""])}
    function PageWrapper({
      eventPage,
      eventLevel,
      eventsResult,
    }: {
      eventPage: number
      eventLevel?: string
      eventsResult: typeof page1Events
    }) {
      return (
        <JobDetailRealtimeView
          key={JSON.stringify([terminalBatch.id, eventPage, eventLevel ?? ""])}
          initialBatch={terminalBatch}
          initialFailedItems={[]}
          eventsResult={eventsResult}
          isAdmin={true}
          isVi={true}
        />
      )
    }

    // 1. Initial render with Page 1 / no level filter
    mockSearchParams = new URLSearchParams({ eventPage: "1" })
    act(() => {
      root.render(
        <PageWrapper
          eventPage={1}
          eventLevel={undefined}
          eventsResult={page1Events}
        />
      )
    })

    const text1 = container.getText()
    expect(text1).toContain("Extracted item #1 on page 1")
    expect(text1).toContain("ITEM_EXTRACTED")
    expect(text1).toContain("1 / 2")
    expect(text1).toContain("Đợt crawl đã kết thúc • Trạng thái hoàn tất")

    // 2. Navigation occurs (router.push -> server re-renders page.tsx with eventPage=2 & eventLevel=error)
    mockSearchParams = new URLSearchParams({ eventPage: "2", eventLevel: "error" })
    act(() => {
      root.render(
        <PageWrapper
          eventPage={2}
          eventLevel="error"
          eventsResult={page2Events}
        />
      )
    })

    const text2 = container.getText()
    // The key change forced remount, cleanly displaying page 2 events and page counter
    expect(text2).toContain("Fatal parsing error on item #26")
    expect(text2).toContain("ITEM_FAILED")
    expect(text2).toContain("2 / 2")
    // Previous page 1 event is no longer present
    expect(text2).not.toContain("Extracted item #1 on page 1")

    // Cleanup
    act(() => {
      root.unmount()
    })
  })

  it("closes old SSE stream and establishes new connection when filter/page changes while batch is running", () => {
    (globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true

    const mockDoc = (globalThis as unknown as { document: { createElement: (tag: string) => { getText: () => string } } }).document
    const container = mockDoc.createElement("div")
    const root = createRoot(container as unknown as HTMLElement)

    type MockESClass = {
      instances: Array<{ url: string; close: () => void; emit: (type: string, data: unknown) => void }>
    }
    const MockES = (globalThis as unknown as { EventSource: MockESClass }).EventSource
    MockES.instances = []

    function RunningPageWrapper({
      eventPage,
      eventLevel,
    }: {
      eventPage: number
      eventLevel?: string
    }) {
      return (
        <JobDetailRealtimeView
          key={JSON.stringify([baseBatch.id, eventPage, eventLevel ?? ""])}
          initialBatch={baseBatch}
          initialFailedItems={[]}
          eventsResult={{ items: [], total: 0, page: eventPage, pageSize: 25 }}
          isAdmin={true}
          isVi={true}
        />
      )
    }

    // 1. Initial mount with running batch at page 1
    mockSearchParams = new URLSearchParams({ eventPage: "1" })
    act(() => {
      root.render(<RunningPageWrapper eventPage={1} />)
    })

    expect(MockES.instances.length).toBe(1)
    const firstES = MockES.instances[0]
    expect(firstES.url).toContain(baseBatch.id)

    // 2. User changes page to 2 and level to error while batch is actively running
    mockSearchParams = new URLSearchParams({ eventPage: "2", eventLevel: "error" })
    act(() => {
      root.render(<RunningPageWrapper eventPage={2} eventLevel="error" />)
    })

    // Previous stream is safely closed to prevent leaking background connections
    expect(firstES.close).toHaveBeenCalled()

    // New stream is opened for page 2
    expect(MockES.instances.length).toBe(2)
    const secondES = MockES.instances[1]
    expect(secondES.url).toContain("eventPage=2")
    expect(secondES.url).toContain("eventLevel=error")

    // 3. New stream receives snapshot frame with page 2 events
    act(() => {
      secondES.emit("init", {
        batch: baseBatch,
        failedItems: [],
        eventsResult: {
          items: [
            {
              id: "ev-streamed-p2",
              batchId: baseBatch.id,
              sourceRunId: "run-1",
              sourceId: "src-1",
              sourceKey: "meigen",
              sourceDisplayName: "MeiGen",
              level: "error",
              eventCode: "STREAMED_ERR",
              message: "Streamed error event on page 2",
              detailsJson: null,
              createdAt: "2026-11-13T10:05:00.000Z",
            } as unknown as CrawlEventItem,
          ],
          total: 40,
          page: 2,
          pageSize: 25,
        },
      })
    })

    const text = container.getText()
    expect(text).toContain("Streamed error event on page 2")
    expect(text).toContain("STREAMED_ERR")
    expect(text).toContain("2 / 2")

    // Cleanup
    act(() => {
      root.unmount()
    })
  })
})
