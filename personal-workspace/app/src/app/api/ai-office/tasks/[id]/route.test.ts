import { describe, it, expect, vi } from "vitest"
import { NextRequest } from "next/server"
import { GET, PATCH } from "./route"
import * as accessModule from "@/modules/ai-office/access"
import * as workflowsModule from "@/modules/ai-office/workflows"
import { prisma } from "@/server/db"
import type { SessionUser } from "@/server/auth"

function mockUser(overrides: Partial<SessionUser> = {}): SessionUser {
  return {
    id: "user-1",
    name: "User One",
    email: "user1@example.com",
    role: "admin",
    banned: false,
    image: null,
    ...overrides,
  }
}

type TaskAccessResult = Awaited<ReturnType<typeof accessModule.verifyTaskAccess>>
type TaskFindUniqueResult = Awaited<ReturnType<typeof prisma.aiOfficeTask.findUnique>>

describe("GET /api/ai-office/tasks/[id]", () => {
  const context = { params: Promise.resolve({ id: "task-1" }) }

  it("returns 401 when user is not authenticated", async () => {
    vi.spyOn(accessModule, "requireAiOfficeApiUser").mockResolvedValue({
      error: Response.json({ ok: false, error: "Unauthorized" }, { status: 401 }),
    })

    const req = new NextRequest("http://localhost/api/ai-office/tasks/task-1")
    const res = await GET(req, context)
    expect(res.status).toBe(401)
  })

  it("returns 404 when task is not found", async () => {
    vi.spyOn(accessModule, "requireAiOfficeApiUser").mockResolvedValue({
      user: mockUser(),
    })
    vi.spyOn(accessModule, "verifyTaskAccess").mockResolvedValue({
      task: { id: "task-1", projectId: "p-1" },
      project: { id: "p-1", ownerId: "admin-1", key: "P1", name: "Project 1" },
    } as unknown as TaskAccessResult)
    vi.spyOn(prisma.aiOfficeTask, "findUnique").mockResolvedValue(null)

    const req = new NextRequest("http://localhost/api/ai-office/tasks/task-1")
    const res = await GET(req, context)
    expect(res.status).toBe(404)
  })

  it("returns runs with summarized policySnapshot (no text) by default", async () => {
    vi.spyOn(accessModule, "requireAiOfficeApiUser").mockResolvedValue({
      user: mockUser(),
    })
    vi.spyOn(accessModule, "verifyTaskAccess").mockResolvedValue({
      task: { id: "task-1", projectId: "p-1" },
      project: { id: "p-1", ownerId: "admin-1", key: "P1", name: "Project 1" },
    } as unknown as TaskAccessResult)

    const mockTask = {
      id: "task-1",
      key: "TASK-1",
      title: "Task 1",
      runs: [
        {
          id: "run-1",
          attempt: 1,
          profileSnapshot: {
            permissions: { fs: "read" },
          },
          policySnapshot: {
            sha256: "policy-hash-123",
            layers: [
              {
                layer: "global",
                source: "global.md",
                sha256: "global-hash",
                text: "# Full text of global rules",
              },
            ],
          },
          agentRuns: [],
        },
      ],
      dependencies: [],
      dependedOnBy: [],
      handoffs: [],
      artifacts: [],
    }

    vi.spyOn(prisma.aiOfficeTask, "findUnique").mockResolvedValue(
      mockTask as unknown as TaskFindUniqueResult
    )

    const req = new NextRequest("http://localhost/api/ai-office/tasks/task-1")
    const res = await GET(req, context)
    expect(res.status).toBe(200)

    const json = await res.json()
    expect(json.ok).toBe(true)
    expect(json.data.runs[0].profileSnapshot).toEqual({ permissions: { fs: "read" } })
    // Policy snapshot summarized without text
    expect(json.data.runs[0].policySnapshot.layers[0].source).toBe("global.md")
    expect(json.data.runs[0].policySnapshot.layers[0].sha256).toBe("global-hash")
    expect(json.data.runs[0].policySnapshot.layers[0].text).toBeUndefined()
  })

  it("returns runs with full policySnapshot (including text) when ?include=policy", async () => {
    vi.spyOn(accessModule, "requireAiOfficeApiUser").mockResolvedValue({
      user: mockUser(),
    })
    vi.spyOn(accessModule, "verifyTaskAccess").mockResolvedValue({
      task: { id: "task-1", projectId: "p-1" },
      project: { id: "p-1", ownerId: "admin-1", key: "P1", name: "Project 1" },
    } as unknown as TaskAccessResult)

    const mockTask = {
      id: "task-1",
      key: "TASK-1",
      title: "Task 1",
      runs: [
        {
          id: "run-1",
          attempt: 1,
          profileSnapshot: { permissions: { fs: "read" } },
          policySnapshot: {
            sha256: "policy-hash-123",
            layers: [
              {
                layer: "global",
                source: "global.md",
                sha256: "global-hash",
                text: "# Full text of global rules",
              },
            ],
          },
          agentRuns: [],
        },
      ],
      dependencies: [],
      dependedOnBy: [],
      handoffs: [],
      artifacts: [],
    }

    vi.spyOn(prisma.aiOfficeTask, "findUnique").mockResolvedValue(
      mockTask as unknown as TaskFindUniqueResult
    )

    const req = new NextRequest("http://localhost/api/ai-office/tasks/task-1?include=policy")
    const res = await GET(req, context)
    expect(res.status).toBe(200)

    const json = await res.json()
    expect(json.ok).toBe(true)
    // Full policy content included
    expect(json.data.runs[0].policySnapshot.layers[0].text).toBe("# Full text of global rules")
  })
})

