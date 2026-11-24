import { beforeEach, describe, expect, test, vi } from "vitest"
import { renderToString } from "react-dom/server"

const mocks = vi.hoisted(() => ({
  requireUser: vi.fn(),
  getLocale: vi.fn(),
  listProjectsService: vi.fn(),
  listRequestsService: vi.fn(),
  listPlansService: vi.fn(),
  getPlanService: vi.fn(),
  listTasksService: vi.fn(),
  aiOfficeTaskRunGroupBy: vi.fn(),
  aiOfficeAgentRunFindMany: vi.fn(),
  notFound: vi.fn(() => {
    throw new Error("NEXT_NOT_FOUND")
  }),
}))

vi.mock("@/server/db", () => ({
  prisma: {
    aiOfficeTaskRun: {
      groupBy: mocks.aiOfficeTaskRunGroupBy,
    },
    aiOfficeAgentRun: {
      findMany: mocks.aiOfficeAgentRunFindMany,
    },
  },
}))

vi.mock("@/server/session", () => ({
  requireUser: mocks.requireUser,
}))

vi.mock("@/lib/get-locale", () => ({
  getLocale: mocks.getLocale,
}))

vi.mock("@/modules/ai-office/service", () => ({
  listProjectsService: mocks.listProjectsService,
  listRequestsService: mocks.listRequestsService,
  listPlansService: mocks.listPlansService,
  getPlanService: mocks.getPlanService,
  listTasksService: mocks.listTasksService,
}))

vi.mock("next/navigation", () => ({
  notFound: mocks.notFound,
}))

import AiOfficeWorkPage from "./page"

describe("AiOfficeWorkPage", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.getLocale.mockResolvedValue("vi")
    mocks.listProjectsService.mockResolvedValue([
      { id: "proj-1", key: "auth-svc", name: "Auth Service" },
    ])
    mocks.listRequestsService.mockResolvedValue([
      {
        id: "req-1",
        title: "Add OAuth2 Login",
        body: "Support Google & GitHub login",
        state: "DRAFT",
        projectId: "proj-1",
        createdAt: new Date(),
      },
    ])
    mocks.listPlansService.mockResolvedValue([])
    mocks.getPlanService.mockResolvedValue({ artifacts: [], tasks: [] })
    mocks.listTasksService.mockResolvedValue([])
  })

  test("rejects non-admin users with notFound", async () => {
    mocks.requireUser.mockResolvedValue({
      id: "u1",
      email: "user@example.com",
      role: "user",
      name: "Normal User",
      banned: false,
    })

    await expect(AiOfficeWorkPage()).rejects.toThrow("NEXT_NOT_FOUND")
    expect(mocks.notFound).toHaveBeenCalled()
  })

  test("renders work page successfully for admin user", async () => {
    mocks.requireUser.mockResolvedValue({
      id: "u-admin",
      email: "admin@example.com",
      role: "admin",
      name: "Admin User",
      banned: false,
    })

    const jsx = await AiOfficeWorkPage()
    const html = renderToString(jsx)

    expect(html).toContain("Công việc (Work)")
    expect(html).toContain("Bản nháp chờ lập plan")
    expect(html).toContain("Add OAuth2 Login")
  })

  test("computes runCount and lastFailedStage using aggregate queries", async () => {
    mocks.requireUser.mockResolvedValue({
      id: "u-admin",
      role: "admin",
    })
    mocks.listProjectsService.mockResolvedValue([])
    mocks.listRequestsService.mockResolvedValue([])
    mocks.listPlansService.mockResolvedValue([
      { id: "plan-1", requestId: "req-1", status: "active", createdAt: new Date() },
    ])
    mocks.listTasksService.mockResolvedValue([
      { id: "task-1", planId: "plan-1", key: "TASK-001", title: "Task 1", assignedRole: "dev", priority: "high", state: "FAILED", version: 2 },
    ])

    const now = new Date("2026-11-24T10:00:00Z")
    const older = new Date("2026-11-24T08:00:00Z")

    mocks.aiOfficeTaskRunGroupBy.mockResolvedValue([
      {
        taskId: "task-1",
        _count: { _all: 3 },
        _max: { startedAt: now },
      },
    ])

    mocks.aiOfficeAgentRunFindMany.mockResolvedValue([
      {
        stage: "final-review",
        startedAt: new Date("2026-11-24T10:05:00Z"),
        taskRun: {
          taskId: "task-1",
          startedAt: now,
        },
      },
      {
        stage: "unit-tests",
        startedAt: new Date("2026-11-24T08:05:00Z"),
        taskRun: {
          taskId: "task-1",
          startedAt: older,
        },
      },
    ])

    const jsx = await AiOfficeWorkPage()
    const html = renderToString(jsx)

    expect(mocks.aiOfficeTaskRunGroupBy).toHaveBeenCalledWith({
      by: ["taskId"],
      where: { taskId: { in: ["task-1"] } },
      _count: { _all: true },
      _max: { startedAt: true },
    })

    expect(mocks.aiOfficeAgentRunFindMany).toHaveBeenCalledWith({
      where: {
        taskRun: { taskId: { in: ["task-1"] } },
        status: "failed",
      },
      select: {
        stage: true,
        startedAt: true,
        taskRun: {
          select: {
            taskId: true,
            startedAt: true,
          },
        },
      },
      orderBy: { startedAt: "desc" },
    })

    expect(html).toContain("Tác vụ")
  })
})
