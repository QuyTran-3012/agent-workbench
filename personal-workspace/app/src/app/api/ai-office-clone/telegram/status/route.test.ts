import { describe, it, expect, vi } from "vitest"
import { GET } from "./route"
import * as accessModule from "@/modules/ai-office-clone/access"
import * as telegramStatusModule from "@/modules/ai-office-clone/telegram/status"
import type { SessionUser } from "@/server/auth"

function mockUser(overrides: Partial<SessionUser> = {}): SessionUser {
  return {
    id: "admin-1",
    name: "Admin User",
    email: "admin@example.com",
    role: "admin",
    banned: false,
    image: null,
    ...overrides,
  }
}

describe("GET /api/ai-office-clone/telegram/status", () => {
  it("returns 401 when not authenticated", async () => {
    vi.spyOn(accessModule, "requireAiOfficeCloneApiUser").mockResolvedValue({
      error: Response.json({ ok: false, error: "Unauthorized" }, { status: 401 }),
    })

    const res = await GET()
    expect(res.status).toBe(401)
  })

  it("returns status safely without token when authorized", async () => {
    vi.spyOn(accessModule, "requireAiOfficeCloneApiUser").mockResolvedValue({
      user: mockUser(),
    })

    vi.spyOn(telegramStatusModule, "getTelegramServiceStatus").mockReturnValue({
      enabled: false,
      configured: true,
      polling: false,
      allowlistCount: 1,
      botUsername: "test_bot",
      lastPolledAt: null,
      lastError: null,
    })

    const res = await GET()
    expect(res.status).toBe(200)

    const json = await res.json()
    expect(json.ok).toBe(true)
    expect(json.data.enabled).toBe(false)
    expect(json.data.configured).toBe(true)
    expect(json.data.polling).toBe(false)
    expect(json.data.allowlistCount).toBe(1)
    // Verify no secret/token is included in the payload
    expect(JSON.stringify(json)).not.toContain("token_")
    expect(JSON.stringify(json)).not.toContain("secret")
  })
})
