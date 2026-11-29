import { describe, expect, it, vi } from "vitest"
import {
  filterDeployHistoryRows,
  groupDeployEvents,
  listDeployHistory,
  summarizeDeployHistory,
  type DeployHistoryEventInput,
} from "./deploy-history"

function ev(
  id: number,
  type: string,
  payload: Record<string, unknown>,
  atIso: string,
  overrides: Partial<DeployHistoryEventInput> = {}
): DeployHistoryEventInput {
  return {
    id: BigInt(id),
    projectId: "proj-1",
    taskId: "task-1",
    type,
    payload,
    createdAt: new Date(atIso),
    projectKey: "mekong",
    taskKey: "TASK-302",
    taskTitle: "Add deploy history",
    ...overrides,
  }
}

describe("groupDeployEvents", () => {
  it("groups pushed + deployed with port, projectName, shortSha, and total duration", () => {
    const events: DeployHistoryEventInput[] = [
      ev(1, "run.started", { stage: "push" }, "2026-11-29T10:00:00.000Z"),
      ev(
        2,
        "task.integrated",
        {
          branch: "mekong-contractors",
          sha: "abcdef1234567890abcdef1234567890abcdef12",
          merged: true,
          pushed: true,
        },
        "2026-11-29T10:00:02.000Z"
      ),
      ev(3, "run.completed", { stage: "push" }, "2026-11-29T10:00:04.000Z"),
      ev(4, "run.started", { stage: "deployment" }, "2026-11-29T10:00:05.000Z"),
      ev(
        5,
        "task.deployed",
        {
          sha: "abcdef1234567890abcdef1234567890abcdef12",
          projectName: "mekong-contractors-app",
          port: 3020,
        },
        "2026-11-29T10:00:25.000Z"
      ),
      ev(6, "run.completed", { stage: "deployment" }, "2026-11-29T10:00:26.000Z"),
    ]

    const rows = groupDeployEvents(events)
    expect(rows).toEqual([
      {
        id: "2",
        at: "2026-11-29T10:00:02.000Z",
        projectKey: "mekong",
        taskKey: "TASK-302",
        taskTitle: "Add deploy history",
        branch: "mekong-contractors",
        sha: "abcdef1234567890abcdef1234567890abcdef12",
        shortSha: "abcdef1",
        push: "pushed",
        deploy: "deployed",
        port: 3020,
        projectName: "mekong-contractors-app",
        durationMs: 25_000,
      },
    ])
  })

  it("groups pushed + deployment failed and truncates long failure reason to 500 chars", () => {
    const longReason = "E".repeat(650)
    const events: DeployHistoryEventInput[] = [
      ev(10, "run.started", { stage: "push" }, "2026-11-29T11:00:00.000Z"),
      ev(
        11,
        "task.integrated",
        { branch: "shared", sha: "1111222233334444", merged: true, pushed: true },
        "2026-11-29T11:00:01.000Z"
      ),
      ev(12, "run.completed", { stage: "push" }, "2026-11-29T11:00:03.000Z"),
      ev(13, "run.started", { stage: "deployment" }, "2026-11-29T11:00:04.000Z"),
      ev(
        14,
        "task.deployment_failed",
        { reason: longReason },
        "2026-11-29T11:00:14.000Z"
      ),
      ev(
        15,
        "run.failed",
        { stage: "deployment", reason: longReason },
        "2026-11-29T11:00:15.000Z"
      ),
    ]

    const rows = groupDeployEvents(events)
    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({
      push: "pushed",
      deploy: "failed",
      shortSha: "1111222",
      durationMs: 14_000,
    })
    expect(rows[0].reason).toHaveLength(500)
    expect(rows[0].reason).toBe("E".repeat(500))
  })

  it("handles merged locally but push failed as merged_only with pushError", () => {
    const events: DeployHistoryEventInput[] = [
      ev(20, "run.started", { stage: "push" }, "2026-11-29T12:00:00.000Z"),
      ev(
        21,
        "task.integrated",
        {
          branch: "mekong-contractors",
          sha: "deadbeef1234",
          merged: true,
          pushed: false,
          pushError: "remote rejected (non-fast-forward)",
        },
        "2026-11-29T12:00:02.000Z"
      ),
      ev(
        22,
        "run.failed",
        {
          stage: "push",
          reason: "đã gộp vào nhánh chung nhưng push lỗi: remote rejected",
        },
        "2026-11-29T12:00:03.000Z"
      ),
    ]

    const rows = groupDeployEvents(events)
    expect(rows).toEqual([
      {
        id: "21",
        at: "2026-11-29T12:00:02.000Z",
        projectKey: "mekong",
        taskKey: "TASK-302",
        taskTitle: "Add deploy history",
        branch: "mekong-contractors",
        sha: "deadbeef1234",
        shortSha: "deadbee",
        push: "merged_only",
        deploy: "none",
        reason: "remote rejected (non-fast-forward)",
        durationMs: 3000,
      },
    ])
  })

  it("handles push failed when merged is false", () => {
    const events: DeployHistoryEventInput[] = [
      ev(
        25,
        "task.integrated",
        {
          branch: "mekong-contractors",
          sha: "cafe0001",
          merged: false,
          pushed: false,
          pushError: "Permission denied (publickey)",
        },
        "2026-11-29T12:05:00.000Z"
      ),
      ev(
        26,
        "run.failed",
        { stage: "push", reason: "Permission denied (publickey)" },
        "2026-11-29T12:05:01.000Z"
      ),
    ]

    const rows = groupDeployEvents(events)
    expect(rows[0].push).toBe("failed")
    expect(rows[0].deploy).toBe("none")
    expect(rows[0].reason).toBe("Permission denied (publickey)")
  })

  it("handles deployment skipped with reason", () => {
    const events: DeployHistoryEventInput[] = [
      ev(
        30,
        "task.integrated",
        { branch: "mekong-contractors", sha: "9988776655", merged: true, pushed: true },
        "2026-11-29T13:00:00.000Z"
      ),
      ev(31, "run.completed", { stage: "push" }, "2026-11-29T13:00:01.000Z"),
      ev(
        32,
        "stage.skipped",
        { stage: "deployment", reason: "No Dockerfile or compose changes" },
        "2026-11-29T13:00:02.000Z"
      ),
      ev(
        33,
        "run.completed",
        { stage: "deployment", skipped: true },
        "2026-11-29T13:00:03.000Z"
      ),
    ]

    const rows = groupDeployEvents(events)
    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({
      push: "pushed",
      deploy: "skipped",
      reason: "No Dockerfile or compose changes",
    })
  })

  it("creates two separate rows newest-first when the same task is integrated twice", () => {
    const events: DeployHistoryEventInput[] = [
      ev(40, "run.started", { stage: "push" }, "2026-11-29T09:00:00.000Z"),
      ev(
        41,
        "task.integrated",
        { branch: "shared", sha: "aaaa1111", merged: true, pushed: true },
        "2026-11-29T09:00:02.000Z"
      ),
      ev(42, "run.completed", { stage: "push" }, "2026-11-29T09:00:03.000Z"),
      ev(
        43,
        "task.deployment_failed",
        { reason: "build failed" },
        "2026-11-29T09:00:10.000Z"
      ),
      // Second integration (e.g. after retry)
      ev(50, "run.started", { stage: "push" }, "2026-11-29T10:00:00.000Z"),
      ev(
        51,
        "task.integrated",
        { branch: "shared", sha: "bbbb2222", merged: true, pushed: true },
        "2026-11-29T10:00:01.000Z"
      ),
      ev(52, "run.completed", { stage: "push" }, "2026-11-29T10:00:02.000Z"),
      ev(53, "run.started", { stage: "deployment" }, "2026-11-29T10:00:03.000Z"),
      ev(
        54,
        "task.deployed",
        { sha: "bbbb2222", projectName: "app", port: 3010 },
        "2026-11-29T10:00:08.000Z"
      ),
      ev(55, "run.completed", { stage: "deployment" }, "2026-11-29T10:00:09.000Z"),
    ]

    const rows = groupDeployEvents(events)
    expect(rows).toHaveLength(2)
    expect(rows[0]).toMatchObject({
      id: "51",
      sha: "bbbb2222",
      push: "pushed",
      deploy: "deployed",
      port: 3010,
      durationMs: 8000,
    })
    expect(rows[1]).toMatchObject({
      id: "41",
      sha: "aaaa1111",
      push: "pushed",
      deploy: "failed",
      reason: "build failed",
      durationMs: 3000,
    })
  })

  it("returns none statuses when payload fields and follow-up events are missing", () => {
    const events: DeployHistoryEventInput[] = [
      ev(60, "task.integrated", {}, "2026-11-29T14:00:00.000Z"),
    ]

    const rows = groupDeployEvents(events)
    expect(rows).toEqual([
      {
        id: "60",
        at: "2026-11-29T14:00:00.000Z",
        projectKey: "mekong",
        taskKey: "TASK-302",
        taskTitle: "Add deploy history",
        branch: "",
        sha: "",
        shortSha: "",
        push: "none",
        deploy: "none",
      },
    ])
  })

  it("ignores non-push/deployment stage events and keeps tasks isolated when interleaved", () => {
    const events: DeployHistoryEventInput[] = [
      ev(
        70,
        "run.started",
        { stage: "implementation" },
        "2026-11-29T08:00:00.000Z",
        { taskId: "task-a", taskKey: "TASK-1" }
      ),
      ev(
        71,
        "task.integrated",
        { branch: "shared", sha: "1111111", merged: true, pushed: true },
        "2026-11-29T08:10:00.000Z",
        { taskId: "task-a", taskKey: "TASK-1" }
      ),
      ev(
        72,
        "task.integrated",
        { branch: "shared", sha: "2222222", merged: true, pushed: true },
        "2026-11-29T08:11:00.000Z",
        { taskId: "task-b", taskKey: "TASK-2" }
      ),
      ev(
        73,
        "task.deployed",
        { sha: "1111111", projectName: "app", port: 3001 },
        "2026-11-29T08:12:00.000Z",
        { taskId: "task-a", taskKey: "TASK-1" }
      ),
      ev(
        74,
        "stage.skipped",
        { stage: "deployment", reason: "No changes" },
        "2026-11-29T08:13:00.000Z",
        { taskId: "task-b", taskKey: "TASK-2" }
      ),
    ]

    const rows = groupDeployEvents(events)
    expect(rows).toHaveLength(2)
    expect(rows[0]).toMatchObject({ taskKey: "TASK-2", deploy: "skipped" })
    expect(rows[1]).toMatchObject({ taskKey: "TASK-1", deploy: "deployed", port: 3001 })
    expect(rows[1].durationMs).toBeUndefined()
  })
})

