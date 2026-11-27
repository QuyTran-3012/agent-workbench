import { beforeEach, describe, expect, test, vi } from "vitest"
import { renderToString } from "react-dom/server"

const mocks = vi.hoisted(() => ({
  requireUser: vi.fn(),
  getLocale: vi.fn(),
  listProjects: vi.fn(),
  listRequests: vi.fn(),
  listPlans: vi.fn(),
  listTasks: vi.fn(),
  getLatestEvents: vi.fn(),
  agentRunFindMany: vi.fn(),
  notFound: vi.fn(() => {
    throw new Error("NEXT_NOT_FOUND")
  }),
}))

vi.mock("@/server/session", () => ({
  requireUser: mocks.requireUser,
}))

vi.mock("@/lib/get-locale", () => ({
  getLocale: mocks.getLocale,
}))

vi.mock("next/navigation", () => ({
  notFound: mocks.notFound,
}))

vi.mock("@/modules/ai-office/service", () => ({
  listProjectsService: mocks.listProjects,
  listRequestsService: mocks.listRequests,
  listPlansService: mocks.listPlans,
  listTasksService: mocks.listTasks,
}))

vi.mock("@/modules/ai-office/events", () => ({
  getLatestEvents: mocks.getLatestEvents,
}))

vi.mock("@/server/db", () => ({
  prisma: {
    aiOfficeAgentRun: {
      findMany: mocks.agentRunFindMany,
    },
  },
}))

import AiOfficePage from "./page"

