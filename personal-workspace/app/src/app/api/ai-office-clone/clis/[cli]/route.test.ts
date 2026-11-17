import { describe, it, expect, vi } from "vitest"
import { NextRequest } from "next/server"
import { GET } from "./route"
import * as accessModule from "@/modules/ai-office-clone/access"
import * as cliHealthModule from "@/modules/ai-office-clone/cli-health"
import type { SessionUser } from "@/server/auth"

function mockUser(overrides: Partial<SessionUser> = {}): SessionUser {
  return {
    id: "admin-1",
    name: "Admin",
    email: "admin@example.com",
    role: "admin",
    banned: false,
    image: null,
    ...overrides,
  }
}

describe("GET /api/ai-office-clone/clis/[cli]", () => {
  it("returns 400 for unsupported CLI name", async () => {
    vi.spyOn(accessModule, "requireAiOfficeCloneApiUser").mockResolvedValue({
      user: mockUser(),
    })

    const req = new NextRequest("http://localhost/api/ai-office-clone/clis/invalid-cli")
    const res = await GET(req, { params: Promise.resolve({ cli: "invalid-cli" }) })

    expect(res.status).toBe(400)
    const data = await res.json()
    expect(data.code).toBe("INVALID_CLI")
  })

  it("returns check data for supported CLI", async () => {
    vi.spyOn(accessModule, "requireAiOfficeCloneApiUser").mockResolvedValue({
      user: mockUser(),
    })

    vi.spyOn(cliHealthModule, "getLatestCliChecks").mockResolvedValue({
      claude: null,
      agy: {
        cli: "agy",
        kind: "quick",
        binaryPath: "C:\\bin\\agy.exe",
        version: "1.5.9",
        expectedVersion: "1.5.9",
        authOk: true,
        status: "ok",
        durationMs: 30,
        error: null,
        checkedAt: "2026-11-16T12:00:00.000Z",
      },
      codex: null,
    })

    const req = new NextRequest("http://localhost/api/ai-office-clone/clis/agy")
    const res = await GET(req, { params: Promise.resolve({ cli: "agy" }) })

    expect(res.status).toBe(200)
    const data = await res.json()
    expect(data.ok).toBe(true)
    expect(data.data.cli).toBe("agy")
    expect(data.data.status).toBe("ok")
  })
})
