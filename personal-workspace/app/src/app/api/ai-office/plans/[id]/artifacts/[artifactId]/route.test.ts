import { describe, it, expect, vi, beforeEach } from "vitest"
import { GET } from "./route"
import { NextRequest } from "next/server"
import * as accessModule from "@/modules/ai-office/access"
import * as artifactsModule from "@/modules/ai-office/artifacts"
import { prisma } from "@/server/db"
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

vi.mock("@/modules/ai-office/access")
vi.mock("@/modules/ai-office/artifacts")
vi.mock("@/server/db", () => ({
  prisma: {
    aiOfficeArtifact: {
      findUnique: vi.fn(),
    },
  },
}))

describe("GET /api/ai-office/plans/[id]/artifacts/[artifactId]", () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it("returns 404 if artifact does not exist or belongs to another plan", async () => {
    vi.mocked(accessModule.requireAiOfficeApiUser).mockResolvedValueOnce({
      user: mockUser({ id: "user-1" }),
    })
    vi.mocked(accessModule.verifyPlanAccess).mockResolvedValueOnce({
      plan: { id: "plan-1" },
      project: { id: "proj-1" },
    } as unknown as Awaited<ReturnType<typeof accessModule.verifyPlanAccess>>)
    vi.mocked(prisma.aiOfficeArtifact.findUnique).mockResolvedValueOnce(null)

    const req = new NextRequest("http://localhost/api/ai-office/plans/plan-1/artifacts/art-1")
    const res = await GET(req, { params: Promise.resolve({ id: "plan-1", artifactId: "art-1" }) })
    expect(res.status).toBe(404)
  })

  it("reads artifact safely and returns content", async () => {
    vi.mocked(accessModule.requireAiOfficeApiUser).mockResolvedValueOnce({
      user: mockUser({ id: "user-1" }),
    })
    vi.mocked(accessModule.verifyPlanAccess).mockResolvedValueOnce({
      plan: { id: "plan-1" },
      project: { id: "proj-1" },
    } as unknown as Awaited<ReturnType<typeof accessModule.verifyPlanAccess>>)

    vi.mocked(prisma.aiOfficeArtifact.findUnique).mockResolvedValueOnce({
      id: "art-1",
      planId: "plan-1",
      type: "text/markdown",
      path: "/data/plans/PLAN-001/requirements.md",
      sha256: "abcdef",
      version: 1,
    } as unknown as Awaited<ReturnType<typeof prisma.aiOfficeArtifact.findUnique>>)

    vi.mocked(artifactsModule.readArtifact).mockResolvedValueOnce({
      content: "# Requirements",
      sha256: "abcdef",
      sizeBytes: 14,
    })

    const req = new NextRequest("http://localhost/api/ai-office/plans/plan-1/artifacts/art-1")
    const res = await GET(req, { params: Promise.resolve({ id: "plan-1", artifactId: "art-1" }) })
    expect(res.status).toBe(200)
    const json = await res.json()
    expect(json.ok).toBe(true)
    expect(json.data.content).toBe("# Requirements")
  })

  it("resolves a task artifact's relative path against the artifacts root", async () => {
    vi.mocked(accessModule.requireAiOfficeApiUser).mockResolvedValueOnce({
      user: mockUser({ id: "user-1" }),
    })
    vi.mocked(accessModule.verifyPlanAccess).mockResolvedValueOnce({
      plan: { id: "plan-1" },
      project: { id: "proj-1" },
    } as unknown as Awaited<ReturnType<typeof accessModule.verifyPlanAccess>>)
    vi.mocked(prisma.aiOfficeArtifact.findUnique).mockResolvedValueOnce({
      id: "art-2",
      planId: "plan-1",
      type: "json",
      path: "task-1/run-1/out/git-receipt.json",
      sha256: "abc",
      version: 1,
    } as unknown as Awaited<ReturnType<typeof prisma.aiOfficeArtifact.findUnique>>)
    vi.mocked(artifactsModule.readArtifact).mockResolvedValueOnce({ content: "{}", sha256: "abc", sizeBytes: 2 })

    const req = new NextRequest("http://localhost/api/ai-office/plans/plan-1/artifacts/art-2")
    const res = await GET(req, { params: Promise.resolve({ id: "plan-1", artifactId: "art-2" }) })
    expect(res.status).toBe(200)
    expect(artifactsModule.readArtifact).toHaveBeenCalledWith(
      artifactsModule.DEFAULT_ARTIFACTS_ROOT,
      "task-1/run-1/out/git-receipt.json",
      "abc"
    )
  })

  it("rejects path traversal attempts with 400", async () => {
    vi.mocked(accessModule.requireAiOfficeApiUser).mockResolvedValueOnce({
      user: mockUser({ id: "user-1" }),
    })
    vi.mocked(accessModule.verifyPlanAccess).mockResolvedValueOnce({
      plan: { id: "plan-1" },
      project: { id: "proj-1" },
    } as unknown as Awaited<ReturnType<typeof accessModule.verifyPlanAccess>>)

    vi.mocked(prisma.aiOfficeArtifact.findUnique).mockResolvedValueOnce({
      id: "art-1",
      planId: "plan-1",
      path: "../secret.txt",
    } as unknown as Awaited<ReturnType<typeof prisma.aiOfficeArtifact.findUnique>>)

    vi.mocked(artifactsModule.readArtifact).mockRejectedValueOnce(
      new artifactsModule.ArtifactPathTraversalError("../secret.txt")
    )

    const req = new NextRequest("http://localhost/api/ai-office/plans/plan-1/artifacts/art-1")
    const res = await GET(req, { params: Promise.resolve({ id: "plan-1", artifactId: "art-1" }) })
    expect(res.status).toBe(400)
    const json = await res.json()
    expect(json.code).toBe("PATH_TRAVERSAL_REJECTED")
  })
})