describe("listDeployHistory & helpers", () => {
  it("queries AiOfficeEvent, filters by status, and respects limit", async () => {
    const findMany = vi.fn().mockResolvedValue([
      // Returned in desc order by id as Prisma would
      {
        id: BigInt(4),
        projectId: "p1",
        taskId: "t2",
        runId: null,
        type: "task.deployment_failed",
        payload: { reason: "port busy" },
        createdAt: new Date("2026-11-29T10:05:00Z"),
        project: { key: "mekong" },
        task: { key: "TASK-2", title: "Second" },
      },
      {
        id: BigInt(3),
        projectId: "p1",
        taskId: "t2",
        runId: null,
        type: "task.integrated",
        payload: { branch: "shared", sha: "2222222", merged: true, pushed: true },
        createdAt: new Date("2026-11-29T10:04:00Z"),
        project: { key: "mekong" },
        task: { key: "TASK-2", title: "Second" },
      },
      {
        id: BigInt(2),
        projectId: "p1",
        taskId: "t1",
        runId: null,
        type: "task.deployed",
        payload: { sha: "1111111", projectName: "app", port: 3010 },
        createdAt: new Date("2026-11-29T10:02:00Z"),
        project: { key: "mekong" },
        task: { key: "TASK-1", title: "First" },
      },
      {
        id: BigInt(1),
        projectId: "p1",
        taskId: "t1",
        runId: null,
        type: "task.integrated",
        payload: { branch: "shared", sha: "1111111", merged: true, pushed: true },
        createdAt: new Date("2026-11-29T10:01:00Z"),
        project: { key: "mekong" },
        task: { key: "TASK-1", title: "First" },
      },
    ])

    const fakeDb = { aiOfficeEvent: { findMany } }
    const failedRows = await listDeployHistory(
      { projectId: "p1", status: "failed", limit: 10 },
      fakeDb as never
    )

    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ projectId: "p1" }),
        orderBy: { id: "desc" },
      })
    )
    expect(failedRows).toHaveLength(1)
    expect(failedRows[0].taskKey).toBe("TASK-2")
    expect(failedRows[0].deploy).toBe("failed")

    const allRows = await listDeployHistory({ limit: 1 }, fakeDb as never)
    expect(allRows).toHaveLength(1)
    expect(allRows[0].taskKey).toBe("TASK-2")
  })

  it("summarizes and filters rows cleanly", () => {
    const rows = [
      {
        id: "3",
        at: "2026-11-29T12:00:00.000Z",
        projectKey: "a",
        taskKey: "T-3",
        taskTitle: "Three",
        branch: "main",
        sha: "ccc",
        shortSha: "ccc",
        push: "pushed" as const,
        deploy: "deployed" as const,
      },
      {
        id: "2",
        at: "2026-11-29T11:00:00.000Z",
        projectKey: "a",
        taskKey: "T-2",
        taskTitle: "Two",
        branch: "main",
        sha: "bbb",
        shortSha: "bbb",
        push: "merged_only" as const,
        deploy: "none" as const,
      },
      {
        id: "1",
        at: "2026-11-29T10:00:00.000Z",
        projectKey: "a",
        taskKey: "T-1",
        taskTitle: "One",
        branch: "main",
        sha: "aaa",
        shortSha: "aaa",
        push: "pushed" as const,
        deploy: "skipped" as const,
      },
    ]

    expect(summarizeDeployHistory(rows)).toEqual({
      total: 3,
      deployed: 1,
      failed: 1,
      latestAt: "2026-11-29T12:00:00.000Z",
      latestDeploy: "deployed",
      latestPush: "pushed",
    })
    expect(filterDeployHistoryRows(rows, "deployed").map((r) => r.id)).toEqual(["3"])
    expect(filterDeployHistoryRows(rows, "failed").map((r) => r.id)).toEqual(["2"])
    expect(filterDeployHistoryRows(rows, "skipped").map((r) => r.id)).toEqual(["1"])
  })
})
