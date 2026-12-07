import { describe, expect, it } from "vitest"
import {
  initialMissionState,
  MISSION_STAGES,
  projectEvents,
  selectEdgeArtifacts,
  selectEdges,
  selectLanes,
  selectNodes,
} from "./event-projection"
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

  it("sets lanes from workflow.resolved and plan.stages_resolved", () => {
    let s = initialMissionState()
    s = projectEvents(s, [
      ev("workflow.resolved", {
        workflowId: "wf-1",
        workflowVersion: 1,
        stages: ["implementation", "verification", "git", "final-review"],
      }),
      ev("plan.stages_resolved", {
        stages: ["requirements", "architecture", "planning"],
      }),
    ])
    expect(s.lanes?.t1).toEqual({
      execution: ["implementation", "verification", "git", "final-review"],
      planning: ["requirements", "architecture", "planning"],
    })
    const lanes = selectLanes(s, { taskId: "t1" })
    expect(lanes.execution).toEqual(["implementation", "verification", "git", "final-review"])
    expect(lanes.planning).toEqual(["requirements", "architecture", "planning"])
  })

  it("ignores malformed payload in workflow.resolved and plan.stages_resolved without throwing", () => {
    let s = initialMissionState()
    expect(() => {
      s = projectEvents(s, [
        ev("workflow.resolved", { stages: "not-an-array" }),
        ev("workflow.resolved", { stages: [123, null] }),
        ev("workflow.resolved", { stages: ["valid", ""] }),
        ev("plan.stages_resolved", { stages: 42 }),
        ev("plan.stages_resolved", {}),
      ])
    }).not.toThrow()
    expect(s.lanes?.t1).toBeUndefined()
    expect(selectLanes(s, { taskId: "t1" })).toEqual({})
  })

  it("keeps another context untouched when setting lanes", () => {
    let s = initialMissionState()
    s = projectEvents(s, [
      ev("workflow.resolved", { stages: ["implementation", "git"] }, "1"),
      {
        id: "2",
        projectId: "p",
        taskId: "t2",
        type: "workflow.resolved",
        payload: { stages: ["verification"] },
        createdAt: new Date(0),
      },
    ])
    expect(selectLanes(s, { taskId: "t1" })).toEqual({ execution: ["implementation", "git"] })
    expect(selectLanes(s, { taskId: "t2" })).toEqual({ execution: ["verification"] })
    expect(selectLanes(s, { taskId: "t3" })).toEqual({})
  })

  it("marks node push completed on task.pushed", () => {
    const s = projectEvents(initialMissionState(), [
      ev("task.pushed", { branch: "main", sha: "abc1234" }),
    ])
    const nodes = selectNodes(s, { taskId: "t1" })
    expect(nodes.push.status).toBe("completed")
  })

  it("maps release.state_changed to node deployment with preserved fields", () => {
    let s = initialMissionState()
    s = {
      ...s,
      nodes: {
        "t1:deployment": {
          status: "idle",
          role: "deployer",
          startedAt: "2026-11-23T00:00:00.000Z",
        },
      },
    }

    // in-progress states map to running
    s = projectEvents(s, [ev("release.state_changed", { releaseId: "rel-1", to: "DEPLOYING" })])
    expect(selectNodes(s, { taskId: "t1" }).deployment).toEqual({
      status: "running",
      role: "deployer",
      startedAt: "2026-11-23T00:00:00.000Z",
    })

    s = projectEvents(s, [ev("release.state_changed", { releaseId: "rel-1", to: "ROLLING_BACK" })])
    expect(selectNodes(s, { taskId: "t1" }).deployment.status).toBe("running")

    // successful final state maps to completed
    s = projectEvents(s, [ev("release.state_changed", { releaseId: "rel-1", to: "DEPLOYED" })])
    expect(selectNodes(s, { taskId: "t1" }).deployment.status).toBe("completed")

    // failure / rolled-back states map to failed
    s = projectEvents(s, [ev("release.state_changed", { releaseId: "rel-1", to: "FAILED" })])
    expect(selectNodes(s, { taskId: "t1" }).deployment.status).toBe("failed")

    s = projectEvents(s, [ev("release.state_changed", { releaseId: "rel-1", to: "ROLLED_BACK" })])
    expect(selectNodes(s, { taskId: "t1" }).deployment.status).toBe("failed")

    // unclassified states are ignored (node status untouched)
    s = projectEvents(s, [ev("release.state_changed", { releaseId: "rel-1", to: "WAITING_DEPLOY_APPROVAL" })])
    expect(selectNodes(s, { taskId: "t1" }).deployment.status).toBe("failed")

    s = projectEvents(s, [ev("release.state_changed", { releaseId: "rel-1", to: "DRAFT" })])
    expect(selectNodes(s, { taskId: "t1" }).deployment.status).toBe("failed")

    s = projectEvents(s, [ev("release.state_changed", { releaseId: "rel-1", to: "UNKNOWN_STATE" })])
    expect(selectNodes(s, { taskId: "t1" }).deployment.status).toBe("failed")
  })

  it("handles old state objects without lanes gracefully", () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const oldState: any = {
      lastEventId: null,
      latestContext: null,
      nodes: {},
      edges: {},
      edgeArtifacts: {},
      tasks: {},
      log: [],
    }
    expect(selectLanes(oldState, { taskId: "t1" })).toEqual({})

    const updated = projectEvents(oldState, [
      ev("workflow.resolved", { stages: ["implementation"] }),
    ])
    expect(selectLanes(updated, { taskId: "t1" })).toEqual({ execution: ["implementation"] })

    const noEvents = projectEvents(oldState, [])
    expect(selectLanes(noEvents, { taskId: "t1" })).toEqual({})
  })

  it("projects inputKind and itemLabels from task.needs_input and clears on state change", () => {
    let s = projectEvents(initialMissionState(), [
      ev("task.created", { key: "T-1", title: "Env task", state: "RUNNING" }),
      ev("task.state_changed", { to: "NEEDS_INPUT" }),
      ev("task.needs_input", {
        inputKind: "missing_env",
        itemLabels: ["API_KEY", "SECRET"],
        reason: "Thiếu biến môi trường",
      }),
    ])
    expect(s.tasks.t1).toEqual({
      key: "T-1",
      title: "Env task",
      state: "NEEDS_INPUT",
      inputKind: "missing_env",
      itemLabels: ["API_KEY", "SECRET"],
      reason: "Thiếu biến môi trường",
    })

    s = projectEvents(s, [ev("task.state_changed", { to: "QUEUED" })])
    expect(s.tasks.t1).toEqual({
      key: "T-1",
      title: "Env task",
      state: "QUEUED",
    })
  })

  it("sets task state to CANCELLED on task.cancelled while preserving key and title", () => {
    let s = projectEvents(initialMissionState(), [
      ev("task.created", { key: "TASK-105", title: "Cancel me", state: "APPROVED" }),
    ])
    s = projectEvents(s, [ev("task.cancelled", { reason: "No longer needed" })])
    expect(s.tasks.t1).toEqual({
      key: "TASK-105",
      title: "Cancel me",
      state: "CANCELLED",
    })
  })

  it("tracks contextId on log entries and scopes edges/artifacts per context via edgesByContext and selectEdges", () => {
    const s = projectEvents(initialMissionState(), [
      {
        id: "1",
        projectId: "p",
        requestId: "req-1",
        type: "handoff.accepted",
        payload: { fromStage: "requirements", toStage: "architecture", artifacts: ["req.md"] },
        createdAt: new Date(0),
      },
      {
        id: "2",
        projectId: "p",
        taskId: "t1",
        type: "handoff.accepted",
        payload: { fromStage: "implementation", toStage: "verification", artifacts: ["diff.patch"] },
        createdAt: new Date(0),
      },
      {
        id: "3",
        projectId: "p",
        taskId: "t2",
        type: "handoff.rejected",
        payload: { fromStage: "implementation", toStage: "verification" },
        createdAt: new Date(0),
      },
    ])

    // Log entries carry contextId
    expect(s.log.map((entry) => entry.contextId)).toEqual(["req-1", "t1", "t2"])

    // Global edges remain intact
    expect(s.edges["requirements->architecture"]).toBe("completed")
    expect(s.edges["implementation->verification"]).toBe("failed")

    // Context-scoped selection returns only matching contexts
    expect(selectEdges(s, ["t1"])).toEqual({
      "implementation->verification": "completed",
    })
    expect(selectEdges(s, ["req-1", "t1"])).toEqual({
      "requirements->architecture": "completed",
      "implementation->verification": "completed",
    })
    // Empty for a plan that never ran
    expect(selectEdges(s, ["req-10", "t10"])).toEqual({})

    // Merging multiple tasks prefers failed over completed
    expect(selectEdges(s, ["t1", "t2"])).toEqual({
      "implementation->verification": "failed",
    })

    expect(selectEdgeArtifacts(s, ["req-1"])).toEqual({
      "requirements->architecture": ["req.md"],
    })
    expect(selectEdgeArtifacts(s, ["req-10"])).toEqual({})
  })
})
