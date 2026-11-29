import { describe, expect, it } from "vitest"
import {
  computeBlockedBy,
  computePlanProgress,
  extractPlanLabel,
  formatBlockingDeps,
  pickDefaultPlanId,
  planStatusKind,
  taskStatusKind,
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

  it("returns 'Chờ duyệt' and clears blockedByKeys when all non-cancelled, non-completed tasks are WAITING_APPROVAL", () => {
    const plan: PlanProgressGroup = {
      id: "req-4",
      title: "P04 · Waiting Approval",
      tasks: [
        { id: "t0", key: "TASK-400", title: "Done", state: "COMPLETED" },
        { id: "t1", key: "TASK-401", title: "A", state: "WAITING_APPROVAL" },
        {
          id: "t2",
          key: "TASK-402",
          title: "B",
          state: "WAITING_APPROVAL",
          dependsOn: [{ key: "TASK-401", state: "WAITING_APPROVAL" }],
        },
        { id: "t3", key: "TASK-403", title: "Drop", state: "CANCELLED" },
      ],
    }
    const res = computePlanProgress(plan)
    expect(res.statusKind).toBe("waiting")
    expect(res.statusLabel).toBe("Chờ duyệt")
    expect(res.blockedByKeys).toEqual([])
    expect(res.blockedTasks).toEqual([])
  })

  it("keeps blockedByKeys when one task is APPROVED and another is blocked by dependency", () => {
    const plan: PlanProgressGroup = {
      id: "req-5",
      title: "P05 · Mixed",
      tasks: [
        { id: "t1", key: "TASK-501", title: "A", state: "APPROVED" },
        {
          id: "t2",
          key: "TASK-502",
          title: "B",
          state: "APPROVED",
          dependsOn: [{ key: "TASK-501", state: "APPROVED" }],
        },
      ],
    }
    const res = computePlanProgress(plan)
    expect(res.statusKind).toBe("waiting")
    expect(res.statusLabel).toBe("Đang chờ")
    expect(res.blockedByKeys).toEqual(["TASK-501"])
  })

  it("uses custom labels when provided", () => {
    const enLabels = {
      waiting: "Waiting",
      failedCount: "Failed ({count})",
      completed: "Done",
      waitingApproval: "Waiting approval",
    }
    expect(
      computePlanProgress(
        { id: "r1", title: "P", tasks: [{ id: "1", key: "T-1", title: "A", state: "COMPLETED" }] },
        { labels: enLabels }
      ).statusLabel
    ).toBe("Done")
    expect(
      computePlanProgress(
        { id: "r2", title: "P", tasks: [{ id: "1", key: "T-1", title: "A", state: "FAILED" }] },
        { labels: enLabels }
      ).statusLabel
    ).toBe("Failed (1)")
    expect(
      computePlanProgress(
        { id: "r3", title: "P", tasks: [{ id: "1", key: "T-1", title: "A", state: "WAITING_APPROVAL" }] },
        { labels: enLabels }
      ).statusLabel
    ).toBe("Waiting approval")
    expect(
      computePlanProgress(
        { id: "r4", title: "P", tasks: [{ id: "1", key: "T-1", title: "A", state: "APPROVED" }] },
        { labels: enLabels }
      ).statusLabel
    ).toBe("Waiting")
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

  it("picks the plan with at least one APPROVED task over a newer plan with none", () => {
    const plans: PlanProgressGroup[] = [
      {
        id: "req-3",
        title: "P03",
        createdAt: "2026-11-25T00:00:00Z",
        tasks: [{ id: "t1", key: "T-1", title: "A", state: "APPROVED" }],
      },
      {
        id: "req-10",
        title: "P10",
        createdAt: "2026-11-29T00:00:00Z",
        tasks: [{ id: "t2", key: "T-2", title: "B", state: "WAITING_APPROVAL" }],
      },
    ]
    expect(pickDefaultPlanId(plans)).toBe("req-3")
  })

  it("picks the plan with the most APPROVED tasks, breaking ties by newest createdAt", () => {
    const mostApproved: PlanProgressGroup[] = [
      {
        id: "req-few-new",
        title: "P02",
        createdAt: "2026-11-29T00:00:00Z",
        tasks: [{ id: "t1", key: "T-1", title: "A", state: "APPROVED" }],
      },
      {
        id: "req-many-old",
        title: "P01",
        createdAt: "2026-11-20T00:00:00Z",
        tasks: [
          { id: "t2", key: "T-2", title: "B", state: "APPROVED" },
          { id: "t3", key: "T-3", title: "C", state: "APPROVED" },
        ],
      },
    ]
    expect(pickDefaultPlanId(mostApproved)).toBe("req-many-old")

    const tieApproved: PlanProgressGroup[] = [
      {
        id: "req-tie-old",
        title: "P01",
        createdAt: "2026-11-25T00:00:00Z",
        tasks: [
          { id: "t1", key: "T-1", title: "A", state: "APPROVED" },
          { id: "t2", key: "T-2", title: "B", state: "PLANNED" },
        ],
      },
      {
        id: "req-tie-new",
        title: "P02",
        createdAt: "2026-11-28T00:00:00Z",
        tasks: [{ id: "t3", key: "T-3", title: "C", state: "APPROVED" }],
      },
    ]
    expect(pickDefaultPlanId(tieApproved)).toBe("req-tie-new")
  })

  it("picks the newest non-completed plan when none is running and none has APPROVED tasks", () => {
    const plans: PlanProgressGroup[] = [
      {
        id: "req-1",
        title: "P01",
        createdAt: "2026-11-26T00:00:00Z",
        tasks: [{ id: "t1", key: "T-1", title: "A", state: "WAITING_APPROVAL" }],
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

describe("taskStatusKind", () => {
  it("maps every active/request state to 'running'", () => {
    for (const state of [
      "RUNNING",
      "VERIFYING",
      "REVIEWING",
      "QUEUED",
      "PAUSE_REQUESTED",
      "CANCEL_REQUESTED",
    ]) {
      expect(taskStatusKind(state)).toBe("running")
    }
  })

  it("maps FAILED to 'failed'", () => {
    expect(taskStatusKind("FAILED")).toBe("failed")
  })

  it("maps NEEDS_INPUT and BLOCKED to 'needs_input'", () => {
    expect(taskStatusKind("NEEDS_INPUT")).toBe("needs_input")
    expect(taskStatusKind("BLOCKED")).toBe("needs_input")
  })

  it("maps COMPLETED to 'completed'", () => {
    expect(taskStatusKind("COMPLETED")).toBe("completed")
  })

  it("maps APPROVED to 'approved'", () => {
    expect(taskStatusKind("APPROVED")).toBe("approved")
  })

  it("maps WAITING_APPROVAL (and pre-approval states) to 'waiting_approval'", () => {
    expect(taskStatusKind("WAITING_APPROVAL")).toBe("waiting_approval")
    expect(taskStatusKind("PLANNED")).toBe("waiting_approval")
    expect(taskStatusKind("DRAFT")).toBe("waiting_approval")
  })

  it("maps CANCELLED to 'cancelled'", () => {
    expect(taskStatusKind("CANCELLED")).toBe("cancelled")
  })
})

describe("planStatusKind", () => {
  it("follows priority: failed > needs_input > running > approved > waiting_approval > completed > cancelled", () => {
    expect(
      planStatusKind([
        { state: "COMPLETED" },
        { state: "WAITING_APPROVAL" },
        { state: "APPROVED" },
        { state: "RUNNING" },
        { state: "NEEDS_INPUT" },
        { state: "FAILED" },
        { state: "CANCELLED" },
      ])
    ).toBe("failed")

    expect(
      planStatusKind([
        { state: "COMPLETED" },
        { state: "WAITING_APPROVAL" },
        { state: "APPROVED" },
        { state: "RUNNING" },
        { state: "BLOCKED" },
        { state: "CANCELLED" },
      ])
    ).toBe("needs_input")

    expect(
      planStatusKind([
        { state: "COMPLETED" },
        { state: "WAITING_APPROVAL" },
        { state: "APPROVED" },
        { state: "VERIFYING" },
      ])
    ).toBe("running")

    expect(
      planStatusKind([
        { state: "COMPLETED" },
        { state: "WAITING_APPROVAL" },
        { state: "APPROVED" },
      ])
    ).toBe("approved")

    expect(
      planStatusKind([
        { state: "COMPLETED" },
        { state: "WAITING_APPROVAL" },
      ])
    ).toBe("waiting_approval")

    expect(
      planStatusKind([
        { state: "COMPLETED" },
        { state: "CANCELLED" },
      ])
    ).toBe("completed")

    expect(planStatusKind([{ state: "CANCELLED" }])).toBe("cancelled")
    expect(planStatusKind([])).toBe("waiting_approval")
  })
})

describe("extractPlanLabel and formatBlockingDeps", () => {
  it("extracts prefix before first ' · ' or falls back to full title", () => {
    expect(extractPlanLabel("P03 · Cross-plan UI")).toBe("P03")
    expect(extractPlanLabel("P02-E · API layer · Extra")).toBe("P02-E")
    expect(extractPlanLabel("Standalone Plan")).toBe("Standalone Plan")
  })

  it("formats external blockers with planLabel and keeps own-plan blockers as raw key", () => {
    expect(
      formatBlockingDeps([
        { key: "TASK-202", state: "RUNNING", planLabel: "P02", isExternal: true },
        { key: "TASK-401", state: "APPROVED", planLabel: "P03" },
        { key: "TASK-101", state: "COMPLETED", planLabel: "P01", isExternal: true },
      ])
    ).toEqual(["P02 · TASK-202", "TASK-401"])
  })
})

describe("computePlanProgress waitingOnPlans", () => {
  it("returns unique external blocking plan labels in plan order while preserving blockedByKeys", () => {
    const plan: PlanProgressGroup = {
      id: "req-3",
      title: "P03 · UI Integration",
      tasks: [
        {
          id: "t-301",
          key: "TASK-301",
          title: "First",
          state: "APPROVED",
          dependsOn: [
            { key: "TASK-202", state: "RUNNING", planLabel: "P02", isExternal: true },
          ],
        },
        {
          id: "t-302",
          key: "TASK-302",
          title: "Second",
          state: "APPROVED",
          dependsOn: [
            { key: "TASK-203", state: "APPROVED", planLabel: "P02", isExternal: true },
            { key: "TASK-401", state: "APPROVED", planLabel: "P04", isExternal: true },
          ],
        },
      ],
    }

    const res = computePlanProgress(plan)
    expect(res.waitingOnPlans).toEqual(["P02", "P04"])
    expect(res.blockedByKeys).toEqual(["TASK-202", "TASK-203", "TASK-401"])
  })

  it("returns empty waitingOnPlans when external blockers are completed", () => {
    const plan: PlanProgressGroup = {
      id: "req-3",
      title: "P03 · UI Integration",
      tasks: [
        {
          id: "t-301",
          key: "TASK-301",
          title: "First",
          state: "APPROVED",
          dependsOn: [
            { key: "TASK-202", state: "COMPLETED", planLabel: "P02", isExternal: true },
          ],
        },
      ],
    }

    const res = computePlanProgress(plan)
    expect(res.waitingOnPlans).toEqual([])
    expect(res.blockedByKeys).toEqual([])
  })

  it("does not count own-plan blockers in waitingOnPlans", () => {
    const plan: PlanProgressGroup = {
      id: "req-3",
      title: "P03 · UI Integration",
      tasks: [
        { id: "t-301", key: "TASK-301", title: "First", state: "RUNNING" },
        {
          id: "t-302",
          key: "TASK-302",
          title: "Second",
          state: "APPROVED",
          dependsOn: [{ key: "TASK-301", state: "RUNNING", planLabel: "P03" }],
        },
      ],
    }

    const res = computePlanProgress(plan)
    expect(res.waitingOnPlans).toEqual([])
    expect(res.blockedByKeys).toEqual(["TASK-301"])
  })
})
