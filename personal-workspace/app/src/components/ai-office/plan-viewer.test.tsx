import { describe, expect, it, vi } from "vitest"
import { renderToString } from "react-dom/server"

const mockRefresh = vi.fn()
vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: mockRefresh }),
}))

import { PlanViewer, updateTaskBrowserQa, type PlanData } from "./plan-viewer"
import { runAllStore } from "@/modules/ai-office/run-all-store"
import { dictionaries } from "@/lib/i18n"

describe("PlanViewer Component", () => {
  const samplePlans: PlanData[] = [
    {
      id: "plan-1",
      requestId: "req-1",
      planVersion: 1,
      digest: "aabbccdd00112233aabbccdd00112233aabbccdd00112233aabbccdd00112233",
      status: "active",
      artifacts: [
        {
          id: "art-1",
          path: "plans/PLAN-001/requirements.md",
          type: "text/markdown",
          sha256: "sha-req",
        },
        {
          id: "art-2",
          path: "plans/PLAN-001/tasks.json",
          type: "application/json",
          sha256: "sha-tasks",
        },
      ],
      tasks: [
        {
          id: "task-1",
          key: "TASK-1",
          title: "Setup Auth",
          phase: "implementation",
          assignedRole: "developer",
          priority: "high",
          state: "WAITING_APPROVAL",
          version: 1,
        },
      ],
    },
  ]

  it("renders request title, tasks, collapsed technical files and actions", () => {
    const html = renderToString(
      <PlanViewer plans={[{ ...samplePlans[0], requestTitle: "trang demo" }]} />
    )

    expect(html).toContain("trang demo</h2>")
    expect(html).not.toContain("Kế hoạch phiên bản")
    expect(html).toContain("Viết lại plan")
    expect(html).toContain("aabbccdd00112233aabbccdd00112233aabbccdd00112233aabbccdd00112233")
    expect(html).toContain("requirements.md")
    expect(html).toContain("tasks.json")
    expect(html).toContain("TASK-1")
    expect(html).toContain("Setup Auth")
    expect(html).toContain("Phê duyệt kế hoạch")
  })

  it("hides re-write once a task has started", () => {
    const started = {
      ...samplePlans[0],
      tasks: [{ ...samplePlans[0].tasks![0], state: "RUNNING" }],
    }
    expect(renderToString(<PlanViewer plans={[started]} />)).not.toContain("Viết lại plan")
  })

  it("renders workflow id, requiresUi badge, reason, and dependencies", () => {
    const planWithDetails: PlanData = {
      ...samplePlans[0],
      tasks: [
        {
          id: "task-1",
          key: "TASK-1",
          title: "Setup Auth",
          phase: "implementation",
          assignedRole: "developer",
          priority: "high",
          state: "APPROVED",
          version: 1,
          workflowId: "bugfix",
          requiresUi: true,
          workflowReason: "Reviewer assigned bugfix workflow",
          dependencies: [
            {
              dependsOnTask: {
                id: "task-0",
                key: "TASK-0",
                title: "Initial setup",
                state: "COMPLETED",
              },
            },
            {
              dependsOnTask: {
                id: "task-00",
                key: "TASK-00",
                title: "Database setup",
                state: "COMPLETED",
              },
            },
          ],
        },
      ],
    }

    const html = renderToString(<PlanViewer plans={[planWithDetails]} />)
    expect(html).toContain("bugfix")
    expect(html).toContain("UI")
    expect(html).toContain("Reviewer assigned bugfix workflow")
    expect(html).toContain("Phụ thuộc: TASK-0, TASK-00")
    // Approved task should not have the workflow select dropdown
    expect(html).not.toContain('aria-label="Chọn quy trình cho TASK-1"')
  })

  it("renders scope badges: UI, Backend, or UI + Backend", () => {
    const plan: PlanData = {
      ...samplePlans[0],
      tasks: [
        {
          id: "task-1",
          key: "TASK-1",
          title: "Both UI and Backend",
          phase: "implementation",
          assignedRole: "developer",
          priority: "high",
          state: "APPROVED",
          version: 1,
          requiresUi: true,
          touchesBackend: true,
        },
        {
          id: "task-2",
          key: "TASK-2",
          title: "Backend only",
          phase: "implementation",
          assignedRole: "developer",
          priority: "high",
          state: "APPROVED",
          version: 1,
          requiresUi: false,
          touchesBackend: true,
        },
        {
          id: "task-3",
          key: "TASK-3",
          title: "UI only",
          phase: "implementation",
          assignedRole: "developer",
          priority: "high",
          state: "APPROVED",
          version: 1,
          requiresUi: true,
          touchesBackend: false,
        },
      ],
    }

    const html = renderToString(<PlanViewer plans={[plan]} />)
    expect(html).toContain("UI + Backend")
    expect(html).toContain("Backend")
    expect(html).toContain("UI")
  })

  it("renders fallback text 'theo yêu cầu' when workflowId is null", () => {
    const planWithNullWorkflow: PlanData = {
      ...samplePlans[0],
      tasks: [
        {
          id: "task-1",
          key: "TASK-1",
          title: "Setup Auth",
          phase: "implementation",
          assignedRole: "developer",
          priority: "high",
          state: "APPROVED",
          version: 1,
          workflowId: null,
        },
      ],
    }

    const html = renderToString(<PlanViewer plans={[planWithNullWorkflow]} />)
    expect(html).toContain("theo yêu cầu")
  })

  it("renders select dropdown for workflow only when task is WAITING_APPROVAL", () => {
    const planWithMixedStates: PlanData = {
      ...samplePlans[0],
      tasks: [
        {
          id: "task-1",
          key: "TASK-1",
          title: "Setup Auth",
          phase: "implementation",
          assignedRole: "developer",
          priority: "high",
          state: "WAITING_APPROVAL",
          version: 1,
          workflowId: "frontend-feature",
        },
        {
          id: "task-2",
          key: "TASK-2",
          title: "Setup DB",
          phase: "implementation",
          assignedRole: "developer",
          priority: "medium",
          state: "APPROVED",
          version: 1,
          workflowId: "backend-feature",
        },
      ],
    }

    const html = renderToString(<PlanViewer plans={[planWithMixedStates]} />)
    expect(html).toContain('aria-label="Chọn quy trình cho TASK-1"')
    expect(html).not.toContain('aria-label="Chọn quy trình cho TASK-2"')
  })

  it("renders Browser QA checkbox disabled without requiresUi", () => {
    // samplePlans[0].tasks[0] has requiresUi: undefined, state: WAITING_APPROVAL
    const html = renderToString(<PlanViewer plans={[samplePlans[0]]} />)
    expect(html).toContain('aria-label="Chạy Browser QA cho TASK-1"')
    const match = html.match(/<input[^>]*aria-label="Chạy Browser QA cho TASK-1"[^>]*>/)
    expect(match).not.toBeNull()
    expect(match![0]).toContain("disabled")
  })

  it("renders Browser QA checkbox enabled with requiresUi: true", () => {
    const planWithUi: PlanData = {
      ...samplePlans[0],
      tasks: [
        {
          ...samplePlans[0].tasks![0],
          requiresUi: true,
          state: "WAITING_APPROVAL",
        },
      ],
    }
    const html = renderToString(<PlanViewer plans={[planWithUi]} />)
    expect(html).toContain('aria-label="Chạy Browser QA cho TASK-1"')
    const match = html.match(/<input[^>]*aria-label="Chạy Browser QA cho TASK-1"[^>]*>/)
    expect(match).not.toBeNull()
    expect(match![0]).not.toContain("disabled")
  })

  it("sends PATCH body with browserQaRequested when toggled", async () => {
    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        ok: true,
        data: {
          id: "task-1",
          workflowId: null,
          workflowReason: null,
          browserQaRequested: true,
        },
      }),
    })
    const originalFetch = globalThis.fetch
    globalThis.fetch = mockFetch as unknown as typeof fetch

    try {
      const data = await updateTaskBrowserQa("task-1", true)
      expect(mockFetch).toHaveBeenCalledWith("/api/ai-office/tasks/task-1", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ browserQaRequested: true }),
      })
      expect(data.browserQaRequested).toBe(true)
    } finally {
      globalThis.fetch = originalFetch
    }
  })

  it("reads active run-all state and message from runAllStore", async () => {
    let releaseFetch!: () => void
    const pending = new Promise<Response>((resolve) => {
      releaseFetch = () =>
        resolve({
          ok: true,
          json: async () => ({ ok: true, data: { status: "active", tasks: [] } }),
        } as Response)
    })

    const runPromise = runAllStore.start("plan-1", {
      fetchImpl: vi.fn(() => pending) as unknown as typeof fetch,
      intervalMs: 0,
    })

    try {
      const html = renderToString(<PlanViewer plans={samplePlans} activePlanId="plan-1" />)
      expect(html).toContain("Dừng Run All")
      expect(html).toContain("Đang chạy plan")
    } finally {
      runAllStore.stop("plan-1")
      releaseFetch()
      await runPromise
    }
  })

  it("hides approve button and shows 'Đã duyệt' when plan already has an approval record", () => {
    const completedPlan: PlanData = {
      ...samplePlans[0],
      approved: true,
      tasks: [
        {
          ...samplePlans[0].tasks![0],
          state: "COMPLETED",
        },
      ],
    }

    const html = renderToString(<PlanViewer plans={[completedPlan]} />).replace(/<!-- -->/g, "")
    expect(html).toContain("Đã duyệt")
    expect(html).toContain("đã duyệt")
    expect(html).not.toContain("Phê duyệt kế hoạch")
    expect(html).not.toContain("Cập nhật phê duyệt")
  })

  it("shows progress n/N in plan dropdown options", () => {
    const plans: PlanData[] = [
      {
        ...samplePlans[0],
        id: "plan-1",
        requestTitle: "P03 · Trang chủ",
        tasks: [
          { ...samplePlans[0].tasks![0], id: "t1", key: "TASK-1", state: "COMPLETED" },
          { ...samplePlans[0].tasks![0], id: "t2", key: "TASK-2", state: "COMPLETED" },
          { ...samplePlans[0].tasks![0], id: "t3", key: "TASK-3", state: "COMPLETED" },
          { ...samplePlans[0].tasks![0], id: "t4", key: "TASK-4", state: "CANCELLED" },
        ],
      },
      {
        ...samplePlans[0],
        id: "plan-2",
        requestId: "req-2",
        requestTitle: "P04 · Cài đặt",
        tasks: [
          { ...samplePlans[0].tasks![0], id: "t5", key: "TASK-5", state: "COMPLETED" },
          { ...samplePlans[0].tasks![0], id: "t6", key: "TASK-6", state: "WAITING_APPROVAL" },
        ],
      },
    ]

    const html = renderToString(<PlanViewer plans={plans} />).replace(/<!-- -->/g, "")
    expect(html).toContain("P03 · Trang chủ · 3/3")
    expect(html).toContain("P04 · Cài đặt · 1/2")
  })

  it("renders with English labels without Vietnamese diacritics", () => {
    const html = renderToString(
      <PlanViewer
        plans={[{ ...samplePlans[0], id: "plan-en-1", requestTitle: "Demo Plan" }]}
        labels={dictionaries.en.aiOffice.work.planViewer}
      />
    ).replace(/<!-- -->/g, "")

    expect(html).toContain("Rewrite plan")
    expect(html).toContain("Approve plan")
    expect(html).toContain("Tasks (1)")
    expect(html).toContain("Technical artifacts (2)")
    expect(html).not.toMatch(/[àáảãạăằắẳẵặâầấẩẫậđèéẻẽẹêềếểễệìíỉĩịòóỏõọôồốổỗộơờớởỡợùúủũụưừứửữựỳýỷỹỵÀÁẢÃẠĂẰẮẲẴẶÂẦẤẨẪẬĐÈÉẺẼẸÊỀẾỂỄỆÌÍỈĨỊÒÓỎÕỌÔỒỐỔỖỘƠỜỚỞỠỢÙÚỦŨỤƯỪỨỬỮỰỲÝỶỸỴ]/)
  })
})
