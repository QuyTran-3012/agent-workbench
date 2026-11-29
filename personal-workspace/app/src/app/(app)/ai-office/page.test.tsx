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

    expect(html).not.toContain('data-testid="active-plans-details"')
    const planTree = html.match(/data-testid="plan-tree"[\s\S]*?<\/aside>/)?.[0] ?? ""
    expect(planTree).toContain("P01 · Nền tảng ứng dụng")
    expect(planTree).toContain('data-testid="plan-tree-plan-req"')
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

  test("removes active plans card, filters plan select by project, and selects plan from request param", async () => {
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

    // Active plans card is removed
    expect(html).not.toContain('data-testid="active-plans-details"')
    expect(html).not.toContain("Xem luồng chạy")

    // Project chips remain
    expect(html).toContain("Personal Workspace")
    expect(html).toContain("Nhà Thầu Miền Tây")

    // Plan tree filters out other project's active plans and selects req-2 from request param
    const planTree = html.match(/data-testid="plan-tree"[\s\S]*?<\/aside>/)?.[0] ?? ""
    expect(planTree).not.toContain("WS-01 · Workspace Plan")
    expect(planTree).toContain("P01 · Nền tảng")
    expect(planTree).toContain("P02 · Quản lý kho")
    expect(planTree).toMatch(/data-testid="plan-tree-plan-req-2"[^>]*aria-pressed="true"/)

    // Expanded task rows hold only selected plan's tasks
    expect(planTree).toContain("TASK-2")
    expect(planTree).toContain("Kho")
    expect(planTree).not.toContain("TASK-1")
    expect(planTree).not.toContain("Init")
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
    // Plan req-1 selected: 17 task runs + 1 planning run = 18 -> 2,850 / $0.19
    expect(html.match(/data-testid="metric-tokens-cost"[\s\S]*?<\/p>/)?.[0]).toContain("2,850 / $0.19")
  })

  test("maps task dependencies onto contextGroups so blocked tasks show waiting label", async () => {
    mocks.requireUser.mockResolvedValue({ id: "admin", role: "admin", banned: false })
    mocks.getLocale.mockResolvedValue("vi")
    mocks.listProjects.mockResolvedValue([
      { id: "p1", name: "Project 1", deployConfig: { integrationBranch: "mekong" } },
    ])
    mocks.listRequests.mockResolvedValue([{ id: "req-1", projectId: "p1", title: "P01 · Plan" }])
    mocks.listPlans.mockResolvedValue([{ id: "plan-1", requestId: "req-1", status: "active", planVersion: 1 }])
    mocks.listTasks.mockResolvedValue([
      { id: "t-301", planId: "plan-1", key: "TASK-301", title: "First", state: "RUNNING", dependencies: [] },
      {
        id: "t-302",
        planId: "plan-1",
        key: "TASK-302",
        title: "Second",
        state: "APPROVED",
        dependencies: [{ dependsOnTask: { id: "t-301", key: "TASK-301", title: "First", state: "RUNNING" } }],
      },
    ])
    mocks.getLatestEvents.mockResolvedValue([])

    const html = renderToString(
      await AiOfficePage({ searchParams: Promise.resolve({ project: "p1", request: "req-1" }) })
    )

    expect(html).toContain("Chờ TASK-301")
    const planTree = html.match(/data-testid="plan-tree"[\s\S]*?<\/aside>/)?.[0] ?? ""
    expect(planTree).toContain("TASK-302")
    expect(planTree).toContain("Second")
    expect(planTree).toContain('data-testid="plan-tree-task-blocked-t-302"')
  })

  test("forwards requiresUi and browserQaRequested booleans (default false) onto contextGroups tasks", async () => {
    mocks.requireUser.mockResolvedValue({ id: "admin", role: "admin", banned: false })
    mocks.getLocale.mockResolvedValue("vi")
    mocks.listProjects.mockResolvedValue([{ id: "p1", name: "Project 1" }])
    mocks.listRequests.mockResolvedValue([
      { id: "req-1", projectId: "p1", title: "P01 · Plan", requiresUi: false },
    ])
    mocks.listPlans.mockResolvedValue([{ id: "plan-1", requestId: "req-1", status: "active", planVersion: 1 }])
    mocks.listTasks.mockResolvedValue([
      {
        id: "t-backend",
        planId: "plan-1",
        key: "TASK-301",
        title: "Backend API",
        state: "APPROVED",
        requiresUi: false,
        browserQaRequested: false,
      },
      {
        id: "t-ui-qa",
        planId: "plan-1",
        key: "TASK-302",
        title: "UI Form",
        state: "APPROVED",
        requiresUi: true,
        browserQaRequested: true,
      },
      {
        id: "t-defaults",
        planId: "plan-1",
        key: "TASK-303",
        title: "Legacy",
        state: "APPROVED",
      },
    ])
    mocks.getLatestEvents.mockResolvedValue([])

    const element = await AiOfficePage({ searchParams: Promise.resolve({ project: "p1", request: "req-1" }) })
    const html = renderToString(element)
    expect(html).toContain("TASK-301")

    const children = Array.isArray(element.props.children) ? element.props.children : [element.props.children]
    const missionEl = children.find(
      (child: unknown): child is { props: { contextGroups?: Array<{ tasks: Array<Record<string, unknown>> }> } } =>
        Boolean(child && typeof child === "object" && "props" in child && (child as { props?: { contextGroups?: unknown } }).props?.contextGroups)
    )
    expect(missionEl?.props.contextGroups?.[0]?.tasks).toEqual([
      expect.objectContaining({ id: "t-backend", requiresUi: false, browserQaRequested: false }),
      expect.objectContaining({ id: "t-ui-qa", requiresUi: true, browserQaRequested: true }),
      expect.objectContaining({ id: "t-defaults", requiresUi: false, browserQaRequested: false }),
    ])
  })

  test("renders English Overview page with plans and tasks without Vietnamese diacritics when locale is en", async () => {
    mocks.requireUser.mockResolvedValue({ id: "admin", role: "admin", banned: false })
    mocks.getLocale.mockResolvedValue("en")
    mocks.listProjects.mockResolvedValue([{ id: "p1", name: "Project 1" }])
    mocks.listRequests.mockResolvedValue([{ id: "req-1", projectId: "p1", title: "P01 · English Plan" }])
    mocks.listPlans.mockResolvedValue([{ id: "plan-1", requestId: "req-1", status: "active", planVersion: 1 }])
    mocks.listTasks.mockResolvedValue([
      { id: "t-1", planId: "plan-1", key: "TASK-101", title: "Setup", state: "APPROVED" },
      {
        id: "t-2",
        planId: "plan-1",
        key: "TASK-102",
        title: "Integrate",
        state: "WAITING_APPROVAL",
        dependencies: [{ dependsOnTask: { id: "t-1", key: "TASK-101", title: "Setup", state: "APPROVED" } }],
      },
    ])
    mocks.getLatestEvents.mockResolvedValue([])

    const html = renderToString(
      await AiOfficePage({ searchParams: Promise.resolve({ project: "p1", request: "req-1" }) })
    ).replace(/<!-- -->/g, "")

    expect(html).toContain("Ready")
    expect(html).toContain("Needs you")
    expect(html).toContain("Waiting approval")
    expect(html).toContain("Activity")
    expect(html).toContain("Timeline")
    expect(html).not.toMatch(/[àáảãạăằắẳẵặâầấẩẫậđèéẻẽẹêềếểễệìíỉĩịòóỏõọôồốổỗộơờớởỡợùúủũụưừứửữựỳýỷỹỵÀÁẢÃẠĂẰẮẲẴẶÂẦẤẨẪẬĐÈÉẺẼẸÊỀẾỂỄỆÌÍỈĨỊÒÓỎÕỌÔỒỐỔỖỘƠỜỚỞỠỢÙÚỦŨỤƯỪỨỬỮỰỲÝỶỸỴ]/)
  })

  test("maps cross-plan dependency planLabel and isExternal onto contextGroups and renders plan waiting chip in vi and en", async () => {
    mocks.requireUser.mockResolvedValue({ id: "admin", role: "admin", banned: false })
    mocks.listProjects.mockResolvedValue([
      { id: "p1", name: "Project 1", deployConfig: { integrationBranch: "main" } },
    ])
    mocks.listRequests.mockResolvedValue([
      { id: "req-2", projectId: "p1", title: "P02-E · Backend" },
      { id: "req-3", projectId: "p1", title: "P03 · Cross-plan UI" },
      { id: "req-full", projectId: "p1", title: "Full Title Only" },
    ])
    mocks.listPlans.mockResolvedValue([
      { id: "plan-2", requestId: "req-2", status: "active", planVersion: 1 },
      { id: "plan-3", requestId: "req-3", status: "active", planVersion: 1 },
      { id: "plan-full", requestId: "req-full", status: "active", planVersion: 1 },
    ])
    mocks.listTasks.mockResolvedValue([
      { id: "t-202", planId: "plan-2", key: "TASK-202", title: "API", state: "RUNNING", dependencies: [] },
      { id: "t-901", planId: "plan-full", key: "TASK-901", title: "Base", state: "COMPLETED", dependencies: [] },
      { id: "t-301", planId: "plan-3", key: "TASK-301", title: "Prep", state: "APPROVED", dependencies: [] },
      {
        id: "t-302",
        planId: "plan-3",
        key: "TASK-302",
        title: "UI",
        state: "APPROVED",
        dependencies: [
          { dependsOnTask: { id: "t-202", key: "TASK-202", title: "API", state: "RUNNING" } },
          { dependsOnTask: { id: "t-901", key: "TASK-901", title: "Base", state: "COMPLETED", merged: false } },
          { dependsOnTask: { id: "t-301", key: "TASK-301", title: "Prep", state: "APPROVED" } },
        ],
      },
    ])
    mocks.getLatestEvents.mockResolvedValue([])

    mocks.getLocale.mockResolvedValue("vi")
    const elementVi = await AiOfficePage({ searchParams: Promise.resolve({ project: "p1", request: "req-3" }) })
    const children = Array.isArray(elementVi.props.children) ? elementVi.props.children : [elementVi.props.children]
    const missionEl = children.find(
      (child: unknown): child is { props: { contextGroups?: Array<{ planId?: string; tasks: Array<{ id: string; dependsOn?: unknown[] }> }> } } =>
        Boolean(child && typeof child === "object" && "props" in child && (child as { props?: { contextGroups?: unknown } }).props?.contextGroups)
    ) as { props: { contextGroups?: Array<{ planId?: string; tasks: Array<{ id: string; dependsOn?: unknown[] }> }> } } | undefined
    const p03Task302 = missionEl?.props.contextGroups
      ?.find((g) => g.planId === "plan-3")
      ?.tasks.find((t) => t.id === "t-302")
    expect(p03Task302?.dependsOn).toEqual([
      { key: "TASK-202", state: "RUNNING", planLabel: "P02-E", isExternal: true },
      { key: "TASK-901", state: "COMPLETED", merged: false, planLabel: "Full Title Only", isExternal: true },
      { key: "TASK-301", state: "APPROVED", planLabel: "P03" },
    ])

    const htmlVi = renderToString(elementVi).replace(/<!-- -->/g, "")
    expect(htmlVi).toContain("Chờ P02-E, Full Title Only")
    expect(htmlVi).toContain("Chờ P02-E · TASK-202, Full Title Only · TASK-901, TASK-301")

    mocks.getLocale.mockResolvedValue("en")
    const htmlEn = renderToString(
      await AiOfficePage({ searchParams: Promise.resolve({ project: "p1", request: "req-3" }) })
    ).replace(/<!-- -->/g, "")
    expect(htmlEn).toContain("Waiting for P02-E, Full Title Only")
    expect(htmlEn).toContain("Waiting for P02-E · TASK-202, Full Title Only · TASK-901, TASK-301")
    expect(htmlEn).not.toMatch(/[àáảãạăằắẳẵặâầấẩẫậđèéẻẽẹêềếểễệìíỉĩịòóỏõọôồốổỗộơờớởỡợùúủũụưừứửữựỳýỷỹỵÀÁẢÃẠĂẰẮẲẴẶÂẦẤẨẪẬĐÈÉẺẼẸÊỀẾỂỄỆÌÍỈĨỊÒÓỎÕỌÔỒỐỔỖỘƠỜỚỞỠỢÙÚỦŨỤƯỪỨỬỮỰỲÝỶỸỴ]/)
  })
})
