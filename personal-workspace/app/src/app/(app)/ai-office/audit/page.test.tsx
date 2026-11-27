import { beforeEach, describe, expect, test, vi } from "vitest"
import { renderToString } from "react-dom/server"

const mocks = vi.hoisted(() => ({
  requireUser: vi.fn(),
  listAuditLogs: vi.fn(),
  taskFindMany: vi.fn(),
  planFindMany: vi.fn(),
  requestFindMany: vi.fn(),
  projectFindMany: vi.fn(),
  notFound: vi.fn(() => {
    throw new Error("NEXT_NOT_FOUND")
  }),
}))

vi.mock("@/server/session", () => ({
  requireUser: mocks.requireUser,
}))

vi.mock("@/modules/ai-office/audit", () => ({
  listAuditLogs: mocks.listAuditLogs,
}))

vi.mock("@/server/db", () => ({
  prisma: {
    aiOfficeTask: { findMany: mocks.taskFindMany },
    aiOfficePlan: { findMany: mocks.planFindMany },
    aiOfficeRequest: { findMany: mocks.requestFindMany },
    aiOfficeProject: { findMany: mocks.projectFindMany },
  },
}))

vi.mock("next/navigation", () => ({
  notFound: mocks.notFound,
}))

import AiOfficeAuditPage from "./page"

describe("AiOfficeAuditPage", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.requireUser.mockResolvedValue({ id: "u-admin", role: "admin" })
    mocks.taskFindMany.mockResolvedValue([])
    mocks.planFindMany.mockResolvedValue([])
    mocks.requestFindMany.mockResolvedValue([])
    mocks.projectFindMany.mockResolvedValue([])
    mocks.listAuditLogs.mockResolvedValue([])
  })

  test("resolves task, plan, request, and project targets in one batched lookup and formats key-value details", async () => {
    mocks.listAuditLogs.mockResolvedValue([
      {
        id: "log-1",
        actor: "admin",
        action: "task.state_changed",
        target: "task-uuid-1",
        before: { state: "APPROVED" },
        after: {
          state: "RUNNING",
          branch: "ai-office/TASK-101",
          worktreePath: "/tmp/wt",
          runId: "run-1",
          attempt: 2,
        },
        createdAt: new Date("2026-11-27T10:00:00Z"),
      },
      {
        id: "log-2",
        actor: "admin",
        action: "plan.approve",
        target: "plan-uuid-1",
        before: null,
        after: { digest: "abc123" },
        createdAt: new Date("2026-11-27T09:00:00Z"),
      },
    ])

    mocks.taskFindMany.mockResolvedValue([
      { id: "task-uuid-1", key: "TASK-101", title: "Fix Audit Page" },
    ])
    mocks.planFindMany.mockResolvedValue([
      { id: "plan-uuid-1", planVersion: 3, request: { title: "Audit Overhaul" } },
    ])

    const jsx = await AiOfficeAuditPage()
    const html = renderToString(jsx).replace(/<!-- -->/g, "")

    expect(mocks.taskFindMany).toHaveBeenCalledTimes(1)
    expect(mocks.planFindMany).toHaveBeenCalledTimes(1)
    expect(mocks.requestFindMany).toHaveBeenCalledTimes(1)
    expect(mocks.projectFindMany).toHaveBeenCalledTimes(1)

    expect(html).toContain("TASK-101 · Fix Audit Page")
    expect(html).toContain("Audit Overhaul (v3)")
    // Key-value lines instead of raw JSON dump
    expect(html).toContain("branch:")
    expect(html).toContain("ai-office/TASK-101")
    expect(html).toContain("Xem thêm 2 trường")
    expect(html).not.toContain("<summary class=\"cursor-pointer hover:text-foreground\">JSON</summary>")
  })

  test("passes actor, action, and date range to listAuditLogs and filters by targetType/actionType", async () => {
    mocks.listAuditLogs.mockResolvedValue([
      {
        id: "log-task",
        actor: "admin",
        action: "task.start",
        target: "task-1",
        before: null,
        after: { state: "QUEUED" },
        createdAt: new Date("2026-11-27T10:00:00Z"),
      },
      {
        id: "log-plan",
        actor: "admin",
        action: "plan.approve",
        target: "plan-1",
        before: null,
        after: { digest: "xyz" },
        createdAt: new Date("2026-11-27T10:00:00Z"),
      },
    ])
    mocks.taskFindMany.mockResolvedValue([
      { id: "task-1", key: "TASK-1", title: "Task One" },
    ])
    mocks.planFindMany.mockResolvedValue([
      { id: "plan-1", planVersion: 1, request: { title: "Plan One" } },
    ])

    const jsx = await AiOfficeAuditPage({
      searchParams: Promise.resolve({
        actor: "admin",
        actionType: "task",
        targetType: "task",
        from: "2026-11-20",
        to: "2026-11-27",
      }),
    })
    const html = renderToString(jsx).replace(/<!-- -->/g, "")

    expect(mocks.listAuditLogs).toHaveBeenCalledWith({
      action: undefined,
      actor: "admin",
      from: new Date("2026-11-20T00:00:00.000Z"),
      to: new Date("2026-11-27T23:59:59.999Z"),
      limit: 300,
    })
    expect(html).toContain("TASK-1 · Task One")
    expect(html).not.toContain("Plan One (v1)")
  })
})