describe("PATCH /api/ai-office/tasks/[id]", () => {
  const context = { params: Promise.resolve({ id: "task-1" }) }

  it("returns 401 when user is not authenticated", async () => {
    vi.spyOn(accessModule, "requireAiOfficeApiUser").mockResolvedValue({
      error: Response.json({ ok: false, error: "Unauthorized" }, { status: 401 }),
    })

    const req = new NextRequest("http://localhost/api/ai-office/tasks/task-1", {
      method: "PATCH",
      body: JSON.stringify({ workflowId: "bugfix" }),
    })
    const res = await PATCH(req, context)
    expect(res.status).toBe(401)
  })

  it("returns 404 when task access fails", async () => {
    vi.spyOn(accessModule, "requireAiOfficeApiUser").mockResolvedValue({
      user: mockUser(),
    })
    vi.spyOn(accessModule, "verifyTaskAccess").mockResolvedValue({
      error: Response.json({ ok: false, error: "Task not found" }, { status: 404 }),
    })

    const req = new NextRequest("http://localhost/api/ai-office/tasks/task-1", {
      method: "PATCH",
      body: JSON.stringify({ workflowId: "bugfix" }),
    })
    const res = await PATCH(req, context)
    expect(res.status).toBe(404)
  })

  it("returns 400 VALIDATION_ERROR when workflowId is not a string", async () => {
    vi.spyOn(accessModule, "requireAiOfficeApiUser").mockResolvedValue({
      user: mockUser(),
    })
    vi.spyOn(accessModule, "verifyTaskAccess").mockResolvedValue({
      task: { id: "task-1", projectId: "p-1", state: "WAITING_APPROVAL" },
      project: { id: "p-1", ownerId: "admin-1", key: "P1", name: "Project 1" },
    } as unknown as TaskAccessResult)

    const req = new NextRequest("http://localhost/api/ai-office/tasks/task-1", {
      method: "PATCH",
      body: JSON.stringify({ workflowId: 123 }),
    })
    const res = await PATCH(req, context)
    expect(res.status).toBe(400)
    const json = await res.json()
    expect(json.code).toBe("VALIDATION_ERROR")
  })

  it("returns 400 VALIDATION_ERROR when workflowId is not in loadWorkflows() keys", async () => {
    vi.spyOn(accessModule, "requireAiOfficeApiUser").mockResolvedValue({
      user: mockUser(),
    })
    vi.spyOn(accessModule, "verifyTaskAccess").mockResolvedValue({
      task: { id: "task-1", projectId: "p-1", state: "WAITING_APPROVAL" },
      project: { id: "p-1", ownerId: "admin-1", key: "P1", name: "Project 1" },
    } as unknown as TaskAccessResult)
    vi.spyOn(workflowsModule, "loadWorkflows").mockResolvedValue(
      new Map([["full-sdlc", { id: "full-sdlc", version: 1, stages: [] }]])
    )

    const req = new NextRequest("http://localhost/api/ai-office/tasks/task-1", {
      method: "PATCH",
      body: JSON.stringify({ workflowId: "unknown-wf" }),
    })
    const res = await PATCH(req, context)
    expect(res.status).toBe(400)
    const json = await res.json()
    expect(json.code).toBe("VALIDATION_ERROR")
  })

  it("returns 409 TASK_NOT_EDITABLE when task is not in WAITING_APPROVAL state", async () => {
    vi.spyOn(accessModule, "requireAiOfficeApiUser").mockResolvedValue({
      user: mockUser(),
    })
    vi.spyOn(accessModule, "verifyTaskAccess").mockResolvedValue({
      task: { id: "task-1", projectId: "p-1", state: "RUNNING" },
      project: { id: "p-1", ownerId: "admin-1", key: "P1", name: "Project 1" },
    } as unknown as TaskAccessResult)
    vi.spyOn(workflowsModule, "loadWorkflows").mockResolvedValue(
      new Map([["bugfix", { id: "bugfix", version: 1, stages: [] }]])
    )

    const req = new NextRequest("http://localhost/api/ai-office/tasks/task-1", {
      method: "PATCH",
      body: JSON.stringify({ workflowId: "bugfix" }),
    })
    const res = await PATCH(req, context)
    expect(res.status).toBe(409)
    const json = await res.json()
    expect(json.code).toBe("TASK_NOT_EDITABLE")
  })

  it("returns 200 and updates task when valid and state is WAITING_APPROVAL", async () => {
    vi.spyOn(accessModule, "requireAiOfficeApiUser").mockResolvedValue({
      user: mockUser(),
    })
    vi.spyOn(accessModule, "verifyTaskAccess").mockResolvedValue({
      task: { id: "task-1", projectId: "p-1", state: "WAITING_APPROVAL" },
      project: { id: "p-1", ownerId: "admin-1", key: "P1", name: "Project 1" },
    } as unknown as TaskAccessResult)
    vi.spyOn(workflowsModule, "loadWorkflows").mockResolvedValue(
      new Map([["bugfix", { id: "bugfix", version: 1, stages: [] }]])
    )

    const updateSpy = vi.spyOn(prisma.aiOfficeTask, "update").mockResolvedValue({
      id: "task-1",
      workflowId: "bugfix",
      workflowReason: "Đổi bởi người duyệt",
      browserQaRequested: false,
    } as unknown as Awaited<ReturnType<typeof prisma.aiOfficeTask.update>>)

    const req = new NextRequest("http://localhost/api/ai-office/tasks/task-1", {
      method: "PATCH",
      body: JSON.stringify({ workflowId: "bugfix" }),
    })
    const res = await PATCH(req, context)
    expect(res.status).toBe(200)

    const json = await res.json()
    expect(json).toEqual({
      ok: true,
      data: {
        id: "task-1",
        workflowId: "bugfix",
        workflowReason: "Đổi bởi người duyệt",
        browserQaRequested: false,
      },
    })
    expect(updateSpy).toHaveBeenCalledWith({
      where: { id: "task-1" },
      data: {
        workflowId: "bugfix",
        workflowReason: "Đổi bởi người duyệt",
      },
      select: {
        id: true,
        workflowId: true,
        workflowReason: true,
        browserQaRequested: true,
      },
    })
  })

  it("returns 400 VALIDATION_ERROR when neither workflowId nor browserQaRequested is provided", async () => {
    vi.spyOn(accessModule, "requireAiOfficeApiUser").mockResolvedValue({
      user: mockUser(),
    })
    vi.spyOn(accessModule, "verifyTaskAccess").mockResolvedValue({
      task: { id: "task-1", projectId: "p-1", state: "WAITING_APPROVAL" },
      project: { id: "p-1", ownerId: "admin-1", key: "P1", name: "Project 1" },
    } as unknown as TaskAccessResult)

    const req = new NextRequest("http://localhost/api/ai-office/tasks/task-1", {
      method: "PATCH",
      body: JSON.stringify({}),
    })
    const res = await PATCH(req, context)
    expect(res.status).toBe(400)
    const json = await res.json()
    expect(json.code).toBe("VALIDATION_ERROR")
  })

  it("returns 400 VALIDATION_ERROR when browserQaRequested is not a boolean", async () => {
    vi.spyOn(accessModule, "requireAiOfficeApiUser").mockResolvedValue({
      user: mockUser(),
    })
    vi.spyOn(accessModule, "verifyTaskAccess").mockResolvedValue({
      task: { id: "task-1", projectId: "p-1", state: "WAITING_APPROVAL" },
      project: { id: "p-1", ownerId: "admin-1", key: "P1", name: "Project 1" },
    } as unknown as TaskAccessResult)

    const req = new NextRequest("http://localhost/api/ai-office/tasks/task-1", {
      method: "PATCH",
      body: JSON.stringify({ browserQaRequested: "yes" }),
    })
    const res = await PATCH(req, context)
    expect(res.status).toBe(400)
    const json = await res.json()
    expect(json.code).toBe("VALIDATION_ERROR")
  })

  it("returns 400 VALIDATION_ERROR when browserQaRequested is true but task requiresUi is false", async () => {
    vi.spyOn(accessModule, "requireAiOfficeApiUser").mockResolvedValue({
      user: mockUser(),
    })
    vi.spyOn(accessModule, "verifyTaskAccess").mockResolvedValue({
      task: { id: "task-1", projectId: "p-1", state: "WAITING_APPROVAL", requiresUi: false },
      project: { id: "p-1", ownerId: "admin-1", key: "P1", name: "Project 1" },
    } as unknown as TaskAccessResult)

    const req = new NextRequest("http://localhost/api/ai-office/tasks/task-1", {
      method: "PATCH",
      body: JSON.stringify({ browserQaRequested: true }),
    })
    const res = await PATCH(req, context)
    expect(res.status).toBe(400)
    const json = await res.json()
    expect(json.code).toBe("VALIDATION_ERROR")
  })

  it("returns 200 and updates browserQaRequested without overwriting workflowReason", async () => {
    vi.spyOn(accessModule, "requireAiOfficeApiUser").mockResolvedValue({
      user: mockUser(),
    })
    vi.spyOn(accessModule, "verifyTaskAccess").mockResolvedValue({
      task: { id: "task-1", projectId: "p-1", state: "WAITING_APPROVAL", requiresUi: true },
      project: { id: "p-1", ownerId: "admin-1", key: "P1", name: "Project 1" },
    } as unknown as TaskAccessResult)

    const updateSpy = vi.spyOn(prisma.aiOfficeTask, "update").mockResolvedValue({
      id: "task-1",
      workflowId: null,
      workflowReason: null,
      browserQaRequested: true,
    } as unknown as Awaited<ReturnType<typeof prisma.aiOfficeTask.update>>)

    const req = new NextRequest("http://localhost/api/ai-office/tasks/task-1", {
      method: "PATCH",
      body: JSON.stringify({ browserQaRequested: true }),
    })
    const res = await PATCH(req, context)
    expect(res.status).toBe(200)

    const json = await res.json()
    expect(json).toEqual({
      ok: true,
      data: {
        id: "task-1",
        workflowId: null,
        workflowReason: null,
        browserQaRequested: true,
      },
    })
    expect(updateSpy).toHaveBeenCalledWith({
      where: { id: "task-1" },
      data: {
        browserQaRequested: true,
      },
      select: {
        id: true,
        workflowId: true,
        workflowReason: true,
        browserQaRequested: true,
      },
    })
  })

  it("returns 200 when browserQaRequested is true and task.requiresUi is null but plan request requiresUi is true", async () => {
    vi.spyOn(accessModule, "requireAiOfficeApiUser").mockResolvedValue({
      user: mockUser(),
    })
    vi.spyOn(accessModule, "verifyTaskAccess").mockResolvedValue({
      task: { id: "task-1", projectId: "p-1", planId: "plan-1", state: "WAITING_APPROVAL", requiresUi: null },
      project: { id: "p-1", ownerId: "admin-1", key: "P1", name: "Project 1" },
    } as unknown as TaskAccessResult)

    vi.spyOn(prisma.aiOfficePlan, "findUnique").mockResolvedValue({
      request: { requiresUi: true },
    } as unknown as Awaited<ReturnType<typeof prisma.aiOfficePlan.findUnique>>)

    vi.spyOn(prisma.aiOfficeTask, "update").mockResolvedValue({
      id: "task-1",
      workflowId: null,
      workflowReason: null,
      browserQaRequested: true,
    } as unknown as Awaited<ReturnType<typeof prisma.aiOfficeTask.update>>)

    const req = new NextRequest("http://localhost/api/ai-office/tasks/task-1", {
      method: "PATCH",
      body: JSON.stringify({ browserQaRequested: true }),
    })
    const res = await PATCH(req, context)
    expect(res.status).toBe(200)
    const json = await res.json()
    expect(json.ok).toBe(true)
    expect(json.data.browserQaRequested).toBe(true)
  })
})
