import { beforeEach, describe, expect, test, vi } from "vitest"
import { renderToString } from "react-dom/server"

const mocks = vi.hoisted(() => ({
  requireUser: vi.fn(),
  getLocale: vi.fn(),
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

import AiOfficeClonePage from "./page"

describe("AiOfficeClonePage", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.getLocale.mockResolvedValue("vi")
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
    expect(html).toContain("Giai đoạn M1")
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
    expect(html).toContain("Milestone M1")
    expect(mocks.notFound).not.toHaveBeenCalled()
  })
})
