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

import AiOfficePage from "./page"

describe("AiOfficePage", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.getLocale.mockResolvedValue("vi")
    mocks.listProjects.mockResolvedValue([])
    mocks.listRequests.mockResolvedValue([])
    mocks.listPlans.mockResolvedValue([])
    mocks.listTasks.mockResolvedValue([])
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
})
