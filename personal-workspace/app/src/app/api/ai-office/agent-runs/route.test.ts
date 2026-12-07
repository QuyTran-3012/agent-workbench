import { describe, expect, it, vi } from "vitest"
import { NextRequest } from "next/server"
import { GET } from "./route"
import * as accessModule from "@/modules/ai-office/access"
import * as filesModule from "@/modules/ai-office/agent-run-files"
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

type TaskAccessResult = Awaited<ReturnType<typeof accessModule.verifyTaskAccess>>
type RequestAccessResult = Awaited<ReturnType<typeof accessModule.verifyRequestAccess>>

describe("GET /api/ai-office/agent-runs", () => {
  it("returns 400 without stage", async () => {
    const req = new NextRequest("http://localhost/api/ai-office/agent-runs?taskId=t-1")
    const res = await GET(req)
    expect(res.status).toBe(400)
    const json = await res.json()
    expect(json.ok).toBe(false)
  })

  it("returns 400 with both taskId and requestId", async () => {
    const req = new NextRequest(
      "http://localhost/api/ai-office/agent-runs?taskId=t-1&requestId=r-1&stage=implementation"
    )
    const res = await GET(req)
    expect(res.status).toBe(400)
    const json = await res.json()
    expect(json.ok).toBe(false)
  })

  it("returns 400 with neither taskId nor requestId", async () => {
    const req = new NextRequest(
      "http://localhost/api/ai-office/agent-runs?stage=implementation"
    )
    const res = await GET(req)
    expect(res.status).toBe(400)
    const json = await res.json()
    expect(json.ok).toBe(false)
  })

  it("passes access error through", async () => {
    vi.spyOn(accessModule, "requireAiOfficeApiUser").mockResolvedValue({
      error: Response.json({ ok: false, error: "Unauthorized" }, { status: 401 }),
    })

    const req = new NextRequest(
      "http://localhost/api/ai-office/agent-runs?taskId=t-1&stage=implementation"
    )
    const res = await GET(req)
    expect(res.status).toBe(401)

    vi.spyOn(accessModule, "requireAiOfficeApiUser").mockResolvedValue({
      user: mockUser(),
    })
    vi.spyOn(accessModule, "verifyTaskAccess").mockResolvedValue({
      error: Response.json({ ok: false, error: "Task not found" }, { status: 404 }),
    })

    const res2 = await GET(req)
    expect(res2.status).toBe(404)
  })

  it("returns 200 shape when valid taskId is given", async () => {
    vi.spyOn(accessModule, "requireAiOfficeApiUser").mockResolvedValue({
      user: mockUser(),
    })
    vi.spyOn(accessModule, "verifyTaskAccess").mockResolvedValue({
      task: { id: "t-1", projectId: "p-1" },
      project: { id: "p-1", ownerId: "user-1", key: "P1", name: "P1" },
    } as unknown as TaskAccessResult)

    const mockResult: filesModule.StageAttemptsResult = {
      attempts: [
        {
          id: "run-1",
          attempt: 1,
          status: "completed",
          cli: "claude",
          role: "coder",
          startedAt: "2026-11-24T10:00:00.000Z",
          endedAt: "2026-11-24T10:02:00.000Z",
          durationMs: 120000,
          exitCode: 0,
          errorKind: null,
          reason: null,
          skills: [],
          inputTokens: 100,
          outputTokens: 50,
          cachedTokens: 20,
          costUsd: 0.005,
          files: { prompt: true, outputs: ["final-review.md"], stdout: true, stderr: false },
          events: [],
          summary: {
            files: [{ path: "src/a.ts", status: "modified" }],
            commands: [{ command: "npm test", exitCode: 0 }],
            tests: { passed: 10, failed: 0 },
            failures: [],
            verdict: "approved",
            findings: [],
          },
        },
      ],
      totals: {
        runs: 1,
        inputTokens: 100,
        outputTokens: 50,
        cachedTokens: 20,
        costUsd: 0.005,
      },
    }

    vi.spyOn(filesModule, "listStageAttempts").mockResolvedValue(mockResult)

    const req = new NextRequest(
      "http://localhost/api/ai-office/agent-runs?taskId=t-1&stage=implementation"
    )
    const res = await GET(req)
    expect(res.status).toBe(200)
    const json = await res.json()
    expect(json.ok).toBe(true)
    expect(json.data.attempts.length).toBe(1)
    expect(json.data.attempts[0].summary.verdict).toBe("approved")
    expect(json.data.attempts[0].summary.tests).toEqual({ passed: 10, failed: 0 })
    expect(json.data.totals.runs).toBe(1)
  })

  it("returns 200 shape when valid requestId is given", async () => {
    vi.spyOn(accessModule, "requireAiOfficeApiUser").mockResolvedValue({
      user: mockUser(),
    })
    vi.spyOn(accessModule, "verifyRequestAccess").mockResolvedValue({
      request: { id: "r-1", projectId: "p-1" },
      project: { id: "p-1", ownerId: "user-1", key: "P1", name: "P1" },
    } as unknown as RequestAccessResult)

    const mockResult: filesModule.StageAttemptsResult = {
      attempts: [],
      totals: { runs: 0, inputTokens: 0, outputTokens: 0, cachedTokens: 0, costUsd: null },
    }

    vi.spyOn(filesModule, "listStageAttempts").mockResolvedValue(mockResult)

    const req = new NextRequest(
      "http://localhost/api/ai-office/agent-runs?requestId=r-1&stage=planning"
    )
    const res = await GET(req)
    expect(res.status).toBe(200)
    const json = await res.json()
    expect(json.ok).toBe(true)
    expect(json.data.attempts).toEqual([])
  })
})
