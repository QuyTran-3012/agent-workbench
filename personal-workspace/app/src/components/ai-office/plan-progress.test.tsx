import { afterEach, describe, expect, it, vi } from "vitest"
import { renderToString } from "react-dom/server"
import { PlanProgress } from "./plan-progress"
import { runAllStore } from "@/modules/ai-office/run-all-store"
import type { PlanProgressGroup } from "@/modules/ai-office/plan-progress"

describe("PlanProgress", () => {
  afterEach(() => {
    runAllStore.stop("plan-run-all")
    vi.restoreAllMocks()
  })

  it("renders active plan rows with progress count, running task key, blocked label, and status", () => {
    const plans: PlanProgressGroup[] = [
      {
        id: "req-1",
        planId: "plan-1",
        title: "P01 · Foundation",
        tasks: [
          { id: "t1", key: "TASK-101", title: "DB", state: "COMPLETED" },
          { id: "t2", key: "TASK-102", title: "API", state: "RUNNING" },
          {
            id: "t3",
            key: "TASK-103",
            title: "UI",
            state: "APPROVED",
            dependsOn: [{ key: "TASK-102", state: "RUNNING" }],
          },
          { id: "t4", key: "TASK-104", title: "Old", state: "CANCELLED" },
        ],
      },
      {
        id: "req-2",
        planId: "plan-2",
        title: "P02 · Reports",
        tasks: [
          { id: "t5", key: "TASK-201", title: "Export", state: "FAILED" },
        ],
      },
    ]

    const html = renderToString(
      <PlanProgress
        plans={plans}
        selectedPlanId="req-1"
        onSelectPlan={vi.fn()}
      />
    )

    expect(html).toContain('data-testid="plan-progress"')
    expect(html).toContain("P01 · Foundation")
    expect(html).toContain("1/3")
    expect(html).toContain("TASK-102")
    expect(html).toContain("Chờ TASK-102")
    expect(html).toContain('aria-pressed="true"')

    expect(html).toContain("P02 · Reports")
    expect(html).toContain("0/1")
    expect(html).toContain("Có lỗi (1)")
  })

  it("collapses fully completed plans into a single toggle line and expands when expanded", () => {
    const plans: PlanProgressGroup[] = [
      {
        id: "req-1",
        planId: "plan-1",
        title: "P01 · Done One",
        tasks: [{ id: "t1", key: "TASK-101", title: "A", state: "COMPLETED" }],
      },
      {
        id: "req-2",
        planId: "plan-2",
        title: "P02 · Done Two",
        tasks: [
          { id: "t2", key: "TASK-201", title: "B", state: "COMPLETED" },
          { id: "t3", key: "TASK-202", title: "C", state: "CANCELLED" },
        ],
      },
    ]

    const collapsedHtml = renderToString(
      <PlanProgress
        plans={plans}
        selectedPlanId="project"
        onSelectPlan={vi.fn()}
      />
    )
    expect(collapsedHtml).toContain("2 plan đã xong")
    expect(collapsedHtml).not.toContain("P01 · Done One")
    expect(collapsedHtml).not.toContain("P02 · Done Two")

    const expandedHtml = renderToString(
      <PlanProgress
        plans={plans}
        selectedPlanId="project"
        onSelectPlan={vi.fn()}
        defaultExpandedCompleted
      />
    )
    expect(expandedHtml).toContain("P01 · Done One")
    expect(expandedHtml).toContain("P02 · Done Two")
    expect(expandedHtml).toContain("Đã xong")
  })

  it("shows 'Run all đang chạy' when run-all-store has an active loop for the plan", () => {
    const neverResolvingFetch = vi.fn(() => new Promise<Response>(() => {}))
    void runAllStore.start("plan-run-all", {
      fetchImpl: neverResolvingFetch as unknown as typeof fetch,
    })

    const plans: PlanProgressGroup[] = [
      {
        id: "req-active",
        planId: "plan-run-all",
        title: "P03 · Active Run All",
        tasks: [{ id: "t1", key: "TASK-301", title: "A", state: "APPROVED" }],
      },
    ]

    const html = renderToString(
      <PlanProgress
        plans={plans}
        selectedPlanId="req-active"
        onSelectPlan={vi.fn()}
      />
    )
    expect(html).toContain('data-testid="plan-progress-run-all"')
    expect(html).toContain("Run all đang chạy")
  })
})
