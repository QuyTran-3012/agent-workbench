import { afterEach, describe, expect, it, vi } from "vitest"
import { renderToString } from "react-dom/server"
import { PlanTree } from "./plan-tree"
import { runAllStore } from "@/modules/ai-office/run-all-store"
import type { PlanProgressGroup } from "@/modules/ai-office/plan-progress"

describe("PlanTree", () => {
  afterEach(() => {
    runAllStore.stop("plan-run-all")
    vi.restoreAllMocks()
  })

  it("renders selected plan expanded with task rows, non-truncated keys, full titles, status badges, and dependency markers", () => {
    const longPlanTitle = "P01 · Very long plan title that should truncate in a single line"
    const longTaskTitle = "Very long task title that explains the entire feature in detail"
    const plans: PlanProgressGroup[] = [
      {
        id: "req-1",
        planId: "plan-1",
        title: longPlanTitle,
        tasks: [
          { id: "t1", key: "TASK-301", title: "DB schema", state: "COMPLETED" },
          { id: "t2", key: "TASK-302", title: longTaskTitle, state: "RUNNING" },
          {
            id: "t3",
            key: "TASK-303",
            title: "UI integration",
            state: "APPROVED",
            dependsOn: [{ key: "TASK-302", state: "RUNNING" }],
          },
          { id: "t4", key: "TASK-304", title: "Old task", state: "CANCELLED" },
        ],
      },
      {
        id: "req-2",
        planId: "plan-2",
        title: "P02 · Collapsed plan",
        tasks: [{ id: "t5", key: "TASK-401", title: "Failed job", state: "FAILED" }],
      },
    ]

    const html = renderToString(
      <PlanTree
        plans={plans}
        selectedPlanId="req-1"
        selectedTaskId=""
        onSelectPlan={vi.fn()}
        onSelectTask={vi.fn()}
      />
    )

    expect(html).toContain('data-testid="plan-tree"')
    // Selected plan starts expanded, unselected active plan starts collapsed
    expect(html).toContain('data-testid="plan-tree-tasks-req-1"')
    expect(html).not.toContain('data-testid="plan-tree-tasks-req-2"')

    // Chevron aria-expanded attributes
    expect(html).toMatch(/data-testid="plan-tree-toggle-req-1"[^>]*aria-expanded="true"/)
    expect(html).toMatch(/data-testid="plan-tree-toggle-req-2"[^>]*aria-expanded="false"/)

    // Plan rows show status badges (icon + text) and n/N progress even when collapsed
    expect(html).toContain('data-testid="plan-tree-status-req-1"')
    expect(html).toContain("Đang chạy")
    expect(html).toContain("1/3")
    expect(html).toContain('data-testid="plan-tree-status-req-2"')
    expect(html).toContain("Lỗi")
    expect(html).toContain("0/1")

    // Long text has title attribute and truncate class; task key is shrink-0 and not truncated
    expect(html).toContain(`title="${longPlanTitle}"`)
    expect(html).toContain(`title="TASK-302 · ${longTaskTitle}"`)
    expect(html).toContain('class="shrink-0 font-mono text-[11px] font-semibold text-foreground">TASK-302</span>')

    // Task status badges + dependency marker after badge
    expect(html).toContain("Hoàn tất")
    expect(html).toContain("Sẵn sàng")
    expect(html).toContain("Đã hủy")
    expect(html).toContain('data-testid="plan-tree-task-blocked-t3"')
    expect(html).toContain("Chờ TASK-302")

    // Every animation class has motion-reduce:animate-none
    const animated = html.match(/class="[^"]*animate-[^"]*"/g) ?? []
    expect(animated.length).toBeGreaterThan(0)
    for (const c of animated) expect(c).toContain("motion-reduce:animate-none")
  })

  it("collapses fully completed plans under 'n plan đã xong' and expands when requested", () => {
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
      <PlanTree
        plans={plans}
        selectedPlanId="project"
        selectedTaskId=""
        onSelectPlan={vi.fn()}
        onSelectTask={vi.fn()}
      />
    )
    expect(collapsedHtml).toContain("2 plan đã xong")
    expect(collapsedHtml).not.toContain("P01 · Done One")
    expect(collapsedHtml).not.toContain("P02 · Done Two")

    const expandedHtml = renderToString(
      <PlanTree
        plans={plans}
        selectedPlanId="project"
        selectedTaskId=""
        onSelectPlan={vi.fn()}
        onSelectTask={vi.fn()}
        defaultExpandedCompleted
      />
    )
    expect(expandedHtml).toContain("P01 · Done One")
    expect(expandedHtml).toContain("P02 · Done Two")
    expect(expandedHtml).toContain("Hoàn tất")
  })

  it("shows 'Run all đang chạy' when run-all-store is active for the plan", () => {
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
      <PlanTree
        plans={plans}
        selectedPlanId="req-active"
        selectedTaskId=""
        onSelectPlan={vi.fn()}
        onSelectTask={vi.fn()}
      />
    )
    expect(html).toContain('data-testid="plan-tree-run-all"')
    expect(html).toContain("Run all đang chạy")
  })

  it("renders status icon + Vietnamese label for all 7 task status kinds including NEEDS_INPUT/BLOCKED and WAITING_APPROVAL", () => {
    const plans: PlanProgressGroup[] = [
      {
        id: "req-all",
        planId: "plan-all",
        title: "P04 · All States",
        tasks: [
          { id: "t-needs", key: "TASK-1", title: "Env", state: "NEEDS_INPUT" },
          { id: "t-blocked", key: "TASK-2", title: "Blocked", state: "BLOCKED" },
          { id: "t-wait", key: "TASK-3", title: "Wait", state: "WAITING_APPROVAL" },
        ],
      },
    ]

    const html = renderToString(
      <PlanTree
        plans={plans}
        selectedPlanId="req-all"
        selectedTaskId="t-needs"
        onSelectPlan={vi.fn()}
        onSelectTask={vi.fn()}
      />
    )
    expect(html).toContain("Cần bạn")
    expect(html).toContain("Chờ duyệt")
    expect(html).toContain("<svg")
    // Plan shows highest priority status (needs_input > waiting_approval)
    expect(html).toMatch(/data-testid="plan-tree-status-req-all"[^>]*data-status-kind="needs_input"/)
    // Selected task has aria-pressed="true", parent plan does not
    expect(html).toMatch(/data-testid="plan-tree-task-t-needs"[^>]*aria-pressed="true"/)
    expect(html).toMatch(/data-testid="plan-tree-plan-req-all"[^>]*aria-pressed="false"/)
  })
})
