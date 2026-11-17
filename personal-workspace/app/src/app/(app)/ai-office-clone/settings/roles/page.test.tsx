import { beforeEach, describe, expect, test, vi } from "vitest"
import { renderToString } from "react-dom/server"

const mocks = vi.hoisted(() => ({
  requireUser: vi.fn(),
  getLocale: vi.fn(),
  listProjectsService: vi.fn(),
  getEffectiveProfilesService: vi.fn(),
  seedProfilesService: vi.fn(),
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
  getEffectiveProfilesService: mocks.getEffectiveProfilesService,
  seedProfilesService: mocks.seedProfilesService,
}))

vi.mock("next/navigation", () => ({
  notFound: mocks.notFound,
}))

import AiOfficeCloneRolesPage from "./page"

describe("AiOfficeCloneRolesPage", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.getLocale.mockResolvedValue("vi")
    mocks.listProjectsService.mockResolvedValue([
      { id: "prj-1", key: "prj-1", name: "Project 1" },
    ])
    mocks.getEffectiveProfilesService.mockResolvedValue({
      profiles: [
        {
          stage: "implementation",
          role: "developer",
          cli: "agy",
          model: "gemini-3.8-flash-high",
          effort: "high",
          skills: ["shadcn"],
          permissions: {},
          enabled: true,
          source: "global",
          version: 1,
        },
      ],
      warning: null,
      projectId: null,
    })
  })

  test("rejects non-admin users with notFound", async () => {
    mocks.requireUser.mockResolvedValue({
      id: "u1",
      email: "user@example.com",
      role: "user",
      name: "Normal User",
      banned: false,
    })

    await expect(AiOfficeCloneRolesPage()).rejects.toThrow("NEXT_NOT_FOUND")
    expect(mocks.notFound).toHaveBeenCalled()
  })

  test("renders roles settings page successfully for admin user", async () => {
    mocks.requireUser.mockResolvedValue({
      id: "u-admin",
      email: "admin@example.com",
      role: "admin",
      name: "Admin User",
      banned: false,
    })

    const jsx = await AiOfficeCloneRolesPage()
    const html = renderToString(jsx)

    expect(html).toContain("Bảng gán Vai trò &amp; CLI")
    expect(html).toContain("developer")
    expect(html).toContain("gemini-3.8-flash-high")
  })
})
