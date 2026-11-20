import { describe, it, expect, vi, beforeEach } from "vitest"
import { POST } from "./route"
import { NextRequest } from "next/server"
import * as planningModule from "@/modules/ai-office/planning"
import * as queueModule from "@/modules/ai-office/queue"
import * as accessModule from "@/modules/ai-office/access"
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

vi.mock("@/modules/ai-office/access")
vi.mock("@/modules/ai-office/planning")
vi.mock("@/modules/ai-office/queue")

describe("POST /api/ai-office/requests/[id]/plan", () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it("returns 401 when user is not authenticated", async () => {
    vi.mocked(accessModule.requireAiOfficeApiUser).mockResolvedValueOnce({
      error: Response.json({ ok: false, error: "Unauthorized" }, { status: 401 }),
    })

    const req = new NextRequest("http://localhost/api/ai-office/requests/req-1/plan", {
      method: "POST",
    })
    const res = await POST(req, { params: Promise.resolve({ id: "req-1" }) })
    expect(res.status).toBe(401)
  })

  it("returns 403 when user lacks request access", async () => {
    vi.mocked(accessModule.requireAiOfficeApiUser).mockResolvedValueOnce({
      user: mockUser({ id: "user-1", email: "user@example.com" }),
    })
    vi.mocked(accessModule.verifyRequestAccess).mockResolvedValueOnce({
      error: Response.json({ ok: false, error: "Forbidden" }, { status: 403 }),
    })

    const req = new NextRequest("http://localhost/api/ai-office/requests/req-1/plan", {
      method: "POST",
    })
    const res = await POST(req, { params: Promise.resolve({ id: "req-1" }) })
    expect(res.status).toBe(403)
  })

  it("successfully triggers planning pipeline and returns plan details", async () => {
    vi.mocked(accessModule.requireAiOfficeApiUser).mockResolvedValueOnce({
      user: mockUser({ id: "admin-1", email: "admin@example.com" }),
    })
    vi.mocked(accessModule.verifyRequestAccess).mockResolvedValueOnce({
      request: { id: "req-1", projectId: "proj-1" },
      project: { id: "proj-1", ownerId: "admin-1" },
    } as unknown as Awaited<ReturnType<typeof accessModule.verifyRequestAccess>>)

    vi.mocked(planningModule.assertCanPlan).mockResolvedValueOnce(undefined)
    vi.mocked(queueModule.getAiOfficeBoss).mockResolvedValueOnce({} as never)
    vi.mocked(queueModule.enqueuePlanningJob).mockResolvedValueOnce({ enqueued: true, jobId: "job-1" } as never)

    const req = new NextRequest("http://localhost/api/ai-office/requests/req-1/plan", {
      method: "POST",
    })
    const res = await POST(req, { params: Promise.resolve({ id: "req-1" }) })
    expect(res.status).toBe(202)

    const data = await res.json()
    expect(data.ok).toBe(true)
    expect(data.data.status).toBe("planning")
  })

  it("handles PlanningSkillMissingError with 400", async () => {
    vi.mocked(accessModule.requireAiOfficeApiUser).mockResolvedValueOnce({
      user: mockUser({ id: "admin-1" }),
    })
    vi.mocked(accessModule.verifyRequestAccess).mockResolvedValueOnce({
      request: { id: "req-1" },
      project: { id: "proj-1" },
    } as unknown as Awaited<ReturnType<typeof accessModule.verifyRequestAccess>>)

    vi.mocked(planningModule.assertCanPlan).mockRejectedValueOnce(
      new planningModule.PlanningSkillMissingError("requirement-analyst", "unverified-skill")
    )

    const req = new NextRequest("http://localhost/api/ai-office/requests/req-1/plan", {
      method: "POST",
    })
    const res = await POST(req, { params: Promise.resolve({ id: "req-1" }) })
    expect(res.status).toBe(400)
    const json = await res.json()
    expect(json.code).toBe("SKILL_MISSING")
  })
})
