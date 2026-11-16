import { beforeEach, describe, expect, test, vi } from "vitest"
import { renderToString } from "react-dom/server"

const mocks = vi.hoisted(() => ({
  requireUser: vi.fn(),
  getLocale: vi.fn(),
  listProjectsService: vi.fn(),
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
}))

vi.mock("next/navigation", () => ({
  notFound: mocks.notFound,
}))

import AiOfficeCloneProjectsPage from "./page"

describe("AiOfficeCloneProjectsPage", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.getLocale.mockResolvedValue("vi")
    mocks.listProjectsService.mockResolvedValue([
      {
        id: "prj-1",
        key: "test-prj",
        name: "Test Project",
        repoRoot: "D:\\Claude-storage",
        defaultBranch: "main",
        protectedBranches: ["main"],
        concurrencyLimit: 1,
        deployConfig: null,
        version: 1,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    ])
  })

  test("rejects non-admin users with notFound", async () => {
    mocks.requireUser.mockResolvedValue({
      id: "u1",
      email: "user@example.com",
      role: "user",
      name: "Normal User",
      banned: false,
    })

    await expect(AiOfficeCloneProjectsPage()).rejects.toThrow("NEXT_NOT_FOUND")
    expect(mocks.notFound).toHaveBeenCalled()
  })

  test("renders projects page successfully for admin user", async () => {
    mocks.requireUser.mockResolvedValue({
      id: "u-admin",
      email: "admin@example.com",
      role: "admin",
      name: "Admin User",
      banned: false,
    })

    const jsx = await AiOfficeCloneProjectsPage()
    const html = renderToString(jsx)

    expect(html).toContain("Cấu hình Dự án")
    expect(html).toContain("Test Project")
    expect(html).toContain("test-prj")
  })
})
