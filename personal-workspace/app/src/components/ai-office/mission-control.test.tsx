import { afterEach, describe, expect, it, vi } from "vitest"
import { renderToString } from "react-dom/server"
import {
  MissionControl,
  buildPlanSelectionUrl,
  resolveInitialPlanAndTask,
  type MissionLabels,
} from "./mission-control"
import { initialMissionState, projectEvents, MISSION_STAGES } from "@/modules/ai-office/event-projection"
import type { EventRecord } from "@/modules/ai-office/types"

const labels: MissionLabels = {
  stages: {},
  status: { idle: "Idle", running: "Running", completed: "Completed", failed: "Failed", blocked: "Blocked" },
  edge: { idle: "Idle", transferring: "Transferring", completed: "Done", failed: "Rejected" },
  metrics: { runs: "Runs", running: "Running", failed: "Failed", tokensCost: "Tokens / Cost", events: "Events" },
  board: "Tasks",
  taskStates: { BLOCKED: "Blocked task", COMPLETED: "Completed task", FAILED: "Failed task" },
  terminal: "Log",
  timeline: "Timeline",
  empty: "No events",
  contextSelect: "Context",
  contextPlanning: "Planning",
  contextTasks: "Tasks",
  plan: "Plan",
  planSelect: "Plan",
  taskSelect: "Task",
  allPlans: "All plans",
  allPlanTasks: "All plan tasks",
  lanes: {
    planning: "Planning",
    execution: "Execution",
    browserQa: "Browser QA",
    release: "Release",
  },
}

const ev = (id: string, type: string, payload: Record<string, unknown>, taskId: string = "t1"): EventRecord => ({
  id, projectId: "p", taskId, type, payload, createdAt: new Date(0),
})

const state = projectEvents(initialMissionState(), [
  ev("1", "run.started", { stage: "requirements" }),
  ev("2", "run.failed", { stage: "planning" }),
  ev("3", "task.blocked", { stage: "git" }),
  ev("4", "handoff.created", { fromStage: "requirements", toStage: "architecture" }),
])

