import { describe, it, expect, vi } from "vitest"
import { GET } from "./route"
import * as accessModule from "@/modules/ai-office-clone/access"
import * as cliHealthModule from "@/modules/ai-office-clone/cli-health"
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

describe("GET /api/ai-office-clone/clis", () => {
  it("returns 401 when not authenticated", async () => {
    vi.spyOn(accessModule, "requireAiOfficeCloneApiUser").mockResolvedValue({
      error: Response.json({ ok: false, error: "Unauthorized" }, { status: 401 }),
    })

    const res = await GET()
    expect(res.status).toBe(401)
  })

  it("returns latest health check results for all CLIs when authorized", async () => {
    vi.spyOn(accessModule, "requireAiOfficeCloneApiUser").mockResolvedValue({
      user: mockUser(),
    })

    vi.spyOn(cliHealthModule, "getLatestCliChecks").mockResolvedValue({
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

    const res = await GET()
    expect(res.status).toBe(200)

    const data = await res.json()
    expect(data.ok).toBe(true)
    expect(data.data.claude.status).toBe("ok")
    expect(data.data.agy).toBeNull()
  })
})
