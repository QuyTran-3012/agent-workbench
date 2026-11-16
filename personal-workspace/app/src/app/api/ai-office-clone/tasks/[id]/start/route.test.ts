import { describe, it, expect, vi } from "vitest"
import { NextRequest } from "next/server"
import { POST } from "./route"
import * as accessModule from "@/modules/ai-office-clone/access"
import * as serviceModule from "@/modules/ai-office-clone/service"
import * as queueModule from "@/modules/ai-office-clone/queue"
import type { SessionUser } from "@/server/auth"
import type { PgBoss } from "pg-boss"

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

describe("POST /api/ai-office-clone/tasks/[id]/start", () => {
  const context = { params: Promise.resolve({ id: "task-1" }) }

  it("returns 400 when expectedVersion or idempotencyKey is missing", async () => {
    vi.spyOn(accessModule, "requireAiOfficeCloneApiUser").mockResolvedValue({
      user: mockUser({ id: "admin-1", role: "admin" }),
    })
    vi.spyOn(accessModule, "verifyTaskAccess").mockResolvedValue({
      task: { id: "task-1", version: 1 } as unknown as Awaited<ReturnType<typeof accessModule.verifyTaskAccess>> extends { task: infer T } ? T : never,
      project: { id: "p-1", ownerId: "admin-1", key: "P1", name: "Project 1" },
    })

    const req = new NextRequest("http://localhost/api/ai-office-clone/tasks/task-1/start", {
      method: "POST",
      body: JSON.stringify({}),
    })

    const res = await POST(req, context)
    expect(res.status).toBe(400)
  })

  it("returns 409 when task dependencies are not completed", async () => {
    vi.spyOn(accessModule, "requireAiOfficeCloneApiUser").mockResolvedValue({
      user: mockUser({ id: "admin-1", role: "admin" }),
    })
    vi.spyOn(accessModule, "verifyTaskAccess").mockResolvedValue({
      task: { id: "task-1", version: 1 } as unknown as Awaited<ReturnType<typeof accessModule.verifyTaskAccess>> extends { task: infer T } ? T : never,
      project: { id: "p-1", ownerId: "admin-1", key: "P1", name: "Project 1" },
    })
    vi.spyOn(serviceModule, "startTaskService").mockRejectedValue(
      new serviceModule.TaskDependencyBlockedError("task-1", ["dep-task-9"])
    )

    const req = new NextRequest("http://localhost/api/ai-office-clone/tasks/task-1/start", {
      method: "POST",
      body: JSON.stringify({
        expectedVersion: 1,
        idempotencyKey: "idem-start-1",
      }),
    })

    const res = await POST(req, context)
    expect(res.status).toBe(409)
    const json = await res.json()
    expect(json.code).toBe("TaskDependencyBlockedError")
  })

  it("returns 200 on successful start and enqueues task run", async () => {
    vi.spyOn(accessModule, "requireAiOfficeCloneApiUser").mockResolvedValue({
      user: mockUser({ id: "admin-1", role: "admin" }),
    })
    vi.spyOn(accessModule, "verifyTaskAccess").mockResolvedValue({
      task: { id: "task-1", version: 1 } as unknown as Awaited<ReturnType<typeof accessModule.verifyTaskAccess>> extends { task: infer T } ? T : never,
      project: { id: "p-1", ownerId: "admin-1", key: "P1", name: "Project 1" },
    })
    vi.spyOn(serviceModule, "startTaskService").mockResolvedValue({
      task: { id: "task-1", state: "QUEUED", version: 2, phase: "implementation" } as unknown as Awaited<ReturnType<typeof serviceModule.startTaskService>> extends { task: infer T } ? T : never,
      run: { id: "run-1", attempt: 1 } as unknown as Awaited<ReturnType<typeof serviceModule.startTaskService>> extends { run: infer R } ? R : never,
    } as unknown as Awaited<ReturnType<typeof serviceModule.startTaskService>>)
    vi.spyOn(queueModule, "getAiOfficeCloneBoss").mockResolvedValue({} as unknown as PgBoss)
    vi.spyOn(queueModule, "enqueueAiOfficeCloneJob").mockResolvedValue({
      enqueued: true,
      jobId: "job-1",
    })

    const req = new NextRequest("http://localhost/api/ai-office-clone/tasks/task-1/start", {
      method: "POST",
      body: JSON.stringify({
        expectedVersion: 1,
        idempotencyKey: "idem-start-success",
      }),
    })

    const res = await POST(req, context)
    expect(res.status).toBe(200)
    const json = await res.json()
    expect(json.ok).toBe(true)
    expect(json.data.task.state).toBe("QUEUED")
    expect(json.data.enqueued).toBe(true)
  })
})
