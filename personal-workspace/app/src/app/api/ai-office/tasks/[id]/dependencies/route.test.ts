import { beforeEach, describe, expect, it, vi } from "vitest"
import { NextRequest } from "next/server"
import { DELETE, POST } from "./route"
import * as accessModule from "@/modules/ai-office/access"
import * as repositoryModule from "@/modules/ai-office/repository"
import * as serviceModule from "@/modules/ai-office/service"
import type { SessionUser } from "@/server/auth"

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

type TaskAccessResult = Awaited<ReturnType<typeof accessModule.verifyTaskAccess>>

function mockAdminAccess() {
  vi.spyOn(accessModule, "requireAiOfficeApiUser").mockResolvedValue({
    user: mockUser({ role: "admin" }),
  })
  vi.spyOn(accessModule, "verifyTaskAccess").mockResolvedValue({
    task: { id: "task-1", projectId: "p-1", state: "WAITING_APPROVAL" },
    project: { id: "p-1", ownerId: "admin-1", key: "P1", name: "Project 1" },
  } as unknown as TaskAccessResult)
}

describe("POST /api/ai-office/tasks/[id]/dependencies", () => {
  const context = { params: Promise.resolve({ id: "task-1" }) }

  beforeEach(() => {
    vi.restoreAllMocks()
  })

  it("returns 401 when unauthenticated", async () => {
    vi.spyOn(accessModule, "requireAiOfficeApiUser").mockResolvedValue({
      error: Response.json({ ok: false, error: "Unauthorized" }, { status: 401 }),
    })

    const req = new NextRequest("http://localhost/api/ai-office/tasks/task-1/dependencies", {
      method: "POST",
      body: JSON.stringify({ dependsOnTaskIds: ["task-0"] }),
    })
    const res = await POST(req, context)
    expect(res.status).toBe(401)
  })

  it("returns 403 when user is not admin", async () => {
    vi.spyOn(accessModule, "requireAiOfficeApiUser").mockResolvedValue({
      user: mockUser({ id: "user-2", role: "user" }),
    })

    const req = new NextRequest("http://localhost/api/ai-office/tasks/task-1/dependencies", {
      method: "POST",
      body: JSON.stringify({ dependsOnTaskIds: ["task-0"] }),
    })
    const res = await POST(req, context)
    expect(res.status).toBe(403)
    const json = await res.json()
    expect(json.code).toBe("FORBIDDEN")
  })

  it("returns 404 when task does not exist", async () => {
    vi.spyOn(accessModule, "requireAiOfficeApiUser").mockResolvedValue({
      user: mockUser({ role: "admin" }),
    })
    vi.spyOn(accessModule, "verifyTaskAccess").mockResolvedValue({
      error: Response.json({ ok: false, error: "Task not found", code: "NOT_FOUND" }, { status: 404 }),
    })

    const req = new NextRequest("http://localhost/api/ai-office/tasks/task-1/dependencies", {
      method: "POST",
      body: JSON.stringify({ dependsOnTaskIds: ["task-0"] }),
    })
    const res = await POST(req, context)
    expect(res.status).toBe(404)
  })

  it("returns 400 on invalid JSON or invalid payload", async () => {
    mockAdminAccess()

    const badJsonReq = new NextRequest("http://localhost/api/ai-office/tasks/task-1/dependencies", {
      method: "POST",
      body: "not-json",
    })
    const badJsonRes = await POST(badJsonReq, context)
    expect(badJsonRes.status).toBe(400)
    expect((await badJsonRes.json()).code).toBe("INVALID_JSON")

    const emptyArrReq = new NextRequest("http://localhost/api/ai-office/tasks/task-1/dependencies", {
      method: "POST",
      body: JSON.stringify({ dependsOnTaskIds: [] }),
    })
    const emptyArrRes = await POST(emptyArrReq, context)
    expect(emptyArrRes.status).toBe(400)
    expect((await emptyArrRes.json()).code).toBe("VALIDATION_ERROR")
  })

  it("returns 200 and delegates to addDependenciesService", async () => {
    mockAdminAccess()
    const created = [{ taskId: "task-1", dependsOnTaskId: "task-0", createdAt: new Date() }]
    const spy = vi
      .spyOn(serviceModule, "addDependenciesService")
      .mockResolvedValue(created as unknown as Awaited<ReturnType<typeof serviceModule.addDependenciesService>>)

    const req = new NextRequest("http://localhost/api/ai-office/tasks/task-1/dependencies", {
      method: "POST",
      body: JSON.stringify({ dependsOnTaskIds: ["task-0"] }),
    })
    const res = await POST(req, context)
    expect(res.status).toBe(200)
    const json = await res.json()
    expect(json.ok).toBe(true)
    expect(json.data).toHaveLength(1)
    expect(spy).toHaveBeenCalledWith("task-1", ["task-0"], "admin-1")
  })

  it("returns 409 on DependencyCycleError or CrossProjectDependencyError", async () => {
    mockAdminAccess()
    vi.spyOn(serviceModule, "addDependenciesService").mockRejectedValueOnce(
      new repositoryModule.DependencyCycleError("task-1", "task-0")
    )

    const req1 = new NextRequest("http://localhost/api/ai-office/tasks/task-1/dependencies", {
      method: "POST",
      body: JSON.stringify({ dependsOnTaskIds: ["task-0"] }),
    })
    const res1 = await POST(req1, context)
    expect(res1.status).toBe(409)
    expect((await res1.json()).code).toBe("DependencyCycleError")

    vi.spyOn(serviceModule, "addDependenciesService").mockRejectedValueOnce(
      new repositoryModule.CrossProjectDependencyError("task-1", "p-1", "task-9", "p-2")
    )
    const req2 = new NextRequest("http://localhost/api/ai-office/tasks/task-1/dependencies", {
      method: "POST",
      body: JSON.stringify({ dependsOnTaskIds: ["task-9"] }),
    })
    const res2 = await POST(req2, context)
    expect(res2.status).toBe(409)
    expect((await res2.json()).code).toBe("CrossProjectDependencyError")
  })

  it("returns 404 when a target dependency task is not found", async () => {
    mockAdminAccess()
    vi.spyOn(serviceModule, "addDependenciesService").mockRejectedValueOnce(
      new Error("Dependency task 'task-missing' not found.")
    )

    const req = new NextRequest("http://localhost/api/ai-office/tasks/task-1/dependencies", {
      method: "POST",
      body: JSON.stringify({ dependsOnTaskIds: ["task-missing"] }),
    })
    const res = await POST(req, context)
    expect(res.status).toBe(404)
    expect((await res.json()).code).toBe("NOT_FOUND")
  })
})

