import { afterEach, describe, expect, it, vi } from "vitest"
import { renderToString } from "react-dom/server"
import { MissionControl, type MissionLabels } from "./mission-control"
import { initialMissionState, projectEvents } from "@/modules/ai-office-clone/event-projection"
import type { EventRecord } from "@/modules/ai-office-clone/types"

const labels: MissionLabels = {
  stages: {},
  status: { idle: "Idle", running: "Running", completed: "Completed", failed: "Failed", blocked: "Blocked" },
  edge: { idle: "Idle", transferring: "Transferring", completed: "Done", failed: "Rejected" },
  metrics: { stages: "Stages", running: "Running", failed: "Failed", events: "Events" },
  board: "Tasks",
  taskStates: { BLOCKED: "Blocked task" },
  terminal: "Log",
  timeline: "Timeline",
  empty: "No events",
}

const ev = (id: string, type: string, payload: Record<string, unknown>): EventRecord => ({
  id, projectId: "p", taskId: "t1", type, payload, createdAt: new Date(0),
})

const state = projectEvents(initialMissionState(), [
  ev("1", "run.started", { stage: "requirements" }),
  ev("2", "run.failed", { stage: "planning" }),
  ev("3", "task.blocked", { stage: "git" }),
  ev("4", "handoff.created", { fromStage: "requirements", toStage: "planning" }),
])

describe("MissionControl", () => {
  afterEach(() => vi.unstubAllGlobals())

  it("renders status text and icon, not color only", () => {
    const html = renderToString(<MissionControl initialState={state} projectId="p" labels={labels} live={false} />)
    for (const w of ["Running", "Failed", "Blocked", "Idle"]) expect(html).toContain(w)
    expect(html).toContain("<svg")
    expect(html).toContain("Blocked task")
    expect(html).not.toMatch(/ to /)
  })

  it("adds no animation classes under reduced motion", () => {
    const html = renderToString(<MissionControl initialState={state} projectId="p" labels={labels} live={false} />)
    // every animation class must be paired with motion-reduce
    const animated = html.match(/class="[^"]*animate-[^"]*"/g) ?? []
    for (const c of animated) expect(c).toContain("motion-reduce:animate-none")
  })
})
