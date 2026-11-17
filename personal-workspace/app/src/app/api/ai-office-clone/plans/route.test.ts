import { describe, it, expect, vi, beforeEach } from "vitest"
import { GET } from "./route"
import { NextRequest } from "next/server"
import * as accessModule from "@/modules/ai-office-clone/access"
import * as serviceModule from "@/modules/ai-office-clone/service"
import type { SessionUser } from "@/server/auth"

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

vi.mock("@/modules/ai-office-clone/access")
vi.mock("@/modules/ai-office-clone/service")

describe("GET /api/ai-office-clone/plans", () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it("returns 400 if neither projectId nor requestId is provided", async () => {
    vi.mocked(accessModule.requireAiOfficeCloneApiUser).mockResolvedValueOnce({
      user: mockUser({ id: "user-1" }),
    })

    const req = new NextRequest("http://localhost/api/ai-office-clone/plans")
    const res = await GET(req)
    expect(res.status).toBe(400)
    const json = await res.json()
    expect(json.code).toBe("MISSING_FILTER")
  })

  it("lists plans for valid projectId", async () => {
    vi.mocked(accessModule.requireAiOfficeCloneApiUser).mockResolvedValueOnce({
      user: mockUser({ id: "user-1" }),
    })
    vi.mocked(accessModule.verifyProjectOwnership).mockResolvedValueOnce({
      project: { id: "proj-1", ownerId: "user-1", key: "proj-1", name: "Project 1" },
    })
    vi.mocked(serviceModule.listPlansService).mockResolvedValueOnce([
      {
        id: "plan-1",
        requestId: "req-1",
        planVersion: 1,
        digest: "abc",
        status: "active",
      },
    ] as unknown as Awaited<ReturnType<typeof serviceModule.listPlansService>>)

    const req = new NextRequest("http://localhost/api/ai-office-clone/plans?projectId=proj-1")
    const res = await GET(req)
    expect(res.status).toBe(200)
    const json = await res.json()
    expect(json.ok).toBe(true)
    expect(json.data).toHaveLength(1)
  })
})
