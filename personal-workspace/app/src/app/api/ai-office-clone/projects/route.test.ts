import { describe, expect, it, vi, beforeEach } from "vitest"
import { NextRequest } from "next/server"
import { ConcurrencyVersionError } from "@/modules/ai-office-clone/repository"

vi.mock("@/modules/ai-office-clone/access", () => ({
  requireAiOfficeCloneApiUser: vi.fn().mockResolvedValue({
    user: { id: "user-1", email: "admin@example.com", role: "admin" },
  }),
  verifyProjectOwnership: vi.fn().mockResolvedValue({
    project: { id: "prj-1", ownerId: "user-1" },
  }),
}))

vi.mock("@/modules/ai-office-clone/service", () => ({
  listProjectsService: vi.fn(),
  createProjectService: vi.fn(),
  getProjectService: vi.fn(),
  updateProjectService: vi.fn(),
  deleteProjectService: vi.fn(),
}))

import {
  createProjectService,
  deleteProjectService,
  listProjectsService,
  updateProjectService,
} from "@/modules/ai-office-clone/service"
import { GET as listProjectsRoute, POST as createProjectRoute } from "./route"
import {
  DELETE as deleteProjectRoute,
  PUT as updateProjectRoute,
} from "./[id]/route"

describe("Projects API Routes", () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  describe("GET /api/ai-office-clone/projects", () => {
    it("returns list of projects", async () => {
      vi.mocked(listProjectsService).mockResolvedValueOnce([
        {
          id: "prj-1",
          key: "prj-1",
          name: "Project 1",
          repoRoot: "D:\\Claude-storage",
          defaultBranch: "main",
          protectedBranches: ["main"],
          concurrencyLimit: 1,
          deployConfig: null,
          ownerId: "user-1",
          version: 1,
          createdAt: new Date(),
          updatedAt: new Date(),
        },
      ])

      const res = await listProjectsRoute()
      expect(res.status).toBe(200)
      const data = await res.json()
      expect(data.ok).toBe(true)
      expect(data.data).toHaveLength(1)
      expect(data.data[0].key).toBe("prj-1")
    })
  })

  describe("POST /api/ai-office-clone/projects", () => {
    it("creates a new project with valid data", async () => {
      vi.mocked(createProjectService).mockResolvedValueOnce({
        id: "prj-new",
        key: "new-proj",
        name: "New Project",
        repoRoot: "D:\\Claude-storage",
        defaultBranch: "main",
        protectedBranches: ["main"],
        concurrencyLimit: 1,
        deployConfig: null,
        ownerId: "user-1",
        version: 1,
        createdAt: new Date(),
        updatedAt: new Date(),
      })

      const req = new NextRequest("http://localhost:3000/api/ai-office-clone/projects", {
        method: "POST",
        body: JSON.stringify({
          key: "new-proj",
          name: "New Project",
          repoRoot: "D:\\Claude-storage",
          defaultBranch: "main",
          protectedBranches: ["main"],
          concurrencyLimit: 1,
        }),
      })

      const res = await createProjectRoute(req)
      expect(res.status).toBe(201)
      const data = await res.json()
      expect(data.ok).toBe(true)
      expect(data.data.key).toBe("new-proj")
    })

    it("rejects invalid relative repoRoot path with 400", async () => {
      const req = new NextRequest("http://localhost:3000/api/ai-office-clone/projects", {
        method: "POST",
        body: JSON.stringify({
          key: "bad-proj",
          name: "Bad Project",
          repoRoot: "relative/path/not/allowed",
        }),
      })

      const res = await createProjectRoute(req)
      expect(res.status).toBe(400)
      const data = await res.json()
      expect(data.ok).toBe(false)
      expect(data.error).toContain("must be an absolute")
    })

    it("creates a new project with non-main defaultBranch (e.g. develop)", async () => {
      vi.mocked(createProjectService).mockResolvedValueOnce({
        id: "prj-dev",
        key: "dev-proj",
        name: "Dev Project",
        repoRoot: "D:\\Claude-storage",
        defaultBranch: "develop",
        protectedBranches: ["develop", "staging"],
        concurrencyLimit: 1,
        deployConfig: null,
        ownerId: "user-1",
        version: 1,
        createdAt: new Date(),
        updatedAt: new Date(),
      })

      const req = new NextRequest("http://localhost:3000/api/ai-office-clone/projects", {
        method: "POST",
        body: JSON.stringify({
          key: "dev-proj",
          name: "Dev Project",
          repoRoot: "D:\\Claude-storage",
          defaultBranch: "develop",
          protectedBranches: ["staging"],
          concurrencyLimit: 1,
        }),
      })

      const res = await createProjectRoute(req)
      expect(res.status).toBe(201)
      const data = await res.json()
      expect(data.ok).toBe(true)
      expect(data.data.defaultBranch).toBe("develop")
    })
  })

  describe("PUT /api/ai-office-clone/projects/[id]", () => {
    it("updates project successfully with matching expectedVersion", async () => {
      vi.mocked(updateProjectService).mockResolvedValueOnce({
        id: "prj-1",
        key: "prj-1",
        name: "Updated Project",
        repoRoot: "D:\\Claude-storage",
        defaultBranch: "main",
        protectedBranches: ["main"],
        concurrencyLimit: 2,
        deployConfig: null,
        ownerId: "user-1",
        version: 2,
        createdAt: new Date(),
        updatedAt: new Date(),
      })

      const req = new NextRequest("http://localhost:3000/api/ai-office-clone/projects/prj-1", {
        method: "PUT",
        body: JSON.stringify({
          name: "Updated Project",
          concurrencyLimit: 2,
          expectedVersion: 1,
        }),
      })

      const res = await updateProjectRoute(req, {
        params: Promise.resolve({ id: "prj-1" }),
      })

      expect(res.status).toBe(200)
      const data = await res.json()
      expect(data.ok).toBe(true)
      expect(data.data.version).toBe(2)
    })

    it("returns 409 Conflict when expectedVersion is outdated (simulating two concurrent tabs)", async () => {
      vi.mocked(updateProjectService).mockRejectedValueOnce(
        new ConcurrencyVersionError("prj-1", 1, "project")
      )

      const req = new NextRequest("http://localhost:3000/api/ai-office-clone/projects/prj-1", {
        method: "PUT",
        body: JSON.stringify({
          name: "Second Tab Update",
          expectedVersion: 1,
        }),
      })

      const res = await updateProjectRoute(req, {
        params: Promise.resolve({ id: "prj-1" }),
      })

      expect(res.status).toBe(409)
      const data = await res.json()
      expect(data.ok).toBe(false)
      expect(data.code).toBe("CONCURRENCY_CONFLICT")
      expect(data.error).toContain("Optimistic concurrency violation")
    })

    it("rejects invalid branch name in PUT payload with 400", async () => {
      const req = new NextRequest("http://localhost:3000/api/ai-office-clone/projects/prj-1", {
        method: "PUT",
        body: JSON.stringify({
          defaultBranch: "bad..branch",
          expectedVersion: 1,
        }),
      })

      const res = await updateProjectRoute(req, {
        params: Promise.resolve({ id: "prj-1" }),
      })

      expect(res.status).toBe(400)
      const data = await res.json()
      expect(data.ok).toBe(false)
      expect(data.code).toBe("VALIDATION_ERROR")
    })
  })

  describe("DELETE /api/ai-office-clone/projects/[id]", () => {
    it("deletes project successfully", async () => {
      vi.mocked(deleteProjectService).mockResolvedValueOnce({
        id: "prj-1",
        key: "prj-1",
        name: "Project 1",
        repoRoot: "D:\\Claude-storage",
        defaultBranch: "main",
        protectedBranches: ["main"],
        concurrencyLimit: 1,
        deployConfig: null,
        ownerId: "user-1",
        version: 1,
        createdAt: new Date(),
        updatedAt: new Date(),
      })

      const req = new NextRequest("http://localhost:3000/api/ai-office-clone/projects/prj-1", {
        method: "DELETE",
      })

      const res = await deleteProjectRoute(req, {
        params: Promise.resolve({ id: "prj-1" }),
      })

      expect(res.status).toBe(200)
      const data = await res.json()
      expect(data.ok).toBe(true)
    })
  })
})
