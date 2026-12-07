import { describe, expect, it } from "vitest"
import {
  DeployConfigSchema,
  ProjectUpdateSchema,
  isValidGitBranch,
  validateProtectedBranches,
  validateRepoRoot,
} from "./projects"

describe("projects validation module", () => {
  describe("validateRepoRoot", () => {
    it("accepts valid absolute Windows paths", () => {
      expect(() => validateRepoRoot("D:\\Claude-storage")).not.toThrow()
      expect(() => validateRepoRoot("C:/Projects/personal-workspace")).not.toThrow()
    })

    it("accepts valid absolute Unix paths", () => {
      expect(() => validateRepoRoot("/home/user/repo")).not.toThrow()
    })

    it("rejects empty or relative paths", () => {
      expect(() => validateRepoRoot("")).toThrow(/required/)
      expect(() => validateRepoRoot("   ")).toThrow(/required/)
      expect(() => validateRepoRoot("relative/path")).toThrow(/must be an absolute/)
      expect(() => validateRepoRoot("./subfolder")).toThrow(/must be an absolute/)
    })

    it("rejects paths with null bytes", () => {
      expect(() => validateRepoRoot("D:\\repo\0injected")).toThrow(/null bytes/)
    })
  })

  describe("isValidGitBranch", () => {
    it("accepts valid branch names", () => {
      expect(isValidGitBranch("main")).toBe(true)
      expect(isValidGitBranch("release/v1.0")).toBe(true)
      expect(isValidGitBranch("feature-123_test")).toBe(true)
    })

    it("rejects invalid branch names", () => {
      expect(isValidGitBranch("")).toBe(false)
      expect(isValidGitBranch("/leading-slash")).toBe(false)
      expect(isValidGitBranch("trailing-slash/")).toBe(false)
      expect(isValidGitBranch("two//slashes")).toBe(false)
      expect(isValidGitBranch("branch..lock")).toBe(false)
    })
  })

  describe("validateProtectedBranches", () => {
    it("ensures defaultBranch is included and branches are unique", () => {
      const branches = validateProtectedBranches(["release", "staging"], "main")
      expect(branches).toContain("main")
      expect(branches).toContain("release")
      expect(branches).toContain("staging")
      expect(new Set(branches).size).toBe(branches.length)
    })

    it("works with defaultBranch different from main (e.g. develop, production)", () => {
      const branches = validateProtectedBranches(["feature/login", "hotfix"], "develop")
      expect(branches).toContain("develop")
      expect(branches).toContain("feature/login")
      expect(branches).toContain("hotfix")
      expect(branches).not.toContain("main")
    })

    it("throws when defaultBranch name is invalid", () => {
      expect(() => validateProtectedBranches(["main"], "")).toThrow(/Default branch name '' is invalid/)
      expect(() => validateProtectedBranches(["main"], "invalid//branch")).toThrow(/Default branch name 'invalid\/\/branch' is invalid/)
      expect(() => validateProtectedBranches(["main"], "bad..branch")).toThrow(/Default branch name 'bad\.\.branch' is invalid/)
    })

    it("throws on empty or invalid branch list", () => {
      expect(() => validateProtectedBranches([], "main")).toThrow(/empty/)
      expect(() => validateProtectedBranches(["valid", "invalid branch with space"], "main")).toThrow(/invalid/)
      expect(() => validateProtectedBranches(["valid", "/leading-slash"], "main")).toThrow(/invalid/)
    })
  })

  describe("DeployConfigSchema", () => {
    it("stores data arrays and strings without executing", () => {
      const valid = {
        staging: ["docker", "compose", "up", "-d"],
        production: ["npm", "run", "deploy"],
        rollback: ["docker", "compose", "down"],
        description: "Local dev container deployment",
      }
      const parsed = DeployConfigSchema.parse(valid)
      expect(parsed?.staging).toEqual(["docker", "compose", "up", "-d"])
      expect(parsed?.production).toEqual(["npm", "run", "deploy"])
    })

    it("accepts the shared branch and the deploy block, and rejects bad values", () => {
      const ok = DeployConfigSchema.parse({
        integrationBranch: "mekong-contractors",
        deploy: { composeFile: "docker-compose.app.yml", projectName: "mekong-contractors-app", appDir: "app", port: 3200 },
      })
      expect(ok?.integrationBranch).toBe("mekong-contractors")
      expect(ok?.deploy?.port).toBe(3200)
      expect(() => DeployConfigSchema.parse({ integrationBranch: "bad branch name" })).toThrow()
      expect(() => DeployConfigSchema.parse({ deploy: { composeFile: "x.yml" } })).toThrow()
      expect(() => DeployConfigSchema.parse({ deploy: { composeFile: "x.yml", projectName: "p", port: 70000 } })).toThrow()
      expect(() => DeployConfigSchema.parse({ deploy: { composeFile: "x.yml", projectName: "p", extra: 1 } })).toThrow()
    })

    it("allows null or undefined deployConfig", () => {
      expect(DeployConfigSchema.parse(null)).toBeNull()
      expect(DeployConfigSchema.parse(undefined)).toBeUndefined()
    })
  })

  describe("ProjectUpdateSchema", () => {
    it("requires expectedVersion for optimistic concurrency locking", () => {
      const result = ProjectUpdateSchema.safeParse({
        name: "Updated Name",
      })
      expect(result.success).toBe(false)

      const withVersion = ProjectUpdateSchema.safeParse({
        name: "Updated Name",
        expectedVersion: 1,
      })
      expect(withVersion.success).toBe(true)
    })

    it("rejects invalid branch names in defaultBranch and protectedBranches", () => {
      const invalidDefault = ProjectUpdateSchema.safeParse({
        defaultBranch: "bad..branch",
        expectedVersion: 1,
      })
      expect(invalidDefault.success).toBe(false)

      const invalidProtected = ProjectUpdateSchema.safeParse({
        protectedBranches: ["main", "invalid branch name"],
        expectedVersion: 1,
      })
      expect(invalidProtected.success).toBe(false)

      const validUpdate = ProjectUpdateSchema.safeParse({
        defaultBranch: "develop",
        protectedBranches: ["develop", "staging"],
        expectedVersion: 1,
      })
      expect(validUpdate.success).toBe(true)
    })
  })
})