describe("MissionControl", () => {
  afterEach(() => vi.unstubAllGlobals())

  it("renders status text and icon, not color only", () => {
    const html = renderToString(<MissionControl initialState={state} projectId="p" labels={labels} live={false} />)
    for (const w of ["Running", "Failed", "Blocked", "Idle"]) expect(html).toContain(w)
    expect(html).toContain("<svg")
    const handoffList = html.match(/<ul class="flex flex-col gap-1">[\s\S]*?<\/ul>/)?.[0]
    expect(handoffList).not.toMatch(/ to /)
  })

  it("adds no animation classes under reduced motion", () => {
    const html = renderToString(<MissionControl initialState={state} projectId="p" labels={labels} live={false} />)
    // every animation class must be paired with motion-reduce
    const animated = html.match(/class="[^"]*animate-[^"]*"/g) ?? []
    for (const c of animated) expect(c).toContain("motion-reduce:animate-none")
  })

  it("renders the 4 new metrics, single-line Tokens / Cost, and event count in terminal header", () => {
    const html = renderToString(<MissionControl initialState={state} projectId="p" labels={labels} live={false} />)
    expect(html).not.toContain('data-testid="metric-runs"')
    expect(html).toContain('data-testid="metric-running"')
    expect(html).toContain('data-testid="metric-needs-you"')
    expect(html).toContain('data-testid="metric-failed"')
    expect(html).toContain('data-testid="metric-ready"')
    expect(html).toContain("Chờ chạy")
    // Running across all contexts: 1
    expect(html).toContain(">1</dd>")
    // Tokens/Cost line under tiles when none: "- "
    expect(html).toContain('data-testid="metric-tokens-cost"')
    expect(html).toContain("Tokens / Cost: - ")
    // Event count in Nhật ký tab: (4)
    expect(html).toContain("Hoạt động")
    expect(html).toContain("Nhật ký (4)")
    // Plan tree workspace without legacy <select> dropdowns
    expect(html).toContain('data-testid="mission-workspace"')
    expect(html).toContain('data-testid="plan-tree"')
    expect(html).not.toContain("<select")
    expect(html).not.toContain('data-testid="plan-selector"')
    expect(html).not.toContain('data-testid="task-selector"')
  })

  it("calculates tokens and cost for completed nodes with usage", () => {
    const stateWithUsage = projectEvents(initialMissionState(), [
      ev("1", "run.started", { stage: "implementation" }),
      ev("2", "run.completed", {
        stage: "implementation",
        usage: { inputTokens: 4000, outputTokens: 1200, costUsd: 0.052 },
      }),
    ])
    const html = renderToString(
      <MissionControl initialState={stateWithUsage} projectId="p" labels={labels} live={false} />
    )
    expect(html).toContain("5,200 / $0.05")
  })

  it("renders context selector and choosing a different context changes stage cards", () => {
    // Multi-context state: t1 has implementation running; t2 has implementation completed
    const multiState = projectEvents(initialMissionState(), [
      ev("1", "task.created", { key: "TASK-101", title: "Setup Database" }, "t1"),
      ev("2", "run.started", { stage: "implementation" }, "t1"),
      ev("3", "task.created", { key: "TASK-102", title: "Add Payments" }, "t2"),
      ev("4", "run.started", { stage: "implementation" }, "t2"),
      ev("5", "run.completed", { stage: "implementation" }, "t2"),
    ])

    // Render with t1
    const htmlT1 = renderToString(
      <MissionControl initialState={multiState} projectId="p" labels={labels} live={false} initialContext="t1" />
    )
    // Context selector lists both tasks with key + title
    expect(htmlT1).toContain("TASK-101 · Setup Database")
    expect(htmlT1).toContain("TASK-102 · Add Payments")

    // t1 stage card for implementation is Running
    const t1ImplCard = htmlT1.match(/data-testid="node-implementation"[\s\S]*?<\/li>/)?.[0]
    expect(t1ImplCard).toContain("Running")
    expect(t1ImplCard).not.toContain("Completed")

    // Render with t2
    const htmlT2 = renderToString(
      <MissionControl initialState={multiState} projectId="p" labels={labels} live={false} initialContext="t2" />
    )
    // t2 stage card for implementation is Completed
    const t2ImplCard = htmlT2.match(/data-testid="node-implementation"[\s\S]*?<\/li>/)?.[0]
    expect(t2ImplCard).toContain("Completed")
  })

  it("passes lanes from events to FlowCanvas so only workflow stages and release lanes are drawn", () => {
    const stateWithLanes = projectEvents(initialMissionState(), [
      ev("1", "task.created", { key: "TASK-101", title: "Setup UI" }, "t1"),
      ev("2", "workflow.resolved", {
        workflowId: "frontend-feature",
        workflowVersion: "1.0",
        stages: ["implementation", "verification", "git", "final-review"],
      }, "t1"),
    ])

    const html = renderToString(
      <MissionControl initialState={stateWithLanes} projectId="p" labels={labels} live={false} initialContext="t1" />
    )

    // FlowCanvas receives lanes: execution lane title and nodes are rendered
    expect(html).toContain('data-testid="lane-title-execution"')
    expect(html).toContain('data-testid="lane-title-browser-qa"')
    expect(html).toContain('data-testid="lane-title-release"')
    expect(html).not.toContain('data-testid="lane-title-planning"')

    // No security node (not in frontend-feature workflow)
    expect(html).not.toContain('data-testid="node-security"')
    // Push and deployment are rendered in release lane
    expect(html).toContain('data-testid="node-push"')
    expect(html).toContain('data-testid="node-deployment"')
  })

  it("groups mobile list under lane titles when lanes exist and dims idle on-demand stages", () => {
    const stateWithLanes = projectEvents(initialMissionState(), [
      ev("1", "task.created", { key: "TASK-101", title: "Setup UI" }, "t1"),
      ev("2", "workflow.resolved", {
        workflowId: "frontend-feature",
        workflowVersion: "1.0",
        stages: ["implementation", "verification", "git", "final-review"],
      }, "t1"),
    ])

    const html = renderToString(
      <MissionControl initialState={stateWithLanes} projectId="p" labels={labels} live={false} initialContext="t1" />
    )

    // Mobile groups container is present
    expect(html).toContain('data-testid="mobile-stage-groups"')
    expect(html).toContain('data-testid="mobile-lane-title-execution"')
    expect(html).toContain('data-testid="mobile-lane-title-browser-qa"')
    expect(html).toContain('data-testid="mobile-lane-title-release"')
    expect(html).not.toContain('data-testid="mobile-lane-title-planning"')

    // Browser QA and release cards are dimmed when idle
    const mobileSection = html.match(/data-testid="mobile-stage-groups"[\s\S]*?<\/div>\s*<\/div>\s*<\/div>/)?.[0] ?? html
    expect(mobileSection).toContain("opacity-50")
  })

  it("keeps flat MISSION_STAGES list for old state without events", () => {
    const html = renderToString(<MissionControl initialState={state} projectId="p" labels={labels} live={false} initialContext="project" />)

    // No mobile groups
    expect(html).not.toContain('data-testid="mobile-stage-groups"')

    // All 14 MISSION_STAGES cards are rendered in mobile ol
    for (const stage of MISSION_STAGES) {
      expect(html).toContain(`data-testid="node-${stage}"`)
    }
  })

  it("only lists real plan and task contexts supplied by Overview", () => {
    const stateWithNoise = projectEvents(state, [
      ev("5", "task.created", { key: "TASK-900", title: "Other plan task" }, "other-task"),
      { id: "6", projectId: "p", requestId: "unknown-request", type: "run.started", payload: { stage: "planning" }, createdAt: new Date(0) },
    ])
    const html = renderToString(
      <MissionControl
        initialState={stateWithNoise}
        projectId="p"
        labels={labels}
        live={false}
        initialContext="p01"
        contextGroups={[{ id: "p01", title: "P01 · Foundation", tasks: [{ id: "t1", key: "TASK-101", title: "Setup Database", state: "PLANNED" }] }]}
      />
    )
    const treeHtml = html.match(/data-testid="plan-tree"[\s\S]*?<\/aside>/)?.[0] ?? ""
    expect(treeHtml).toContain("P01 · Foundation")
    expect(treeHtml).not.toContain("unknown-request")
    expect(treeHtml).toContain("TASK-101")
    expect(treeHtml).toContain("Setup Database")
    expect(treeHtml).not.toContain("other-task")
  })

  it("labels context options as Plan · <first 8 chars> for contexts without a known task", () => {
    const planState = projectEvents(initialMissionState(), [
      {
        id: "1",
        projectId: "p",
        requestId: "dd8f3acc-1234-5678-90ab",
        type: "run.started",
        payload: { stage: "requirements" },
        createdAt: new Date(0),
      },
    ])
    const html = renderToString(
      <MissionControl initialState={planState} projectId="p" labels={labels} live={false} />
    )
    expect(html).toContain("Plan · dd8f3acc")
  })

  it("renders PlanTree without dropdowns, keeps unselected plans collapsed, and expands selected plan tasks", () => {
    const contextGroups = [
      {
        id: "req-1",
        title: "P01 · Foundation",
        tasks: [
          { id: "task-101", key: "TASK-101", title: "Setup Database", state: "PLANNED" },
          { id: "task-102", key: "TASK-102", title: "Setup Auth", state: "PLANNED" },
        ],
      },
      {
        id: "req-2",
        title: "P02 · Architecture",
        tasks: [{ id: "task-201", key: "TASK-201", title: "Design API", state: "PLANNED" }],
      },
    ]

    // All plans selected explicitly -> plans rendered collapsed, stage diagram hidden
    const htmlAll = renderToString(
      <MissionControl
        initialState={state}
        projectId="p"
        labels={labels}
        live={false}
        initialContext="project"
        contextGroups={contextGroups}
      />
    )
    expect(htmlAll).not.toContain("<select")
    expect(htmlAll).toContain('data-testid="plan-tree-plan-req-1"')
    expect(htmlAll).toContain("P01 · Foundation")
    expect(htmlAll).toContain('data-testid="plan-tree-plan-req-2"')
    expect(htmlAll).toContain("P02 · Architecture")
    expect(htmlAll).not.toContain('data-testid="plan-tree-task-task-101"')
    expect(htmlAll).not.toContain('data-testid="plan-tree-task-task-201"')

    // Plan req-1 selected -> req-1 is expanded and lists only req-1 tasks
    const htmlPlan1 = renderToString(
      <MissionControl
        initialState={state}
        projectId="p"
        labels={labels}
        live={false}
        initialContext="req-1"
        contextGroups={contextGroups}
      />
    )
    expect(htmlPlan1).toMatch(/data-testid="plan-tree-plan-req-1"[^>]*aria-pressed="true"/)
    expect(htmlPlan1).toContain('data-testid="plan-tree-tasks-req-1"')
    expect(htmlPlan1).toContain("TASK-101")
    expect(htmlPlan1).toContain("Setup Database")
    expect(htmlPlan1).toContain("TASK-102")
    expect(htmlPlan1).toContain("Setup Auth")
    expect(htmlPlan1).not.toContain('data-testid="plan-tree-task-task-201"')

    // Task task-101 selected -> Plan resolves to req-1 and Task selects task-101
    const resolved = resolveInitialPlanAndTask("task-101", contextGroups, state)
    expect(resolved).toEqual({ planId: "req-1", taskId: "task-101" })

    // Changing plan builds URL without reload
    expect(buildPlanSelectionUrl("/ai-office", "?project=p", "p", "req-2")).toBe("/ai-office?project=p&request=req-2")
    expect(buildPlanSelectionUrl("/ai-office", "?project=p&request=req-2", "p", "project")).toBe("/ai-office?project=p")
  })

  it("counts APPROVED tasks in Chờ chạy tile scoped to selected plan or all plans", () => {
    const contextGroups = [
      {
        id: "req-1",
        title: "P01",
        tasks: [
          { id: "t1", key: "TASK-1", title: "Task 1", state: "APPROVED" },
          { id: "t2", key: "TASK-2", title: "Task 2", state: "PLANNED" },
        ],
      },
      {
        id: "req-2",
        title: "P02",
        tasks: [
          { id: "t3", key: "TASK-3", title: "Task 3", state: "APPROVED" },
          { id: "t4", key: "TASK-4", title: "Task 4", state: "APPROVED" },
        ],
      },
    ]

    const htmlReq1 = renderToString(
      <MissionControl initialState={initialMissionState()} projectId="p" labels={labels} live={false} initialContext="req-1" contextGroups={contextGroups} />
    )
    expect(htmlReq1.match(/data-testid="metric-ready"[\s\S]*?<\/dd>/)?.[0]).toContain(">1</dd>")

    const htmlAll = renderToString(
      <MissionControl initialState={initialMissionState()} projectId="p" labels={labels} live={false} initialContext="project" contextGroups={contextGroups} />
    )
    expect(htmlAll.match(/data-testid="metric-ready"[\s\S]*?<\/dd>/)?.[0]).toContain(">3</dd>")
  })

  it("determines contextKind as request for planning group and task for task context", () => {
    const contextGroups = [
      {
        id: "req-1",
        title: "Feature Request 1",
        tasks: [{ id: "task-1", key: "TASK-1", title: "Task One", state: "PLANNED" }],
      },
    ]

    const htmlReq = renderToString(
      <MissionControl
        initialState={state}
        projectId="p"
        labels={labels}
        live={false}
        initialContext="req-1"
        contextGroups={contextGroups}
      />
    )
    expect(htmlReq).toContain("Feature Request 1")

    const htmlTask = renderToString(
      <MissionControl
        initialState={state}
        projectId="p"
        labels={labels}
        live={false}
        initialContext="task-1"
        contextGroups={contextGroups}
      />
    )
    expect(htmlTask).toContain("TASK-1 · Task One")
  })

  it("metric \"Cần bạn\" counts only NEEDS_INPUT; \"lỗi\" excludes it", () => {
    const mixedState = projectEvents(initialMissionState(), [
      ev("1", "task.state_changed", { key: "T-1", title: "Missing env", to: "NEEDS_INPUT" }, "t1"),
      ev("2", "task.needs_input", { inputKind: "missing_env", itemLabels: ["API_KEY"] }, "t1"),
      ev("3", "task.state_changed", { key: "T-2", title: "Broken", to: "FAILED" }, "t2"),
      ev("4", "task.state_changed", { key: "T-3", title: "Blocked", to: "BLOCKED" }, "t3"),
    ])

    const html = renderToString(
      <MissionControl
        initialState={mixedState}
        projectId="p"
        labels={{
          ...labels,
          metrics: { ...labels.metrics, needsYou: "Cần bạn", failed: "Lỗi" },
        }}
        live={false}
      />
    )

    const needsYouTile = html.match(/data-testid="metric-needs-you"[\s\S]*?<\/dd>/)?.[0]
    expect(needsYouTile).toContain("Cần bạn")
    expect(needsYouTile).toContain(">1</dd>")

    const failedTile = html.match(/data-testid="metric-failed"[\s\S]*?<\/dd>/)?.[0]
    expect(failedTile).toContain("Lỗi")
    expect(failedTile).toContain(">2</dd>")
  })

  it("scopes context task list and all 5 stat tiles to the selected plan, falling back to project when none selected", () => {
    const multiPlanState = projectEvents(initialMissionState(), [
      ev("1", "task.state_changed", { key: "TASK-1", title: "P1 Task", to: "NEEDS_INPUT" }, "t1"),
      ev("2", "run.started", { stage: "implementation" }, "t1"),
      ev("3", "run.completed", { stage: "implementation", usage: { inputTokens: 1000, outputTokens: 500, costUsd: 0.02 } }, "t1"),
      ev("4", "task.state_changed", { key: "TASK-2", title: "P2 Task A", to: "FAILED" }, "t2"),
      ev("5", "run.started", { stage: "verification" }, "t2"),
      ev("6", "task.state_changed", { key: "TASK-3", title: "P2 Task B", to: "RUNNING" }, "t3"),
      ev("7", "run.started", { stage: "git" }, "t3"),
      ev("8", "run.completed", { stage: "git", usage: { inputTokens: 3000, outputTokens: 1000, costUsd: 0.04 } }, "t3"),
    ])

    const contextGroups = [
      {
        id: "req-1",
        title: "P01 · Plan One",
        tasks: [{ id: "t1", key: "TASK-1", title: "P1 Task", state: "NEEDS_INPUT" }],
      },
      {
        id: "req-2",
        title: "P02 · Plan Two",
        tasks: [
          { id: "t2", key: "TASK-2", title: "P2 Task A", state: "FAILED" },
          { id: "t3", key: "TASK-3", title: "P2 Task B", state: "RUNNING" },
        ],
      },
    ]

    // Selected plan req-1: only P01 stats and P01 tasks expanded
    const htmlP1 = renderToString(
      <MissionControl
        initialState={multiPlanState}
        projectId="p"
        labels={labels}
        live={false}
        initialContext="req-1"
        contextGroups={contextGroups}
      />
    )
    const treeP1 = htmlP1.match(/data-testid="plan-tree"[\s\S]*?<\/aside>/)?.[0] ?? ""
    expect(treeP1).toContain("P01 · Plan One")
    expect(treeP1).toContain("P02 · Plan Two")
    expect(treeP1).toContain("TASK-1")
    expect(treeP1).toContain("P1 Task")
    expect(treeP1).not.toContain("P2 Task A")

    expect(htmlP1.match(/data-testid="metric-running"[\s\S]*?<\/dd>/)?.[0]).toContain(">0</dd>")
    expect(htmlP1.match(/data-testid="metric-needs-you"[\s\S]*?<\/dd>/)?.[0]).toContain(">1</dd>")
    expect(htmlP1.match(/data-testid="metric-failed"[\s\S]*?<\/dd>/)?.[0]).toContain(">0</dd>")
    expect(htmlP1.match(/data-testid="metric-ready"[\s\S]*?<\/dd>/)?.[0]).toContain(">0</dd>")
    expect(htmlP1.match(/data-testid="metric-tokens-cost"[\s\S]*?<\/p>/)?.[0]).toContain("1,500 / $0.02")

    // Selected plan req-2: only P02 stats and P02 tasks expanded
    const htmlP2 = renderToString(
      <MissionControl
        initialState={multiPlanState}
        projectId="p"
        labels={labels}
        live={false}
        initialContext="req-2"
        contextGroups={contextGroups}
      />
    )
    const treeP2 = htmlP2.match(/data-testid="plan-tree"[\s\S]*?<\/aside>/)?.[0] ?? ""
    expect(treeP2).toContain("TASK-2")
    expect(treeP2).toContain("P2 Task A")
    expect(treeP2).not.toContain("P1 Task")

    expect(htmlP2.match(/data-testid="metric-running"[\s\S]*?<\/dd>/)?.[0]).toContain(">1</dd>")
    expect(htmlP2.match(/data-testid="metric-needs-you"[\s\S]*?<\/dd>/)?.[0]).toContain(">0</dd>")
    expect(htmlP2.match(/data-testid="metric-failed"[\s\S]*?<\/dd>/)?.[0]).toContain(">1</dd>")
    expect(htmlP2.match(/data-testid="metric-ready"[\s\S]*?<\/dd>/)?.[0]).toContain(">0</dd>")
    expect(htmlP2.match(/data-testid="metric-tokens-cost"[\s\S]*?<\/p>/)?.[0]).toContain("4,000 / $0.04")
  })

  it("places PlanTree row actions inside column 1 without floating OverviewActions strip", () => {
    const contextGroups = [
      {
        id: "req-1",
        title: "P01 · Plan One",
        planId: "plan-1",
        tasks: [{ id: "t-approved", key: "TASK-1", title: "Task 1", state: "APPROVED" }],
      },
    ]
    const html = renderToString(
      <MissionControl
        initialState={state}
        projectId="p"
        labels={{ ...labels, overviewActions: { runAllPlan: "Chạy tất cả task của plan" } }}
        live={false}
        initialContext="req-1"
        contextGroups={contextGroups}
      />
    )
    const colTree = html.match(/<aside[^>]*data-testid="mission-col-tree"[^>]*>[\s\S]*?<\/aside>/)?.[0] ?? ""
    expect(colTree).toContain("w-full")
    expect(colTree).toContain("min-w-0")
    expect(html).toContain("lg:grid-cols-[300px_minmax(0,1fr)]")
    expect(colTree).not.toContain('data-testid="overview-run-all"')
    expect(colTree).not.toContain('data-testid="overview-run-task"')
    expect(colTree).toContain('data-testid="plan-tree-run-all-btn-req-1"')
    expect(colTree).toContain("Chạy tất cả task của plan")
  })

  it("computes runs, tokens, and cost task-scoped when a single task is selected, falling back to plan then project", () => {
    const contextGroups = [
      {
        id: "req-1",
        title: "P01 · Plan One",
        tasks: [
          { id: "t1", key: "TASK-101", title: "Task 101", state: "COMPLETED" },
          { id: "t2", key: "TASK-102", title: "Task 102", state: "COMPLETED" },
        ],
      },
    ]
    const contextStats = {
      t1: { runs: 17, inputTokens: 1700, outputTokens: 850, costUsd: 0.17, hasUsage: true },
      t2: { runs: 3, inputTokens: 300, outputTokens: 150, costUsd: 0.03, hasUsage: true },
      "req-1": { runs: 2, inputTokens: 200, outputTokens: 100, costUsd: 0.02, hasUsage: true },
      "req-other": { runs: 5, inputTokens: 500, outputTokens: 250, costUsd: 0.05, hasUsage: true },
    }

    // Task-scoped (t1): 2,550 / $0.17
    const htmlTask = renderToString(
      <MissionControl
        initialState={initialMissionState()}
        projectId="p"
        labels={labels}
        live={false}
        initialContext="t1"
        contextGroups={contextGroups}
        contextStats={contextStats}
      />
    )
    expect(htmlTask.match(/data-testid="metric-tokens-cost"[\s\S]*?<\/p>/)?.[0]).toContain("2,550 / $0.17")

    // Plan-scoped (req-1): 3,300 / $0.22
    const htmlPlan = renderToString(
      <MissionControl
        initialState={initialMissionState()}
        projectId="p"
        labels={labels}
        live={false}
        initialContext="req-1"
        contextGroups={contextGroups}
        contextStats={contextStats}
      />
    )
    expect(htmlPlan.match(/data-testid="metric-tokens-cost"[\s\S]*?<\/p>/)?.[0]).toContain("3,300 / $0.22")

    // Project-scoped fallback: 4,050 / $0.27
    const htmlProject = renderToString(
      <MissionControl
        initialState={initialMissionState()}
        projectId="p"
        labels={labels}
        live={false}
        initialContext="project"
        contextGroups={contextGroups}
        contextStats={contextStats}
      />
    )
    expect(htmlProject.match(/data-testid="metric-tokens-cost"[\s\S]*?<\/p>/)?.[0]).toContain("4,050 / $0.27")
  })

  it("hides plan row Run all when none APPROVED and shows Đã xong n/n badge on completed plan row", () => {
    const htmlWaiting = renderToString(
      <MissionControl
        initialState={initialMissionState()}
        projectId="p"
        labels={labels}
        live={false}
        initialContext="req-1"
        contextGroups={[
          {
            id: "req-1",
            title: "P01 · Waiting",
            planId: "plan-1",
            tasks: [{ id: "t1", key: "TASK-1", title: "Task 1", state: "WAITING_APPROVAL" }],
          },
        ]}
      />
    )
    expect(htmlWaiting).not.toContain('data-testid="plan-tree-run-all-btn-req-1"')

    const htmlCompleted = renderToString(
      <MissionControl
        initialState={initialMissionState()}
        projectId="p"
        labels={labels}
        live={false}
        initialContext="req-1"
        contextGroups={[
          {
            id: "req-1",
            title: "P01 · Done",
            planId: "plan-1",
            tasks: [
              { id: "t1", key: "TASK-1", title: "Task 1", state: "COMPLETED" },
              { id: "t2", key: "TASK-2", title: "Task 2", state: "CANCELLED" },
            ],
          },
        ]}
      />
    )
    expect(htmlCompleted).not.toContain('data-testid="plan-tree-run-all-btn-req-1"')
    expect(htmlCompleted).toContain('data-testid="plan-tree-count-req-1"')
    expect(htmlCompleted).toContain("Đã xong 1/1")
  })

  it("renders PlanTree, hides stage diagram on All plans, and draws only planning lane when a plan is selected", () => {
    const contextGroups = [
      {
        id: "req-1",
        title: "P01 · Plan One",
        planId: "plan-1",
        tasks: [
          { id: "t1", key: "TASK-301", title: "First", state: "RUNNING" },
          {
            id: "t2",
            key: "TASK-302",
            title: "Second",
            state: "APPROVED",
            dependsOn: [{ key: "TASK-301", state: "RUNNING" }],
          },
        ],
      },
    ]

    // All plans selected -> no stage diagram, shows hint + PlanTree
    const htmlAll = renderToString(
      <MissionControl
        initialState={initialMissionState()}
        projectId="p"
        labels={labels}
        live={false}
        initialContext="project"
        contextGroups={contextGroups}
      />
    )
    expect(htmlAll).toContain('data-testid="plan-tree"')
    expect(htmlAll).toContain('data-testid="select-plan-hint"')
    expect(htmlAll).toContain("Chọn một plan để xem sơ đồ")
    expect(htmlAll).not.toContain('data-testid="mobile-stage-groups"')

    // Plan selected (no task) -> planning lane only on mobile, task row shows Chờ TASK-301
    const htmlPlan = renderToString(
      <MissionControl
        initialState={initialMissionState()}
        projectId="p"
        labels={labels}
        live={false}
        initialContext="req-1"
        contextGroups={contextGroups}
      />
    )
    expect(htmlPlan).toContain('data-testid="mobile-lane-title-planning"')
    expect(htmlPlan).not.toContain('data-testid="mobile-lane-title-execution"')
    expect(htmlPlan).toContain('data-testid="plan-tree-task-blocked-t2"')
    expect(htmlPlan).toContain("Chờ TASK-301")

    // Blocked task selected -> row action button disabled with reason tooltip
    const htmlTask = renderToString(
      <MissionControl
        initialState={initialMissionState()}
        projectId="p"
        labels={labels}
        live={false}
        initialContext="t2"
        contextGroups={contextGroups}
      />
    )
    const runBtn = htmlTask.match(/<button[^>]*data-testid="plan-tree-task-action-t2"[^>]*>/)?.[0] ?? ""
    expect(runBtn).toMatch(/\sdisabled(?:=""|\s|>)/)
    expect(runBtn).toContain("Chờ TASK-301 hoàn tất")
    // Task with no events yet draws only execution/browser-qa/release lanes, never planning, and no plan-stages-link
    expect(htmlTask).toContain('data-testid="lane-title-execution"')
    expect(htmlTask).toContain('data-testid="mobile-lane-title-execution"')
    expect(htmlTask).not.toContain('data-testid="lane-title-planning"')
    expect(htmlTask).not.toContain('data-testid="mobile-lane-title-planning"')
    expect(htmlTask).not.toContain('data-testid="plan-stages-link"')
    expect(htmlTask).not.toContain("Giai đoạn plan")
    // Plan selected -> no plan-stages-link, no execution lane on desktop or mobile
    expect(htmlPlan).not.toContain('data-testid="plan-stages-link"')
    expect(htmlPlan).not.toContain("Giai đoạn plan")
    expect(htmlAll).not.toContain("Giai đoạn plan")
    expect(htmlPlan).toContain('data-testid="lane-title-planning"')
    expect(htmlPlan).not.toContain('data-testid="lane-title-execution"')
    // TaskBoard ("Tasks (n)" cards) removed; ActivityTabs ("Hoạt động") rendered
    expect(htmlTask).toContain('data-testid="activity-tabs"')
    expect(htmlTask).not.toContain("Blocked task")
  })

  it("scopes ActivityTabs handoffs and log to the selected plan or task, and shows empty state on All plans", () => {
    const multiPlanEvents = projectEvents(initialMissionState(), [
      {
        id: "1",
        projectId: "p",
        requestId: "req-1",
        type: "handoff.accepted",
        payload: { fromStage: "requirements", toStage: "architecture" },
        createdAt: new Date(0),
      },
      ev("2", "handoff.accepted", { fromStage: "implementation", toStage: "verification" }, "t1"),
      ev("3", "handoff.rejected", { fromStage: "verification", toStage: "security" }, "t2"),
    ])

    const contextGroups = [
      {
        id: "req-1",
        title: "P01 · Active",
        tasks: [
          { id: "t1", key: "TASK-101", title: "First", state: "COMPLETED" },
          { id: "t2", key: "TASK-102", title: "Second", state: "FAILED" },
        ],
      },
      {
        id: "req-10",
        title: "P10 · Never Ran",
        tasks: [{ id: "t10", key: "TASK-1001", title: "Untouched", state: "WAITING_APPROVAL" }],
      },
    ]

    // 1. Plan P10 that never ran: no handoff edges from P01, 0 log lines
    const htmlP10 = renderToString(
      <MissionControl
        initialState={multiPlanEvents}
        projectId="p"
        labels={labels}
        live={false}
        initialContext="req-10"
        contextGroups={contextGroups}
      />
    )
    expect(htmlP10).toContain("Chưa có bàn giao nào")
    expect(htmlP10).toContain("Nhật ký (0)")
    expect(htmlP10).not.toContain("handoff-edge-")

    // 2. Plan P01: includes planning handoff + t1 & t2 task handoffs, all 3 log lines
    const htmlP01 = renderToString(
      <MissionControl
        initialState={multiPlanEvents}
        projectId="p"
        labels={labels}
        live={false}
        initialContext="req-1"
        contextGroups={contextGroups}
      />
    )
    expect(htmlP01).toContain("Handoff (3)")
    expect(htmlP01).toContain("Nhật ký (3)")
    expect(htmlP01).toContain('data-testid="handoff-edge-implementation-&gt;verification"')
    expect(htmlP01).toContain('data-testid="handoff-edge-verification-&gt;security"')

    // 3. Task t1 only: includes only t1 handoff and t1 log line
    const htmlT1 = renderToString(
      <MissionControl
        initialState={multiPlanEvents}
        projectId="p"
        labels={labels}
        live={false}
        initialContext="t1"
        contextGroups={contextGroups}
      />
    )
    expect(htmlT1).toContain("Handoff (1)")
    expect(htmlT1).toContain("Nhật ký (1)")
    expect(htmlT1).toContain('data-testid="handoff-edge-implementation-&gt;verification"')
    expect(htmlT1).not.toContain('data-testid="handoff-edge-verification-&gt;security"')

    // 4. All plans ("project"): shows empty state message and no handoffs
    const htmlProject = renderToString(
      <MissionControl
        initialState={multiPlanEvents}
        projectId="p"
        labels={labels}
        live={false}
        initialContext="project"
        contextGroups={contextGroups}
      />
    )
    expect(htmlProject).toContain("Chọn một plan hoặc task để xem hoạt động")
    expect(htmlProject).not.toContain("handoff-edge-")
    expect(htmlProject).toContain("Nhật ký (0)")
  })

  it("uses two-column items-stretch grid with docked details panel inside the flow frame when selected and no third column", () => {
    const contextGroups = [
      {
        id: "req-1",
        title: "P01 · Plan One",
        planId: "plan-1",
        tasks: [{ id: "t1", key: "TASK-101", title: "First", state: "RUNNING" }],
      },
    ]

    const richState = projectEvents(initialMissionState(), [
      ev(
        "1",
        "run.started",
        {
          stage: "requirements",
          cli: "claude",
          role: "requirement-analyst",
        },
        "t1"
      ),
      ev(
        "2",
        "run.completed",
        {
          stage: "requirements",
          usage: { inputTokens: 1500, outputTokens: 600, costUsd: 0.025 },
        },
        "t1"
      ),
    ])

    // Hidden by default -> no column 3, no details panel, column 2 uses remaining width and stretches to row height
    const htmlHidden = renderToString(
      <MissionControl
        initialState={richState}
        projectId="p"
        labels={labels}
        live={false}
        initialContext="t1"
        contextGroups={contextGroups}
      />
    )
    const workspaceMatch = htmlHidden.match(/data-testid="mission-workspace"[^>]*class="([^"]*)"/)
    expect(workspaceMatch).not.toBeNull()
    expect(workspaceMatch![1]).toContain("items-stretch")
    expect(workspaceMatch![1]).not.toContain("items-start")
    expect(htmlHidden).toContain("lg:max-h-[calc(100vh-220px)]")
    expect(htmlHidden).toContain("overflow-y-auto")
    expect(htmlHidden).toContain('data-testid="mission-col-tree"')
    expect(htmlHidden).toContain('data-testid="mission-col-diagram"')
    expect(htmlHidden).toContain('data-testid="mobile-tree-toggle"')
    expect(htmlHidden).not.toContain('data-testid="mission-col-details"')
    expect(htmlHidden).not.toContain('data-testid="flow-details-panel"')
    expect(htmlHidden).not.toContain('data-testid="stage-history"')
    expect(htmlHidden).not.toContain("Giai đoạn plan")

    // With stage selected -> docked details panel renders inside flow frame after diagram (no column 3), StageHistory below workspace & above ActivityTabs
    const htmlSelected = renderToString(
      <MissionControl
        initialState={richState}
        projectId="p"
        labels={labels}
        live={false}
        initialContext="t1"
        contextGroups={contextGroups}
        initialFlowSelection={{ type: "node", stage: "requirements" }}
      />
    )
    expect(htmlSelected).not.toContain('data-testid="mission-col-details"')
    expect(htmlSelected).toContain('data-testid="flow-details-panel"')
    expect(htmlSelected).toContain('data-testid="panel-node-cli"')
    expect(htmlSelected).toContain("claude")
    expect(htmlSelected).toContain('data-testid="panel-node-role"')
    expect(htmlSelected).toContain("requirement-analyst")
    expect(htmlSelected).toContain('data-testid="panel-node-usage"')
    expect(htmlSelected).toContain("1,500 in / 600 out")
    expect(htmlSelected).not.toContain('data-testid="stage-attempts"')
    expect(htmlSelected).toContain('data-testid="stage-history"')
    expect(htmlSelected).toContain("Lịch sử chạy · requirements")

    const diagramColIdx = htmlSelected.indexOf('data-testid="mission-col-diagram"')
    const frameIdx = htmlSelected.indexOf('data-testid="flow-frame"')
    const skeletonIdx = htmlSelected.indexOf('data-testid="flow-canvas-skeleton"')
    const panelIdx = htmlSelected.indexOf('data-testid="flow-details-panel"')
    const historyIdx = htmlSelected.indexOf('data-testid="stage-history"')
    const activityIdx = htmlSelected.indexOf('data-testid="activity-tabs"')
    expect(diagramColIdx).toBeGreaterThan(-1)
    expect(frameIdx).toBeGreaterThan(diagramColIdx)
    expect(skeletonIdx).toBeGreaterThan(frameIdx)
    expect(panelIdx).toBeGreaterThan(skeletonIdx)
    expect(historyIdx).toBeGreaterThan(panelIdx)
    expect(activityIdx).toBeGreaterThan(historyIdx)

    // With edge selected -> details panel renders inside flow frame, StageHistory stays hidden
    const htmlEdgeSelected = renderToString(
      <MissionControl
        initialState={state}
        projectId="p"
        labels={labels}
        live={false}
        initialContext="t1"
        contextGroups={contextGroups}
        initialFlowSelection={{
          type: "edge",
          edgeId: "requirements->architecture",
          from: "requirements",
          to: "architecture",
        }}
      />
    )
    expect(htmlEdgeSelected).not.toContain('data-testid="mission-col-details"')
    expect(htmlEdgeSelected).toContain('data-testid="flow-details-panel"')
    expect(htmlEdgeSelected).not.toContain('data-testid="stage-history"')

    expect(htmlSelected).toContain("lg:grid-cols-[300px_minmax(0,1fr)]")
    expect(htmlSelected).not.toContain("@min-[1092px]/workspace:grid-cols-[300px_minmax(420px,1fr)_340px]")
    expect(htmlSelected).not.toContain("@min-[1092px]/workspace:contents")
  })

  it("controls Browser QA visibility from requiresUi, browserQaRequested, and projection status on desktop and mobile", () => {
    const contextGroups = [
      {
        id: "req-1",
        title: "P01 · Browser QA visibility",
        planId: "plan-1",
        tasks: [
          {
            id: "t-backend",
            key: "TASK-301",
            title: "Backend API",
            state: "COMPLETED",
            requiresUi: false,
            browserQaRequested: false,
          },
          {
            id: "t-ui-no-qa",
            key: "TASK-302",
            title: "UI without QA",
            state: "APPROVED",
            requiresUi: true,
            browserQaRequested: false,
          },
          {
            id: "t-ui-qa",
            key: "TASK-303",
            title: "UI with QA",
            state: "APPROVED",
            requiresUi: true,
            browserQaRequested: true,
          },
          {
            id: "t-ran",
            key: "TASK-304",
            title: "QA already ran",
            state: "COMPLETED",
            requiresUi: false,
            browserQaRequested: false,
          },
        ],
      },
    ]

    const ranState = projectEvents(initialMissionState(), [
      ev("1", "run.started", { stage: "browser-qa" }, "t-ran"),
      ev("2", "run.completed", { stage: "browser-qa" }, "t-ran"),
    ])

    // 1. Backend task (requiresUi false, idle) -> no Browser QA node on desktop or mobile
    const htmlBackend = renderToString(
      <MissionControl
        initialState={initialMissionState()}
        projectId="p"
        labels={labels}
        live={false}
        initialContext="t-backend"
        contextGroups={contextGroups}
      />
    )
    expect(htmlBackend).not.toContain('data-testid="node-browser-qa"')
    expect(htmlBackend).not.toContain('data-testid="lane-title-browser-qa"')
    expect(htmlBackend).not.toContain('data-testid="mobile-lane-title-browser-qa"')

    // 2. UI task without browserQaRequested (idle) -> no Browser QA node
    const htmlUiNoQa = renderToString(
      <MissionControl
        initialState={initialMissionState()}
        projectId="p"
        labels={labels}
        live={false}
        initialContext="t-ui-no-qa"
        contextGroups={contextGroups}
      />
    )
    expect(htmlUiNoQa).not.toContain('data-testid="node-browser-qa"')
    expect(htmlUiNoQa).not.toContain('data-testid="lane-title-browser-qa"')
    expect(htmlUiNoQa).not.toContain('data-testid="mobile-lane-title-browser-qa"')

    // 3. UI task with browserQaRequested true (idle) -> dimmed Browser QA node + caption
    const htmlUiQa = renderToString(
      <MissionControl
        initialState={initialMissionState()}
        projectId="p"
        labels={labels}
        live={false}
        initialContext="t-ui-qa"
        contextGroups={contextGroups}
      />
    )
    expect(htmlUiQa).toContain('data-testid="lane-title-browser-qa"')
    expect(htmlUiQa).toContain('data-testid="mobile-lane-title-browser-qa"')
    expect(htmlUiQa).toMatch(/data-testid="node-browser-qa"[^>]*data-dimmed="true"/)
    expect(htmlUiQa).toContain("Chạy khi bạn yêu cầu")

    // 4. Task whose browser-qa stage already ran -> shown undimmed on desktop and mobile
    const htmlRan = renderToString(
      <MissionControl
        initialState={ranState}
        projectId="p"
        labels={labels}
        live={false}
        initialContext="t-ran"
        contextGroups={contextGroups}
      />
    )
    expect(htmlRan).toContain('data-testid="lane-title-browser-qa"')
    expect(htmlRan).toContain('data-testid="mobile-lane-title-browser-qa"')
    expect(htmlRan).toMatch(/data-testid="node-browser-qa"[^>]*data-dimmed="false"/)
    expect(htmlRan).not.toContain('data-testid="caption-browser-qa"')
  })

  it("passes startedAt to mobile AgentNode cards so running stages show live timer, dots, and progress bar", () => {
    const runningState = projectEvents(initialMissionState(), [
      ev("1", "task.created", { key: "TASK-101", title: "Running task" }, "t1"),
      ev("2", "workflow.resolved", {
        workflowId: "frontend-feature",
        workflowVersion: "1.0",
        stages: ["implementation", "verification", "git", "final-review"],
      }, "t1"),
      ev("3", "run.started", {
        stage: "implementation",
        cli: "claude",
        role: "coder",
        startedAt: "2026-11-29T10:00:00.000Z",
      }, "t1"),
    ])

    const html = renderToString(
      <MissionControl
        initialState={runningState}
        projectId="p"
        labels={labels}
        live={false}
        initialContext="t1"
        contextGroups={[{ id: "req-1", title: "P01", tasks: [{ id: "t1", key: "TASK-101", title: "Running task", state: "RUNNING" }] }]}
      />
    )

    const mobileGroups = html.slice(html.indexOf('data-testid="mobile-stage-groups"'))
    expect(mobileGroups).toContain('data-testid="elapsed-implementation"')
    expect(mobileGroups).toContain('data-testid="running-dots"')
    expect(mobileGroups).toContain('data-testid="progress-implementation"')
    expect(mobileGroups).toContain("--:--")
  })

  it("renders tappable mobile stage cards with aria-expanded, expands only one inline FlowDetailsPanel, and drives StageHistory", () => {
    const contextGroups = [
      {
        id: "req-1",
        title: "P01 · Mobile details",
        planId: "plan-1",
        tasks: [{ id: "t1", key: "TASK-101", title: "Mobile task", state: "RUNNING" }],
      },
    ]

    const richState = projectEvents(initialMissionState(), [
      ev("1", "workflow.resolved", {
        workflowId: "frontend-feature",
        workflowVersion: "1.0",
        stages: ["implementation", "verification", "git", "final-review"],
      }, "t1"),
      ev("2", "run.started", {
        stage: "implementation",
        cli: "claude",
        role: "coder",
        startedAt: "2026-11-29T10:00:00.000Z",
      }, "t1"),
      ev("3", "run.completed", {
        stage: "implementation",
        usage: { inputTokens: 1500, outputTokens: 600, costUsd: 0.025 },
      }, "t1"),
    ])

    // Unselected: all mobile cards have button semantics with aria-expanded="false" and no inline details
    const htmlCollapsed = renderToString(
      <MissionControl
        initialState={richState}
        projectId="p"
        labels={labels}
        live={false}
        initialContext="t1"
        contextGroups={contextGroups}
      />
    )
    const collapsedMobile = htmlCollapsed.slice(
      htmlCollapsed.indexOf('data-testid="mobile-stage-groups"'),
      htmlCollapsed.indexOf('data-testid="activity-tabs"')
    )
    expect(collapsedMobile).toContain('<button type="button" aria-expanded="false" data-testid="node-implementation"')
    expect(collapsedMobile).not.toContain('aria-expanded="true"')
    expect(collapsedMobile).not.toContain('data-testid="flow-details-panel"')
    expect(htmlCollapsed).not.toContain('data-testid="stage-history"')

    // Selected stage: only implementation expands inline FlowDetailsPanel and drives StageHistory
    const htmlExpanded = renderToString(
      <MissionControl
        initialState={richState}
        projectId="p"
        labels={labels}
        live={false}
        initialContext="t1"
        contextGroups={contextGroups}
        initialFlowSelection={{ type: "node", stage: "implementation" }}
      />
    )
    const expandedMobile = htmlExpanded.slice(
      htmlExpanded.indexOf('data-testid="mobile-stage-groups"'),
      htmlExpanded.indexOf('data-testid="stage-history"')
    )
    const expandedButtons = expandedMobile.match(/aria-expanded="true"/g) ?? []
    expect(expandedButtons).toHaveLength(1)
    expect(expandedMobile).toMatch(
      /aria-expanded="true"[^>]*data-testid="node-implementation"/
    )
    expect(expandedMobile).toMatch(
      /aria-expanded="false"[^>]*data-testid="node-verification"/
    )

    const inlinePanels = expandedMobile.match(/data-testid="flow-details-panel"/g) ?? []
    expect(inlinePanels).toHaveLength(1)
    expect(expandedMobile.indexOf('data-testid="flow-details-panel"')).toBeGreaterThan(
      expandedMobile.indexOf('data-testid="node-implementation"')
    )
    expect(expandedMobile.indexOf('data-testid="flow-details-panel"')).toBeLessThan(
      expandedMobile.indexOf('data-testid="node-verification"')
    )
    expect(expandedMobile).toContain('data-testid="panel-node-cli"')
    expect(expandedMobile).toContain("claude")
    expect(expandedMobile).toContain('data-testid="panel-node-role"')
    expect(expandedMobile).toContain("coder")
    expect(expandedMobile).toContain('data-testid="panel-node-started-at"')
    expect(expandedMobile).toContain('data-testid="panel-node-usage"')
    expect(expandedMobile).toContain("1,500 in / 600 out")
    expect(htmlExpanded).toContain('data-testid="stage-history"')
    expect(htmlExpanded).toContain("Lịch sử chạy · implementation")
  })

  it("clears cross-plan waiting markers in liveContextGroups when the external dependency completes", () => {
    const contextGroups = [
      {
        id: "req-2",
        title: "P02 · Backend",
        planId: "plan-2",
        tasks: [{ id: "t-202", key: "TASK-202", title: "API", state: "RUNNING" }],
      },
      {
        id: "req-3",
        title: "P03 · UI",
        planId: "plan-3",
        tasks: [
          {
            id: "t-302",
            key: "TASK-302",
            title: "Screen",
            state: "APPROVED",
            dependsOn: [{ key: "TASK-202", state: "RUNNING", planLabel: "P02", isExternal: true }],
          },
        ],
      },
    ]

    const htmlWaiting = renderToString(
      <MissionControl
        initialState={initialMissionState()}
        projectId="p"
        labels={labels}
        live={false}
        initialContext="req-3"
        contextGroups={contextGroups}
      />
    ).replace(/<!-- -->/g, "")
    expect(htmlWaiting).toContain('data-testid="plan-tree-waiting-req-3"')
    expect(htmlWaiting).toContain("Chờ P02")
    expect(htmlWaiting).toContain("Chờ P02 · TASK-202")

    const completedExternalState = projectEvents(initialMissionState(), [
      ev("1", "task.state_changed", { key: "TASK-202", title: "API", to: "COMPLETED" }, "t-202"),
    ])
    const htmlReady = renderToString(
      <MissionControl
        initialState={completedExternalState}
        projectId="p"
        labels={labels}
        live={false}
        initialContext="req-3"
        contextGroups={contextGroups}
      />
    ).replace(/<!-- -->/g, "")
    expect(htmlReady).not.toContain('data-testid="plan-tree-waiting-req-3"')
    expect(htmlReady).not.toContain('data-testid="plan-tree-task-blocked-t-302"')
  })
})
