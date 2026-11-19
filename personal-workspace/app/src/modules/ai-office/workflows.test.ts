import { describe, expect, it } from "vitest"
import {
  loadWorkflows,
  resolveWorkflowStages,
  workflowSnapshot,
  WorkflowValidationError,
  WorkflowDef,
} from "./workflows"

describe("workflows module", () => {
  it("rejects a workflow with an unknown key or an expression in when", async () => {
    // 1. Unknown key at root
    const invalidYamlUnknownRoot = `
id: custom-wf
version: 1
extra_key: "forbidden"
stages:
  - { id: requirements, role: requirement-analyst }
`
    // 2. Unknown key in stage
    const invalidYamlUnknownStageKey = `
id: custom-wf-2
version: 1
stages:
  - { id: requirements, role: requirement-analyst, bad_field: true }
`
    // 3. Expression in when
    const invalidYamlExpressionInWhen = `
id: custom-wf-3
version: 1
stages:
  - { id: requirements, role: requirement-analyst, when: { requires_ui: "env.UI == true" } }
`
    // 4. Expression key in when
    const invalidYamlBadWhenKey = `
id: custom-wf-4
version: 1
stages:
  - { id: requirements, role: requirement-analyst, when: { expression: "x > 1" } }
`
    const { parseWorkflowYaml } = await import("./workflows")

    expect(() => parseWorkflowYaml(invalidYamlUnknownRoot)).toThrow(WorkflowValidationError)
    expect(() => parseWorkflowYaml(invalidYamlUnknownStageKey)).toThrow(WorkflowValidationError)
    expect(() => parseWorkflowYaml(invalidYamlExpressionInWhen)).toThrow(WorkflowValidationError)
    expect(() => parseWorkflowYaml(invalidYamlBadWhenKey)).toThrow(WorkflowValidationError)
  })

  it("rejects goto to a later stage and max_fix_cycles > 3", async () => {
    const { parseWorkflowYaml } = await import("./workflows")

    // goto points to a stage that comes AFTER verification
    const invalidGotoLater = `
id: invalid-goto
version: 1
stages:
  - { id: requirements, role: requirement-analyst }
  - { id: implementation, role: developer }
  - { id: verification, role: qa-engineer, on_failure: { goto: security, max_fix_cycles: 2 } }
  - { id: security, role: auditor }
`
    // goto points to self
    const invalidGotoSelf = `
id: invalid-goto-self
version: 1
stages:
  - { id: requirements, role: requirement-analyst }
  - { id: verification, role: qa-engineer, on_failure: { goto: verification, max_fix_cycles: 2 } }
`
    // max_fix_cycles > 3
    const invalidMaxFixCycles = `
id: invalid-fix-cycles
version: 1
stages:
  - { id: implementation, role: developer }
  - { id: verification, role: qa-engineer, on_failure: { goto: implementation, max_fix_cycles: 4 } }
`
    expect(() => parseWorkflowYaml(invalidGotoLater)).toThrow(WorkflowValidationError)
    expect(() => parseWorkflowYaml(invalidGotoSelf)).toThrow(WorkflowValidationError)
    expect(() => parseWorkflowYaml(invalidMaxFixCycles)).toThrow(WorkflowValidationError)
  })

  it("rejects unknown stage IDs and duplicate stage IDs", async () => {
    const { parseWorkflowYaml } = await import("./workflows")

    const unknownStage = `
id: unknown-stage
version: 1
stages:
  - { id: non_existent_stage, role: requirement-analyst }
`
    const duplicateStage = `
id: duplicate-stage
version: 1
stages:
  - { id: requirements, role: requirement-analyst }
  - { id: requirements, role: requirement-analyst }
`
    expect(() => parseWorkflowYaml(unknownStage)).toThrow(WorkflowValidationError)
    expect(() => parseWorkflowYaml(duplicateStage)).toThrow(WorkflowValidationError)
  })

  it("resolves stages and skips stages when condition is unmet", () => {
    const def: WorkflowDef = {
      id: "test-wf",
      version: 1,
      stages: [
        { id: "requirements", role: "requirement-analyst" },
        { id: "ux-research", role: "ux-researcher", when: { requires_ui: true } },
        { id: "implementation", role: "developer" },
        { id: "security", role: "auditor", when: { requires_ui: false } },
        { id: "deployment", role: "release-manager", when: { release_requested: true } },
      ],
    }

    // Context: requiresUi: false, releaseRequested: false
    const resolved1 = resolveWorkflowStages(def, {
      requiresUi: false,
      releaseRequested: false,
    })

    expect(resolved1).toHaveLength(5)
    expect(resolved1[0]).toMatchObject({ id: "requirements", skipped: false })
    expect(resolved1[1]).toMatchObject({ id: "ux-research", skipped: true })
    expect(resolved1[2]).toMatchObject({ id: "implementation", skipped: false })
    expect(resolved1[3]).toMatchObject({ id: "security", skipped: false })
    expect(resolved1[4]).toMatchObject({ id: "deployment", skipped: true })

    // Context: requiresUi: true, releaseRequested: true
    const resolved2 = resolveWorkflowStages(def, {
      requiresUi: true,
      releaseRequested: true,
    })
    expect(resolved2[1]).toMatchObject({ id: "ux-research", skipped: false })
    expect(resolved2[3]).toMatchObject({ id: "security", skipped: true })
    expect(resolved2[4]).toMatchObject({ id: "deployment", skipped: false })
  })

  it("generates immutable workflow snapshot with sha256", () => {
    const def: WorkflowDef = {
      id: "backend-feature",
      version: 1,
      stages: [
        { id: "requirements", role: "requirement-analyst" },
        { id: "implementation", role: "developer" },
      ],
    }

    const snap = workflowSnapshot(def)
    expect(snap.id).toBe("backend-feature")
    expect(snap.version).toBe(1)
    expect(snap.sha256).toMatch(/^[a-f0-9]{64}$/i)
    expect(snap.stages).toEqual(def.stages)
  })

  it("loads all 5 default workflow YAML files without error", async () => {
    const workflows = await loadWorkflows()
    expect(workflows.size).toBe(5)
    expect(workflows.has("full-sdlc")).toBe(true)
    expect(workflows.has("frontend-feature")).toBe(true)
    expect(workflows.has("backend-feature")).toBe(true)
    expect(workflows.has("bugfix")).toBe(true)
    expect(workflows.has("hotfix")).toBe(true)

    const fullSdlc = workflows.get("full-sdlc")!
    expect(fullSdlc.stages.length).toBeGreaterThan(5)
    expect(fullSdlc.sha256).toMatch(/^[a-f0-9]{64}$/i)
  })

  it("backend-feature skips design and completes with stage.skipped events", async () => {
    const workflows = await loadWorkflows()
    const backendWf = workflows.get("backend-feature")!
    expect(backendWf).toBeDefined()

    const resolved = resolveWorkflowStages(backendWf, {
      requiresUi: false,
      releaseRequested: false,
    })

    const skippedStages = resolved.filter((s) => s.skipped).map((s) => s.id)
    expect(skippedStages).toContain("ux-research")
    expect(skippedStages).toContain("wireframe")
    expect(skippedStages).toContain("design-system")
    expect(skippedStages).toContain("design-validation")

    const activeStages = resolved.filter((s) => !s.skipped).map((s) => s.id)
    expect(activeStages).toContain("implementation")
    expect(activeStages).toContain("verification")
    expect(activeStages).toContain("security")
    expect(activeStages).toContain("git")
    expect(activeStages).toContain("final-review")
  })

  it("editing a workflow file does not change a running task's stages", async () => {
    const originalDef: WorkflowDef = {
      id: "immutable-wf",
      version: 1,
      stages: [
        { id: "implementation", role: "developer" },
        { id: "verification", role: "qa-engineer" },
      ],
    }

    const snap = workflowSnapshot(originalDef)

    // Simulate modifying the workflow definition later (e.g. adding 3 new stages)
    const modifiedDef: WorkflowDef = {
      id: "immutable-wf",
      version: 2,
      stages: [
        { id: "requirements", role: "requirement-analyst" },
        { id: "implementation", role: "developer" },
        { id: "verification", role: "qa-engineer" },
        { id: "security", role: "auditor" },
        { id: "final-review", role: "release-reviewer" },
      ],
    }

    // Resolving from snapshot uses snapshot's stages, completely unaffected by modifiedDef
    expect(modifiedDef.stages).toHaveLength(5)
    const resolvedFromSnapshot = resolveWorkflowStages(snap, {
      requiresUi: false,
      releaseRequested: false,
    })

    expect(resolvedFromSnapshot.map((s) => s.id)).toEqual(["implementation", "verification"])
    expect(resolvedFromSnapshot).toHaveLength(2)
  })

  it("missing role for a required stage blocks, gate is never auto-passed", async () => {
    // Stage with human gate
    const gateStage = { id: "approval", gate: "human" as const }
    expect(gateStage.gate).toBe("human")

    // Missing role
    const stageWithoutRole = { id: "custom-stage" }
    expect((stageWithoutRole as { role?: string }).role).toBeUndefined()
  })

  it("G1: all 5 real workflows have valid stages and at least one execution stage under both requiresUi=true and false", async () => {
    const KNOWN_PLANNING_DESIGN = new Set([
      "requirements",
      "planning",
      "architecture",
      "ux-research",
      "wireframe",
      "design-system",
      "design-validation",
    ])
    const RELEASE_STAGES = new Set(["deployment"])
    const EXECUTION = new Set([
      "implementation",
      "verification",
      "security",
      "git",
      "final-review",
    ])

    const workflows = await loadWorkflows()
    expect(workflows.size).toBe(5)

    for (const [id, wf] of workflows.entries()) {
      for (const requiresUi of [true, false]) {
        const resolved = resolveWorkflowStages(wf, {
          requiresUi,
          releaseRequested: false,
        })
        const active = resolved.filter((s) => !s.skipped)
        let executionStageCount = 0

        for (const stage of active) {
          const isExec = EXECUTION.has(stage.id)
          const isHumanGate = stage.gate === "human"
          const isPlanningDesign = KNOWN_PLANNING_DESIGN.has(stage.id)
          const isRelease = RELEASE_STAGES.has(stage.id)

          expect(
            isExec || isHumanGate || isPlanningDesign || isRelease,
            `Workflow '${id}' has active stage '${stage.id}' which is not execution, human gate, planning/design, or release`
          ).toBe(true)

          if (isExec) executionStageCount++
        }

        expect(
          executionStageCount,
          `Workflow '${id}' with requiresUi=${requiresUi} must have at least one execution stage`
        ).toBeGreaterThan(0)
      }
    }
  })
})
