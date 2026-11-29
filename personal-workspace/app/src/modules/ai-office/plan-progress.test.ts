import { describe, expect, it } from "vitest"
import {
  computeBlockedBy,
  computePlanProgress,
  pickDefaultPlanId,
  type PlanProgressGroup,
} from "./plan-progress"

describe("computeBlockedBy", () => {
  it("returns blocking keys when dependency is not COMPLETED", () => {
    expect(
      computeBlockedBy([
        { key: "TASK-301", state: "RUNNING" },
        { key: "TASK-302", state: "COMPLETED" },
        { key: "TASK-303", state: "APPROVED" },
      ])
    ).toEqual(["TASK-301", "TASK-303"])
  })

  it("blocks when dependency is COMPLETED but merged is false on an integration branch project", () => {
    const deps = [{ key: "TASK-301", state: "COMPLETED", merged: false }]
    expect(computeBlockedBy(deps, true)).toEqual(["TASK-301"])
    expect(computeBlockedBy(deps, false)).toEqual([])
  })

  it("does not block when dependency is COMPLETED and merged is true or omitted", () => {
    expect(
      computeBlockedBy(
        [
          { key: "TASK-301", state: "COMPLETED", merged: true },
          { key: "TASK-302", state: "COMPLETED" },
        ],
        true
      )
    ).toEqual([])
  })
})

describe("computePlanProgress", () => {
  it("handles all complete tasks", () => {
    const plan: PlanProgressGroup = {
      id: "req-1",
      title: "P01 · Foundation",
      tasks: [
        { id: "t1", key: "TASK-101", title: "A", state: "COMPLETED" },
        { id: "t2", key: "TASK-102", title: "B", state: "COMPLETED" },
      ],
    }
    const res = computePlanProgress(plan)
    expect(res.completed).toBe(2)
    expect(res.total).toBe(2)
    expect(res.percent).toBe(100)
    expect(res.isFullyCompleted).toBe(true)
    expect(res.statusKind).toBe("completed")
    expect(res.statusLabel).toBe("Đã xong")
    expect(res.runningTask).toBeNull()
  })

  it("handles none started", () => {
    const plan: PlanProgressGroup = {
      id: "req-1",
      title: "P01 · Foundation",
      tasks: [
        { id: "t1", key: "TASK-101", title: "A", state: "APPROVED" },
        { id: "t2", key: "TASK-102", title: "B", state: "PLANNED" },
      ],
    }
    const res = computePlanProgress(plan)
    expect(res.completed).toBe(0)
    expect(res.total).toBe(2)
    expect(res.percent).toBe(0)
    expect(res.isFullyCompleted).toBe(false)
    expect(res.statusKind).toBe("waiting")
    expect(res.statusLabel).toBe("Đang chờ")
  })

  it("handles one failed task", () => {
    const plan: PlanProgressGroup = {
      id: "req-1",
      title: "P01 · Foundation",
      tasks: [
        { id: "t1", key: "TASK-101", title: "A", state: "COMPLETED" },
        { id: "t2", key: "TASK-102", title: "B", state: "FAILED" },
        { id: "t3", key: "TASK-103", title: "C", state: "APPROVED" },
      ],
    }
    const res = computePlanProgress(plan)
    expect(res.completed).toBe(1)
    expect(res.total).toBe(3)
    expect(res.failedCount).toBe(1)
    expect(res.statusKind).toBe("failed")
    expect(res.statusLabel).toBe("Có lỗi (1)")
  })

  it("shows running task key for RUNNING, VERIFYING, REVIEWING, or QUEUED", () => {
    for (const activeState of ["RUNNING", "VERIFYING", "REVIEWING", "QUEUED"]) {
      const plan: PlanProgressGroup = {
        id: "req-1",
        title: "P01",
        tasks: [
          { id: "t1", key: "TASK-101", title: "A", state: "COMPLETED" },
          { id: "t2", key: "TASK-102", title: "B", state: activeState },
        ],
      }
      const res = computePlanProgress(plan)
      expect(res.statusKind).toBe("running")
      expect(res.statusLabel).toBe("TASK-102")
      expect(res.runningTask?.id).toBe("t2")
    }
  })

  it("excludes cancelled tasks from N and marks plan complete if all remaining are COMPLETED", () => {
    const plan: PlanProgressGroup = {
      id: "req-1",
      title: "P01",
      tasks: [
        { id: "t1", key: "TASK-101", title: "A", state: "COMPLETED" },
        { id: "t2", key: "TASK-102", title: "B", state: "CANCELLED" },
        { id: "t3", key: "TASK-103", title: "C", state: "COMPLETED" },
      ],
    }
    const res = computePlanProgress(plan)
    expect(res.completed).toBe(2)
    expect(res.total).toBe(2)
    expect(res.isFullyCompleted).toBe(true)
    expect(res.statusLabel).toBe("Đã xong")
  })

  it("collects blockedByKeys from non-completed tasks", () => {
    const plan: PlanProgressGroup = {
      id: "req-1",
      title: "P01",
      tasks: [
        { id: "t1", key: "TASK-301", title: "A", state: "RUNNING" },
        {
          id: "t2",
          key: "TASK-302",
          title: "B",
          state: "APPROVED",
          dependsOn: [{ key: "TASK-301", state: "RUNNING" }],
        },
      ],
    }
    const res = computePlanProgress(plan)
    expect(res.blockedByKeys).toEqual(["TASK-301"])
    expect(res.blockedTasks).toEqual([
      { taskId: "t2", taskKey: "TASK-302", blockedBy: ["TASK-301"] },
    ])
  })
})

describe("pickDefaultPlanId", () => {
  it("picks the plan with a running task first", () => {
    const plans: PlanProgressGroup[] = [
      {
        id: "req-1",
        title: "P01",
        createdAt: "2026-11-28T00:00:00Z",
        tasks: [{ id: "t1", key: "T-1", title: "A", state: "APPROVED" }],
      },
      {
        id: "req-2",
        title: "P02",
        createdAt: "2026-11-27T00:00:00Z",
        tasks: [{ id: "t2", key: "T-2", title: "B", state: "RUNNING" }],
      },
    ]
    expect(pickDefaultPlanId(plans)).toBe("req-2")
  })

  it("picks the newest non-completed plan when none is running", () => {
    const plans: PlanProgressGroup[] = [
      {
        id: "req-1",
        title: "P01",
        createdAt: "2026-11-26T00:00:00Z",
        tasks: [{ id: "t1", key: "T-1", title: "A", state: "APPROVED" }],
      },
      {
        id: "req-2",
        title: "P02",
        createdAt: "2026-11-28T00:00:00Z",
        tasks: [{ id: "t2", key: "T-2", title: "B", state: "PLANNED" }],
      },
      {
        id: "req-3",
        title: "P03",
        createdAt: "2026-11-29T00:00:00Z",
        tasks: [{ id: "t3", key: "T-3", title: "C", state: "COMPLETED" }],
      },
    ]
    expect(pickDefaultPlanId(plans)).toBe("req-2")
  })

  it("falls back to 'project' (All plans) when all plans are completed", () => {
    const plans: PlanProgressGroup[] = [
      {
        id: "req-1",
        title: "P01",
        tasks: [{ id: "t1", key: "T-1", title: "A", state: "COMPLETED" }],
      },
    ]
    expect(pickDefaultPlanId(plans)).toBe("project")
  })
})
