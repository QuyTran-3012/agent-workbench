import { describe, it, expect, vi } from "vitest"
import { NextRequest } from "next/server"
import { POST } from "./route"
import * as accessModule from "@/modules/ai-office-clone/access"
import * as queueModule from "@/modules/ai-office-clone/queue"
import type { SessionUser } from "@/server/auth"
import type { PgBoss } from "pg-boss"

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

describe("POST /api/ai-office-clone/clis/[cli]/check", () => {
  it("returns 400 when CLI name is invalid", async () => {
    vi.spyOn(accessModule, "requireAiOfficeCloneApiUser").mockResolvedValue({
      user: mockUser(),
    })

    const req = new NextRequest("http://localhost/api/ai-office-clone/clis/unknown/check", {
      method: "POST",
      body: JSON.stringify({ kind: "quick" }),
    })

    const res = await POST(req, { params: Promise.resolve({ cli: "unknown" }) })
    expect(res.status).toBe(400)
    const data = await res.json()
    expect(data.code).toBe("INVALID_CLI")
  })

  it("returns 503 when queue manager is unavailable", async () => {
    vi.spyOn(accessModule, "requireAiOfficeCloneApiUser").mockResolvedValue({
      user: mockUser(),
    })

    vi.spyOn(queueModule, "getAiOfficeCloneBoss").mockResolvedValue(null)

    const req = new NextRequest("http://localhost/api/ai-office-clone/clis/claude/check", {
      method: "POST",
      body: JSON.stringify({ kind: "quick" }),
    })

    const res = await POST(req, { params: Promise.resolve({ cli: "claude" }) })
    expect(res.status).toBe(503)
    const data = await res.json()
    expect(data.code).toBe("QUEUE_UNAVAILABLE")
  })

  it("returns 409 when check job is already in progress for that CLI", async () => {
    vi.spyOn(accessModule, "requireAiOfficeCloneApiUser").mockResolvedValue({
      user: mockUser(),
    })

    vi.spyOn(queueModule, "getAiOfficeCloneBoss").mockResolvedValue({} as PgBoss)
    vi.spyOn(queueModule, "enqueueCliCheckJob").mockResolvedValue({
      enqueued: false,
      error: "A quick check for CLI 'claude' is already in progress",
    })

    const req = new NextRequest("http://localhost/api/ai-office-clone/clis/claude/check", {
      method: "POST",
      body: JSON.stringify({ kind: "quick" }),
    })

    const res = await POST(req, { params: Promise.resolve({ cli: "claude" }) })
    expect(res.status).toBe(409)
    const data = await res.json()
    expect(data.code).toBe("CHECK_IN_PROGRESS")
  })

  it("successfully enqueues health check job to worker and returns queued status", async () => {
    vi.spyOn(accessModule, "requireAiOfficeCloneApiUser").mockResolvedValue({
      user: mockUser(),
    })

    vi.spyOn(queueModule, "getAiOfficeCloneBoss").mockResolvedValue({} as PgBoss)
    vi.spyOn(queueModule, "enqueueCliCheckJob").mockResolvedValue({
      enqueued: true,
      jobId: "job-cli-check-123",
    })

    const req = new NextRequest("http://localhost/api/ai-office-clone/clis/codex/check", {
      method: "POST",
      body: JSON.stringify({ kind: "quick" }),
    })

    const res = await POST(req, { params: Promise.resolve({ cli: "codex" }) })
    expect(res.status).toBe(200)
    const data = await res.json()
    expect(data.ok).toBe(true)
    expect(data.data.cli).toBe("codex")
    expect(data.data.kind).toBe("quick")
    expect(data.data.jobId).toBe("job-cli-check-123")
    expect(data.data.status).toBe("queued")
  })
})
