import { describe, it, expect, vi } from "vitest"
import { NextRequest } from "next/server"
import { GET } from "./route"
import * as accessModule from "@/modules/ai-office-clone/access"
import * as sseStreamModule from "@/modules/ai-office-clone/sse-stream"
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

describe("GET /api/ai-office-clone/events", () => {
  it("returns 400 when projectId parameter is missing", async () => {
    vi.spyOn(accessModule, "requireAiOfficeCloneApiUser").mockResolvedValue({
      user: mockUser({ id: "admin-1", role: "admin" }),
    })

    const req = new NextRequest("http://localhost/api/ai-office-clone/events")
    const res = await GET(req)
    expect(res.status).toBe(400)
  })

  it("returns 403 when user is not owner of the project", async () => {
    vi.spyOn(accessModule, "requireAiOfficeCloneApiUser").mockResolvedValue({
      user: mockUser({ id: "user-1", role: "user" }),
    })
    vi.spyOn(accessModule, "verifyProjectOwnership").mockResolvedValue({
      error: Response.json({ ok: false, error: "Forbidden" }, { status: 403 }),
    })

    const req = new NextRequest("http://localhost/api/ai-office-clone/events?projectId=p-1")
    const res = await GET(req)
    expect(res.status).toBe(403)
  })

  it("returns SSE stream when authorized", async () => {
    vi.spyOn(accessModule, "requireAiOfficeCloneApiUser").mockResolvedValue({
      user: mockUser({ id: "admin-1", role: "admin" }),
    })
    vi.spyOn(accessModule, "verifyProjectOwnership").mockResolvedValue({
      project: { id: "p-1", ownerId: "admin-1", key: "P1", name: "Project 1" },
    })
    vi.spyOn(sseStreamModule, "createAiOfficeCloneSSEStream").mockReturnValue(
      new Response("event-stream-data", {
        status: 200,
        headers: { "Content-Type": "text/event-stream" },
      })
    )

    const req = new NextRequest("http://localhost/api/ai-office-clone/events?projectId=p-1", {
      headers: { "last-event-id": "55" },
    })
    const res = await GET(req)
    expect(res.status).toBe(200)
    expect(res.headers.get("Content-Type")).toBe("text/event-stream")
    expect(sseStreamModule.createAiOfficeCloneSSEStream).toHaveBeenCalledWith(
      expect.objectContaining({
        projectId: "p-1",
        lastEventId: "55",
      })
    )
  })
})
