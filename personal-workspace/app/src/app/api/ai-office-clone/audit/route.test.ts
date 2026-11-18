import { describe, it, expect, vi, beforeEach } from "vitest"
import { GET } from "./route"
import * as accessModule from "@/modules/ai-office-clone/access"
import * as auditModule from "@/modules/ai-office-clone/audit"
import type { SessionUser } from "@/server/auth"
import { NextRequest } from "next/server"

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

describe("GET /api/ai-office-clone/audit", () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  it("returns 401 when not authenticated", async () => {
    vi.spyOn(accessModule, "requireAiOfficeCloneApiUser").mockResolvedValue({
      error: Response.json({ ok: false, error: "Unauthorized" }, { status: 401 }),
    })

    const req = new NextRequest("http://localhost:3000/api/ai-office-clone/audit")
    const res = await GET(req)
    expect(res.status).toBe(401)
  })

  it("returns 403 when authenticated as a non-admin user", async () => {
    vi.spyOn(accessModule, "requireAiOfficeCloneApiUser").mockResolvedValue({
      user: mockUser({ role: "user" }),
    })

    const req = new NextRequest("http://localhost:3000/api/ai-office-clone/audit")
    const res = await GET(req)
    expect(res.status).toBe(403)
    const json = await res.json()
    expect(json.ok).toBe(false)
    expect(json.error).toMatch(/admin/i)
  })

  it("returns 200 with paginated audit logs for admin", async () => {
    vi.spyOn(accessModule, "requireAiOfficeCloneApiUser").mockResolvedValue({
      user: mockUser({ role: "admin" }),
    })

    const mockEntries = [
      {
        id: "log-1",
        actor: "admin-1",
        action: "task.start",
        target: "task-100",
        before: null,
        after: { runId: "run-1" },
        createdAt: new Date("2026-11-18T10:00:00Z"),
      },
    ]

    const listSpy = vi
      .spyOn(auditModule, "listAuditLogs")
      .mockResolvedValue(mockEntries)

    const req = new NextRequest(
      "http://localhost:3000/api/ai-office-clone/audit?projectId=proj-1&actor=admin-1&action=task.start&cursor=log-0&limit=10"
    )
    const res = await GET(req)
    expect(res.status).toBe(200)

    const json = await res.json()
    expect(json.ok).toBe(true)
    expect(json.data.items).toHaveLength(1)
    expect(json.data.items[0].id).toBe("log-1")

    expect(listSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        projectId: "proj-1",
        actor: "admin-1",
        action: "task.start",
        cursor: "log-0",
        limit: 10,
      })
    )
  })

  it("uses default limit of 50 when limit is NaN or non-numeric", async () => {
    vi.spyOn(accessModule, "requireAiOfficeCloneApiUser").mockResolvedValue({
      user: mockUser({ role: "admin" }),
    })

    const listSpy = vi
      .spyOn(auditModule, "listAuditLogs")
      .mockResolvedValue([])

    const req = new NextRequest(
      "http://localhost:3000/api/ai-office-clone/audit?limit=not-a-number"
    )
    const res = await GET(req)
    expect(res.status).toBe(200)

    expect(listSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        limit: 50,
      })
    )
  })

  it("on 500 error, logs server-side and does NOT leak details to the client", async () => {
    vi.spyOn(accessModule, "requireAiOfficeCloneApiUser").mockResolvedValue({
      user: mockUser({ role: "admin" }),
    })

    const consoleSpy = vi.spyOn(console, "error").mockImplementation(() => {})

    vi.spyOn(auditModule, "listAuditLogs").mockRejectedValue(
      new Error("Sensitive internal database connection failed: secret_user:secret_pass")
    )

    const req = new NextRequest("http://localhost:3000/api/ai-office-clone/audit")
    const res = await GET(req)
    expect(res.status).toBe(500)

    const json = await res.json()
    expect(json.ok).toBe(false)
    expect(json.error).toBe("Failed to list audit logs")
    expect(json.details).toBeUndefined() // Details must NEVER be leaked to client
    expect(consoleSpy).toHaveBeenCalled()
  })
})
