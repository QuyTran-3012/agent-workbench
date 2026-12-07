import { describe, expect, it, vi, beforeEach } from "vitest"
import { NextRequest } from "next/server"

vi.mock("@/modules/ai-office/access", () => ({
  requireAiOfficeApiUser: vi.fn(),
  verifyProjectOwnership: vi.fn(),
}))
vi.mock("@/modules/ai-office/project-memory-review", async () => {
  const actual = await vi.importActual<typeof import("@/modules/ai-office/project-memory-review")>(
    "@/modules/ai-office/project-memory-review"
  )
  return { isSafeSlug: actual.isSafeSlug, reviewCandidate: vi.fn(), withdrawPatch: vi.fn() }
})
vi.mock("@/modules/ai-office/project-memory-review-deps", () => ({
  createReviewDeps: vi.fn(() => ({})),
}))

import { requireAiOfficeApiUser, verifyProjectOwnership } from "@/modules/ai-office/access"
import { reviewCandidate, withdrawPatch } from "@/modules/ai-office/project-memory-review"
import { POST } from "./route"

const DIGEST = "a".repeat(64)
const params = (id: string) => ({ params: Promise.resolve({ id }) })
const post = (body: unknown) =>
  new NextRequest("http://localhost/api/ai-office/projects/p1/memory/review", {
    method: "POST",
    body: typeof body === "string" ? body : JSON.stringify(body),
  })
const good = { candidateId: "c1", decision: "accept", expectedIndexDigest: DIGEST }

describe("POST /api/ai-office/projects/[id]/memory/review", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(requireAiOfficeApiUser).mockResolvedValue({ user: { id: "session-user", role: "admin" } } as never)
    vi.mocked(verifyProjectOwnership).mockResolvedValue({ project: { id: "p1", key: "k" } } as never)
    vi.mocked(reviewCandidate).mockResolvedValue({ outcome: "patch_created", patchArtifactId: "patch-c1" })
  })

  it("401 without session", async () => {
    vi.mocked(requireAiOfficeApiUser).mockResolvedValue({ error: Response.json({}, { status: 401 }) } as never)
    expect((await POST(post(good), params("p1"))).status).toBe(401)
    expect(reviewCandidate).not.toHaveBeenCalled()
  })

  it("403 for a non-owner non-admin", async () => {
    vi.mocked(verifyProjectOwnership).mockResolvedValue({ error: Response.json({}, { status: 403 }) } as never)
    expect((await POST(post(good), params("p1"))).status).toBe(403)
    expect(reviewCandidate).not.toHaveBeenCalled()
  })

  it("404 for unknown project", async () => {
    vi.mocked(verifyProjectOwnership).mockResolvedValue({ error: Response.json({}, { status: 404 }) } as never)
    expect((await POST(post(good), params("nope"))).status).toBe(404)
    expect(reviewCandidate).not.toHaveBeenCalled()
  })

  it("404 when the candidate belongs to another project or is unknown", async () => {
    vi.mocked(reviewCandidate).mockResolvedValue({ outcome: "not_found" })
    expect((await POST(post(good), params("p1"))).status).toBe(404)
  })

  it("body projectId is ignored, only the path id counts", async () => {
    await POST(post({ ...good, projectId: "other" }), params("p1"))
    expect(vi.mocked(verifyProjectOwnership).mock.calls[0][0]).toBe("p1")
    expect(vi.mocked(reviewCandidate).mock.calls[0][0].projectId).toBe("p1")
  })

  it("POST with forged actor or status in body still records the session user", async () => {
    await POST(post({ ...good, actorId: "forged", reviewer: "forged", status: "accepted" }), params("p1"))
    const arg = vi.mocked(reviewCandidate).mock.calls[0][0] as Record<string, unknown>
    expect(arg.actorId).toBe("session-user")
    expect(JSON.stringify(arg)).not.toContain("forged")
  })

  it("409 on conflict and digest mismatch", async () => {
    vi.mocked(reviewCandidate).mockResolvedValue({ outcome: "conflict" })
    const res = await POST(post(good), params("p1"))
    expect(res.status).toBe(409)
    expect((await res.json()).outcome).toBe("conflict")
  })

  it("422 on quarantined", async () => {
    vi.mocked(reviewCandidate).mockResolvedValue({ outcome: "quarantined" })
    expect((await POST(post(good), params("p1"))).status).toBe(422)
  })

  it("idempotent replay returns 200 duplicate with the same artifact id", async () => {
    vi.mocked(reviewCandidate).mockResolvedValue({ outcome: "duplicate", patchArtifactId: "patch-c1" })
    const res = await POST(post(good), params("p1"))
    expect(res.status).toBe(200)
    expect(await res.json()).toMatchObject({ outcome: "duplicate", patchArtifactId: "patch-c1" })
  })

  it("400 on invalid body, unsafe candidate id or malformed digest", async () => {
    expect((await POST(post("not json"), params("p1"))).status).toBe(400)
    expect((await POST(post({ ...good, candidateId: "../x" }), params("p1"))).status).toBe(400)
    expect((await POST(post({ ...good, expectedIndexDigest: "short" }), params("p1"))).status).toBe(400)
    expect((await POST(post({ ...good, decision: "maybe" }), params("p1"))).status).toBe(400)
    expect(reviewCandidate).not.toHaveBeenCalled()
  })

  it("500 never leaks error text or secrets", async () => {
    vi.mocked(reviewCandidate).mockRejectedValue(new Error("boom sk-abcdefghijklmnopqrstuvwxyz"))
    const res = await POST(post(good), params("p1"))
    expect(res.status).toBe(500)
    expect(JSON.stringify(await res.json())).not.toMatch(/sk-|boom/)
  })

  it("withdraw uses the session actor and path project, maps conflict to 409", async () => {
    vi.mocked(withdrawPatch).mockResolvedValue({ outcome: "withdrawn" })
    const res = await POST(post({ candidateId: "c1", decision: "withdraw", actorId: "forged" }), params("p1"))
    expect(res.status).toBe(200)
    expect(vi.mocked(withdrawPatch).mock.calls[0][0]).toEqual({ projectId: "p1", candidateId: "c1", actorId: "session-user" })
    expect(reviewCandidate).not.toHaveBeenCalled()
    vi.mocked(withdrawPatch).mockResolvedValue({ outcome: "conflict" })
    expect((await POST(post({ candidateId: "c1", decision: "withdraw" }), params("p1"))).status).toBe(409)
    expect((await POST(post({ candidateId: "../x", decision: "withdraw" }), params("p1"))).status).toBe(400)
  })
})
