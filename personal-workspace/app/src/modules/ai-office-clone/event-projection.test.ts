import { describe, expect, it } from "vitest"
import { initialMissionState, projectEvents } from "./event-projection"
import type { EventRecord } from "./types"

let n = 0
const ev = (type: string, payload: Record<string, unknown> = {}, id?: string): EventRecord => ({
  id: id ?? String(++n),
  projectId: "p",
  taskId: "t1",
  type,
  payload,
  createdAt: new Date(0),
})

const fixture = (): EventRecord[] => {
  n = 0
  return [
    ev("run.started", { stage: "requirements", cli: "claude", role: "analyst" }),
    ev("run.completed", { stage: "requirements" }),
    ev("handoff.created", { fromStage: "requirements", toStage: "planning" }),
    ev("handoff.accepted", { fromStage: "requirements", toStage: "planning" }),
    ev("run.started", { stage: "planning" }),
    ev("run.failed", { stage: "planning" }),
    ev("handoff.created", { fromStage: "planning", toStage: "architecture" }),
    ev("handoff.rejected", { fromStage: "planning", toStage: "architecture" }),
    ev("task.blocked", { stage: "git" }),
    ev("run.started", { stage: "implementation" }),
  ]
}

describe("projectEvents", () => {
  it("is idempotent: applying the same batch twice equals applying it once", () => {
    const once = projectEvents(initialMissionState(), fixture())
    expect(projectEvents(once, fixture())).toEqual(once)
  })

  it("reconnect replay with overlapping ids yields no duplicate log rows", () => {
    const f = fixture()
    const s = projectEvents(initialMissionState(), f.slice(0, 6))
    const s2 = projectEvents(s, f.slice(3))
    expect(s2.log.map((e) => e.id)).toEqual(f.map((e) => e.id))
    expect(s2.lastEventId).toBe("10")
  })

  it("compares ids as BigInt, not strings", () => {
    const s = projectEvents(initialMissionState(), [ev("run.started", { stage: "git" }, "9")])
    const s2 = projectEvents(s, [ev("run.completed", { stage: "git" }, "10")])
    expect(s2.nodes.git.status).toBe("completed")
  })

  it("node runs only between run.started and run.completed", () => {
    let s = projectEvents(initialMissionState(), [ev("run.started", { stage: "git" })])
    expect(s.nodes.git.status).toBe("running")
    s = projectEvents(s, [ev("run.completed", { stage: "git" })])
    expect(s.nodes.git.status).toBe("completed")
  })

  it("edge transfers only after handoff.created and completes on handoff.accepted", () => {
    let s = initialMissionState()
    expect(s.edges["requirements->planning"]).toBeUndefined()
    s = projectEvents(s, [ev("handoff.created", { fromStage: "requirements", toStage: "planning" })])
    expect(s.edges["requirements->planning"]).toBe("transferring")
    s = projectEvents(s, [ev("handoff.accepted", { fromStage: "requirements", toStage: "planning" })])
    expect(s.edges["requirements->planning"]).toBe("completed")
  })

  it("covers idle/running/completed/failed/blocked from fixture", () => {
    const s = projectEvents(initialMissionState(), fixture())
    expect(s.nodes.requirements.status).toBe("completed")
    expect(s.nodes.planning.status).toBe("failed")
    expect(s.nodes.git.status).toBe("blocked")
    expect(s.nodes.implementation.status).toBe("running")
    expect(s.nodes.security).toBeUndefined() // idle by default
    expect(s.edges["planning->architecture"]).toBe("failed")
    expect(s.nodes.requirements.cli).toBe("claude")
  })

  it("does not throw on an invalid createdAt", () => {
    const bad = { ...ev("run.started", { stage: "git" }), createdAt: "garbage" as unknown as Date }
    const s = projectEvents(initialMissionState(), [bad])
    expect(s.nodes.git.status).toBe("running")
    expect(s.nodes.git.startedAt).toBeUndefined()
  })

  it("keeps only the last 500 log events", () => {
    n = 0
    const many = Array.from({ length: 600 }, () => ev("agent.progress"))
    const s = projectEvents(initialMissionState(), many)
    expect(s.log).toHaveLength(500)
    expect(s.log[0].id).toBe("101")
  })

  it("tracks task state from task.state_changed", () => {
    const s = projectEvents(initialMissionState(), [
      ev("task.state_changed", { key: "T-1", title: "Do", to: "RUNNING" }),
    ])
    expect(s.tasks.t1).toEqual({ key: "T-1", title: "Do", state: "RUNNING" })
  })
})
