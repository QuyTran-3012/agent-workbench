import { afterEach, describe, expect, it, vi } from "vitest"
import { renderToString } from "react-dom/server"
import { PlanTree } from "./plan-tree"
import { runAllStore } from "@/modules/ai-office/run-all-store"
import type { PlanProgressGroup } from "@/modules/ai-office/plan-progress"
import { dictionaries } from "@/lib/i18n"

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

    // Plan rows show status badges (dots for running / icon + text) and n/N progress even when collapsed
    expect(html).toContain('data-testid="plan-tree-status-req-1"')
    expect(html).toContain('data-testid="running-dots"')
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

  it("shows Square stop button and store status text under title when run-all-store is active for the plan", () => {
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
    expect(html).toContain("Đang chạy plan")
    expect(html).toContain('data-testid="plan-tree-run-all-btn-req-active"')
    expect(html).toContain('aria-label="Dừng"')
    expect(html).toContain('title="Dừng"')
    expect(html).toContain("lucide-square")
  })

  it("shows plan row run-all button with count badge only when plan has APPROVED tasks, and hides on completed or non-APPROVED plans", () => {
    const plans: PlanProgressGroup[] = [
      {
        id: "req-runnable",
        planId: "plan-runnable",
        title: "P01 · Runnable",
        tasks: [
          { id: "t1", key: "TASK-101", title: "A", state: "APPROVED" },
          { id: "t2", key: "TASK-102", title: "B", state: "APPROVED" },
          { id: "t3", key: "TASK-103", title: "C", state: "APPROVED" },
          { id: "t4", key: "TASK-104", title: "D", state: "COMPLETED" },
        ],
      },
      {
        id: "req-waiting",
        planId: "plan-waiting",
        title: "P02 · No Approved",
        tasks: [
          { id: "t5", key: "TASK-201", title: "E", state: "WAITING_APPROVAL" },
          { id: "t6", key: "TASK-202", title: "F", state: "FAILED" },
        ],
      },
      {
        id: "req-done",
        planId: "plan-done",
        title: "P03 · Done",
        tasks: [
          { id: "t7", key: "TASK-301", title: "G", state: "COMPLETED" },
          { id: "t8", key: "TASK-302", title: "H", state: "CANCELLED" },
        ],
      },
    ]

    const html = renderToString(
      <PlanTree
        plans={plans}
        selectedPlanId="req-runnable"
        selectedTaskId=""
        onSelectPlan={vi.fn()}
        onSelectTask={vi.fn()}
        defaultExpandedCompleted
      />
    )

    expect(html).toContain('data-testid="plan-tree-run-all-btn-req-runnable"')
    expect(html).toContain('aria-label="Chạy tất cả task của plan"')
    expect(html).toContain('title="Chạy tất cả task của plan"')
    expect(html).toContain('data-testid="plan-tree-run-all-count-req-runnable"')
    expect(html).toMatch(/data-testid="plan-tree-run-all-count-req-runnable"[^>]*>3</)

    expect(html).not.toContain('data-testid="plan-tree-run-all-btn-req-waiting"')
    expect(html).not.toContain('data-testid="plan-tree-run-all-btn-req-done"')
    expect(html).toContain("Đã xong 1/1")
  })

  it("renders task row Play/RotateCcw actions, disables blocked task with reason tooltip, and restores CANCELLED", () => {
    const plans: PlanProgressGroup[] = [
      {
        id: "req-tasks",
        planId: "plan-tasks",
        title: "P05 · Task Actions",
        tasks: [
          { id: "t-ready", key: "TASK-300", title: "Ready", state: "APPROVED" },
          {
            id: "t-blocked",
            key: "TASK-302",
            title: "Blocked dep",
            state: "APPROVED",
            dependsOn: [{ key: "TASK-301", state: "RUNNING" }],
          },
          { id: "t-failed", key: "TASK-303", title: "Failed", state: "FAILED" },
          { id: "t-needs", key: "TASK-304", title: "Needs input", state: "NEEDS_INPUT" },
          { id: "t-blk", key: "TASK-305", title: "Blocked state", state: "BLOCKED" },
          { id: "t-cancel", key: "TASK-306", title: "Cancelled", state: "CANCELLED" },
          { id: "t-run", key: "TASK-307", title: "Running", state: "RUNNING" },
          { id: "t-done", key: "TASK-308", title: "Done", state: "COMPLETED" },
        ],
      },
    ]

    const html = renderToString(
      <PlanTree
        plans={plans}
        selectedPlanId="req-tasks"
        selectedTaskId="t-ready"
        onSelectPlan={vi.fn()}
        onSelectTask={vi.fn()}
      />
    )

    // Unblocked APPROVED (selected) -> enabled Play, visible on selected row
    const readyBtn = html.match(/<button[^>]*data-testid="plan-tree-task-action-t-ready"[^>]*>/)?.[0] ?? ""
    expect(readyBtn).toContain('aria-label="Chạy task"')
    expect(readyBtn).toContain('title="Chạy task"')
    expect(readyBtn).not.toMatch(/\sdisabled(?:=""|\s|>)/)
    expect(readyBtn).toContain("opacity-100")
    expect(readyBtn).not.toContain("md:opacity-0")

    // Blocked APPROVED (unselected) -> disabled Play with reason tooltip, hover/focus reveal on wide screens
    const blockedBtn = html.match(/<button[^>]*data-testid="plan-tree-task-action-t-blocked"[^>]*>/)?.[0] ?? ""
    expect(blockedBtn).toMatch(/\sdisabled(?:=""|\s|>)/)
    expect(blockedBtn).toContain('title="Chờ TASK-301 hoàn tất"')
    expect(blockedBtn).toContain('aria-label="Chờ TASK-301 hoàn tất"')
    expect(blockedBtn).toContain("md:opacity-0")
    expect(blockedBtn).toContain("md:group-hover/task:opacity-100")
    expect(blockedBtn).toContain("md:group-focus-within/task:opacity-100")

    // Retryable states -> RotateCcw
    for (const id of ["t-failed", "t-needs", "t-blk"]) {
      const btn = html.match(new RegExp(`<button[^>]*data-testid="plan-tree-task-action-${id}"[^>]*>`))?.[0] ?? ""
      expect(btn).toContain('data-action-kind="retry"')
      expect(btn).toContain('aria-label="Chạy lại"')
    }
    const cancelBtn = html.match(/<button[^>]*data-testid="plan-tree-task-action-t-cancel"[^>]*>/)?.[0] ?? ""
    expect(cancelBtn).toContain('aria-label="Khôi phục và chạy lại"')
    expect(cancelBtn).toContain('title="Khôi phục và chạy lại"')

    // Non-actionable states -> no button
    expect(html).not.toContain('data-testid="plan-tree-task-action-t-run"')
    expect(html).not.toContain('data-testid="plan-tree-task-action-t-done"')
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

  it("renders with English labels without any Vietnamese diacritics", () => {
    const plans: PlanProgressGroup[] = [
      {
        id: "req-en-1",
        planId: "plan-en-1",
        title: "P01 · English Plan",
        tasks: [
          { id: "t1", key: "TASK-401", title: "Setup", state: "COMPLETED" },
          { id: "t2", key: "TASK-402", title: "Build", state: "APPROVED", dependsOn: [{ key: "TASK-401", state: "COMPLETED" }] },
          { id: "t3", key: "TASK-403", title: "Blocked", state: "APPROVED", dependsOn: [{ key: "TASK-402", state: "APPROVED" }] },
          { id: "t4", key: "TASK-404", title: "Waiting", state: "WAITING_APPROVAL" },
          { id: "t5", key: "TASK-405", title: "Broken", state: "FAILED" },
        ],
      },
      {
        id: "req-en-done",
        planId: "plan-en-done",
        title: "P02 · Completed",
        tasks: [{ id: "t6", key: "TASK-501", title: "Finished", state: "COMPLETED" }],
      },
    ]

    const html = renderToString(
      <PlanTree
        plans={plans}
        selectedPlanId="req-en-1"
        selectedTaskId=""
        onSelectPlan={vi.fn()}
        onSelectTask={vi.fn()}
        labels={dictionaries.en.aiOffice.mission.tree}
        actionLabels={dictionaries.en.aiOffice.mission.overviewActions}
        defaultExpandedCompleted
      />
    ).replace(/<!-- -->/g, "")

    expect(html).toContain("Completed")
    expect(html).toContain("Ready")
    expect(html).toContain("Waiting approval")
    expect(html).toContain("Failed")
    expect(html).toContain("Waiting for TASK-402")
    expect(html).toContain("1 completed plans")
    expect(html).toContain("Done 1/1")
    expect(html).not.toMatch(/[àáảãạăằắẳẵặâầấẩẫậđèéẻẽẹêềếểễệìíỉĩịòóỏõọôồốổỗộơờớởỡợùúủũụưừứửữựỳýỷỹỵÀÁẢÃẠĂẰẮẲẴẶÂẦẤẨẪẬĐÈÉẺẼẸÊỀẾỂỄỆÌÍỈĨỊÒÓỎÕỌÔỒỐỔỖỘƠỜỚỞỠỢÙÚỦŨỤƯỪỨỬỮỰỲÝỶỸỴ]/)
  })

  it("renders with Vietnamese labels without English defaults", () => {
    const plans: PlanProgressGroup[] = [
      {
        id: "req-vi-1",
        planId: "plan-vi-1",
        title: "P01 · Kế hoạch Việt",
        tasks: [
          { id: "t1", key: "TASK-401", title: "Bước 1", state: "NEEDS_INPUT" },
          { id: "t2", key: "TASK-402", title: "Bước 2", state: "FAILED" },
          { id: "t3", key: "TASK-403", title: "Bước 3", state: "APPROVED" },
        ],
      },
    ]

    const html = renderToString(
      <PlanTree
        plans={plans}
        selectedPlanId="req-vi-1"
        selectedTaskId=""
        onSelectPlan={vi.fn()}
        onSelectTask={vi.fn()}
        labels={dictionaries.vi.aiOffice.mission.tree}
        actionLabels={dictionaries.vi.aiOffice.mission.overviewActions}
      />
    ).replace(/<!-- -->/g, "")

    expect(html).toContain("Cần bạn")
    expect(html).toContain("Lỗi")
    expect(html).toContain("Sẵn sàng")
    for (const forbidden of [
      "Stage details",
      "Run history",
      "Totals",
      "Needs you",
      "Failed",
      "Work &amp; Tasks",
      "Waiting approval",
    ]) {
      expect(html).not.toContain(forbidden)
    }
  })

  it("shows plan-level waiting chip with tooltip only when ready/waiting and formats external vs own-plan task blockers", () => {
    const plans: PlanProgressGroup[] = [
      {
        id: "req-ready-wait",
        planId: "plan-3",
        title: "P03 · Cross-plan UI",
        tasks: [
          {
            id: "t-301",
            key: "TASK-301",
            title: "Build UI",
            state: "APPROVED",
            dependsOn: [
              { key: "TASK-202", state: "RUNNING", planLabel: "P02", isExternal: true },
              { key: "TASK-401", state: "APPROVED", planLabel: "P03" },
            ],
          },
          {
            id: "t-302",
            key: "TASK-302",
            title: "Wire API",
            state: "APPROVED",
            dependsOn: [
              { key: "TASK-401", state: "APPROVED", planLabel: "P04", isExternal: true },
            ],
          },
        ],
      },
      {
        id: "req-waiting-approval",
        planId: "plan-5",
        title: "P05 · Waiting Plan",
        tasks: [
          {
            id: "t-501",
            key: "TASK-501",
            title: "Follow up",
            state: "WAITING_APPROVAL",
            dependsOn: [
              { key: "TASK-202", state: "RUNNING", planLabel: "P02", isExternal: true },
            ],
          },
        ],
      },
      {
        id: "req-running-blocked",
        planId: "plan-6",
        title: "P06 · Active With External Dep",
        tasks: [
          { id: "t-601", key: "TASK-601", title: "Running", state: "RUNNING" },
          {
            id: "t-602",
            key: "TASK-602",
            title: "Waiting",
            state: "APPROVED",
            dependsOn: [
              { key: "TASK-202", state: "RUNNING", planLabel: "P02", isExternal: true },
            ],
          },
        ],
      },
    ]

    const htmlVi = renderToString(
      <PlanTree
        plans={plans}
        selectedPlanId="req-ready-wait"
        selectedTaskId=""
        onSelectPlan={vi.fn()}
        onSelectTask={vi.fn()}
        labels={dictionaries.vi.aiOffice.mission.tree}
        actionLabels={dictionaries.vi.aiOffice.mission.overviewActions}
      />
    ).replace(/<!-- -->/g, "")

    // Plan rows ready/waiting show amber chip with tooltip of blocking task keys
    expect(htmlVi).toContain('data-testid="plan-tree-waiting-req-ready-wait"')
    expect(htmlVi).toContain("Chờ P02, P04")
    expect(htmlVi).toContain('title="Chờ P02 · TASK-202, P04 · TASK-401 hoàn tất"')
    expect(htmlVi).toContain('data-testid="plan-tree-waiting-req-waiting-approval"')
    expect(htmlVi).toContain("Chờ P02")
    // Running plan does not show plan-level waiting chip
    expect(htmlVi).not.toContain('data-testid="plan-tree-waiting-req-running-blocked"')

    // Task rows show plan label only for external blockers, own-plan stays raw key, run button disabled with full reason
    expect(htmlVi).toContain("Chờ P02 · TASK-202, TASK-401")
    expect(htmlVi).toContain("Chờ P04 · TASK-401")
    const blockedBtn =
      htmlVi.match(/<button[^>]*data-testid="plan-tree-task-action-t-301"[^>]*>/)?.[0] ?? ""
    expect(blockedBtn).toMatch(/\sdisabled(?:=""|\s|>)/)
    expect(blockedBtn).toContain('title="Chờ P02 · TASK-202, TASK-401 hoàn tất"')
    expect(blockedBtn).toContain('aria-label="Chờ P02 · TASK-202, TASK-401 hoàn tất"')

    // English locale renders cross-plan labels without Vietnamese diacritics
    const htmlEn = renderToString(
      <PlanTree
        plans={plans}
        selectedPlanId="req-ready-wait"
        selectedTaskId=""
        onSelectPlan={vi.fn()}
        onSelectTask={vi.fn()}
        labels={dictionaries.en.aiOffice.mission.tree}
        actionLabels={dictionaries.en.aiOffice.mission.overviewActions}
      />
    ).replace(/<!-- -->/g, "")

    expect(htmlEn).toContain("Waiting for P02, P04")
    expect(htmlEn).toContain('title="Waiting for P02 · TASK-202, P04 · TASK-401 to complete"')
    expect(htmlEn).toContain("Waiting for P02 · TASK-202, TASK-401")
    expect(htmlEn).not.toMatch(/[àáảãạăằắẳẵặâầấẩẫậđèéẻẽẹêềếểễệìíỉĩịòóỏõọôồốổỗộơờớởỡợùúủũụưừứửữựỳýỷỹỵÀÁẢÃẠĂẰẮẲẴẶÂẦẤẨẪẬĐÈÉẺẼẸÊỀẾỂỄỆÌÍỈĨỊÒÓỎÕỌÔỒỐỔỖỘƠỜỚỞỠỢÙÚỦŨỤƯỪỨỬỮỰỲÝỶỸỴ]/)
  })
})
