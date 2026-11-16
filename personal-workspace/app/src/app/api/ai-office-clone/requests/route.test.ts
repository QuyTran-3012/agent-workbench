import { describe, it, expect, vi } from "vitest"
import { NextRequest } from "next/server"
import { GET, POST } from "./route"
import * as accessModule from "@/modules/ai-office-clone/access"
import * as serviceModule from "@/modules/ai-office-clone/service"
import { prisma } from "@/server/db"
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

describe("POST /api/ai-office-clone/requests", () => {
  it("returns 401 when user is not authenticated", async () => {
    vi.spyOn(accessModule, "requireAiOfficeCloneApiUser").mockResolvedValue({
      error: Response.json({ ok: false, error: "Unauthorized" }, { status: 401 }),
    })

    const req = new NextRequest("http://localhost/api/ai-office-clone/requests", {
      method: "POST",
      body: JSON.stringify({ projectId: "p-1", title: "Test", body: "Desc" }),
    })

    const res = await POST(req)
    expect(res.status).toBe(401)
  })

  it("returns 403 when user is not admin or project owner", async () => {
    vi.spyOn(accessModule, "requireAiOfficeCloneApiUser").mockResolvedValue({
      user: mockUser({ id: "user-1", role: "user" }),
    })
    vi.spyOn(accessModule, "verifyProjectOwnership").mockResolvedValue({
      error: Response.json({ ok: false, error: "Forbidden" }, { status: 403 }),
    })

    const req = new NextRequest("http://localhost/api/ai-office-clone/requests", {
      method: "POST",
      body: JSON.stringify({ projectId: "p-1", title: "Test", body: "Desc" }),
    })

    const res = await POST(req)
    expect(res.status).toBe(403)
  })

  it("rejects string 'false' for requiresUi with 400 and does not call service", async () => {
    vi.spyOn(accessModule, "requireAiOfficeCloneApiUser").mockResolvedValue({
      user: mockUser({ id: "admin-1", role: "admin" }),
    })
    const createServiceSpy = vi.spyOn(serviceModule, "createRequestService")

    const req = new NextRequest("http://localhost/api/ai-office-clone/requests", {
      method: "POST",
      body: JSON.stringify({
        projectId: "p-1",
        title: "Test Request",
        body: "Description",
        requiresUi: "false", // string, not boolean!
      }),
    })

    const res = await POST(req)
    expect(res.status).toBe(400)
    const json = await res.json()
    expect(json.code).toBe("VALIDATION_ERROR")
    expect(createServiceSpy).not.toHaveBeenCalled()
    createServiceSpy.mockRestore()
  })

  it("rejects invalid source enum value with 400 and does not call service", async () => {
    vi.spyOn(accessModule, "requireAiOfficeCloneApiUser").mockResolvedValue({
      user: mockUser({ id: "admin-1", role: "admin" }),
    })
    const createServiceSpy = vi.spyOn(serviceModule, "createRequestService")

    const req = new NextRequest("http://localhost/api/ai-office-clone/requests", {
      method: "POST",
      body: JSON.stringify({
        projectId: "p-1",
        title: "Test Request",
        body: "Description",
        source: "email", // not in ['web', 'telegram']!
      }),
    })

    const res = await POST(req)
    expect(res.status).toBe(400)
    const json = await res.json()
    expect(json.code).toBe("VALIDATION_ERROR")
    expect(createServiceSpy).not.toHaveBeenCalled()
    createServiceSpy.mockRestore()
  })

  it("rejects empty title with 400 and does not call service", async () => {
    vi.spyOn(accessModule, "requireAiOfficeCloneApiUser").mockResolvedValue({
      user: mockUser({ id: "admin-1", role: "admin" }),
    })
    const createServiceSpy = vi.spyOn(serviceModule, "createRequestService")

    const req = new NextRequest("http://localhost/api/ai-office-clone/requests", {
      method: "POST",
      body: JSON.stringify({
        projectId: "p-1",
        title: "",
        body: "Description",
      }),
    })

    const res = await POST(req)
    expect(res.status).toBe(400)
    const json = await res.json()
    expect(json.code).toBe("VALIDATION_ERROR")
    expect(createServiceSpy).not.toHaveBeenCalled()
    createServiceSpy.mockRestore()
  })

  it("returns 201 when request is created successfully", async () => {
    vi.spyOn(accessModule, "requireAiOfficeCloneApiUser").mockResolvedValue({
      user: mockUser({ id: "admin-1", role: "admin" }),
    })
    vi.spyOn(accessModule, "verifyProjectOwnership").mockResolvedValue({
      project: { id: "p-1", ownerId: "admin-1", key: "P1", name: "Project 1" },
    })
    vi.spyOn(serviceModule, "createRequestService").mockResolvedValue({
      id: "req-1",
      projectId: "p-1",
      title: "Test Request",
      body: "Body",
      source: "web",
      workflowId: null,
      requiresUi: false,
      state: "DRAFT",
      createdBy: "admin-1",
      createdAt: new Date(),
      updatedAt: new Date(),
    })

    const req = new NextRequest("http://localhost/api/ai-office-clone/requests", {
      method: "POST",
      body: JSON.stringify({ projectId: "p-1", title: "Test Request", body: "Body" }),
    })

    const res = await POST(req)
    expect(res.status).toBe(201)
    const json = await res.json()
    expect(json.ok).toBe(true)
    expect(json.data.id).toBe("req-1")
  })

  it("forces state to DRAFT and ignores client-provided state like COMPLETED", async () => {
    vi.spyOn(accessModule, "requireAiOfficeCloneApiUser").mockResolvedValue({
      user: mockUser({ id: "admin-1", role: "admin" }),
    })
    vi.spyOn(accessModule, "verifyProjectOwnership").mockResolvedValue({
      project: { id: "p-1", ownerId: "admin-1", key: "P1", name: "Project 1" },
    })
    const createServiceSpy = vi.spyOn(serviceModule, "createRequestService").mockResolvedValue({
      id: "req-1",
      projectId: "p-1",
      title: "Test Request",
      body: "Body",
      source: "web",
      workflowId: null,
      requiresUi: false,
      state: "DRAFT",
      createdBy: "admin-1",
      createdAt: new Date(),
      updatedAt: new Date(),
    })

    const req = new NextRequest("http://localhost/api/ai-office-clone/requests", {
      method: "POST",
      body: JSON.stringify({
        projectId: "p-1",
        title: "Test Request",
        body: "Body",
        state: "COMPLETED",
      }),
    })

    const res = await POST(req)
    expect(res.status).toBe(201)
    expect(createServiceSpy).toHaveBeenCalledTimes(1)
    const passedInput = createServiceSpy.mock.calls[0][0]
    expect(passedInput.state).toBe("DRAFT")
    expect(passedInput.state).not.toBe("COMPLETED")
    createServiceSpy.mockRestore()
  })
})

