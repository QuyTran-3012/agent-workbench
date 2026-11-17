import { beforeEach, describe, expect, test, vi } from "vitest"
import { renderToString } from "react-dom/server"

const mocks = vi.hoisted(() => ({
  requireUser: vi.fn(),
  getLocale: vi.fn(),
  getLatestCliChecks: vi.fn(),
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

vi.mock("@/modules/ai-office-clone/cli-health", () => ({
  getLatestCliChecks: mocks.getLatestCliChecks,
}))

vi.mock("next/navigation", () => ({
  notFound: mocks.notFound,
}))

import AiOfficeCloneClisPage from "./page"

describe("AiOfficeCloneClisPage", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.getLocale.mockResolvedValue("vi")
    mocks.getLatestCliChecks.mockResolvedValue({
      claude: null,
      agy: null,
      codex: null,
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

    await expect(AiOfficeCloneClisPage()).rejects.toThrow("NEXT_NOT_FOUND")
    expect(mocks.notFound).toHaveBeenCalledTimes(1)
  })

  test("renders CLI configuration page for admin", async () => {
    mocks.requireUser.mockResolvedValue({
      id: "admin-1",
      email: "admin@example.com",
      role: "admin",
      name: "Admin User",
      banned: false,
    })

    mocks.getLatestCliChecks.mockResolvedValue({
      claude: {
        cli: "claude",
        kind: "quick",
        binaryPath: "C:\\npm\\claude.cmd",
        version: "2.1.319",
        expectedVersion: "2.1.319",
        authOk: true,
        status: "ok",
        durationMs: 45,
        error: null,
        checkedAt: "2026-11-16T12:00:00.000Z",
      },
      agy: null,
      codex: null,
    })

    const jsx = await AiOfficeCloneClisPage()
    const html = renderToString(jsx)

    expect(html).toContain("Cấu hình CLI")
    expect(html).toContain("Claude Code")
    expect(html).toContain("Antigravity CLI (agy)")
    expect(html).toContain("OpenAI Codex")
    expect(html).toContain("2.1.319")
  })
})
