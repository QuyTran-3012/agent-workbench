import { describe, it, expect, vi } from "vitest"
import {
  requireAiOfficeCloneApiUser,
  verifyProjectOwnership,
} from "./access"
import * as sessionModule from "@/server/session"
import * as userModulesModule from "@/modules/access/user-modules"
import { prisma } from "@/server/db"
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

describe("AI Office Clone Access Control", () => {
  it("rejects unauthenticated (anonymous) requests with 401 Unauthorized", async () => {
    vi.spyOn(sessionModule, "getSessionUser").mockResolvedValue(null)

    const result = await requireAiOfficeCloneApiUser()
    expect(result.error).toBeDefined()
    expect(result.error!.status).toBe(401)
  })

  it("rejects regular users without admin role or module with 403 Forbidden", async () => {
    vi.spyOn(sessionModule, "getSessionUser").mockResolvedValue(
      mockUser({ id: "user-normal", role: "user" })
    )
    vi.spyOn(userModulesModule, "getEnabledModules").mockResolvedValue([])

    const result = await requireAiOfficeCloneApiUser()
    expect(result.error).toBeDefined()
    expect(result.error!.status).toBe(403)
  })

  it("allows admin users with 200", async () => {
    vi.spyOn(sessionModule, "getSessionUser").mockResolvedValue(
      mockUser({ id: "admin-1", role: "admin" })
    )
    vi.spyOn(userModulesModule, "getEnabledModules").mockResolvedValue(["ai-office-clone"])

    const result = await requireAiOfficeCloneApiUser()
    expect(result.error).toBeUndefined()
    expect(result.user?.id).toBe("admin-1")
  })

  it("returns 404 when project does not exist", async () => {
    vi.spyOn(prisma.aiOfficeCloneProject, "findUnique").mockResolvedValue(null)

    const result = await verifyProjectOwnership(
      "proj-nonexistent",
      mockUser({ id: "admin-1", role: "admin" })
    )

    expect(result.error).toBeDefined()
    expect(result.error!.status).toBe(404)
  })

  it("returns 403 when non-admin user is not the project owner", async () => {
    vi.spyOn(prisma.aiOfficeCloneProject, "findUnique").mockResolvedValue({
      id: "proj-1",
      ownerId: "user-owner",
      key: "PROJ",
      name: "Project",
    } as unknown as Awaited<ReturnType<typeof prisma.aiOfficeCloneProject.findUnique>>)

    const result = await verifyProjectOwnership(
      "proj-1",
      mockUser({ id: "user-other", role: "user" })
    )

    expect(result.error).toBeDefined()
    expect(result.error!.status).toBe(403)
  })

  it("allows access when user is the project owner", async () => {
    vi.spyOn(prisma.aiOfficeCloneProject, "findUnique").mockResolvedValue({
      id: "proj-1",
      ownerId: "user-owner",
      key: "PROJ",
      name: "Project",
    } as unknown as Awaited<ReturnType<typeof prisma.aiOfficeCloneProject.findUnique>>)

    const result = await verifyProjectOwnership(
      "proj-1",
      mockUser({ id: "user-owner", role: "user" })
    )

    expect(result.error).toBeUndefined()
    expect(result.project?.id).toBe("proj-1")
  })

  it("allows access when user is admin even if not project owner", async () => {
    vi.spyOn(prisma.aiOfficeCloneProject, "findUnique").mockResolvedValue({
      id: "proj-1",
      ownerId: "user-owner",
      key: "PROJ",
      name: "Project",
    } as unknown as Awaited<ReturnType<typeof prisma.aiOfficeCloneProject.findUnique>>)

    const result = await verifyProjectOwnership(
      "proj-1",
      mockUser({ id: "admin-user", role: "admin" })
    )

    expect(result.error).toBeUndefined()
    expect(result.project?.id).toBe("proj-1")
  })
})
