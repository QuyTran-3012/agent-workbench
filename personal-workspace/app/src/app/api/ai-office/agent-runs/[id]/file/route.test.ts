import { describe, expect, it, vi } from "vitest"
import { NextRequest } from "next/server"
import { GET } from "./route"
import * as accessModule from "@/modules/ai-office/access"
import * as filesModule from "@/modules/ai-office/agent-run-files"
import { prisma } from "@/server/db"
import type { SessionUser } from "@/server/auth"

function mockUser(): SessionUser {
  return {
    id: "user-1",
    name: "User One",
    email: "user1@example.com",
    role: "admin",
    banned: false,
    image: null,
  }
}

type AgentRunFindResult = Awaited<ReturnType<typeof prisma.aiOfficeAgentRun.findUnique>>
type TaskAccessResult = Awaited<ReturnType<typeof accessModule.verifyTaskAccess>>
type RequestAccessResult = Awaited<ReturnType<typeof accessModule.verifyRequestAccess>>

describe("GET /api/ai-office/agent-runs/[id]/file", () => {
  const context = { params: Promise.resolve({ id: "run-1" }) }

  it("returns 400 on bad name (missing or absolute)", async () => {
    const req1 = new NextRequest("http://localhost/api/ai-office/agent-runs/run-1/file")
    const res1 = await GET(req1, context)
    expect(res1.status).toBe(400)

    const req2 = new NextRequest(
      "http://localhost/api/ai-office/agent-runs/run-1/file?name=/etc/passwd"
    )
    const res2 = await GET(req2, context)
    expect(res2.status).toBe(400)
  })

  it("returns 404 for unknown run", async () => {
    vi.spyOn(accessModule, "requireAiOfficeApiUser").mockResolvedValue({
      user: mockUser(),
    })
    vi.spyOn(prisma.aiOfficeAgentRun, "findUnique").mockResolvedValue(null)

    const req = new NextRequest(
      "http://localhost/api/ai-office/agent-runs/run-1/file?name=prompt.md"
    )
    const res = await GET(req, context)
    expect(res.status).toBe(404)
    const json = await res.json()
    expect(json.code).toBe("NOT_FOUND")
  })

  it("returns 400 on InvalidAgentRunFileError", async () => {
    vi.spyOn(accessModule, "requireAiOfficeApiUser").mockResolvedValue({
      user: mockUser(),
    })
    vi.spyOn(prisma.aiOfficeAgentRun, "findUnique").mockResolvedValue({
      id: "run-1",
      requestId: null,
      taskRun: { taskId: "task-1" },
    } as unknown as AgentRunFindResult)
    vi.spyOn(accessModule, "verifyTaskAccess").mockResolvedValue({
      task: { id: "task-1", projectId: "p-1" },
      project: { id: "p-1", ownerId: "user-1", key: "P1", name: "P1" },
    } as unknown as TaskAccessResult)
    vi.spyOn(filesModule, "readAgentRunFile").mockRejectedValue(
      new filesModule.InvalidAgentRunFileError("out/../x")
    )

    const req = new NextRequest(
      "http://localhost/api/ai-office/agent-runs/run-1/file?name=out/../x"
    )
    const res = await GET(req, context)
    expect(res.status).toBe(400)
    const json = await res.json()
    expect(json.code).toBe("BAD_REQUEST")
  })

  it("returns 404 when file is missing", async () => {
    vi.spyOn(accessModule, "requireAiOfficeApiUser").mockResolvedValue({
      user: mockUser(),
    })
    vi.spyOn(prisma.aiOfficeAgentRun, "findUnique").mockResolvedValue({
      id: "run-1",
      requestId: null,
      taskRun: { taskId: "task-1" },
    } as unknown as AgentRunFindResult)
    vi.spyOn(accessModule, "verifyTaskAccess").mockResolvedValue({
      task: { id: "task-1", projectId: "p-1" },
      project: { id: "p-1", ownerId: "user-1", key: "P1", name: "P1" },
    } as unknown as TaskAccessResult)
    vi.spyOn(filesModule, "readAgentRunFile").mockResolvedValue(null)

    const req = new NextRequest(
      "http://localhost/api/ai-office/agent-runs/run-1/file?name=prompt.md"
    )
    const res = await GET(req, context)
    expect(res.status).toBe(404)
    const json = await res.json()
    expect(json.code).toBe("NOT_FOUND")
  })

  it("returns 200 shape when file exists", async () => {
    vi.spyOn(accessModule, "requireAiOfficeApiUser").mockResolvedValue({
      user: mockUser(),
    })
    vi.spyOn(prisma.aiOfficeAgentRun, "findUnique").mockResolvedValue({
      id: "run-1",
      requestId: "req-1",
      taskRun: null,
    } as unknown as AgentRunFindResult)
    vi.spyOn(accessModule, "verifyRequestAccess").mockResolvedValue({
      request: { id: "req-1", projectId: "p-1" },
      project: { id: "p-1", ownerId: "user-1", key: "P1", name: "P1" },
    } as unknown as RequestAccessResult)
    vi.spyOn(filesModule, "readAgentRunFile").mockResolvedValue({
      name: "out/final-review.md",
      content: "Approved",
      size: 8,
      truncated: false,
    })

    const req = new NextRequest(
      "http://localhost/api/ai-office/agent-runs/run-1/file?name=out/final-review.md"
    )
    const res = await GET(req, context)
    expect(res.status).toBe(200)
    const json = await res.json()
    expect(json.ok).toBe(true)
    expect(json.data.content).toBe("Approved")
  })
})
