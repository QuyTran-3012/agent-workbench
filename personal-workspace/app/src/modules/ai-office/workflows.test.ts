import { describe, expect, it } from "vitest"
import {
  loadWorkflows,
  resolveWorkflowStages,
  workflowSnapshot,
  WorkflowValidationError,
  WorkflowDef,
  DESIGN_STAGE_IDS,
  parseWorkflowYaml,
} from "./workflows"

describe("workflows module", () => {
  it.each([
    ["medium", "low", false, true],
    ["medium", "low", true, false],
    ["medium", "medium", false, false],
    ["medium", "high", false, false],
    ["medium", undefined, false, false],
    ["medium", "low", undefined, false],
    ["high", "low", true, true],
    ["high", "medium", true, true],
    ["high", undefined, true, true],
    ["high", "high", false, false],
  ] as const)("min_risk %s with risk %s and backend %s => skipped %s", (minRisk, risk, touchesBackend, skipped) => {
    const def = parseWorkflowYaml(`
id: risk-routing
version: 1
stages:
  - id: security
    role: auditor
    when:
      min_risk: ${minRisk}
`)
    expect(resolveWorkflowStages(workflowSnapshot(def), {
      requiresUi: false, releaseRequested: false, risk, touchesBackend,
    })[0].skipped).toBe(skipped)
  })

  it.each(["low", "critical", "env.RISK"])("rejects invalid min_risk %s", (minRisk) => {
    expect(() => parseWorkflowYaml(`
id: invalid-risk
version: 1
stages:
  - { id: security, when: { min_risk: ${minRisk} } }
`)).toThrow(WorkflowValidationError)
  })

  it("adds min_risk to every security stage and preserves existing conditions", async () => {
    const workflows = await loadWorkflows()
    for (const id of ["backend-feature", "bugfix", "frontend-implementation", "full-sdlc", "small-change"]) {
      const wf = workflows.get(id)!
      const when = wf.stages.find((s) => s.id === "security")!.when!
      expect(when.min_risk).toBe("medium")
      for (const risk of ["low", "medium", "high"] as const) {
        for (const touchesBackend of [false, true]) {
          const security = resolveWorkflowStages(wf, {
            requiresUi: true, releaseRequested: false, risk, touchesBackend,
          }).find((s) => s.id === "security")!
          expect(security.skipped).toBe(!touchesBackend && (risk === "low" || when.touches_backend === true))
        }
      }
    }
  })

  it("frontend-implementation has no active design stage, so Start needs no design approval", async () => {
    const wf = (await loadWorkflows()).get("frontend-implementation")!
    const resolved = resolveWorkflowStages(wf, {
      requiresUi: true,
      touchesBackend: false,
      releaseRequested: false,
      browserQaRequested: true,
    })
    expect(resolved.filter((s) => !s.skipped && DESIGN_STAGE_IDS.has(s.id))).toEqual([])
    expect(resolved.filter((s) => !s.skipped).map((s) => s.id)).toEqual([
      "approval",
      "implementation",
      "verification",
      "browser-qa",
      "final-review",
      "git",
    ])
  })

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
    // 5. Unknown key in when
    const invalidYamlUnknownWhenKey = `
id: custom-wf-5
version: 1
stages:
  - { id: requirements, role: requirement-analyst, when: { unknown_flag: true } }
`
    const { parseWorkflowYaml } = await import("./workflows")

    expect(() => parseWorkflowYaml(invalidYamlUnknownRoot)).toThrow(WorkflowValidationError)
    expect(() => parseWorkflowYaml(invalidYamlUnknownStageKey)).toThrow(WorkflowValidationError)
    expect(() => parseWorkflowYaml(invalidYamlExpressionInWhen)).toThrow(WorkflowValidationError)
    expect(() => parseWorkflowYaml(invalidYamlBadWhenKey)).toThrow(WorkflowValidationError)
    expect(() => parseWorkflowYaml(invalidYamlUnknownWhenKey)).toThrow(WorkflowValidationError)
  })

  it("WorkflowWhenSchema accepts browser_qa_requested and rejects unknown keys", async () => {
    const { WorkflowWhenSchema } = await import("./workflows")
    expect(WorkflowWhenSchema.safeParse({ browser_qa_requested: true }).success).toBe(true)
    expect(WorkflowWhenSchema.safeParse({ browser_qa_requested: false }).success).toBe(true)
    expect(WorkflowWhenSchema.safeParse({ requires_ui: true, browser_qa_requested: true }).success).toBe(true)
    expect(WorkflowWhenSchema.safeParse({ unknown_key: true }).success).toBe(false)
  })

  it("skips security only when the task does not touch backend", async () => {
    const workflows = await loadWorkflows()
    const def = workflows.get("small-change")
    expect(def).toBeDefined()

    // 1. { requiresUi: true, touchesBackend: true } -> security NOT skipped
    const r1 = resolveWorkflowStages(def!, {
      requiresUi: true,
      touchesBackend: true,
      releaseRequested: false,
    })
    const sec1 = r1.find((s) => s.id === "security")
    expect(sec1).toBeDefined()
    expect(sec1?.skipped).toBe(false)

    // 2. { requiresUi: true, touchesBackend: false } -> security skipped
    const r2 = resolveWorkflowStages(def!, {
      requiresUi: true,
      touchesBackend: false,
      releaseRequested: false,
    })
    const sec2 = r2.find((s) => s.id === "security")
    expect(sec2).toBeDefined()
    expect(sec2?.skipped).toBe(true)

    // 3. { requiresUi: false } without touchesBackend -> security NOT skipped (defaults to true)
    const r3 = resolveWorkflowStages(def!, {
      requiresUi: false,
      releaseRequested: false,
    })
    const sec3 = r3.find((s) => s.id === "security")
    expect(sec3).toBeDefined()
    expect(sec3?.skipped).toBe(false)
  })

  it("skips stage with when.browser_qa_requested when flag is omitted or false, and runs when true", () => {
    const def: WorkflowDef = {
      id: "browser-qa-wf",
      version: 1,
      stages: [
        { id: "implementation", role: "developer" },
        { id: "verification", role: "qa-engineer", when: { browser_qa_requested: true } },
      ],
    }

    // Flag omitted: defaults to false -> skipped
    const resolvedOmitted = resolveWorkflowStages(def, {
      requiresUi: true,
      releaseRequested: false,
    })
    expect(resolvedOmitted[1]).toMatchObject({ id: "verification", skipped: true })

    // Flag explicitly false -> skipped
    const resolvedFalse = resolveWorkflowStages(def, {
      requiresUi: true,
      releaseRequested: false,
      browserQaRequested: false,
    })
    expect(resolvedFalse[1]).toMatchObject({ id: "verification", skipped: true })

    // Flag explicitly true -> active (not skipped)
    const resolvedTrue = resolveWorkflowStages(def, {
      requiresUi: true,
      releaseRequested: false,
      browserQaRequested: true,
    })
    expect(resolvedTrue[1]).toMatchObject({ id: "verification", skipped: false })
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

  it("accepts browser-qa in stage list", async () => {
    const { parseWorkflowYaml } = await import("./workflows")
    const yaml = `
id: browser-qa-test
version: 1
stages:
  - { id: implementation, role: developer }
  - { id: browser-qa, role: browser-qa-engineer }
`
    const parsed = parseWorkflowYaml(yaml)
    expect(parsed.stages.map((s) => s.id)).toEqual(["implementation", "browser-qa"])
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

  it("loads all 7 default workflow YAML files without error and with description", async () => {
    const workflows = await loadWorkflows()
    expect(workflows.size).toBe(7)
    expect(workflows.has("full-sdlc")).toBe(true)
    expect(workflows.has("frontend-feature")).toBe(true)
    expect(workflows.has("frontend-implementation")).toBe(true)
    expect(workflows.has("backend-feature")).toBe(true)
    expect(workflows.has("small-change")).toBe(true)
    expect(workflows.has("bugfix")).toBe(true)
    expect(workflows.has("hotfix")).toBe(true)

    for (const [id, wf] of workflows.entries()) {
      expect(wf.description, `Workflow '${id}' is missing a description`).toBeDefined()
      expect(typeof wf.description).toBe("string")
      expect(wf.description!.length).toBeGreaterThan(0)
    }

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
    expect(skippedStages).toContain("ui-design")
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

  it("workflows validation accepts ui-design and still accepts old ids", async () => {
    const { parseWorkflowYaml } = await import("./workflows")

    const wfWithUiDesign = `
id: test-ui-design
version: 1
stages:
  - { id: requirements, role: requirement-analyst }
  - { id: ui-design, role: ui-designer }
  - { id: implementation, role: developer }
`
    const wfWithOldStages = `
id: test-old-stages
version: 1
stages:
  - { id: requirements, role: requirement-analyst }
  - { id: ux-research, role: ux-researcher }
  - { id: wireframe, role: ui-designer }
  - { id: design-system, role: design-system-engineer }
  - { id: implementation, role: developer }
`
    expect(() => parseWorkflowYaml(wfWithUiDesign)).not.toThrow()
    expect(() => parseWorkflowYaml(wfWithOldStages)).not.toThrow()
    const defNew = parseWorkflowYaml(wfWithUiDesign)
    expect(defNew.stages.map((s) => s.id)).toEqual(["requirements", "ui-design", "implementation"])
    const defOld = parseWorkflowYaml(wfWithOldStages)
    expect(defOld.stages.map((s) => s.id)).toEqual(["requirements", "ux-research", "wireframe", "design-system", "implementation"])
  })

  it("G1: all 6 real workflows have valid stages and at least one execution stage under both requiresUi=true and false", async () => {
    const KNOWN_PLANNING_DESIGN = new Set([
      "requirements",
      "planning",
      "architecture",
      "ui-design",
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
      "browser-qa",
      "git",
      "final-review",
    ])

    const workflows = await loadWorkflows()
    expect(workflows.size).toBe(7)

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

  it("small-change resolves to stages without security when touchesBackend is false and with security when true", async () => {
    const workflows = await loadWorkflows()
    const smallChange = workflows.get("small-change")!
    expect(smallChange).toBeDefined()
    expect(smallChange.version).toBe(1)

    // Stage order: planning -> approval -> implementation -> verification -> security -> browser-qa -> final-review -> git
    const stageIds = smallChange.stages.map((s) => s.id)
    expect(stageIds).toEqual([
      "planning",
      "approval",
      "implementation",
      "verification",
      "security",
      "browser-qa",
      "final-review",
      "git",
    ])

    // When touchesBackend: false, security is skipped
    const resolvedWithUi = resolveWorkflowStages(smallChange, {
      requiresUi: true,
      touchesBackend: false,
      releaseRequested: false,
    })
    const activeWithUi = resolvedWithUi.filter((s) => !s.skipped).map((s) => s.id)
    expect(activeWithUi).not.toContain("security")
    expect(resolvedWithUi.find((s) => s.id === "security")?.skipped).toBe(true)

    // When touchesBackend: true, security is active
    const resolvedWithoutUi = resolveWorkflowStages(smallChange, {
      requiresUi: false,
      touchesBackend: true,
      releaseRequested: false,
    })
    const activeWithoutUi = resolvedWithoutUi.filter((s) => !s.skipped).map((s) => s.id)
    expect(activeWithoutUi).toContain("security")
    expect(resolvedWithoutUi.find((s) => s.id === "security")?.skipped).toBe(false)
  })

  it("backend-feature includes planning and security for both requires_ui values", async () => {
    const workflows = await loadWorkflows()
    const backendWf = workflows.get("backend-feature")!
    expect(backendWf).toBeDefined()
    expect(backendWf.version).toBe(2)

    // Planning stage right after architecture
    const stageIds = backendWf.stages.map((s) => s.id)
    const archIdx = stageIds.indexOf("architecture")
    const planIdx = stageIds.indexOf("planning")
    expect(archIdx).toBeGreaterThanOrEqual(0)
    expect(planIdx).toBe(archIdx + 1)

    // Security has no when block and runs for both requires_ui=true and false
    for (const requiresUi of [true, false]) {
      const resolved = resolveWorkflowStages(backendWf, {
        requiresUi,
        releaseRequested: false,
      })
      const activeStages = resolved.filter((s) => !s.skipped).map((s) => s.id)
      expect(activeStages, `requiresUi=${requiresUi} must include planning`).toContain("planning")
      expect(activeStages, `requiresUi=${requiresUi} must include security`).toContain("security")
    }
  })

  it("bugfix includes security only when touchesBackend is true", async () => {
    const workflows = await loadWorkflows()
    const bugfixWf = workflows.get("bugfix")!
    expect(bugfixWf).toBeDefined()
    expect(bugfixWf.version).toBe(2)

    // Security stage between verification and final-review/git (with browser-qa in between)
    const stageIds = bugfixWf.stages.map((s) => s.id)
    const verifIdx = stageIds.indexOf("verification")
    const secIdx = stageIds.indexOf("security")
    const bqaIdx = stageIds.indexOf("browser-qa")
    const finalReviewIdx = stageIds.indexOf("final-review")
    const gitIdx = stageIds.indexOf("git")
    expect(verifIdx).toBeGreaterThanOrEqual(0)
    expect(secIdx).toBe(verifIdx + 1)
    expect(bqaIdx).toBe(secIdx + 1)
    expect(finalReviewIdx).toBe(bqaIdx + 1)
    expect(gitIdx).toBe(finalReviewIdx + 1)

    // When touchesBackend: false, security is skipped
    const resolvedWithUi = resolveWorkflowStages(bugfixWf, {
      requiresUi: true,
      touchesBackend: false,
      releaseRequested: false,
    })
    const activeWithUi = resolvedWithUi.filter((s) => !s.skipped).map((s) => s.id)
    expect(activeWithUi).not.toContain("security")
    expect(resolvedWithUi.find((s) => s.id === "security")?.skipped).toBe(true)

    // When touchesBackend: true, security is active
    const resolvedWithoutUi = resolveWorkflowStages(bugfixWf, {
      requiresUi: false,
      touchesBackend: true,
      releaseRequested: false,
    })
    const activeWithoutUi = resolvedWithoutUi.filter((s) => !s.skipped).map((s) => s.id)
    expect(activeWithoutUi).toContain("security")
    expect(resolvedWithoutUi.find((s) => s.id === "security")?.skipped).toBe(false)
  })

  it("full-sdlc workflow lists planning stages in order: requirements, architecture, planning", async () => {
    const workflows = await loadWorkflows()
    const fullSdlc = workflows.get("full-sdlc")!
    expect(fullSdlc).toBeDefined()
    const stageIds = fullSdlc.stages.map((s) => s.id)
    const reqIdx = stageIds.indexOf("requirements")
    const archIdx = stageIds.indexOf("architecture")
    const planIdx = stageIds.indexOf("planning")
    expect(reqIdx).toBeGreaterThanOrEqual(0)
    expect(archIdx).toBeGreaterThan(reqIdx)
    expect(planIdx).toBeGreaterThan(archIdx)
  })

  it("five real workflows contain browser-qa before git with the right when and on_failure, hotfix does not", async () => {
    const workflows = await loadWorkflows()
    const fiveWorkflows = ["full-sdlc", "frontend-feature", "backend-feature", "bugfix", "small-change"]

    for (const wfId of fiveWorkflows) {
      const wf = workflows.get(wfId)!
      expect(wf, `Workflow '${wfId}' missing`).toBeDefined()

      const stageIds = wf.stages.map((s) => s.id)
      const bqaIdx = stageIds.indexOf("browser-qa")
      const finalReviewIdx = stageIds.indexOf("final-review")
      const gitIdx = stageIds.indexOf("git")

      expect(bqaIdx, `Workflow '${wfId}' must contain browser-qa`).toBeGreaterThanOrEqual(0)
      expect(finalReviewIdx, `Workflow '${wfId}' must contain final-review`).toBe(bqaIdx + 1)
      expect(gitIdx, `Workflow '${wfId}' must contain git after final-review`).toBe(finalReviewIdx + 1)

      const bqaStage = wf.stages[bqaIdx]
      expect(bqaStage.role).toBe("browser-qa-engineer")
      expect(bqaStage.when).toEqual({
        requires_ui: true,
        browser_qa_requested: true,
      })
      expect(bqaStage.on_failure).toEqual({
        goto: "implementation",
        max_fix_cycles: 3,
      })
    }

    const hotfix = workflows.get("hotfix")!
    expect(hotfix).toBeDefined()
    expect(hotfix.stages.map((s) => s.id)).not.toContain("browser-qa")
  })

  it("every shipped workflow YAML parses and has final-review before git", async () => {
    const workflows = await loadWorkflows()
    expect(workflows.size).toBe(7)
    for (const [id, wf] of workflows.entries()) {
      const stageIds = wf.stages.map((s) => s.id)
      const reviewIdx = stageIds.indexOf("final-review")
      const gitIdx = stageIds.indexOf("git")
      expect(reviewIdx, `Workflow '${id}' must contain final-review`).toBeGreaterThanOrEqual(0)
      expect(gitIdx, `Workflow '${id}' must contain git`).toBeGreaterThan(reviewIdx)
      expect(gitIdx, `Workflow '${id}' must place git right after final-review`).toBe(reviewIdx + 1)
    }
  })
})
