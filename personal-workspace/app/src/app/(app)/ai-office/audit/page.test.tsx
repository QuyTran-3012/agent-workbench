import { beforeEach, describe, expect, test, vi } from "vitest"
import { renderToString } from "react-dom/server"

const mocks = vi.hoisted(() => ({
  getLocale: vi.fn(),
  requireUser: vi.fn(),
  listAuditLogs: vi.fn(),
  userFindMany: vi.fn(),
  taskFindMany: vi.fn(),
  planFindMany: vi.fn(),
  requestFindMany: vi.fn(),
  projectFindMany: vi.fn(),
  notFound: vi.fn(() => {
    throw new Error("NEXT_NOT_FOUND")
  }),
}))

vi.mock("@/lib/get-locale", () => ({
  getLocale: mocks.getLocale,
}))

vi.mock("@/server/session", () => ({
  requireUser: mocks.requireUser,
}))

vi.mock("@/modules/ai-office/audit", () => ({
  listAuditLogs: mocks.listAuditLogs,
}))

vi.mock("@/server/db", () => ({
  prisma: {
    user: { findMany: mocks.userFindMany },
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
    mocks.getLocale.mockResolvedValue("vi")
    mocks.requireUser.mockResolvedValue({ id: "u-admin", role: "admin" })
    mocks.userFindMany.mockResolvedValue([])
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

    const jsx = await AiOfficeAuditPage({
      searchParams: Promise.resolve({ showState: "1" }),
    })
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

  test("resolves actor display names and detail entity UUIDs in one batched query per entity type with shortId fallback", async () => {
    mocks.listAuditLogs.mockResolvedValue([
      {
        id: "log-a",
        actor: "kyfX1234567890abcdef",
        action: "task.start",
        target: "task-uuid-1",
        before: null,
        after: {
          planId: "plan-uuid-1",
          requestId: "req-uuid-1",
          projectId: "proj-uuid-1",
          taskId: "missing-task-uuid-9999",
          runId: "run-uuid-987654321",
        },
        createdAt: new Date("2026-11-27T10:00:00Z"),
      },
      {
        id: "log-b",
        actor: "unknownUser12345678",
        action: "plan.submit",
        target: "plan-uuid-1",
        before: null,
        after: {
          taskId: "task-uuid-1",
        },
        createdAt: new Date("2026-11-27T09:00:00Z"),
      },
    ])

    mocks.userFindMany.mockResolvedValue([
      { id: "kyfX1234567890abcdef", name: "Quy Tran" },
    ])
    mocks.taskFindMany.mockResolvedValue([
      { id: "task-uuid-1", key: "TASK-101", title: "Fix Audit Page" },
    ])
    mocks.planFindMany.mockResolvedValue([
      { id: "plan-uuid-1", planVersion: 2, request: { title: "Audit Overhaul" } },
    ])
    mocks.requestFindMany.mockResolvedValue([
      { id: "req-uuid-1", title: "Add User Lookup" },
    ])
    mocks.projectFindMany.mockResolvedValue([
      { id: "proj-uuid-1", key: "PW", name: "Personal Workspace" },
    ])

    const jsx = await AiOfficeAuditPage()
    const html = renderToString(jsx).replace(/<!-- -->/g, "")

    expect(mocks.userFindMany).toHaveBeenCalledTimes(1)
    expect(mocks.taskFindMany).toHaveBeenCalledTimes(1)
    expect(mocks.planFindMany).toHaveBeenCalledTimes(1)
    expect(mocks.requestFindMany).toHaveBeenCalledTimes(1)
    expect(mocks.projectFindMany).toHaveBeenCalledTimes(1)

    // Actor display name + full fallback without truncation
    expect(html).toContain("Quy Tran")
    expect(html).toContain(">unknownUser12345678<")
    expect(html).toContain('title="unknownUser12345678"')

    // Resolved entity names in Chi tiết
    expect(html).toContain("Audit Overhaul (v2)")
    expect(html).toContain("Add User Lookup")
    expect(html).toContain("PW: Personal Workspace")
    expect(html).toContain("TASK-101 · Fix Audit Page")

    // Fallback shortId for runId and missing taskId
    expect(html).toContain("run-uuid")
    expect(html).toContain("missing-")
  })

  test("excludes task.state_changed by default and includes it when showState=1", async () => {
    mocks.listAuditLogs.mockResolvedValue([
      {
        id: "log-state",
        actor: "system:worker",
        action: "task.state_changed",
        target: "task-1",
        before: { state: "QUEUED" },
        after: { state: "RUNNING" },
        createdAt: new Date("2026-11-27T10:05:00Z"),
      },
      {
        id: "log-real",
        actor: "admin",
        action: "task.start",
        target: "task-1",
        before: null,
        after: { state: "QUEUED" },
        createdAt: new Date("2026-11-27T10:00:00Z"),
      },
    ])
    mocks.taskFindMany.mockResolvedValue([
      { id: "task-1", key: "TASK-1", title: "Run Task" },
    ])

    const defaultHtml = renderToString(await AiOfficeAuditPage()).replace(/<!-- -->/g, "")
    expect(defaultHtml).not.toContain("task.state_changed")
    expect(defaultHtml).toContain("task.start")
    expect(defaultHtml).toContain("Hiện chuyển trạng thái")
    expect(defaultHtml).not.toMatch(/id="showState"[^>]*checked/)

    const withStateHtml = renderToString(
      await AiOfficeAuditPage({
        searchParams: Promise.resolve({ showState: "1", actor: "admin" }),
      })
    ).replace(/<!-- -->/g, "")
    expect(withStateHtml).toContain("task.state_changed")
    expect(withStateHtml).toContain("task.start")
    expect(withStateHtml).toMatch(/id="showState"[^>]*checked/)
    expect(withStateHtml).toContain('href="/ai-office/audit"')
  })

  test("includes task.state_changed without the checkbox when the action filter names it", async () => {
    mocks.listAuditLogs.mockResolvedValue([
      {
        id: "log-state",
        actor: "system:worker",
        action: "task.state_changed",
        target: "task-1",
        before: { state: "QUEUED" },
        after: { state: "RUNNING" },
        createdAt: new Date("2026-11-27T10:05:00Z"),
      },
    ])
    mocks.taskFindMany.mockResolvedValue([{ id: "task-1", key: "TASK-1", title: "Run Task" }])

    const html = renderToString(
      await AiOfficeAuditPage({ searchParams: Promise.resolve({ action: "task.state_changed" }) })
    ).replace(/<!-- -->/g, "")
    expect(html).toContain("task.state_changed")
    expect(html).not.toMatch(/id="showState"[^>]*checked/)
  })

  test("renders full actor values like system:worker without truncation and sets date input lang from locale", async () => {
    mocks.listAuditLogs.mockResolvedValue([
      {
        id: "log-worker",
        actor: "system:worker",
        action: "task.completed",
        target: "task-1",
        before: null,
        after: { runId: "run-123456789" },
        createdAt: new Date("2026-11-27T10:00:00Z"),
      },
    ])

    const viHtml = renderToString(await AiOfficeAuditPage()).replace(/<!-- -->/g, "")
    expect(viHtml).toContain(">system:worker<")
    expect(viHtml).toContain('title="system:worker"')
    expect(viHtml).not.toContain(">system:w<")
    expect(viHtml).toMatch(/id="from"[^>]*lang="vi-VN"/)
    expect(viHtml).toMatch(/id="to"[^>]*lang="vi-VN"/)

    mocks.getLocale.mockResolvedValue("en")
    const enHtml = renderToString(await AiOfficeAuditPage()).replace(/<!-- -->/g, "")
    expect(enHtml).toMatch(/id="from"[^>]*lang="en-US"/)
    expect(enHtml).toMatch(/id="to"[^>]*lang="en-US"/)
  })

  test("renders English Audit page labels without Vietnamese diacritics when locale is en", async () => {
    mocks.getLocale.mockResolvedValue("en")
    mocks.listAuditLogs.mockResolvedValue([])

    const enHtml = renderToString(await AiOfficeAuditPage()).replace(/<!-- -->/g, "")
    expect(enHtml).toContain("Audit Log")
    expect(enHtml).toContain("Show state transitions")
    expect(enHtml).toContain("No audit log entries yet.")
    expect(enHtml).not.toMatch(/[àáảãạăằắẳẵặâầấẩẫậđèéẻẽẹêềếểễệìíỉĩịòóỏõọôồốổỗộơờớởỡợùúủũụưừứửữựỳýỷỹỵÀÁẢÃẠĂẰẮẲẴẶÂẦẤẨẪẬĐÈÉẺẼẸÊỀẾỂỄỆÌÍỈĨỊÒÓỎÕỌÔỒỐỔỖỘƠỜỚỞỠỢÙÚỦŨỤƯỪỨỬỮỰỲÝỶỸỴ]/)
  })
})
