import { describe, expect, it, vi, beforeEach } from "vitest"
import { NextRequest } from "next/server"

vi.mock("@/modules/ai-office/access", () => ({
  requireAiOfficeApiUser: vi.fn(),
  verifyProjectOwnership: vi.fn(),
}))
vi.mock("@/modules/ai-office/project-memory-review", () => ({
  getMemoryOverview: vi.fn(),
}))
vi.mock("@/modules/ai-office/project-memory-review-deps", () => ({
  createReviewDeps: vi.fn(() => ({})),
}))

import { requireAiOfficeApiUser, verifyProjectOwnership } from "@/modules/ai-office/access"
import { getMemoryOverview } from "@/modules/ai-office/project-memory-review"
import { GET } from "./route"

const params = (id: string) => ({ params: Promise.resolve({ id }) })
const req = () => new NextRequest("http://localhost/api/ai-office/projects/p1/memory")

describe("GET /api/ai-office/projects/[id]/memory", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(requireAiOfficeApiUser).mockResolvedValue({
      user: { id: "u1", role: "admin" },
    } as never)
    vi.mocked(verifyProjectOwnership).mockResolvedValue({ project: { id: "p1", key: "k" } } as never)
  })

  it("401 without session", async () => {
    vi.mocked(requireAiOfficeApiUser).mockResolvedValue({
      error: Response.json({ ok: false }, { status: 401 }),
    } as never)
    expect((await GET(req(), params("p1"))).status).toBe(401)
    expect(getMemoryOverview).not.toHaveBeenCalled()
  })

  it("403 for a non-owner non-admin", async () => {
    vi.mocked(verifyProjectOwnership).mockResolvedValue({
      error: Response.json({ ok: false }, { status: 403 }),
    } as never)
    expect((await GET(req(), params("p1"))).status).toBe(403)
    expect(getMemoryOverview).not.toHaveBeenCalled()
  })

  it("404 for unknown project", async () => {
    vi.mocked(verifyProjectOwnership).mockResolvedValue({
      error: Response.json({ ok: false }, { status: 404 }),
    } as never)
    expect((await GET(req(), params("nope"))).status).toBe(404)
  })

  it("returns the overview for the path project", async () => {
    vi.mocked(getMemoryOverview).mockResolvedValue({ indexDigest: "d", accepted: [], candidates: [], candidateTotal: 0, truncated: false })
    const res = await GET(req(), params("p1"))
    expect(res.status).toBe(200)
    expect((await res.json()).overview.indexDigest).toBe("d")
    expect(vi.mocked(getMemoryOverview).mock.calls[0][0]).toBe("p1")
  })

  it("500 returns a generic message", async () => {
    vi.mocked(getMemoryOverview).mockRejectedValue(new Error("secret sk-abcdefghijklmnopqrstuvwxyz leak"))
    const res = await GET(req(), params("p1"))
    expect(res.status).toBe(500)
    expect(JSON.stringify(await res.json())).not.toContain("sk-")
  })
})
