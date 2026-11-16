import { describe, expect, it, vi, beforeEach } from "vitest"
import { NextRequest } from "next/server"
import {
  ConcurrencyVersionError,
  DuplicateProfileError,
} from "@/modules/ai-office-clone/repository"

vi.mock("@/modules/ai-office-clone/access", () => ({
  requireAiOfficeCloneApiUser: vi.fn().mockResolvedValue({
    user: { id: "user-1", email: "admin@example.com", role: "admin" },
  }),
  verifyProjectOwnership: vi.fn().mockResolvedValue({
    project: { id: "prj-1", ownerId: "user-1" },
  }),
}))

vi.mock("@/modules/ai-office-clone/service", () => ({
  listProfilesService: vi.fn(),
  getEffectiveProfilesService: vi.fn(),
  createProfileService: vi.fn(),
  updateProfileService: vi.fn(),
  deleteProfileService: vi.fn(),
  seedProfilesService: vi.fn(),
}))

vi.mock("@/modules/ai-office-clone/repository", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/modules/ai-office-clone/repository")>()
  return {
    ...actual,
    getAgentProfileById: vi.fn().mockResolvedValue({
      id: "prof-1",
      role: "developer",
      stage: "implementation",
      cli: "agy",
      version: 1,
    }),
  }
})

import {
  createProfileService,
  getEffectiveProfilesService,
  seedProfilesService,
  updateProfileService,
} from "@/modules/ai-office-clone/service"
import { GET as listProfilesRoute, POST as createProfileRoute } from "./route"
import { PUT as updateProfileRoute } from "./[id]/route"
import { POST as seedRoute } from "./seed/route"

