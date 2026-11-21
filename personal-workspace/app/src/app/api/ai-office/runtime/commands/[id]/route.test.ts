import { describe, it, expect, vi, beforeEach } from "vitest"
import { NextRequest } from "next/server"
import { GET } from "./route"
import * as accessModule from "@/modules/ai-office/access"
import { getCommand } from "@/modules/runtime-ops/repository"
import type { SessionUser } from "@/server/auth"
import type { CommandView } from "@/modules/runtime-ops/types"

vi.mock("@/modules/runtime-ops/repository", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/modules/runtime-ops/repository")>()
  return {
    ...actual,
    getCommand: vi.fn(),
  }
})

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

function mockCommandView(overrides: Partial<CommandView> = {}): CommandView {
  return {
    id: "cmd-123",
    serviceId: "worker-render",
    action: "restart",
    lines: null,
    status: "queued",
    requestedAt: "2026-11-21T12:00:00.000Z",
    startedAt: null,
    finishedAt: null,
    output: null,
    error: null,
    ...overrides,
  }
}

describe("GET /api/ai-office/runtime/commands/[id]", () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  it("returns 401 when unauthenticated", async () => {
    vi.spyOn(accessModule, "requireAiOfficeApiUser").mockResolvedValue({
      error: Response.json({ ok: false, error: "Unauthorized" }, { status: 401 }),
    })

    const req = new NextRequest("http://localhost/api/ai-office/runtime/commands/cmd-123")
    const res = await GET(req, { params: Promise.resolve({ id: "cmd-123" }) })

    expect(res.status).toBe(401)
    expect(getCommand).not.toHaveBeenCalled()
  })

  it("returns 403 when user is not admin", async () => {
    vi.spyOn(accessModule, "requireAiOfficeApiUser").mockResolvedValue({
      user: mockUser({ role: "user" }),
    })

    const req = new NextRequest("http://localhost/api/ai-office/runtime/commands/cmd-123")
    const res = await GET(req, { params: Promise.resolve({ id: "cmd-123" }) })

    expect(res.status).toBe(403)
    const data = await res.json()
    expect(data.ok).toBe(false)
    expect(data.error).toBe("Forbidden")
    expect(getCommand).not.toHaveBeenCalled()
  })

  it("returns 404 when command is missing (null)", async () => {
    vi.spyOn(accessModule, "requireAiOfficeApiUser").mockResolvedValue({
      user: mockUser({ role: "admin" }),
    })

    vi.mocked(getCommand).mockResolvedValue(null)

    const req = new NextRequest("http://localhost/api/ai-office/runtime/commands/cmd-nonexistent")
    const res = await GET(req, { params: Promise.resolve({ id: "cmd-nonexistent" }) })

    expect(res.status).toBe(404)
    const data = await res.json()
    expect(data.ok).toBe(false)
    expect(data.error).toBe("Command not found")
    expect(getCommand).toHaveBeenCalledWith("cmd-nonexistent")
  })

  it("returns 200 with CommandView when command is found", async () => {
    vi.spyOn(accessModule, "requireAiOfficeApiUser").mockResolvedValue({
      user: mockUser({ role: "admin" }),
    })

    const expectedCommand = mockCommandView({ id: "cmd-123", status: "succeeded" })
    vi.mocked(getCommand).mockResolvedValue(expectedCommand)

    const req = new NextRequest("http://localhost/api/ai-office/runtime/commands/cmd-123")
    const res = await GET(req, { params: Promise.resolve({ id: "cmd-123" }) })

    expect(res.status).toBe(200)
    const data = await res.json()
    expect(data.ok).toBe(true)
    expect(data.data).toEqual(expectedCommand)
    expect(getCommand).toHaveBeenCalledWith("cmd-123")
  })

  it("returns 500 without stack trace on unexpected repository error", async () => {
    vi.spyOn(accessModule, "requireAiOfficeApiUser").mockResolvedValue({
      user: mockUser({ role: "admin" }),
    })

    vi.mocked(getCommand).mockRejectedValue(new Error("Connection terminated"))

    const req = new NextRequest("http://localhost/api/ai-office/runtime/commands/cmd-123")
    const res = await GET(req, { params: Promise.resolve({ id: "cmd-123" }) })

    expect(res.status).toBe(500)
    const data = await res.json()
    expect(data.ok).toBe(false)
    expect(data.error).toBe("Internal Server Error")
    expect(data.stack).toBeUndefined()
  })
})
