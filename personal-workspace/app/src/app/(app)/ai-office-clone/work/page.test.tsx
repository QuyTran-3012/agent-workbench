import { beforeEach, describe, expect, test, vi } from "vitest"
import { renderToString } from "react-dom/server"

const mocks = vi.hoisted(() => ({
  requireUser: vi.fn(),
  getLocale: vi.fn(),
  listProjectsService: vi.fn(),
  listRequestsService: vi.fn(),
  listPlansService: vi.fn(),
  listTasksService: vi.fn(),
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

vi.mock("@/modules/ai-office-clone/service", () => ({
  listProjectsService: mocks.listProjectsService,
  listRequestsService: mocks.listRequestsService,
  listPlansService: mocks.listPlansService,
  listTasksService: mocks.listTasksService,
}))

vi.mock("next/navigation", () => ({
  notFound: mocks.notFound,
}))

import AiOfficeCloneWorkPage from "./page"

describe("AiOfficeCloneWorkPage", () => {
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

    await expect(AiOfficeCloneWorkPage()).rejects.toThrow("NEXT_NOT_FOUND")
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

    const jsx = await AiOfficeCloneWorkPage()
    const html = renderToString(jsx)

    expect(html).toContain("Công việc (Work)")
    expect(html).toContain("Yêu cầu (Requests)")
    expect(html).toContain("Add OAuth2 Login")
  })
})
