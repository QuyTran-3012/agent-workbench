import { describe, it, expect, vi, beforeEach } from "vitest"
import { GET } from "./route"
import * as accessModule from "@/modules/ai-office/access"
import * as workersModule from "@/modules/jobs-monitor/workers"
import type { SessionUser } from "@/server/auth"
import type { WorkerRow } from "@/modules/jobs-monitor/types"

vi.mock("@/modules/jobs-monitor/workers", () => ({
  listWorkers: vi.fn(),
}))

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

describe("GET /api/ai-office/jobs/workers", () => {
  const mockWorkers: WorkerRow[] = [
    {
      serviceId: "worker-render",
      kind: "docker",
      state: "running",
      detail: null,
      startedAt: "2026-11-22T08:00:00.000Z",
      runningJobs: 1,
      lastHeartbeatAt: "2026-11-22T10:00:00.000Z",
      lastFinishedAt: "2026-11-22T09:30:00.000Z",
    },
  ]

  beforeEach(() => {
    vi.restoreAllMocks()
    vi.mocked(workersModule.listWorkers).mockResolvedValue(mockWorkers)
  })

  it("returns 401 when unauthenticated", async () => {
    vi.spyOn(accessModule, "requireAiOfficeApiUser").mockResolvedValue({
      error: Response.json(
        { ok: false, error: "Unauthorized" },
        { status: 401 },
      ) as unknown as Response & { error: true },
    })

    const res = await GET()
    expect(res.status).toBe(401)
    const json = await res.json()
    expect(json.ok).toBe(false)
    expect(json.error).toBe("Unauthorized")
  })

  it("returns 403 when user is not admin", async () => {
    vi.spyOn(accessModule, "requireAiOfficeApiUser").mockResolvedValue({
      user: mockUser({ role: "user" }),
    })

    const res = await GET()
    expect(res.status).toBe(403)
    const json = await res.json()
    expect(json.ok).toBe(false)
    expect(json.error).toBe("Forbidden")
  })

  it("returns 403 when admin is banned", async () => {
    vi.spyOn(accessModule, "requireAiOfficeApiUser").mockResolvedValue({
      user: mockUser({ role: "admin", banned: true }),
    })

    const res = await GET()
    expect(res.status).toBe(403)
    const json = await res.json()
    expect(json.ok).toBe(false)
    expect(json.error).toBe("Forbidden")
  })

  it("returns 200 with workers array for admin", async () => {
    vi.spyOn(accessModule, "requireAiOfficeApiUser").mockResolvedValue({
      user: mockUser({ role: "admin" }),
    })

    const res = await GET()
    expect(res.status).toBe(200)
    const json = await res.json()
    expect(json.ok).toBe(true)
    expect(json.data).toEqual(mockWorkers)
    expect(workersModule.listWorkers).toHaveBeenCalledWith(expect.any(Date))
  })

  it("returns 500 when listWorkers throws unexpected error", async () => {
    vi.spyOn(accessModule, "requireAiOfficeApiUser").mockResolvedValue({
      user: mockUser({ role: "admin" }),
    })
    vi.mocked(workersModule.listWorkers).mockRejectedValue(new Error("Worker failure"))

    const consoleSpy = vi.spyOn(console, "error").mockImplementation(() => {})

    const res = await GET()
    expect(res.status).toBe(500)
    const json = await res.json()
    expect(json.ok).toBe(false)
    expect(json.error).toBe("Internal Server Error")
    expect(consoleSpy).toHaveBeenCalled()
  })
})
