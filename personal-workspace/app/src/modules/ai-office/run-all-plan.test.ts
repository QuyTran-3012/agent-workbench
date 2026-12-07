import { describe, expect, it, vi } from "vitest"
import { runAllPlan, type PlanTaskItem, runAllMessagesFor } from "./run-all-plan"

describe("runAllPlan", () => {
  it("starts only APPROVED tasks whose dependencies are COMPLETED and merged", async () => {
    const tasks: PlanTaskItem[] = [
      {
        id: "t1",
        key: "TASK-1",
        title: "Setup Auth",
        phase: "implementation",
        assignedRole: "developer",
        priority: "high",
        state: "APPROVED",
        version: 1,
        dependencies: [],
      },
      {
        id: "t2",
        key: "TASK-2",
        title: "Add API",
        phase: "implementation",
        assignedRole: "developer",
        priority: "high",
        state: "APPROVED",
        version: 2,
        dependencies: [
          {
            dependsOnTask: {
              id: "t0",
              key: "TASK-0",
              title: "Base",
              state: "COMPLETED",
              merged: true,
            },
          },
        ],
      },
      {
        id: "t3",
        key: "TASK-3",
        title: "Unmerged Dep",
        phase: "implementation",
        assignedRole: "developer",
        priority: "medium",
        state: "APPROVED",
        version: 1,
        dependencies: [
          {
            dependsOnTask: {
              id: "t0",
              key: "TASK-0",
              title: "Base",
              state: "COMPLETED",
              merged: false,
            },
          },
        ],
      },
      {
        id: "t4",
        key: "TASK-4",
        title: "Running Dep",
        phase: "implementation",
        assignedRole: "developer",
        priority: "medium",
        state: "APPROVED",
        version: 1,
        dependencies: [
          {
            dependsOnTask: {
              id: "t0",
              key: "TASK-0",
              title: "Base",
              state: "RUNNING",
            },
          },
        ],
      },
      {
        id: "t5",
        key: "TASK-5",
        title: "Waiting Approval",
        phase: "implementation",
        assignedRole: "developer",
        priority: "low",
        state: "WAITING_APPROVAL",
        version: 1,
      },
    ]

    const calls: Array<{ url: string; body?: unknown }> = []
    let callCount = 0

    const mockFetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input)
      calls.push({ url, body: init?.body ? JSON.parse(String(init.body)) : undefined })

      if (url.includes("/api/ai-office/plans/plan-1?runAll=1")) {
        callCount++
        if (callCount === 1) {
          return {
            ok: true,
            json: async () => ({
              ok: true,
              data: { status: "active", tasks },
            }),
          } as Response
        }
        // In iteration 2, started tasks completed and remaining dependencies cannot unblock (terminal)
        return {
          ok: true,
          json: async () => ({
            ok: true,
            data: {
              status: "active",
              tasks: tasks.map((t) => {
                if (t.id === "t1" || t.id === "t2") {
                  return { ...t, state: "COMPLETED", merged: true }
                }
                if (t.id === "t3" || t.id === "t4") {
                  return {
                    ...t,
                    dependencies: [
                      {
                        dependsOnTask: {
                          id: "t0",
                          key: "TASK-0",
                          title: "Base",
                          state: "FAILED",
                        },
                      },
                    ],
                  }
                }
                return t
              }),
            },
          }),
        } as Response
      }

      if (url.includes("/api/ai-office/tasks/t1/start") || url.includes("/api/ai-office/tasks/t2/start")) {
        return {
          ok: true,
          json: async () => ({ ok: true }),
        } as Response
      }

      return {
        ok: false,
        json: async () => ({ ok: false, error: "Unexpected endpoint" }),
      } as Response
    })

    const messages: string[] = []
    const ac = new AbortController()

    await runAllPlan({
      planId: "plan-1",
      signal: ac.signal,
      fetchImpl: mockFetch as unknown as typeof fetch,
      intervalMs: 0,
      onMessage: (msg) => messages.push(msg),
    })

    const startedTaskIds = calls
      .filter((c) => c.url.includes("/start"))
      .map((c) => c.url.split("/tasks/")[1].split("/start")[0])

    expect(startedTaskIds).toContain("t1")
    expect(startedTaskIds).toContain("t2")
    expect(startedTaskIds).not.toContain("t3")
    expect(startedTaskIds).not.toContain("t4")
    expect(startedTaskIds).not.toContain("t5")

    const t1Call = calls.find((c) => c.url.includes("/tasks/t1/start"))
    expect(t1Call?.body).toEqual({
      expectedVersion: 1,
      idempotencyKey: "plan-start-t1-v1",
    })
  })

  it("retries after ConcurrencyLimitExceededError", async () => {
    let attempt = 0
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

    const mockFetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input)
      if (url.includes("/api/ai-office/plans/plan-retry?runAll=1")) {
        return {
          ok: true,
          json: async () => ({
            ok: true,
            data: { status: "active", tasks: [task] },
          }),
        } as Response
      }
      if (url.includes("/api/ai-office/tasks/t1/start")) {
        attempt++
        if (attempt === 1) {
          return {
            ok: false,
            json: async () => ({
              ok: false,
              code: "ConcurrencyLimitExceededError",
              error: "Queue full",
            }),
          } as Response
        }
        return {
          ok: true,
          json: async () => ({ ok: true }),
        } as Response
      }
      return { ok: false, json: async () => ({ ok: false }) } as Response
    })

    const messages: string[] = []
    const ac = new AbortController()

    await runAllPlan({
      planId: "plan-retry",
      signal: ac.signal,
      fetchImpl: mockFetch as unknown as typeof fetch,
      intervalMs: 0,
      onMessage: (msg) => {
        messages.push(msg)
        if (attempt >= 2) {
          ac.abort()
        }
      },
    })

    expect(attempt).toBeGreaterThanOrEqual(2)
  })

  it("stops and reports rejections", async () => {
    const task: PlanTaskItem = {
      id: "t-reject",
      key: "TASK-REJ",
      title: "Rejected Task",
      phase: "implementation",
      assignedRole: "developer",
      priority: "high",
      state: "APPROVED",
      version: 1,
    }

    const mockFetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input)
      if (url.includes("/api/ai-office/plans/plan-rej?runAll=1")) {
        return {
          ok: true,
          json: async () => ({
            ok: true,
            data: { status: "active", tasks: [task] },
          }),
        } as Response
      }
      if (url.includes("/api/ai-office/tasks/t-reject/start")) {
        return {
          ok: false,
          json: async () => ({
            ok: false,
            error: "Repository is locked",
          }),
        } as Response
      }
      return { ok: false, json: async () => ({ ok: false }) } as Response
    })

    const messages: string[] = []
    const ac = new AbortController()

    await runAllPlan({
      planId: "plan-rej",
      signal: ac.signal,
      fetchImpl: mockFetch as unknown as typeof fetch,
      intervalMs: 0,
      onMessage: (msg) => messages.push(msg),
    })

    const lastMessage = messages[messages.length - 1]
    expect(lastMessage).toContain("TASK-REJ: Repository is locked")
  })

  it("abort ends the loop without calling onMessage with an error", async () => {
    const ac = new AbortController()
    ac.abort()

    const messages: string[] = []
    const mockFetch = vi.fn()

    await runAllPlan({
      planId: "plan-abort",
      signal: ac.signal,
      fetchImpl: mockFetch as unknown as typeof fetch,
      intervalMs: 0,
      onMessage: (msg) => messages.push(msg),
    })

    expect(mockFetch).not.toHaveBeenCalled()
    // Initial banner might be called before while (!signal.aborted), but no error message is emitted
    const errorMessages = messages.filter((m) => m.includes("Không thể") || m.includes("Error"))
    expect(errorMessages).toHaveLength(0)
  })

  it("ignores a second concurrent call for the same planId", async () => {
    let releaseFirst!: () => void
    const firstGate = new Promise<void>((resolve) => {
      releaseFirst = resolve
    })

    const firstFetch = vi.fn(async () => {
      await firstGate
      return {
        ok: true,
        json: async () => ({ ok: true, data: { status: "active", tasks: [] } }),
      } as Response
    })
    const secondFetch = vi.fn()

    const messages1: string[] = []
    const messages2: string[] = []
    const ac = new AbortController()

    const firstRun = runAllPlan({
      planId: "plan-same",
      signal: ac.signal,
      fetchImpl: firstFetch as unknown as typeof fetch,
      intervalMs: 0,
      onMessage: (msg) => messages1.push(msg),
    })

    const secondRun = runAllPlan({
      planId: "plan-same",
      signal: ac.signal,
      fetchImpl: secondFetch as unknown as typeof fetch,
      intervalMs: 0,
      onMessage: (msg) => messages2.push(msg),
    })

    await secondRun
    expect(secondFetch).not.toHaveBeenCalled()
    expect(messages2).toHaveLength(0)

    releaseFirst()
    await firstRun
    expect(firstFetch).toHaveBeenCalledTimes(1)
    expect(messages1.length).toBeGreaterThan(0)
  })
})

describe("runAllMessagesFor", () => {
  const diacritics = /[àáảãạăằắẳẵặâầấẩẫậèéẻẽẹêềếểễệìíỉĩịòóỏõọôồốổỗộơờớởỡợùúủũụưừứửữựỳýỷỹỵđ]/i
  it("English messages contain no Vietnamese", () => {
    const m = runAllMessagesFor("en")
    const all = [m.running, m.loadFailed, m.replaced, m.startFailed, m.runFailed, m.progress(2, 3), m.summary(2, ["TASK-1"], ["TASK-2: boom"])]
    for (const text of all) expect(text).not.toMatch(diacritics)
    expect(m.progress(2, 3)).toContain("2")
  })
  it("Vietnamese messages keep the original wording", () => {
    expect(runAllMessagesFor("vi").progress(1, 2)).toContain("Đã gửi Start cho 1 task")
  })
})
