import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { renderToString } from "react-dom/server"
import {
  OverviewActions,
  executeOverviewTaskAction,
  type OverviewActionsLabels,
} from "./overview-actions"
import { runAllStore } from "@/modules/ai-office/run-all-store"

const labels: OverviewActionsLabels = {
  runTask: "Chạy task",
  retryTask: "Chạy lại",
  runAll: "Chạy tất cả task",
  stop: "Dừng",
  queued: "Đã đưa task vào hàng đợi.",
}

describe("OverviewActions Component", () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  afterEach(() => {
    runAllStore.stop("plan-active")
    runAllStore.stop("plan-keep")
    vi.unstubAllGlobals()
  })

  it("APPROVED shows only 'Chạy task'", () => {
    const html = renderToString(
      <OverviewActions
        context="task-1"
        kind="task"
        taskState="APPROVED"
        labels={labels}
      />
    )
    expect(html).toContain('data-testid="overview-run-task"')
    expect(html).toContain("Chạy task")
    expect(html).not.toContain('data-testid="overview-retry-task"')
    expect(html).not.toContain("Chạy lại")
  })

  it("CANCELLED shows 'Khôi phục và chạy lại' instead of a plain retry, and no run button", () => {
    const html = renderToString(
      <OverviewActions context="task-5" kind="task" taskState="CANCELLED" labels={labels} />
    )
    expect(html).toContain('data-testid="overview-retry-task"')
    expect(html).toContain("Khôi phục và chạy lại")
    expect(html).not.toContain('data-testid="overview-run-task"')
  })

  it("FAILED shows 'Chạy lại' and posts retry: true with the version from the GET", async () => {
    const html = renderToString(
      <OverviewActions
        context="task-2"
        kind="task"
        taskState="FAILED"
        labels={labels}
      />
    )
    expect(html).toContain('data-testid="overview-retry-task"')
    expect(html).toContain("Chạy lại")
    expect(html).not.toContain('data-testid="overview-run-task"')
    expect(html).not.toContain("Chạy task")

    const calls: Array<{ url: string; method?: string; body?: unknown }> = []
    const mockFetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input)
      calls.push({
        url,
        method: init?.method,
        body: init?.body ? JSON.parse(String(init.body)) : undefined,
      })

      if (url === "/api/ai-office/tasks/task-2") {
        return {
          ok: true,
          json: async () => ({
            ok: true,
            data: { id: "task-2", version: 7, state: "FAILED" },
          }),
        } as Response
      }

      if (url === "/api/ai-office/tasks/task-2/start") {
        return {
          ok: true,
          json: async () => ({
            ok: true,
            data: { enqueued: true },
          }),
        } as Response
      }

      return { ok: false, json: async () => ({ ok: false }) } as Response
    })

    const result = await executeOverviewTaskAction("task-2", true, mockFetch as unknown as typeof fetch)
    expect(result.ok).toBe(true)
    expect(result.message).toBe("Đã đưa task vào hàng đợi.")

    expect(calls).toHaveLength(2)
    expect(calls[0].url).toBe("/api/ai-office/tasks/task-2")

    const postCall = calls[1]
    expect(postCall.url).toBe("/api/ai-office/tasks/task-2/start")
    expect(postCall.method).toBe("POST")
    expect(postCall.body).toEqual({
      expectedVersion: 7,
      idempotencyKey: expect.stringMatching(/^overview-retry-task-2-v7-\d+$/),
      retry: true,
    })
  })

  it("kind 'project' renders nothing", () => {
    const html = renderToString(
      <OverviewActions
        context="proj-1"
        kind="project"
        labels={labels}
      />
    )
    expect(html).toBe("")
  })

  it("a failed POST shows the API error text", async () => {
    const mockFetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input)
      if (url === "/api/ai-office/tasks/task-1") {
        return {
          ok: true,
          json: async () => ({
            ok: true,
            data: { id: "task-1", version: 2, state: "APPROVED" },
          }),
        } as Response
      }
      if (url === "/api/ai-office/tasks/task-1/start") {
        return {
          ok: false,
          json: async () => ({
            ok: false,
            error: "Task lock conflict: already running",
          }),
        } as Response
      }
      return { ok: false, json: async () => ({ ok: false }) } as Response
    })

    const result = await executeOverviewTaskAction("task-1", false, mockFetch as unknown as typeof fetch)
    expect(result.ok).toBe(false)
    expect(result.message).toBe("Task lock conflict: already running")

    const htmlWithError = renderToString(
      <OverviewActions
        context="task-1"
        kind="task"
        taskState="APPROVED"
        initialMessage={result.message}
        labels={labels}
      />
    )
    expect(htmlWithError).toContain('data-testid="overview-actions-status"')
    expect(htmlWithError).toContain("Task lock conflict: already running")
  })

  it("hides Run all when no task is APPROVED", () => {
    const htmlWaiting = renderToString(
      <OverviewActions
        context="req-1"
        kind="request"
        planId="plan-1"
        taskStates={["WAITING_APPROVAL", "RUNNING", "FAILED"]}
        labels={labels}
      />
    )
    expect(htmlWaiting).toBe("")
    expect(htmlWaiting).not.toContain('data-testid="overview-run-all"')

    const htmlEmpty = renderToString(
      <OverviewActions
        context="req-1"
        kind="request"
        planId="plan-1"
        taskStates={[]}
        labels={labels}
      />
    )
    expect(htmlEmpty).toBe("")
  })

  it("shows Run all when at least one task is APPROVED", () => {
    const html = renderToString(
      <OverviewActions
        context="req-1"
        kind="request"
        planId="plan-1"
        taskStates={["WAITING_APPROVAL", "APPROVED"]}
        labels={labels}
      />
    )
    expect(html).toContain('data-testid="overview-run-all"')
    expect(html).toContain("Chạy tất cả task")
  })

  it("shows 'Đã xong n/n' badge when every task is COMPLETED or CANCELLED", () => {
    const htmlAllCompleted = renderToString(
      <OverviewActions
        context="req-1"
        kind="request"
        planId="plan-1"
        taskStates={["COMPLETED", "COMPLETED"]}
        labels={labels}
      />
    )
    expect(htmlAllCompleted).not.toContain('data-testid="overview-run-all"')
    expect(htmlAllCompleted).toContain('data-testid="overview-plan-done"')
    expect(htmlAllCompleted).toContain("Đã xong 2/2")

    const htmlMixedCancelled = renderToString(
      <OverviewActions
        context="req-2"
        kind="request"
        planId="plan-2"
        taskStates={["COMPLETED", "CANCELLED", "COMPLETED"]}
        labels={labels}
      />
    )
    expect(htmlMixedCancelled).not.toContain('data-testid="overview-run-all"')
    expect(htmlMixedCancelled).toContain("Đã xong 2/2")
  })

  it("always shows Stop button while run-all is active in store, even across context switches", async () => {
    let releaseFetch!: () => void
    const pending = new Promise<Response>((resolve) => {
      releaseFetch = () =>
        resolve({
          ok: true,
          json: async () => ({ ok: true, data: { status: "active", tasks: [] } }),
        } as Response)
    })

    const runPromise = runAllStore.start("plan-active", {
      fetchImpl: vi.fn(() => pending) as unknown as typeof fetch,
      intervalMs: 0,
    })

    const htmlActive = renderToString(
      <OverviewActions
        context="req-active"
        kind="request"
        planId="plan-active"
        taskStates={["RUNNING"]}
        labels={labels}
      />
    )
    expect(htmlActive).toContain('data-testid="overview-run-all"')
    expect(htmlActive).toContain("Dừng")
    expect(htmlActive).toContain("Đang chạy plan")

    // Switch to child task context and back: store remains running
    const htmlTask = renderToString(
      <OverviewActions
        context="task-1"
        kind="task"
        taskState="RUNNING"
        labels={labels}
      />
    )
    expect(htmlTask).toBe("")
    expect(runAllStore.getSnapshot("plan-active").running).toBe(true)

    const htmlReturned = renderToString(
      <OverviewActions
        context="req-active"
        kind="request"
        planId="plan-active"
        taskStates={["RUNNING"]}
        labels={labels}
      />
    )
    expect(htmlReturned).toContain("Dừng")

    runAllStore.stop("plan-active")
    releaseFetch()
    await runPromise
  })

  it("disables 'Chạy task' and shows 'Chờ TASK-301 hoàn tất' when APPROVED task is blocked", () => {
    const html = renderToString(
      <OverviewActions
        context="task-blocked"
        kind="task"
        taskState="APPROVED"
        blockedBy={["TASK-301"]}
        labels={labels}
      />
    )
    const runBtn = html.match(/<button[^>]*data-testid="overview-run-task"[^>]*>/)?.[0] ?? ""
    expect(runBtn).toMatch(/disabled(?:=""|\s|>)/)
    expect(html).toContain('data-testid="overview-blocked-reason"')
    expect(html).toContain("Chờ TASK-301 hoàn tất")
  })
})
