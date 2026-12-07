import { describe, it, expect, vi, beforeEach } from "vitest"
import { NextRequest } from "next/server"
import { POST } from "./route"
import * as accessModule from "@/modules/ai-office/access"
import {
  createCommand,
  OpsBusyError,
  OpsValidationError,
} from "@/modules/runtime-ops/repository"
import type { SessionUser } from "@/server/auth"
import type { CommandView } from "@/modules/runtime-ops/types"

vi.mock("@/modules/runtime-ops/repository", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/modules/runtime-ops/repository")>()
  return {
    ...actual,
    createCommand: vi.fn(),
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

describe("POST /api/ai-office/runtime/commands", () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  it("returns 401 when unauthenticated", async () => {
    vi.spyOn(accessModule, "requireAiOfficeApiUser").mockResolvedValue({
      error: Response.json({ ok: false, error: "Unauthorized" }, { status: 401 }),
    })

    const req = new NextRequest("http://localhost/api/ai-office/runtime/commands", {
      method: "POST",
      body: JSON.stringify({ serviceId: "worker-render", action: "restart" }),
    })

    const res = await POST(req)
    expect(res.status).toBe(401)
    expect(createCommand).not.toHaveBeenCalled()
  })

  it("returns 403 when user is not admin", async () => {
    vi.spyOn(accessModule, "requireAiOfficeApiUser").mockResolvedValue({
      user: mockUser({ role: "user" }),
    })

    const req = new NextRequest("http://localhost/api/ai-office/runtime/commands", {
      method: "POST",
      body: JSON.stringify({ serviceId: "worker-render", action: "restart" }),
    })

    const res = await POST(req)
    expect(res.status).toBe(403)
    const data = await res.json()
    expect(data.ok).toBe(false)
    expect(data.error).toBe("Forbidden")
    expect(createCommand).not.toHaveBeenCalled()
  })

  it("returns 400 when body is invalid JSON", async () => {
    vi.spyOn(accessModule, "requireAiOfficeApiUser").mockResolvedValue({
      user: mockUser({ role: "admin" }),
    })

    const req = new NextRequest("http://localhost/api/ai-office/runtime/commands", {
      method: "POST",
      body: "{malformed_json",
      headers: { "Content-Type": "application/json" },
    })

    const res = await POST(req)
    expect(res.status).toBe(400)
    const data = await res.json()
    expect(data.ok).toBe(false)
    expect(createCommand).not.toHaveBeenCalled()
  })

  it("returns 400 when body is not an object or has wrong types without calling repository", async () => {
    vi.spyOn(accessModule, "requireAiOfficeApiUser").mockResolvedValue({
      user: mockUser({ role: "admin" }),
    })

    const invalidBodies = [
      JSON.stringify("not-an-object"),
      JSON.stringify([1, 2, 3]),
      JSON.stringify({ serviceId: 123, action: "restart" }),
      JSON.stringify({ serviceId: "web" }),
      JSON.stringify({ action: "restart" }),
      JSON.stringify({ serviceId: "web", action: 123 }),
      JSON.stringify({ serviceId: "db", action: "logs", lines: "not-a-number" }),
      JSON.stringify({ serviceId: "db", action: "logs", lines: null }),
    ]

    for (const body of invalidBodies) {
      const req = new NextRequest("http://localhost/api/ai-office/runtime/commands", {
        method: "POST",
        body,
        headers: { "Content-Type": "application/json" },
      })
      const res = await POST(req)
      expect(res.status).toBe(400)
      const data = await res.json()
      expect(data.ok).toBe(false)
    }

    expect(createCommand).not.toHaveBeenCalled()
  })

  it("returns 400 when repository throws OpsValidationError (e.g. unknown service)", async () => {
    vi.spyOn(accessModule, "requireAiOfficeApiUser").mockResolvedValue({
      user: mockUser({ role: "admin", id: "admin-user-id" }),
    })

    vi.mocked(createCommand).mockRejectedValue(
      new OpsValidationError('Action "restart" is not allowed for service "unknown-service"')
    )

    const req = new NextRequest("http://localhost/api/ai-office/runtime/commands", {
      method: "POST",
      body: JSON.stringify({ serviceId: "unknown-service", action: "restart" }),
    })

    const res = await POST(req)
    expect(res.status).toBe(400)
    const data = await res.json()
    expect(data.ok).toBe(false)
    expect(data.error).toContain('Action "restart" is not allowed for service "unknown-service"')
    expect(createCommand).toHaveBeenCalledWith({
      serviceId: "unknown-service",
      action: "restart",
      requestedBy: "admin-user-id",
    })
  })

  it("returns 409 when repository throws OpsBusyError", async () => {
    vi.spyOn(accessModule, "requireAiOfficeApiUser").mockResolvedValue({
      user: mockUser({ role: "admin", id: "admin-user-id" }),
    })

    vi.mocked(createCommand).mockRejectedValue(
      new OpsBusyError('Service "worker-render" is busy with command "cmd-999"')
    )

    const req = new NextRequest("http://localhost/api/ai-office/runtime/commands", {
      method: "POST",
      body: JSON.stringify({ serviceId: "worker-render", action: "restart" }),
    })

    const res = await POST(req)
    expect(res.status).toBe(409)
    const data = await res.json()
    expect(data.ok).toBe(false)
    expect(data.error).toBe("busy")
  })

  it("returns 201 with command ID on valid request and calls createCommand with requestedBy = user.id", async () => {
    vi.spyOn(accessModule, "requireAiOfficeApiUser").mockResolvedValue({
      user: mockUser({ role: "admin", id: "admin-user-id" }),
    })

    vi.mocked(createCommand).mockResolvedValue(mockCommandView({ id: "cmd-new-123" }))

    const req = new NextRequest("http://localhost/api/ai-office/runtime/commands", {
      method: "POST",
      body: JSON.stringify({
        serviceId: "worker-render",
        action: "restart",
      }),
    })

    const res = await POST(req)
    expect(res.status).toBe(201)
    const data = await res.json()
    expect(data.ok).toBe(true)
    expect(data.data).toEqual({ id: "cmd-new-123" })
    expect(createCommand).toHaveBeenCalledWith({
      serviceId: "worker-render",
      action: "restart",
      requestedBy: "admin-user-id",
    })
  })

  it("returns 201 with command ID when lines is provided", async () => {
    vi.spyOn(accessModule, "requireAiOfficeApiUser").mockResolvedValue({
      user: mockUser({ role: "admin", id: "admin-user-id" }),
    })

    vi.mocked(createCommand).mockResolvedValue(
      mockCommandView({ id: "cmd-logs-456", serviceId: "db", action: "logs", lines: 500 })
    )

    const req = new NextRequest("http://localhost/api/ai-office/runtime/commands", {
      method: "POST",
      body: JSON.stringify({
        serviceId: "db",
        action: "logs",
        lines: 500,
      }),
    })

    const res = await POST(req)
    expect(res.status).toBe(201)
    const data = await res.json()
    expect(data.ok).toBe(true)
    expect(data.data).toEqual({ id: "cmd-logs-456" })
    expect(createCommand).toHaveBeenCalledWith({
      serviceId: "db",
      action: "logs",
      lines: 500,
      requestedBy: "admin-user-id",
    })
  })

  it("returns 500 without stack trace on unexpected repository error", async () => {
    vi.spyOn(accessModule, "requireAiOfficeApiUser").mockResolvedValue({
      user: mockUser({ role: "admin", id: "admin-user-id" }),
    })

    vi.mocked(createCommand).mockRejectedValue(new Error("Unexpected DB crash"))

    const req = new NextRequest("http://localhost/api/ai-office/runtime/commands", {
      method: "POST",
      body: JSON.stringify({ serviceId: "worker-render", action: "restart" }),
    })

    const res = await POST(req)
    expect(res.status).toBe(500)
    const data = await res.json()
    expect(data.ok).toBe(false)
    expect(data.error).toBe("Internal Server Error")
    expect(data.stack).toBeUndefined()
  })
})