describe("Roles & Profiles API Routes", () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  describe("GET /api/ai-office-clone/roles", () => {
    it("returns effective profiles and developer/QA conflict warning when ?effective=true", async () => {
      vi.mocked(getEffectiveProfilesService).mockResolvedValueOnce({
        profiles: [
          {
            stage: "implementation",
            role: "developer",
            cli: "agy",
            model: "gemini-3.8-flash-high",
            effort: "high",
            skills: ["shadcn"],
            permissions: {},
            enabled: true,
            source: "global",
            version: 1,
          },
          {
            stage: "verification",
            role: "qa-engineer",
            cli: "agy",
            model: "gemini-3.8-flash-high",
            effort: "medium",
            skills: [],
            permissions: {},
            enabled: true,
            source: "global",
            version: 1,
          },
        ],
        warning: "Developer và QA Engineer đang dùng chung CLI 'agy'. Khuyến nghị tách riêng để đảm bảo tính khách quan khi kiểm thử.",
        projectId: null,
      })

      const req = new NextRequest("http://localhost:3000/api/ai-office-clone/roles?effective=true")
      const res = await listProfilesRoute(req)
      expect(res.status).toBe(200)
      const data = await res.json()
      expect(data.ok).toBe(true)
      expect(data.data.profiles).toHaveLength(2)
      expect(data.data.warning).toContain("Developer và QA Engineer đang dùng chung CLI 'agy'")
    })
  })

  describe("POST /api/ai-office-clone/roles", () => {
    it("creates a new valid profile", async () => {
      vi.mocked(createProfileService).mockResolvedValueOnce({
        id: "prof-new",
        projectId: null,
        stage: "requirements",
        role: "requirement-analyst",
        cli: "claude",
        model: "opus",
        effort: "high",
        skills: ["grilling"],
        permissions: {},
        enabled: true,
        version: 1,
        createdAt: new Date(),
        updatedAt: new Date(),
      })

      const req = new NextRequest("http://localhost:3000/api/ai-office-clone/roles", {
        method: "POST",
        body: JSON.stringify({
          stage: "requirements",
          role: "requirement-analyst",
          cli: "claude",
          model: "opus",
          effort: "high",
        }),
      })

      const res = await createProfileRoute(req)
      expect(res.status).toBe(201)
      const data = await res.json()
      expect(data.ok).toBe(true)
      expect(data.data.id).toBe("prof-new")
    })

    it("rejects assigning a CLI to human approver role with 400 Bad Request", async () => {
      const req = new NextRequest("http://localhost:3000/api/ai-office-clone/roles", {
        method: "POST",
        body: JSON.stringify({
          stage: "approval",
          role: "plan-approver",
          cli: "claude",
        }),
      })

      const res = await createProfileRoute(req)
      expect(res.status).toBe(400)
      const data = await res.json()
      expect(data.ok).toBe(false)
      expect(data.code).toBe("APPROVER_CANNOT_HAVE_CLI")
      expect(data.error).toContain("cannot be assigned a CLI")
    })

    it("returns 409 Conflict when duplicate profile exists for (projectId, stage, role)", async () => {
      vi.mocked(createProfileService).mockRejectedValueOnce(
        new DuplicateProfileError("requirements", "requirement-analyst", null)
      )

      const req = new NextRequest("http://localhost:3000/api/ai-office-clone/roles", {
        method: "POST",
        body: JSON.stringify({
          stage: "requirements",
          role: "requirement-analyst",
          cli: "claude",
        }),
      })

      const res = await createProfileRoute(req)
      expect(res.status).toBe(409)
      const data = await res.json()
      expect(data.ok).toBe(false)
      expect(data.code).toBe("DUPLICATE_PROFILE")
      expect(data.error).toContain("Profile already exists")
    })
  })

  describe("PUT /api/ai-office-clone/roles/[id]", () => {
    it("updates role successfully with matching expectedVersion", async () => {
      vi.mocked(updateProfileService).mockResolvedValueOnce({
        id: "prof-1",
        projectId: null,
        stage: "implementation",
        role: "developer",
        cli: "agy",
        model: "gemini-3.8-flash-high",
        effort: "high",
        skills: ["shadcn"],
        permissions: {},
        enabled: true,
        version: 2,
        createdAt: new Date(),
        updatedAt: new Date(),
      })

      const req = new NextRequest("http://localhost:3000/api/ai-office-clone/roles/prof-1", {
        method: "PUT",
        body: JSON.stringify({
          model: "gemini-3.8-flash-high",
          expectedVersion: 1,
        }),
      })

      const res = await updateProfileRoute(req, {
        params: Promise.resolve({ id: "prof-1" }),
      })

      expect(res.status).toBe(200)
      const data = await res.json()
      expect(data.ok).toBe(true)
      expect(data.data.version).toBe(2)
    })

    it("returns 409 Conflict when two tabs save with the same version (second tab fails)", async () => {
      vi.mocked(updateProfileService).mockRejectedValueOnce(
        new ConcurrencyVersionError("prof-1", 1, "agent profile")
      )

      const req = new NextRequest("http://localhost:3000/api/ai-office-clone/roles/prof-1", {
        method: "PUT",
        body: JSON.stringify({
          model: "gemini-ultra",
          expectedVersion: 1,
        }),
      })

      const res = await updateProfileRoute(req, {
        params: Promise.resolve({ id: "prof-1" }),
      })

      expect(res.status).toBe(409)
      const data = await res.json()
      expect(data.ok).toBe(false)
      expect(data.code).toBe("CONCURRENCY_CONFLICT")
      expect(data.error).toContain("Optimistic concurrency violation")
    })
  })

  describe("POST /api/ai-office-clone/roles/seed", () => {
    it("seeds default profiles successfully", async () => {
      vi.mocked(seedProfilesService).mockResolvedValueOnce([
        {
          id: "prof-1",
          projectId: null,
          stage: "requirements",
          role: "requirement-analyst",
          cli: "claude",
          model: "opus",
          effort: "high",
          skills: [],
          permissions: {},
          enabled: true,
          version: 1,
          createdAt: new Date(),
          updatedAt: new Date(),
        },
        {
          id: "prof-2",
          projectId: null,
          stage: "implementation",
          role: "developer",
          cli: "agy",
          model: "gemini-3.8-flash-high",
          effort: "high",
          skills: [],
          permissions: {},
          enabled: true,
          version: 1,
          createdAt: new Date(),
          updatedAt: new Date(),
        },
      ])

      const req = new NextRequest("http://localhost:3000/api/ai-office-clone/roles/seed", {
        method: "POST",
        body: JSON.stringify({ force: true }),
      })

      const res = await seedRoute(req)
      expect(res.status).toBe(200)
      const data = await res.json()
      expect(data.ok).toBe(true)
      expect(data.data).toHaveLength(2)
      expect(seedProfilesService).toHaveBeenCalledWith("user-1", true)
    })
  })
})
