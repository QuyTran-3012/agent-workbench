import { describe, expect, it } from "vitest"
import { initialMissionState, MISSION_STAGES, projectEvents, selectNodes } from "./event-projection"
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
    ev("handoff.created", { fromStage: "requirements", toStage: "architecture" }),
    ev("handoff.accepted", { fromStage: "requirements", toStage: "architecture" }),
    ev("run.started", { stage: "architecture" }),
    ev("run.failed", { stage: "architecture" }),
    ev("handoff.created", { fromStage: "architecture", toStage: "planning" }),
    ev("handoff.rejected", { fromStage: "architecture", toStage: "planning" }),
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
    expect(selectNodes(s2).git.status).toBe("completed")
  })

  it("node runs only between run.started and run.completed", () => {
    let s = projectEvents(initialMissionState(), [ev("run.started", { stage: "git" })])
    expect(selectNodes(s).git.status).toBe("running")
    s = projectEvents(s, [ev("run.completed", { stage: "git" })])
    expect(selectNodes(s).git.status).toBe("completed")
  })

  it("edge transfers only after handoff.created and completes on handoff.accepted", () => {
    let s = initialMissionState()
    expect(s.edges["requirements->architecture"]).toBeUndefined()
    s = projectEvents(s, [ev("handoff.created", { fromStage: "requirements", toStage: "architecture" })])
    expect(s.edges["requirements->architecture"]).toBe("transferring")
    s = projectEvents(s, [ev("handoff.accepted", { fromStage: "requirements", toStage: "architecture" })])
    expect(s.edges["requirements->architecture"]).toBe("completed")
  })

  it("covers idle/running/completed/failed/blocked from fixture", () => {
    const s = projectEvents(initialMissionState(), fixture())
    const nodes = selectNodes(s)
    expect(nodes.requirements.status).toBe("completed")
    expect(nodes.architecture.status).toBe("failed")
    expect(nodes.git.status).toBe("blocked")
    expect(nodes.implementation.status).toBe("running")
    expect(nodes.security).toBeUndefined() // idle by default
    expect(s.edges["architecture->planning"]).toBe("failed")
    expect(nodes.requirements.cli).toBe("claude")
  })

  it("does not throw on an invalid createdAt", () => {
    const bad = { ...ev("run.started", { stage: "git" }), createdAt: "garbage" as unknown as Date }
    const s = projectEvents(initialMissionState(), [bad])
    expect(selectNodes(s).git.status).toBe("running")
    expect(selectNodes(s).git.startedAt).toBeUndefined()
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

  it("asserts MISSION_STAGES starts with requirements, architecture, planning", () => {
    expect(MISSION_STAGES.slice(0, 3)).toEqual(["requirements", "architecture", "planning"])
  })

  it("stores handoff artifacts into edgeArtifacts projection", () => {
    const s = projectEvents(initialMissionState(), [
      ev("handoff.created", {
        fromStage: "requirements",
        toStage: "architecture",
        artifacts: ["requirements.md", { path: "acceptance.md" }],
      }),
    ])
    expect(s.edges["requirements->architecture"]).toBe("transferring")
    expect(s.edgeArtifacts?.["requirements->architecture"]).toEqual([
      "requirements.md",
      "acceptance.md",
    ])
  })
})
