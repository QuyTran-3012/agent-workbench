import { describe, it, expect, vi, beforeEach } from "vitest"
import fs from "node:fs"
import path from "node:path"
import { createHash } from "node:crypto"

const DATA_DIR = vi.hoisted(() => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const dir = require("node:fs").mkdtempSync(require("node:path").join(require("node:os").tmpdir(), "t12-artifacts-"))
  process.env.AI_OFFICE_DATA_DIR = dir
  return dir as string
})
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

  beforeEach(() => {
    vi.spyOn(prisma.aiOfficeEvent, "findMany").mockResolvedValue([] as never)
    vi.spyOn(prisma.aiOfficeRelease, "findMany").mockResolvedValue([] as never)
  })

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

describe("GET /api/ai-office/tasks/[id] read models", () => {
  const context = { params: Promise.resolve({ id: "task-1" }) }
  const LEAK = "NESTED-RULE-TEXT-LEAK"

  function setup(task: Record<string, unknown>, events: unknown[] = [], releases: unknown[] = []) {
    vi.spyOn(accessModule, "requireAiOfficeApiUser").mockResolvedValue({ user: mockUser() })
    vi.spyOn(accessModule, "verifyTaskAccess").mockResolvedValue({
      task: { id: "task-1", projectId: "p-1" },
      project: { id: "p-1", ownerId: "admin-1", key: "P1", name: "Project 1" },
    } as unknown as TaskAccessResult)
    vi.spyOn(prisma.aiOfficeTask, "findUnique").mockResolvedValue(task as unknown as TaskFindUniqueResult)
    const eventSpy = vi.spyOn(prisma.aiOfficeEvent, "findMany").mockResolvedValue(events as never)
    vi.spyOn(prisma.aiOfficeRelease, "findMany").mockResolvedValue(releases as never)
    return eventSpy
  }

  const baseTask = {
    id: "task-1", key: "TASK-1", title: "Task 1", state: "COMPLETED",
    dependencies: [], dependedOnBy: [], handoffs: [],
    artifacts: [
      { id: "a1", path: "/x/receipts/verification-receipts.json", type: "application/json", sha256: "s", producedByRunId: "ar-1" },
      { id: "a2", path: "/x/other.json", type: "application/json", sha256: "s", producedByRunId: "ar-foreign" },
    ],
    runs: [{
      id: "run-1", attempt: 1, profileSnapshot: {},
      policySnapshot: {
        sha256: "h", layers: [],
        runContext: {
          schemaVersion: 2, verification: "hash-verified", delivery: "selected", mode: "on", projectId: "p-1",
          baseCommit: null, inputTreeHash: null,
          catalogue: { entries: [{ id: "x", text: LEAK }] },
          ruleManifest: [{ id: "core", version: 1, sha256: "s", source: "core.md", selectionReason: "always", text: LEAK }],
          memoryManifest: { projectId: "p-1", sourceCommit: "c", indexDigest: "d", entries: [] },
          memoryPromptBlock: LEAK,
        },
      },
      agentRuns: [{ id: "ar-1" }],
    }],
  }

  it("default response has no nested rule or memory text and keeps existing fields", async () => {
    setup(baseTask)
    const res = await GET(new NextRequest("http://localhost/api/ai-office/tasks/task-1"), context)
    const json = await res.json()
    expect(JSON.stringify(json)).not.toContain(LEAK)
    expect(json.data.runs[0].policySnapshot.runContext.rules.selected[0].id).toBe("core")
    expect(json.data.key).toBe("TASK-1")
    expect(json.data.artifacts).toHaveLength(2)
    expect(json.data.contextView.artifactLinks.map((l: { id: string }) => l.id)).toEqual(["a1"])
  })

  it("existing response fields are unchanged and memory view is added without text", async () => {
    setup(baseTask)
    const json = await (await GET(new NextRequest("http://localhost/api/ai-office/tasks/task-1"), context)).json()
    expect(Object.keys(json.data.contextView).sort()).toEqual(["artifactLinks", "memory", "outcomes", "permissions", "run"])
    expect(json.data.contextView.memory).toMatchObject({ projectId: "p-1", entries: [], truncated: false })
    expect(JSON.stringify(json)).not.toContain(LEAK)
  })

  it("task from another project returns no memory data", async () => {
    const other = { ...baseTask, runs: [{ ...baseTask.runs[0], policySnapshot: { ...baseTask.runs[0].policySnapshot, runContext: { ...baseTask.runs[0].policySnapshot.runContext, projectId: "p-2", memoryManifest: { projectId: "p-2", entries: [{ id: "x", version: 1, status: "accepted", selectionReason: "r" }] } } } }] }
    setup(other)
    const json = await (await GET(new NextRequest("http://localhost/api/ai-office/tasks/task-1"), context)).json()
    expect(json.data.contextView.memory).toBeUndefined()
  })

  it("scopes event and release queries to the verified task id", async () => {
    const spy = setup(baseTask)
    await GET(new NextRequest("http://localhost/api/ai-office/tasks/task-1"), context)
    expect(spy.mock.calls[0][0]).toMatchObject({ where: { taskId: "task-1" } })
    expect(vi.mocked(prisma.aiOfficeRelease.findMany).mock.calls[0][0]).toMatchObject({ where: { taskId: "task-1" } })
  })

  it("shows integration failed for a COMPLETED task whose push failed", async () => {
    setup(baseTask, [{ id: BigInt(7), type: "task.integrated", payload: { pushed: false, pushError: "denied" }, createdAt: new Date() }])
    const json = await (await GET(new NextRequest("http://localhost/api/ai-office/tasks/task-1"), context)).json()
    expect(json.data.state).toBe("COMPLETED")
    expect(json.data.contextView.outcomes.taskState).toBe("COMPLETED")
    expect(json.data.contextView.outcomes.integration.status).toBe("failed")
  })

  it("legacy run without runContext is unknown/unverified", async () => {
    setup({ ...baseTask, runs: [{ id: "run-1", attempt: 1, profileSnapshot: {}, policySnapshot: { sha256: "h", layers: [] }, agentRuns: [] }] })
    const json = await (await GET(new NextRequest("http://localhost/api/ai-office/tasks/task-1"), context)).json()
    expect(json.data.contextView.run.verification).toBe("unknown/unverified")
    expect(json.data.contextView.permissions.verification).toBe("legacy-unverified")
    expect(json.data.contextView.outcomes.integration.status).toBe("unknown/unverified")
  })

  it("does not query read models when access is denied", async () => {
    vi.spyOn(accessModule, "requireAiOfficeApiUser").mockResolvedValue({ user: mockUser({ role: "user" }) })
    vi.spyOn(accessModule, "verifyTaskAccess").mockResolvedValue({
      error: Response.json({ ok: false, error: "Forbidden" }, { status: 403 }),
    } as unknown as TaskAccessResult)
    const eventSpy = vi.spyOn(prisma.aiOfficeEvent, "findMany")
    eventSpy.mockClear()
    const res = await GET(new NextRequest("http://localhost/api/ai-office/tasks/task-1"), context)
    expect(res.status).toBe(403)
    expect(eventSpy).not.toHaveBeenCalled()
  })
})

