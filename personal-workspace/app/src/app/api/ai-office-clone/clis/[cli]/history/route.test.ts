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

describe("GET /api/ai-office-clone/clis/[cli]/history", () => {
  it("returns 400 when CLI is invalid", async () => {
    vi.spyOn(accessModule, "requireAiOfficeCloneApiUser").mockResolvedValue({
      user: mockUser(),
    })

    const req = new NextRequest("http://localhost/api/ai-office-clone/clis/fake/history")
    const res = await GET(req, { params: Promise.resolve({ cli: "fake" }) })
    expect(res.status).toBe(400)
  })

  it("returns history records for valid CLI", async () => {
    vi.spyOn(accessModule, "requireAiOfficeCloneApiUser").mockResolvedValue({
      user: mockUser(),
    })

    vi.spyOn(cliHealthModule, "getCliCheckHistory").mockResolvedValue([
      {
        id: "check-1",
        cli: "claude",
        kind: "quick",
        binaryPath: "C:\\npm\\claude.cmd",
        version: "2.1.319",
        expectedVersion: "2.1.319",
        authOk: true,
        status: "ok",
        durationMs: 35,
        error: null,
        checkedAt: "2026-11-16T12:00:00.000Z",
      },
    ])

    const req = new NextRequest("http://localhost/api/ai-office-clone/clis/claude/history?limit=10")
    const res = await GET(req, { params: Promise.resolve({ cli: "claude" }) })
    expect(res.status).toBe(200)

    const data = await res.json()
    expect(data.ok).toBe(true)
    expect(data.data).toHaveLength(1)
    expect(data.data[0].id).toBe("check-1")
  })
})
