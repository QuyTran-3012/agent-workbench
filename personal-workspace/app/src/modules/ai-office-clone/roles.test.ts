import { describe, expect, it } from "vitest"
import {
  AgentProfileUpdateSchema,
  ApproverRoleCannotHaveCliError,
  assertNonApproverCli,
  checkDeveloperQaCliConflict,
  isApproverRole,
  resolveEffectiveProfiles,
} from "./roles"
import { loadSeedProfilesFromYaml } from "./roles-seed"

describe("roles and profiles module", () => {
  describe("isApproverRole & assertNonApproverCli", () => {
    it("identifies approver roles correctly", () => {
      expect(isApproverRole("plan-approver")).toBe(true)
      expect(isApproverRole("design-approver")).toBe(true)
      expect(isApproverRole("deploy-approver")).toBe(true)
      expect(isApproverRole("approver")).toBe(true)
      expect(isApproverRole("human-approver")).toBe(true)
      expect(isApproverRole("developer")).toBe(false)
      expect(isApproverRole("qa-engineer")).toBe(false)
    })

    it("rejects assigning a CLI to human approver role", () => {
      expect(() => assertNonApproverCli("plan-approver", "claude")).toThrow(
        ApproverRoleCannotHaveCliError
      )
      expect(() => assertNonApproverCli("design-approver", "agy")).toThrow(
        ApproverRoleCannotHaveCliError
      )
      expect(() => assertNonApproverCli("deploy-approver", "codex")).toThrow(
        ApproverRoleCannotHaveCliError
      )
    })

    it("allows non-approver roles to have a CLI", () => {
      expect(() => assertNonApproverCli("developer", "agy")).not.toThrow()
      expect(() => assertNonApproverCli("qa-engineer", "codex")).not.toThrow()
      expect(() => assertNonApproverCli("requirement-analyst", "claude")).not.toThrow()
    })

    it("allows approver role when CLI is null or empty", () => {
      expect(() => assertNonApproverCli("plan-approver", null)).not.toThrow()
      expect(() => assertNonApproverCli("plan-approver", "")).not.toThrow()
    })
  })

  describe("checkDeveloperQaCliConflict", () => {
    it("returns warning when developer and qa-engineer share the same CLI", () => {
      const profiles = [
        { stage: "implementation", role: "developer", cli: "agy" },
        { stage: "verification", role: "qa-engineer", cli: "agy" },
      ]
      const warning = checkDeveloperQaCliConflict(profiles)
      expect(warning).not.toBeNull()
      expect(warning).toContain("Developer và QA Engineer đang dùng chung CLI 'agy'")
    })

    it("returns null when developer and qa-engineer use different CLIs", () => {
      const profiles = [
        { stage: "implementation", role: "developer", cli: "agy" },
        { stage: "verification", role: "qa-engineer", cli: "codex" },
      ]
      const warning = checkDeveloperQaCliConflict(profiles)
      expect(warning).toBeNull()
    })
  })

  describe("resolveEffectiveProfiles", () => {
    it("overrides global profile with project profile for matching (stage, role)", () => {
      const globalProfiles = [
        {
          stage: "implementation",
          role: "developer",
          cli: "agy",
          model: "gemini-3.8-flash-high",
          effort: "high",
          skills: ["shadcn"],
          version: 1,
        },
        {
          stage: "verification",
          role: "qa-engineer",
          cli: "codex",
          model: "gpt-6-luna",
          effort: "medium",
          skills: [],
          version: 1,
        },
      ]

      const projectProfiles = [
        {
          stage: "implementation",
          role: "developer",
          cli: "agy",
          model: "gemini-3.8-flash-custom",
          effort: "medium",
          skills: ["shadcn", "custom-skill"],
          version: 2,
        },
      ]

      const effective = resolveEffectiveProfiles(globalProfiles, projectProfiles)
      expect(effective).toHaveLength(2)

      const dev = effective.find((p) => p.role === "developer")
      expect(dev?.model).toBe("gemini-3.8-flash-custom")
      expect(dev?.source).toBe("project")
      expect(dev?.version).toBe(2)

      const qa = effective.find((p) => p.role === "qa-engineer")
      expect(qa?.model).toBe("gpt-6-luna")
      expect(qa?.source).toBe("global")
      expect(qa?.version).toBe(1)
    })
  })

  describe("loadSeedProfilesFromYaml", () => {
    it("loads and validates all 13 seed profiles from profiles.yaml", () => {
      const seedProfiles = loadSeedProfilesFromYaml()
      expect(seedProfiles.length).toBeGreaterThanOrEqual(13)

      const developer = seedProfiles.find((p) => p.role === "developer")
      expect(developer).toBeDefined()
      expect(developer?.cli).toBe("agy")
      expect(developer?.model).toBe("gemini-3.8-flash-high")

      const qa = seedProfiles.find((p) => p.role === "qa-engineer")
      expect(qa).toBeDefined()
      expect(qa?.cli).toBe("codex")

      const analyst = seedProfiles.find((p) => p.role === "requirement-analyst")
      expect(analyst).toBeDefined()
      expect(analyst?.cli).toBe("claude")
    })
  })

  describe("AgentProfileUpdateSchema", () => {
    it("requires expectedVersion for optimistic concurrency locking", () => {
      const withoutVersion = AgentProfileUpdateSchema.safeParse({
        cli: "codex",
      })
      expect(withoutVersion.success).toBe(false)

      const withVersion = AgentProfileUpdateSchema.safeParse({
        cli: "codex",
        expectedVersion: 1,
      })
      expect(withVersion.success).toBe(true)
    })
  })
})