describe("GET /api/ai-office/tasks/[id] receipts wiring", () => {
  const context = { params: Promise.resolve({ id: "task-1" }) }
  const rcpt = (status: string) => ({ checkId: "c", script: "test", status, exitCode: status === "passed" ? 0 : null, timedOut: false, required: true, evidenceHash: "h".repeat(64), durationMs: 1 })

  async function run(content: string | null, shaOverride?: string) {
    const dir = path.join(DATA_DIR, "task-1", "ar-1", "receipts")
    fs.mkdirSync(dir, { recursive: true })
    const file = path.join(dir, "verification-receipts.json")
    if (content !== null) fs.writeFileSync(file, content)
    vi.spyOn(accessModule, "requireAiOfficeApiUser").mockResolvedValue({ user: mockUser() })
    vi.spyOn(accessModule, "verifyTaskAccess").mockResolvedValue({
      task: { id: "task-1", projectId: "p-1" },
      project: { id: "p-1", ownerId: "admin-1", key: "P1", name: "Project 1" },
    } as unknown as TaskAccessResult)
    vi.spyOn(prisma.aiOfficeEvent, "findMany").mockResolvedValue([] as never)
    vi.spyOn(prisma.aiOfficeRelease, "findMany").mockResolvedValue([] as never)
    vi.spyOn(prisma.aiOfficeTask, "findUnique").mockResolvedValue({
      id: "task-1", state: "COMPLETED", dependencies: [], dependedOnBy: [], handoffs: [],
      artifacts: [{ id: "a1", path: file, type: "application/json", sha256: shaOverride ?? createHash("sha256").update(content ?? "").digest("hex"), producedByRunId: "ar-1" }],
      runs: [{ id: "run-1", attempt: 1, policySnapshot: null, agentRuns: [{ id: "ar-1" }] }],
    } as unknown as TaskFindUniqueResult)
    const json = await (await GET(new NextRequest("http://localhost/api/ai-office/tasks/task-1"), context)).json()
    return json.data.contextView.outcomes.verification as { status: string }
  }

  it("3 passed receipts -> passed", async () => {
    expect((await run(JSON.stringify([rcpt("passed"), rcpt("passed"), rcpt("passed")]))).status).toBe("passed")
  })
  it("a skipped receipt -> incomplete", async () => {
    expect((await run(JSON.stringify([rcpt("passed"), rcpt("skipped")]))).status).toBe("incomplete")
  })
  it("corrupt file -> unknown/unverified", async () => {
    expect((await run("{not json")).status).toBe("unknown/unverified")
  })
  it("missing file -> unknown/unverified", async () => {
    fs.rmSync(path.join(DATA_DIR, "task-1"), { recursive: true, force: true })
    expect((await run(null)).status).toBe("unknown/unverified")
  })
  it("oversize file -> unknown/unverified", async () => {
    expect((await run(JSON.stringify([rcpt("passed")]) + " ".repeat(300 * 1024))).status).toBe("unknown/unverified")
  })
  it("sha mismatch -> unknown/unverified", async () => {
    expect((await run(JSON.stringify([rcpt("passed")]), "0".repeat(64))).status).toBe("unknown/unverified")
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
