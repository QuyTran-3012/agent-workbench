import { beforeEach, describe, expect, test, vi } from "vitest"
import { renderToString } from "react-dom/server"

const mocks = vi.hoisted(() => ({
  requireUser: vi.fn(),
  getLocale: vi.fn(),
  listProjects: vi.fn(),
  getEventsAfter: vi.fn(),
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

vi.mock("@/modules/ai-office-clone/service", () => ({
  listProjectsService: mocks.listProjects,
}))

vi.mock("@/modules/ai-office-clone/events", () => ({
  getEventsAfter: mocks.getEventsAfter,
}))

import AiOfficeClonePage from "./page"

describe("AiOfficeClonePage", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.getLocale.mockResolvedValue("vi")
    mocks.listProjects.mockResolvedValue([])
  })

  test("rejects regular users with notFound (404)", async () => {
    mocks.requireUser.mockResolvedValue({
      id: "u1",
      email: "user@example.com",
      role: "user",
      name: "Normal User",
      banned: false,
    })

    await expect(AiOfficeClonePage()).rejects.toThrow("NEXT_NOT_FOUND")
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

    await expect(AiOfficeClonePage()).rejects.toThrow("NEXT_NOT_FOUND")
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

    const element = await AiOfficeClonePage()
    const html = renderToString(element)

    expect(html).toContain("AI Office Clone")
    expect(html).toContain("Chưa có dự án hoặc phiên làm việc nào")
    expect(html).toContain("Tạo dự án")
    expect(html).toContain('href="/ai-office-clone/settings/projects"')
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

    const element = await AiOfficeClonePage()
    const html = renderToString(element)

    expect(html).toContain("AI Office Clone")
    expect(html).toContain("No projects or sessions yet")
    expect(html).toContain("Create project")
    expect(mocks.notFound).not.toHaveBeenCalled()
  })

  test("renders Mission Control for the first project from its events", async () => {
    mocks.requireUser.mockResolvedValue({ id: "u3", email: "a@example.com", role: "admin", name: "Admin", banned: false })
    mocks.getLocale.mockResolvedValue("en")
    mocks.listProjects.mockResolvedValue([{ id: "p1" }])
    mocks.getEventsAfter.mockResolvedValue([
      { id: "1", projectId: "p1", type: "run.started", payload: { stage: "git" }, createdAt: new Date(0) },
    ])

    const html = renderToString(await AiOfficeClonePage())

    expect(mocks.getEventsAfter).toHaveBeenCalledWith("p1", null, 2000)
    expect(html).toContain("Running")
    expect(html).not.toContain("No projects or sessions yet")
  })
})