describe("GET /api/ai-office-clone/requests", () => {
  it("returns 400 if projectId query param is missing", async () => {
    vi.spyOn(accessModule, "requireAiOfficeCloneApiUser").mockResolvedValue({
      user: mockUser({ id: "admin-1", role: "admin" }),
    })

    const req = new NextRequest("http://localhost/api/ai-office-clone/requests")
    const res = await GET(req)
    expect(res.status).toBe(400)
  })

  it("returns list of requests for project", async () => {
    vi.spyOn(accessModule, "requireAiOfficeCloneApiUser").mockResolvedValue({
      user: mockUser({ id: "admin-1", role: "admin" }),
    })
    vi.spyOn(accessModule, "verifyProjectOwnership").mockResolvedValue({
      project: { id: "p-1", ownerId: "admin-1", key: "P1", name: "Project 1" },
    })
    vi.spyOn(prisma.aiOfficeCloneRequest, "findMany").mockResolvedValue([
      {
        id: "req-1",
        projectId: "p-1",
        title: "Req 1",
        createdAt: new Date(),
        updatedAt: new Date(),
        body: "",
        source: "web",
        workflowId: null,
        requiresUi: false,
        state: "DRAFT",
        createdBy: "admin-1",
        plans: [],
      },
    ] as unknown as Awaited<ReturnType<typeof prisma.aiOfficeCloneRequest.findMany>>)

    const req = new NextRequest("http://localhost/api/ai-office-clone/requests?projectId=p-1")
    const res = await GET(req)
    expect(res.status).toBe(200)
    const json = await res.json()
    expect(json.ok).toBe(true)
    expect(json.data).toHaveLength(1)
  })
})
