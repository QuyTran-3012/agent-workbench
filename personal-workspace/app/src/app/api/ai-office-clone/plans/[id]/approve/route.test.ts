import { describe, it, expect, vi } from "vitest"
import { NextRequest } from "next/server"
import { POST } from "./route"
import * as accessModule from "@/modules/ai-office-clone/access"
import * as serviceModule from "@/modules/ai-office-clone/service"
import type { SessionUser } from "@/server/auth"

function mockUser(overrides: Partial<SessionUser> = {}): SessionUser {
  return {
    id: "user-1",
    name: "User One",
    email: "user1@example.com",
    role: "user",
    banned: false,
    image: null,
    ...overrides,
  }
}

describe("POST /api/ai-office-clone/plans/[id]/approve", () => {
  const context = { params: Promise.resolve({ id: "plan-1" }) }

  it("returns 400 when required fields are missing", async () => {
    vi.spyOn(accessModule, "requireAiOfficeCloneApiUser").mockResolvedValue({
      user: mockUser({ id: "admin-1", role: "admin" }),
    })
    vi.spyOn(accessModule, "verifyPlanAccess").mockResolvedValue({
      plan: { id: "plan-1" } as unknown as Awaited<ReturnType<typeof accessModule.verifyPlanAccess>> extends { plan: infer P } ? P : never,
      project: { id: "p-1", ownerId: "admin-1", key: "P1", name: "Project 1" },
    })

    const req = new NextRequest("http://localhost/api/ai-office-clone/plans/plan-1/approve", {
      method: "POST",
      body: JSON.stringify({}),
    })

    const res = await POST(req, context)
    expect(res.status).toBe(400)
  })

  it("returns 409 when digest does not match active plan digest", async () => {
    vi.spyOn(accessModule, "requireAiOfficeCloneApiUser").mockResolvedValue({
      user: mockUser({ id: "admin-1", role: "admin" }),
    })
    vi.spyOn(accessModule, "verifyPlanAccess").mockResolvedValue({
      plan: { id: "plan-1" } as unknown as Awaited<ReturnType<typeof accessModule.verifyPlanAccess>> extends { plan: infer P } ? P : never,
      project: { id: "p-1", ownerId: "admin-1", key: "P1", name: "Project 1" },
    })
    vi.spyOn(serviceModule, "approvePlanService").mockRejectedValue(
      new serviceModule.PlanDigestMismatchError("expected-sha", "wrong-sha")
    )

    const req = new NextRequest("http://localhost/api/ai-office-clone/plans/plan-1/approve", {
      method: "POST",
      body: JSON.stringify({
        planVersion: 1,
        digest: "wrong-sha",
        taskIds: ["t-1"],
      }),
    })

    const res = await POST(req, context)
    expect(res.status).toBe(409)
    const json = await res.json()
    expect(json.code).toBe("PlanDigestMismatchError")
  })

  it("returns 200 on successful approval", async () => {
    vi.spyOn(accessModule, "requireAiOfficeCloneApiUser").mockResolvedValue({
      user: mockUser({ id: "admin-1", role: "admin" }),
    })
    vi.spyOn(accessModule, "verifyPlanAccess").mockResolvedValue({
      plan: { id: "plan-1" } as unknown as Awaited<ReturnType<typeof accessModule.verifyPlanAccess>> extends { plan: infer P } ? P : never,
      project: { id: "p-1", ownerId: "admin-1", key: "P1", name: "Project 1" },
    })
    vi.spyOn(serviceModule, "approvePlanService").mockResolvedValue({
      approval: { id: "app-1", scope: "plan" } as unknown as Awaited<ReturnType<typeof serviceModule.approvePlanService>>["approval"],
      approvedTasks: [{ id: "t-1", state: "APPROVED" }] as unknown as Awaited<ReturnType<typeof serviceModule.approvePlanService>>["approvedTasks"],
      affectedTasks: [{ id: "t-1", state: "APPROVED" }] as unknown as Awaited<ReturnType<typeof serviceModule.approvePlanService>>["affectedTasks"],
    })

    const req = new NextRequest("http://localhost/api/ai-office-clone/plans/plan-1/approve", {
      method: "POST",
      body: JSON.stringify({
        planVersion: 1,
        digest: "valid-sha256",
        taskIds: ["t-1"],
      }),
    })

    const res = await POST(req, context)
    expect(res.status).toBe(200)
    const json = await res.json()
    expect(json.ok).toBe(true)
    expect(json.data.approval.id).toBe("app-1")
  })
})
