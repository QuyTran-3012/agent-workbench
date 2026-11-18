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

describe("POST /api/ai-office-clone/designs/[id]/approve", () => {
  const context = { params: Promise.resolve({ id: "plan-1" }) }
  const validDigest = "a".repeat(64)

  it("returns 400 when digest is missing or invalid", async () => {
    vi.spyOn(accessModule, "requireAiOfficeCloneApiUser").mockResolvedValue({
      user: mockUser({ id: "admin-1", role: "admin" }),
    })
    vi.spyOn(accessModule, "verifyPlanAccess").mockResolvedValue({
      plan: { id: "plan-1" } as never,
      project: { id: "p-1", ownerId: "admin-1", key: "P1", name: "Project 1" },
    })

    const req = new NextRequest("http://localhost/api/ai-office-clone/designs/plan-1/approve", {
      method: "POST",
      body: JSON.stringify({ digest: "short" }),
    })

    const res = await POST(req, context)
    expect(res.status).toBe(400)
    const json = await res.json()
    expect(json.code).toBe("VALIDATION_ERROR")
  })

  it("returns 409 when digest does not match current design digest", async () => {
    vi.spyOn(accessModule, "requireAiOfficeCloneApiUser").mockResolvedValue({
      user: mockUser({ id: "admin-1", role: "admin" }),
    })
    vi.spyOn(accessModule, "verifyPlanAccess").mockResolvedValue({
      plan: { id: "plan-1" } as never,
      project: { id: "p-1", ownerId: "admin-1", key: "P1", name: "Project 1" },
    })
    vi.spyOn(serviceModule, "approveDesignService").mockRejectedValue(
      new serviceModule.DesignDigestMismatchError("expected-sha", validDigest)
    )

    const req = new NextRequest("http://localhost/api/ai-office-clone/designs/plan-1/approve", {
      method: "POST",
      body: JSON.stringify({ digest: validDigest }),
    })

    const res = await POST(req, context)
    expect(res.status).toBe(409)
    const json = await res.json()
    expect(json.code).toBe("DesignDigestMismatchError")
  })

  it("returns 200 on successful design approval", async () => {
    vi.spyOn(accessModule, "requireAiOfficeCloneApiUser").mockResolvedValue({
      user: mockUser({ id: "admin-1", role: "admin" }),
    })
    vi.spyOn(accessModule, "verifyPlanAccess").mockResolvedValue({
      plan: { id: "plan-1" } as never,
      project: { id: "p-1", ownerId: "admin-1", key: "P1", name: "Project 1" },
    })
    vi.spyOn(serviceModule, "approveDesignService").mockResolvedValue({
      id: "app-design-1",
      scope: "design",
      targetId: "plan-1",
      planVersion: 1,
      digest: validDigest,
      taskIds: [],
      actorId: "admin-1",
      channel: "web",
      action: "approve",
      createdAt: new Date(),
    })

    const req = new NextRequest("http://localhost/api/ai-office-clone/designs/plan-1/approve", {
      method: "POST",
      body: JSON.stringify({ digest: validDigest }),
    })

    const res = await POST(req, context)
    expect(res.status).toBe(200)
    const json = await res.json()
    expect(json.ok).toBe(true)
    expect(json.data.id).toBe("app-design-1")
    expect(json.data.scope).toBe("design")
  })

  it("returns 409 when design artifacts are missing (DesignArtifactsMissingError)", async () => {
    vi.spyOn(accessModule, "requireAiOfficeCloneApiUser").mockResolvedValue({
      user: mockUser({ id: "admin-1", role: "admin" }),
    })
    vi.spyOn(accessModule, "verifyPlanAccess").mockResolvedValue({
      plan: { id: "plan-1" } as never,
      project: { id: "p-1", ownerId: "admin-1", key: "P1", name: "Project 1" },
    })
    vi.spyOn(serviceModule, "approveDesignService").mockRejectedValue(
      new (serviceModule as unknown as { DesignArtifactsMissingError: new (id: string) => Error }).DesignArtifactsMissingError("plan-1")
    )

    const req = new NextRequest("http://localhost/api/ai-office-clone/designs/plan-1/approve", {
      method: "POST",
      body: JSON.stringify({ digest: validDigest }),
    })

    const res = await POST(req, context)
    expect(res.status).toBe(409)
    const json = await res.json()
    expect(json.code).toBe("DesignArtifactsMissingError")
  })

  it("returns 404 when error is Prisma code P2025", async () => {
    vi.spyOn(accessModule, "requireAiOfficeCloneApiUser").mockResolvedValue({
      user: mockUser({ id: "admin-1", role: "admin" }),
    })
    vi.spyOn(accessModule, "verifyPlanAccess").mockResolvedValue({
      plan: { id: "plan-1" } as never,
      project: { id: "p-1", ownerId: "admin-1", key: "P1", name: "Project 1" },
    })
    vi.spyOn(serviceModule, "approveDesignService").mockRejectedValue(
      Object.assign(new Error("Record to update not found"), { code: "P2025" })
    )

    const req = new NextRequest("http://localhost/api/ai-office-clone/designs/plan-1/approve", {
      method: "POST",
      body: JSON.stringify({ digest: validDigest }),
    })

    const res = await POST(req, context)
    expect(res.status).toBe(404)
    const json = await res.json()
    expect(json.code).toBe("NOT_FOUND")
  })

  it("returns 500 when a generic error message contains 'not found'", async () => {
    vi.spyOn(accessModule, "requireAiOfficeCloneApiUser").mockResolvedValue({
      user: mockUser({ id: "admin-1", role: "admin" }),
    })
    vi.spyOn(accessModule, "verifyPlanAccess").mockResolvedValue({
      plan: { id: "plan-1" } as never,
      project: { id: "p-1", ownerId: "admin-1", key: "P1", name: "Project 1" },
    })
    vi.spyOn(serviceModule, "approveDesignService").mockRejectedValue(
      new Error("Plan not found in external system")
    )

    const req = new NextRequest("http://localhost/api/ai-office-clone/designs/plan-1/approve", {
      method: "POST",
      body: JSON.stringify({ digest: validDigest }),
    })

    const res = await POST(req, context)
    expect(res.status).toBe(500)
    const json = await res.json()
    expect(json.code).toBe("INTERNAL_ERROR")
  })

  it("returns 500 when an unexpected internal error occurs", async () => {
    vi.spyOn(accessModule, "requireAiOfficeCloneApiUser").mockResolvedValue({
      user: mockUser({ id: "admin-1", role: "admin" }),
    })
    vi.spyOn(accessModule, "verifyPlanAccess").mockResolvedValue({
      plan: { id: "plan-1" } as never,
      project: { id: "p-1", ownerId: "admin-1", key: "P1", name: "Project 1" },
    })
    vi.spyOn(serviceModule, "approveDesignService").mockRejectedValue(
      new Error("Database connection dropped")
    )

    const req = new NextRequest("http://localhost/api/ai-office-clone/designs/plan-1/approve", {
      method: "POST",
      body: JSON.stringify({ digest: validDigest }),
    })

    const res = await POST(req, context)
    expect(res.status).toBe(500)
    const json = await res.json()
    expect(json.code).toBe("INTERNAL_ERROR")
  })
})
