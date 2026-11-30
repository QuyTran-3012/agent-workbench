import { CAPABILITIES, capturePermissionSnapshots, type PermissionState } from "./execution-permissions"
import { describe, expect, it } from "vitest"
import {
  AgentProfileCreateSchema,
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
          model: "gemini-4-hydrogen-high",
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
          model: "gemini-4-hydrogen-custom",
          effort: "medium",
          skills: ["shadcn", "custom-skill"],
          version: 2,
        },
      ]

      const effective = resolveEffectiveProfiles(globalProfiles, projectProfiles)
      expect(effective).toHaveLength(2)

      const dev = effective.find((p) => p.role === "developer")
      expect(dev?.model).toBe("gemini-4-hydrogen-custom")
      expect(dev?.source).toBe("project")
      expect(dev?.version).toBe(2)

      const qa = effective.find((p) => p.role === "qa-engineer")
      expect(qa?.model).toBe("gpt-6-luna")
      expect(qa?.source).toBe("global")
      expect(qa?.version).toBe(1)
    })
  })

  describe("loadSeedProfilesFromYaml", () => {
    it("loads and validates all 14 seed profiles from profiles.yaml including ui-design and browser-qa", () => {
      const seedProfiles = loadSeedProfilesFromYaml()
      expect(seedProfiles.length).toBeGreaterThanOrEqual(14)
      expect(seedProfiles.find((p) => p.role === "git-manager")).toBeUndefined()

      const browserQa = seedProfiles.find((p) => p.stage === "browser-qa")
      expect(browserQa).toBeDefined()
      expect(browserQa?.role).toBe("browser-qa-engineer")
      expect(browserQa?.cli).toBe("agy")
      expect(browserQa?.model).toBe("gemini-4-hydrogen-high")
      expect(browserQa?.effort ?? null).toBeNull()
      expect(browserQa?.skills).toEqual(["playwright-cli", "a11y-debugging"])
      expect(browserQa?.permissions).toEqual({
        fs: "read_write",
        git: false,
        network: true,
        deploy: false,
      })
      expect(browserQa?.enabled).toBe(true)

      const uiDesign = seedProfiles.find((p) => p.stage === "ui-design")
      expect(uiDesign).toBeDefined()
      expect(uiDesign?.role).toBe("ui-designer")
      expect(uiDesign?.cli).toBe("agy")
      expect(uiDesign?.model).toBe("gemini-4-hydrogen-medium")
      expect(uiDesign?.effort ?? null).toBeNull()
      expect(uiDesign?.skills).toEqual(["ui-ux-pro-max", "frontend-design", "shadcn"])
      expect(uiDesign?.enabled).toBe(true)

      const uxResearch = seedProfiles.find((p) => p.stage === "ux-research")
      expect(uxResearch).toBeDefined()
      expect(uxResearch?.enabled).toBe(false)

      const wireframe = seedProfiles.find((p) => p.stage === "wireframe")
      expect(wireframe).toBeDefined()
      expect(wireframe?.enabled).toBe(false)

      const designSystem = seedProfiles.find((p) => p.stage === "design-system")
      expect(designSystem).toBeDefined()
      expect(designSystem?.enabled).toBe(false)

      const developer = seedProfiles.find((p) => p.role === "developer")
      expect(developer).toBeDefined()
      expect(developer?.cli).toBe("agy")
      expect(developer?.model).toBe("gemini-4-hydrogen-medium")

      const qa = seedProfiles.find((p) => p.role === "qa-engineer")
      expect(qa).toBeDefined()
      expect(qa?.cli).toBe("codex")

      const analyst = seedProfiles.find((p) => p.role === "requirement-analyst")
      expect(analyst).toBeDefined()
      expect(analyst?.cli).toBe("claude")
    })

    it("profiles.yaml has no gemini-3.8 model", () => {
      const seedProfiles = loadSeedProfilesFromYaml()
      expect(seedProfiles.some((p) => p.model?.includes("gemini-3.8"))).toBe(false)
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

    it("rejects an unknown model and accepts a valid pair", () => {
      // Create schema rejection & acceptance
      const invalidCreate = AgentProfileCreateSchema.safeParse({
        stage: "implementation",
        role: "developer",
        cli: "claude",
        model: "unknown-claude-model",
        effort: "medium",
      })
      expect(invalidCreate.success).toBe(false)
      if (!invalidCreate.success) {
        expect(invalidCreate.error.issues[0]?.path).toContain("model")
      }

      const validCreate = AgentProfileCreateSchema.safeParse({
        stage: "implementation",
        role: "developer",
        cli: "claude",
        model: "opus",
        effort: "medium",
      })
      expect(validCreate.success).toBe(true)

      // Update schema rejection & acceptance
      const invalidUpdateModel = AgentProfileUpdateSchema.safeParse({
        cli: "agy",
        model: "non-existent-gemini",
        expectedVersion: 1,
      })
      expect(invalidUpdateModel.success).toBe(false)
      if (!invalidUpdateModel.success) {
        expect(invalidUpdateModel.error.issues[0]?.path).toContain("model")
      }

      const invalidUpdateEffort = AgentProfileUpdateSchema.safeParse({
        cli: "codex",
        model: "gpt-6-luna",
        effort: "ultra", // luna cannot have ultra
        expectedVersion: 1,
      })
      expect(invalidUpdateEffort.success).toBe(false)
      if (!invalidUpdateEffort.success) {
        expect(invalidUpdateEffort.error.issues[0]?.path).toContain("effort")
      }

      const validUpdate = AgentProfileUpdateSchema.safeParse({
        cli: "agy",
        model: "gemini-4-hydrogen-high",
        expectedVersion: 1,
      })
      expect(validUpdate.success).toBe(true)
    })
  })
})

describe("role permission ceilings", () => {
  it("a reviewer cannot inherit implementer writes or grant authority from skill/profile declarations", () => {
    const state: PermissionState = { policy: { schemaVersion: 1, projectId: "p1", taskId: "t1", actorId: "human", project: [...CAPABILITIES], task: [...CAPABILITIES] }, grants: [], revoked: [] }
    const snapshots = capturePermissionSnapshots(state, [
      { stage: "implementation", role: "developer", enabled: true, permissions: { fs: "read_write", git: true, network: true } },
      { stage: "final-review", role: "release-reviewer", enabled: true, permissions: { fs: "read_write", git: true, deploy: true, skillGrants: [...CAPABILITIES] } },
    ])
    expect(snapshots.implementation.effective).toContain("fs.write")
    expect(snapshots["final-review"].requested).toContain("fs.write")
    expect(snapshots["final-review"].effective).toEqual(["artifacts", "fs.read", "start"])
    expect(snapshots["final-review"].capabilities["fs.write"].enforcementMode).toBe("prompt-only")
    expect(snapshots["final-review"].capabilities.network.enforcementMode).toBe("prompt-only")
  })
})