describe("AiOfficePage", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.getLocale.mockResolvedValue("vi")
    mocks.listProjects.mockResolvedValue([])
    mocks.listRequests.mockResolvedValue([])
    mocks.listPlans.mockResolvedValue([])
    mocks.listTasks.mockResolvedValue([])
    mocks.agentRunFindMany.mockResolvedValue([])
  })

  test("rejects regular users with notFound (404)", async () => {
    mocks.requireUser.mockResolvedValue({
      id: "u1",
      email: "user@example.com",
      role: "user",
      name: "Normal User",
      banned: false,
    })

    await expect(AiOfficePage()).rejects.toThrow("NEXT_NOT_FOUND")
    expect(mocks.notFound).toHaveBeenCalledTimes(1)
  })

  test("rejects banned admin with notFound", async () => {
    mocks.requireUser.mockResolvedValue({
      id: "u2",
      email: "admin@example.com",
      role: "admin",
      name: "Banned Admin",
      banned: true,
    })

    await expect(AiOfficePage()).rejects.toThrow("NEXT_NOT_FOUND")
    expect(mocks.notFound).toHaveBeenCalledTimes(1)
  })

  test("allows active admin and renders empty state in Vietnamese", async () => {
    mocks.requireUser.mockResolvedValue({
      id: "u3",
      email: "admin@example.com",
      role: "admin",
      name: "Admin",
      banned: false,
    })
    mocks.getLocale.mockResolvedValue("vi")

    const element = await AiOfficePage()
    const html = renderToString(element)

    expect(html).toContain("AI Office")
    expect(html).toContain("Chưa có dự án hoặc phiên làm việc nào")
    expect(html).toContain("Tạo dự án")
    expect(html).toContain('href="/ai-office/settings/projects"')
    expect(mocks.notFound).not.toHaveBeenCalled()
  })

  test("allows active admin and renders empty state in English", async () => {
    mocks.requireUser.mockResolvedValue({
      id: "u3",
      email: "admin@example.com",
      role: "admin",
      name: "Admin",
      banned: false,
    })
    mocks.getLocale.mockResolvedValue("en")

    const element = await AiOfficePage()
    const html = renderToString(element)

    expect(html).toContain("AI Office")
    expect(html).toContain("No projects or sessions yet")
    expect(html).toContain("Create project")
    expect(mocks.notFound).not.toHaveBeenCalled()
  })

  test("lists imported plans and defaults to their project even without planning run events", async () => {
    mocks.requireUser.mockResolvedValue({ id: "admin", role: "admin", banned: false })
    mocks.listProjects.mockResolvedValue([
      { id: "workspace", name: "Personal Workspace" },
      { id: "mekong", name: "Nhà Thầu Miền Tây" },
    ])
    mocks.listRequests.mockResolvedValue([{ id: "req", projectId: "mekong", title: "P01 · Nền tảng ứng dụng" }])
    mocks.listPlans.mockResolvedValue([{ id: "plan", requestId: "req", status: "active", planVersion: 1 }])
    mocks.getLatestEvents.mockResolvedValue([])

    const html = renderToString(await AiOfficePage())

    expect(html).toContain("P01 · Nền tảng ứng dụng")
    expect(html).toContain("project=mekong&amp;request=req")
    expect(mocks.getLatestEvents).toHaveBeenCalledWith("mekong", 2000)
  })

  test("renders Mission Control for the first project from its events", async () => {
    mocks.requireUser.mockResolvedValue({ id: "u3", email: "a@example.com", role: "admin", name: "Admin", banned: false })
    mocks.getLocale.mockResolvedValue("en")
    mocks.listProjects.mockResolvedValue([{ id: "p1" }])
    mocks.getLatestEvents.mockResolvedValue([
      { id: "1", projectId: "p1", type: "run.started", payload: { stage: "git" }, createdAt: new Date(0) },
    ])

    const html = renderToString(await AiOfficePage())

    expect(mocks.getLatestEvents).toHaveBeenCalledWith("p1", 2000)
    expect(html).toContain("Running")
    expect(html).not.toContain("No projects or sessions yet")
  })

  test("filters active plans by selected project, collapses card by default, marks current plan, and omits single project name", async () => {
    mocks.requireUser.mockResolvedValue({ id: "admin", role: "admin", banned: false })
    mocks.getLocale.mockResolvedValue("vi")
    mocks.listProjects.mockResolvedValue([
      { id: "workspace", name: "Personal Workspace" },
      { id: "mekong", name: "Nhà Thầu Miền Tây" },
    ])
    mocks.listRequests.mockResolvedValue([
      { id: "req-ws", projectId: "workspace", title: "WS-01 · Workspace Plan" },
      { id: "req-1", projectId: "mekong", title: "P01 · Nền tảng" },
      { id: "req-2", projectId: "mekong", title: "P02 · Quản lý kho" },
    ])
    mocks.listPlans.mockResolvedValue([
      { id: "plan-ws", requestId: "req-ws", status: "active", planVersion: 1 },
      { id: "plan-1", requestId: "req-1", status: "active", planVersion: 1 },
      { id: "plan-2", requestId: "req-2", status: "active", planVersion: 2 },
    ])
    mocks.listTasks.mockResolvedValue([
      { id: "t1", planId: "plan-1", key: "TASK-1", title: "Init", state: "PLANNED" },
      { id: "t2", planId: "plan-2", key: "TASK-2", title: "Kho", state: "RUNNING" },
    ])
    mocks.getLatestEvents.mockResolvedValue([])

    const html = renderToString(
      await AiOfficePage({ searchParams: Promise.resolve({ project: "mekong", request: "req-2" }) })
    )

    // Collapsed <details> by default (no open attribute)
    const detailsTag = html.match(/<details[^>]*data-testid="active-plans-details"[^>]*>/)?.[0]
    expect(detailsTag).toBeTruthy()
    expect(detailsTag).not.toMatch(/\sopen(?:=|\s|>)/)

    // Summary shows current plan
    expect(html).toContain("Kế hoạch: P02 · Quản lý kho")

    // Filters out other project's active plans
    expect(html).not.toContain("WS-01 · Workspace Plan")
    expect(html).toContain("P01 · Nền tảng")

    // Single project listed -> does not repeat project name in plan rows
    const detailsBlock = html.match(/<details[^>]*data-testid="active-plans-details"[\s\S]*?<\/details>/)?.[0] ?? ""
    expect(detailsBlock).not.toContain("Nhà Thầu Miền Tây")

    // Marks current plan row
    expect(detailsBlock).toContain('data-selected="true"')
    expect(detailsBlock).toContain('aria-current="page"')

    // Context dropdown still holds all plans of the selected project
    const selectBlock = html.match(/<select[^>]+data-testid="context-selector"[\s\S]*?<\/select>/)?.[0] ?? ""
    expect(selectBlock).toContain("P01 · Nền tảng")
    expect(selectBlock).toContain("P02 · Quản lý kho")
    // Only selected plan's tasks appear in task optgroup
    expect(selectBlock.replaceAll("<!-- -->", "")).toContain("TASK-2 · Kho")
    expect(selectBlock.replaceAll("<!-- -->", "")).not.toContain("TASK-1 · Init")
  })

  test("aggregates batched agent runs per task and plan so task-scoped runs/tokens/cost are accurate even outside event window", async () => {
    mocks.requireUser.mockResolvedValue({ id: "admin", role: "admin", banned: false })
    mocks.getLocale.mockResolvedValue("vi")
    mocks.listProjects.mockResolvedValue([{ id: "p1", name: "Project 1" }])
    mocks.listRequests.mockResolvedValue([{ id: "req-1", projectId: "p1", title: "P01 · Plan" }])
    mocks.listPlans.mockResolvedValue([{ id: "plan-1", requestId: "req-1", status: "active", planVersion: 1 }])
    mocks.listTasks.mockResolvedValue([
      { id: "t-101", planId: "plan-1", key: "TASK-101", title: "Task 101", state: "COMPLETED" },
    ])
    mocks.getLatestEvents.mockResolvedValue([])
    mocks.agentRunFindMany.mockResolvedValue([
      ...Array.from({ length: 17 }, () => ({
        requestId: null,
        inputTokens: 100,
        outputTokens: 50,
        costUsd: 0.01,
        taskRun: { taskId: "t-101" },
      })),
      {
        requestId: "req-1",
        inputTokens: 200,
        outputTokens: 100,
        costUsd: 0.02,
        taskRun: null,
      },
    ])

    const html = renderToString(
      await AiOfficePage({ searchParams: Promise.resolve({ project: "p1", request: "req-1" }) })
    )

    expect(mocks.agentRunFindMany).toHaveBeenCalledTimes(1)
    // Plan req-1 selected: 17 task runs + 1 planning run = 18
    expect(html.match(/data-testid="metric-runs"[\s\S]*?<\/dd>/)?.[0]).toContain(">18</dd>")
    expect(html.match(/data-testid="metric-tokens-cost"[\s\S]*?<\/dd>/)?.[0]).toContain("2,850 / $0.19")
  })
})
