import { beforeEach, describe, expect, test, vi } from "vitest"
import { renderToString } from "react-dom/server"

const mocks = vi.hoisted(() => ({
  requireUser: vi.fn(),
  getLocale: vi.fn(),
  getTelegramServiceStatus: vi.fn(),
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

vi.mock("@/modules/ai-office-clone/telegram/status", () => ({
  getTelegramServiceStatus: mocks.getTelegramServiceStatus,
}))

vi.mock("next/navigation", () => ({
  notFound: mocks.notFound,
}))

import AiOfficeCloneTelegramPage from "./page"

describe("AiOfficeCloneTelegramPage", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.getLocale.mockResolvedValue("vi")
    mocks.getTelegramServiceStatus.mockReturnValue({
      enabled: false,
      configured: false,
      polling: false,
      allowlistCount: 0,
      botUsername: null,
      lastPolledAt: null,
      lastError: null,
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

    await expect(AiOfficeCloneTelegramPage()).rejects.toThrow("NEXT_NOT_FOUND")
    expect(mocks.notFound).toHaveBeenCalledTimes(1)
  })

  test("renders Telegram status page for admin without revealing token", async () => {
    mocks.requireUser.mockResolvedValue({
      id: "admin-1",
      email: "admin@example.com",
      role: "admin",
      name: "Admin User",
      banned: false,
    })

    mocks.getTelegramServiceStatus.mockReturnValue({
      enabled: false,
      configured: true,
      polling: false,
      allowlistCount: 2,
      botUsername: "my_test_bot",
      lastPolledAt: null,
      lastError: null,
    })

    const page = await AiOfficeCloneTelegramPage()
    const html = renderToString(page)

    expect(html).toContain("Cấu hình Telegram Bot")
    expect(html).toContain("AI_OFFICE_CLONE_TELEGRAM_DISABLED=1")
    expect(html).toContain("@my_test_bot")
    expect(html).toContain("/projects")
    expect(html).toContain("/approve")
    expect(html).toContain("/start")
    expect(html).toContain("/logs")
    // Ensure no token is in the HTML
    expect(html).not.toContain("bot_token")
    expect(html).not.toContain("secret")
  })
})