describe("DELETE /api/ai-office/tasks/[id]/dependencies", () => {
  const context = { params: Promise.resolve({ id: "task-1" }) }

  beforeEach(() => {
    vi.restoreAllMocks()
  })

  it("returns 403 when user is not admin", async () => {
    vi.spyOn(accessModule, "requireAiOfficeApiUser").mockResolvedValue({
      user: mockUser({ id: "user-2", role: "user" }),
    })

    const req = new NextRequest("http://localhost/api/ai-office/tasks/task-1/dependencies", {
      method: "DELETE",
      body: JSON.stringify({ dependsOnTaskId: "task-0" }),
    })
    const res = await DELETE(req, context)
    expect(res.status).toBe(403)
  })

  it("returns 400 when dependsOnTaskId is missing or empty", async () => {
    mockAdminAccess()

    const req = new NextRequest("http://localhost/api/ai-office/tasks/task-1/dependencies", {
      method: "DELETE",
      body: JSON.stringify({ dependsOnTaskId: "" }),
    })
    const res = await DELETE(req, context)
    expect(res.status).toBe(400)
    expect((await res.json()).code).toBe("VALIDATION_ERROR")
  })

  it("returns 200 and delegates to removeDependencyService", async () => {
    mockAdminAccess()
    const spy = vi
      .spyOn(serviceModule, "removeDependencyService")
      .mockResolvedValue({ taskId: "task-1", dependsOnTaskId: "task-0" })

    const req = new NextRequest("http://localhost/api/ai-office/tasks/task-1/dependencies", {
      method: "DELETE",
      body: JSON.stringify({ dependsOnTaskId: "task-0" }),
    })
    const res = await DELETE(req, context)
    expect(res.status).toBe(200)
    const json = await res.json()
    expect(json).toEqual({
      ok: true,
      data: { taskId: "task-1", dependsOnTaskId: "task-0" },
    })
    expect(spy).toHaveBeenCalledWith("task-1", "task-0", "admin-1")
  })

  it("returns 409 when task is RUNNING or COMPLETED", async () => {
    mockAdminAccess()
    vi.spyOn(serviceModule, "removeDependencyService").mockRejectedValueOnce(
      new serviceModule.TaskDependencyLockedError("task-1", "RUNNING")
    )

    const req = new NextRequest("http://localhost/api/ai-office/tasks/task-1/dependencies", {
      method: "DELETE",
      body: JSON.stringify({ dependsOnTaskId: "task-0" }),
    })
    const res = await DELETE(req, context)
    expect(res.status).toBe(409)
    expect((await res.json()).code).toBe("TaskDependencyLockedError")
  })

  it("returns 404 when dependency edge is not found", async () => {
    mockAdminAccess()
    vi.spyOn(serviceModule, "removeDependencyService").mockRejectedValueOnce(
      new serviceModule.TaskDependencyNotFoundError("task-1", "task-0")
    )

    const req = new NextRequest("http://localhost/api/ai-office/tasks/task-1/dependencies", {
      method: "DELETE",
      body: JSON.stringify({ dependsOnTaskId: "task-0" }),
    })
    const res = await DELETE(req, context)
    expect(res.status).toBe(404)
    expect((await res.json()).code).toBe("TaskDependencyNotFoundError")
  })
})
