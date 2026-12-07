import { describe, it, expect, vi, beforeEach } from "vitest"
import { GET } from "./route"
import * as accessModule from "@/modules/ai-office/access"
import { getRuntimeSnapshot } from "@/modules/runtime-ops/repository"
import type { SessionUser } from "@/server/auth"
import type { RuntimeSnapshot } from "@/modules/runtime-ops/types"

vi.mock("@/modules/runtime-ops/repository", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/modules/runtime-ops/repository")>()
  return {
    ...actual,
    getRuntimeSnapshot: vi.fn(),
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

describe("GET /api/ai-office/runtime", () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  it("returns 401 when unauthenticated", async () => {
    vi.spyOn(accessModule, "requireAiOfficeApiUser").mockResolvedValue({
      error: Response.json({ ok: false, error: "Unauthorized" }, { status: 401 }),
    })

    const res = await GET()
    expect(res.status).toBe(401)
    const data = await res.json()
    expect(data.ok).toBe(false)
    expect(data.error).toBe("Unauthorized")
  })

  it("returns 403 when user is not admin", async () => {
    vi.spyOn(accessModule, "requireAiOfficeApiUser").mockResolvedValue({
      user: mockUser({ role: "user" }),
    })

    const res = await GET()
    expect(res.status).toBe(403)
    const data = await res.json()
    expect(data.ok).toBe(false)
    expect(data.error).toBe("Forbidden")
  })

  it("returns 403 when admin user is banned", async () => {
    vi.spyOn(accessModule, "requireAiOfficeApiUser").mockResolvedValue({
      user: mockUser({ role: "admin", banned: true }),
    })

    const res = await GET()
    expect(res.status).toBe(403)
    const data = await res.json()
    expect(data.ok).toBe(false)
    expect(data.error).toBe("Forbidden")
  })

  it("returns 200 with runtime snapshot for admin", async () => {
    vi.spyOn(accessModule, "requireAiOfficeApiUser").mockResolvedValue({
      user: mockUser({ role: "admin" }),
    })

    const mockSnapshot: RuntimeSnapshot = {
      services: [],
      agent: {
        lastSeenAt: "2026-11-21T12:00:00.000Z",
        stale: false,
      },
      generatedAt: "2026-11-21T12:00:00.000Z",
    }

    vi.mocked(getRuntimeSnapshot).mockResolvedValue(mockSnapshot)

    const res = await GET()
    expect(res.status).toBe(200)
    const data = await res.json()
    expect(data.ok).toBe(true)
    expect(data.data).toEqual(mockSnapshot)
    expect(getRuntimeSnapshot).toHaveBeenCalledWith(expect.any(Date))
  })

  it("returns 500 without stack trace on unexpected repository error", async () => {
    vi.spyOn(accessModule, "requireAiOfficeApiUser").mockResolvedValue({
      user: mockUser({ role: "admin" }),
    })

    const testError = new Error("Database query failed")
    vi.mocked(getRuntimeSnapshot).mockRejectedValue(testError)

    const res = await GET()
    expect(res.status).toBe(500)
    const data = await res.json()
    expect(data.ok).toBe(false)
    expect(data.error).toBe("Internal Server Error")
    expect(data.stack).toBeUndefined()
  })
})
