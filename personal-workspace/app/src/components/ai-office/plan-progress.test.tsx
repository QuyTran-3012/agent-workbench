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

  it("shows 'Chờ duyệt' without 'Chờ TASK-…' badge when all remaining tasks are WAITING_APPROVAL", () => {
    const plans: PlanProgressGroup[] = [
      {
        id: "req-p04",
        planId: "plan-4",
        title: "P04 · Waiting",
        tasks: [
          { id: "t1", key: "TASK-401", title: "First", state: "WAITING_APPROVAL" },
          {
            id: "t2",
            key: "TASK-402",
            title: "Second",
            state: "WAITING_APPROVAL",
            dependsOn: [{ key: "TASK-401", state: "WAITING_APPROVAL" }],
          },
        ],
      },
    ]

    const html = renderToString(
      <PlanProgress
        plans={plans}
        selectedPlanId="req-p04"
        onSelectPlan={vi.fn()}
      />
    )
    expect(html).toContain("Chờ duyệt")
    expect(html).not.toContain('data-testid="plan-progress-blocked-req-p04"')
    expect(html).not.toContain("Chờ TASK-401")
  })

  it("shows 'Chờ TASK-…' badge when one task is APPROVED and another is blocked by dependency", () => {
    const plans: PlanProgressGroup[] = [
      {
        id: "req-p05",
        planId: "plan-5",
        title: "P05 · Ready + Blocked",
        tasks: [
          { id: "t1", key: "TASK-501", title: "First", state: "APPROVED" },
          {
            id: "t2",
            key: "TASK-502",
            title: "Second",
            state: "APPROVED",
            dependsOn: [{ key: "TASK-501", state: "APPROVED" }],
          },
        ],
      },
    ]

    const html = renderToString(
      <PlanProgress
        plans={plans}
        selectedPlanId="req-p05"
        onSelectPlan={vi.fn()}
      />
    )
    expect(html).toContain('data-testid="plan-progress-blocked-req-p05"')
    expect(html).toContain("Chờ TASK-501")
  })
})
