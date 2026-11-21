import { afterEach, describe, expect, it, vi } from "vitest"
import { renderToString } from "react-dom/server"
import { MissionControl, type MissionLabels } from "./mission-control"
import { initialMissionState, projectEvents, MISSION_STAGES } from "@/modules/ai-office/event-projection"
import type { EventRecord } from "@/modules/ai-office/types"

const labels: MissionLabels = {
  stages: {},
  status: { idle: "Idle", running: "Running", completed: "Completed", failed: "Failed", blocked: "Blocked" },
  edge: { idle: "Idle", transferring: "Transferring", completed: "Done", failed: "Rejected" },
  metrics: { stages: "Stages", running: "Running", failed: "Failed", tokensCost: "Tokens / Cost", events: "Events" },
  board: "Tasks",
  taskStates: { BLOCKED: "Blocked task", COMPLETED: "Completed task", FAILED: "Failed task" },
  terminal: "Log",
  timeline: "Timeline",
  empty: "No events",
  contextSelect: "Context",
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
    expect(html).toContain("Blocked task")
    const handoffList = html.match(/<ul class="flex flex-col gap-1">[\s\S]*?<\/ul>/)?.[0]
    expect(handoffList).not.toMatch(/ to /)
  })

  it("adds no animation classes under reduced motion", () => {
    const html = renderToString(<MissionControl initialState={state} projectId="p" labels={labels} live={false} />)
    // every animation class must be paired with motion-reduce
    const animated = html.match(/class="[^"]*animate-[^"]*"/g) ?? []
    for (const c of animated) expect(c).toContain("motion-reduce:animate-none")
  })

  it("renders the 4 new metrics and event count in terminal header", () => {
    const html = renderToString(<MissionControl initialState={state} projectId="p" labels={labels} live={false} />)
    // Stages: MISSION_STAGES.length (14)
    expect(html).toContain(`>${MISSION_STAGES.length}</dd>`)
    // Running across all contexts: 1
    expect(html).toContain(">1</dd>")
    // Failed/blocked tasks: 1 (t1 is BLOCKED)
    expect(html).toContain("Tokens / Cost")
    // Tokens/Cost when none: "- "
    expect(html).toContain(">- </dd>")
    // Event count in terminal header: (4)
    expect(html).toContain("Log")
    expect(html).toContain("(4)")
    // Context selector
    expect(html).toContain("Context")
    expect(html).toContain("data-testid=\"context-selector\"")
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
    // Multi-context state: t1 has requirements running; t2 has requirements completed
    const multiState = projectEvents(initialMissionState(), [
      ev("1", "task.created", { key: "TASK-101", title: "Setup Database" }, "t1"),
      ev("2", "run.started", { stage: "requirements" }, "t1"),
      ev("3", "task.created", { key: "TASK-102", title: "Add Payments" }, "t2"),
      ev("4", "run.started", { stage: "requirements" }, "t2"),
      ev("5", "run.completed", { stage: "requirements" }, "t2"),
    ])

    // Render with t1
    const htmlT1 = renderToString(
      <MissionControl initialState={multiState} projectId="p" labels={labels} live={false} initialContext="t1" />
    )
    // Context selector lists both tasks with key + title
    expect(htmlT1).toContain("TASK-101: Setup Database")
    expect(htmlT1).toContain("TASK-102: Add Payments")

    // t1 stage card for requirements is Running
    const t1ReqCard = htmlT1.match(/data-testid="node-requirements"[\s\S]*?<\/li>/)?.[0]
    expect(t1ReqCard).toContain("Running")
    expect(t1ReqCard).not.toContain("Completed")

    // Render with t2
    const htmlT2 = renderToString(
      <MissionControl initialState={multiState} projectId="p" labels={labels} live={false} initialContext="t2" />
    )
    // t2 stage card for requirements is Completed
    const t2ReqCard = htmlT2.match(/data-testid="node-requirements"[\s\S]*?<\/li>/)?.[0]
    expect(t2ReqCard).toContain("Completed")
  })
})
