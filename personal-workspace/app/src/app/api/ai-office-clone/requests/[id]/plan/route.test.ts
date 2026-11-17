import { describe, it, expect, vi, beforeEach } from "vitest"
import { POST } from "./route"
import { NextRequest } from "next/server"
import * as planningModule from "@/modules/ai-office-clone/planning"
import * as accessModule from "@/modules/ai-office-clone/access"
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

vi.mock("@/modules/ai-office-clone/access")
vi.mock("@/modules/ai-office-clone/planning")

describe("POST /api/ai-office-clone/requests/[id]/plan", () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it("returns 401 when user is not authenticated", async () => {
    vi.mocked(accessModule.requireAiOfficeCloneApiUser).mockResolvedValueOnce({
      error: Response.json({ ok: false, error: "Unauthorized" }, { status: 401 }),
    })

    const req = new NextRequest("http://localhost/api/ai-office-clone/requests/req-1/plan", {
      method: "POST",
    })
    const res = await POST(req, { params: Promise.resolve({ id: "req-1" }) })
    expect(res.status).toBe(401)
  })

  it("returns 403 when user lacks request access", async () => {
    vi.mocked(accessModule.requireAiOfficeCloneApiUser).mockResolvedValueOnce({
      user: mockUser({ id: "user-1", email: "user@example.com" }),
    })
    vi.mocked(accessModule.verifyRequestAccess).mockResolvedValueOnce({
      error: Response.json({ ok: false, error: "Forbidden" }, { status: 403 }),
    })

    const req = new NextRequest("http://localhost/api/ai-office-clone/requests/req-1/plan", {
      method: "POST",
    })
    const res = await POST(req, { params: Promise.resolve({ id: "req-1" }) })
    expect(res.status).toBe(403)
  })

  it("successfully triggers planning pipeline and returns plan details", async () => {
    vi.mocked(accessModule.requireAiOfficeCloneApiUser).mockResolvedValueOnce({
      user: mockUser({ id: "admin-1", email: "admin@example.com" }),
    })
    vi.mocked(accessModule.verifyRequestAccess).mockResolvedValueOnce({
      request: { id: "req-1", projectId: "proj-1" },
      project: { id: "proj-1", ownerId: "admin-1" },
    } as unknown as Awaited<ReturnType<typeof accessModule.verifyRequestAccess>>)

    vi.mocked(planningModule.runPlanningPipeline).mockResolvedValueOnce({
      requestId: "req-1",
      projectId: "proj-1",
      planId: "plan-1",
      planVersion: 1,
      digest: "abcdef0123456789abcdef0123456789abcdef0123456789abcdef0123456789",
      artifacts: {},
      stages: [],
      createdTasks: [{ id: "t1", key: "TASK-1", title: "Task 1" }],
    })

    const req = new NextRequest("http://localhost/api/ai-office-clone/requests/req-1/plan", {
      method: "POST",
      body: JSON.stringify({ useRealCli: false }),
    })
    const res = await POST(req, { params: Promise.resolve({ id: "req-1" }) })
    expect(res.status).toBe(201)

    const data = await res.json()
    expect(data.ok).toBe(true)
    expect(data.data.planId).toBe("plan-1")
    expect(data.data.createdTasks).toHaveLength(1)
  })

  it("handles PlanningSkillMissingError with 400", async () => {
    vi.mocked(accessModule.requireAiOfficeCloneApiUser).mockResolvedValueOnce({
      user: mockUser({ id: "admin-1" }),
    })
    vi.mocked(accessModule.verifyRequestAccess).mockResolvedValueOnce({
      request: { id: "req-1" },
      project: { id: "proj-1" },
    } as unknown as Awaited<ReturnType<typeof accessModule.verifyRequestAccess>>)

    vi.mocked(planningModule.runPlanningPipeline).mockRejectedValueOnce(
      new planningModule.PlanningSkillMissingError("requirement-analyst", "unverified-skill")
    )

    const req = new NextRequest("http://localhost/api/ai-office-clone/requests/req-1/plan", {
      method: "POST",
    })
    const res = await POST(req, { params: Promise.resolve({ id: "req-1" }) })
    expect(res.status).toBe(400)
    const json = await res.json()
    expect(json.code).toBe("SKILL_MISSING")
  })
})
