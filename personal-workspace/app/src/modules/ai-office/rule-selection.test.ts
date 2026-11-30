import path from "node:path"
import { beforeAll, describe, expect, it } from "vitest"
import { loadRuleIndex, sha256Lf, type RuleIndex } from "./rule-index"
import {
  normalizeScopePaths,
  selectRules,
} from "./rule-selection"
import { resolveConfigPath } from "./skills"

let realIndex: RuleIndex

beforeAll(async () => {
  const realRulesDir = path.dirname(resolveConfigPath("rules/index.yaml"))
  realIndex = await loadRuleIndex(realRulesDir)
})

function makeFixtureIndex(
  overrides?: Partial<RuleIndex> & {
    extraEntries?: RuleIndex["entries"]
    coreText?: string
    testingText?: string
    codingText?: string
  }
): RuleIndex {
  const coreText = overrides?.coreText ?? "# core global rules\n"
  const codingText = overrides?.codingText ?? "# coding rules\n"
  const testingText = overrides?.testingText ?? "# testing rules\n"
  const entries: RuleIndex["entries"] = [
    {
      id: "core",
      version: 1,
      path: "global.md",
      summary: "Core",
      layer: "core",
      priority: 100,
      always: true,
      required: true,
      owner: "system-architect",
      sha256: sha256Lf(coreText),
      text: coreText,
      estimatedTokens: Math.ceil(coreText.length / 4),
      status: "ok",
    },
    {
      id: "coding",
      version: 1,
      path: "coding.md",
      summary: "Coding",
      layer: "workflow",
      priority: 85,
      always: false,
      required: true,
      stages: ["implementation", "final-review"],
      owner: "developer",
      sha256: sha256Lf(codingText),
      text: codingText,
      estimatedTokens: Math.ceil(codingText.length / 4),
      status: "ok",
    },
    {
      id: "testing",
      version: 1,
      path: "testing.md",
      summary: "Testing",
      layer: "test",
      priority: 85,
      always: false,
      required: true,
      stages: ["implementation", "verification", "final-review"],
      owner: "qa-engineer",
      sha256: sha256Lf(testingText),
      text: testingText,
      estimatedTokens: Math.ceil(testingText.length / 4),
      status: "ok",
    },
    ...(overrides?.extraEntries ?? []),
  ]

  return {
    version: 1,
    rulesDir: "/tmp/fixture-rules",
    indexPath: "/tmp/fixture-rules/index.yaml",
    indexDigest: overrides?.indexDigest ?? sha256Lf("fixture-index"),
    entries,
  }
}

describe("rule-selection", () => {
  it("produces deterministic order, digests, and snapshotText for equivalent inputs", () => {
    const first = selectRules({
      index: realIndex,
      role: "developer",
      stage: "implementation",
      projectPrefix: "personal-workspace",
      allowedFiles: [
        "personal-workspace/app/src/app/api/tasks/route.ts",
        "personal-workspace/app/src/modules/tasks/service.ts",
      ],
      tags: ["api", "backend"],
      productCases: ["background-integration"],
    })

    const second = selectRules({
      index: realIndex,
      role: "developer",
      stage: "implementation",
      projectPrefix: "personal-workspace/",
      allowedFiles: [
        "./personal-workspace/app/src/modules/tasks/service.ts",
        "personal-workspace/app/src/app/api/tasks/route.ts",
      ],
      tags: ["BACKEND", "api"],
      productCases: ["background-integration"],
    })

    expect(first.selected.map((s) => s.id)).toEqual(
      second.selected.map((s) => s.id)
    )
    expect(first.policyDigest).toBe(second.policyDigest)
    expect(first.indexDigest).toBe(second.indexDigest)
    expect(first.snapshotText).toBe(second.snapshotText)
    expect(first.selected.every((s) => s.selectionReason.length > 0)).toBe(true)
  })

  it("normalizes project prefixes, trailing-slash directories, and non-existent file scopes", () => {
    expect(
      normalizeScopePaths(
        [
          "personal-workspace/app/src/modules/ai-office/",
          "./personal-workspace/app/src/components/FutureForm.tsx",
          "personal-workspace\\app\\src\\app\\api\\rules\\route.ts",
        ],
        "personal-workspace/"
      )
    ).toEqual([
      "app/src/app/api/rules/route.ts",
      "app/src/components/FutureForm.tsx",
      "app/src/modules/ai-office/",
    ])

    const dirAndNewFile = selectRules({
      index: realIndex,
      role: "developer",
      stage: "implementation",
      projectPrefix: "personal-workspace",
      allowedFiles: [
        "personal-workspace/app/src/app/api/",
        "personal-workspace/app/src/components/brand-new-form.tsx",
      ],
      budgetTokens: 10_000,
    })

    const selectedIds = dirAndNewFile.selected.map((s) => s.id)
    expect(selectedIds).toContain("topic-api")
    expect(selectedIds).toContain("topic-frontend")
    expect(selectedIds).toContain("syntax-react-nextjs")
    expect(selectedIds).toContain("syntax-typescript")
    expect(selectedIds).toContain("tests-frontend")
    expect(selectedIds).toContain("tests-backend")
  })

  it("does not treat ambiguous .ts/.test.ts or modules/** paths as backend/database without explicit evidence", () => {
    const bareModules = selectRules({
      index: realIndex,
      role: "developer",
      stage: "implementation",
      allowedFiles: ["app/src/modules/foo/bar.ts"],
      budgetTokens: 10_000,
    })

    const bareIds = bareModules.selected.map((s) => s.id)
    expect(bareIds).toContain("syntax-typescript")
    expect(bareIds).toContain("syntax-javascript")
    expect(bareIds).not.toContain("tests-backend")
    expect(bareIds).not.toContain("topic-database")

    const ambiguousTest = selectRules({
      index: realIndex,
      role: "developer",
      stage: "implementation",
      allowedFiles: ["src/lib/format.ts", "src/lib/format.test.ts"],
      budgetTokens: 10_000,
    })

    const testIds = ambiguousTest.selected.map((s) => s.id)
    expect(testIds).toContain("syntax-typescript")
    expect(testIds).toContain("syntax-javascript")
    expect(testIds).toContain("tests-common")
    expect(testIds).not.toContain("tests-backend")
    expect(testIds).not.toContain("topic-database")
    expect(ambiguousTest.selectionDiagnostics.ambiguousPaths).toEqual([
      "src/lib/format.test.ts",
      "src/lib/format.ts",
    ])
    expect(
      ambiguousTest.exclusions.find((e) => e.id === "tests-backend")?.reason
    ).toBe("ambiguous_ts_without_backend_metadata")

    const explicitBackend = selectRules({
      index: realIndex,
      role: "developer",
      stage: "implementation",
      touchesBackend: true,
      allowedFiles: ["app/src/modules/foo/bar.ts"],
      budgetTokens: 10_000,
    })
    expect(explicitBackend.selected.map((s) => s.id)).toContain("tests-backend")
    expect(explicitBackend.selected.map((s) => s.id)).toContain(
      "topic-database"
    )
  })

  it("uses metadata and testConfig to separate .test.tsx unit tests from browser E2E and FE from DB", () => {
    const unitTsxResult = selectRules({
      index: realIndex,
      role: "developer",
      stage: "final-review",
      touchesBackend: false,
      budgetTokens: 12000,
      allowedFiles: ["app/src/components/intake-form.test.tsx"],
      testConfig: {
        unitTestGlobs: ["**/*.test.ts", "**/*.test.tsx"],
        e2eTestGlobs: ["tests/e2e/browser-qa/**/*.spec.ts"],
      },
    })

    const unitIds = unitTsxResult.selected.map((s) => s.id)
    expect(unitIds).toContain("tests-common")
    expect(unitIds).toContain("tests-frontend")
    expect(unitIds).toContain("syntax-react-nextjs")
    expect(unitIds).not.toContain("tests-backend")
    expect(unitIds).not.toContain("topic-database")
    expect(unitIds).not.toContain("browser-qa")
    expect(
      unitTsxResult.exclusions.find((e) => e.id === "browser-qa")?.reason
    ).toBe("ambiguous_tsx_without_browser_qa_evidence")

    const e2eResult = selectRules({
      index: realIndex,
      role: "qa-engineer",
      stage: "final-review",
      budgetTokens: 12000,
      allowedFiles: ["tests/e2e/browser-qa/intake-form.spec.ts"],
      testConfig: {
        unitTestGlobs: ["**/*.test.ts", "**/*.test.tsx"],
        e2eTestGlobs: ["tests/e2e/browser-qa/**/*.spec.ts"],
      },
    })
    expect(e2eResult.selected.map((s) => s.id)).toContain("browser-qa")
  })

  it("never blocks a typical implementation stage on the real index under the default budget", () => {
    const result = selectRules({
      index: realIndex,
      role: "developer",
      stage: "implementation",
      requiresUi: true,
      touchesBackend: true,
      allowedFiles: ["app/src/app/api/x/route.ts", "app/src/components/x.tsx"],
    })
    expect(result.status).not.toBe("blocked")
    expect(result.budget.limitTokens).toBe(4000)
  })

  it("keeps core and ROLE_RULES ahead of higher-priority optional rules, rejects required priority >= core, and preserves inline project/task rules", () => {
    const highPriorityRequired = makeFixtureIndex({
      extraEntries: [
        {
          id: "case-override-attempt",
          version: 1,
          path: "cases/override.md",
          summary: "Attempt high priority required",
          layer: "case",
          priority: 999,
          always: false,
          required: true,
          stages: ["final-review"],
          owner: "developer",
          sha256: sha256Lf("# conflict\n"),
          text: "# conflict\n",
          estimatedTokens: 3,
          status: "ok",
        },
      ],
    })
    expect(() =>
      selectRules({
        index: highPriorityRequired,
        role: "release-reviewer",
        stage: "final-review",
      })
    ).toThrow(/Required rule conflict/)

    const optionalHighPriText = "# custom high-priority optional case rule\n"
    const catalogueProjectText = "# catalogue project-layer baseline\n"
    const fixture = makeFixtureIndex({
      extraEntries: [
        {
          id: "case-override-attempt",
          version: 1,
          path: "cases/override.md",
          summary: "Attempt high priority optional",
          layer: "case",
          priority: 999,
          always: false,
          required: false,
          stages: ["final-review"],
          owner: "developer",
          sha256: sha256Lf(optionalHighPriText),
          text: optionalHighPriText,
          estimatedTokens: Math.ceil(optionalHighPriText.length / 4),
          status: "ok",
        },
        {
          id: "custom-project-base",
          version: 1,
          path: "projects/catalogue-base.md",
          summary: "Catalogue rule with layer project",
          layer: "project",
          priority: 20,
          always: false,
          required: true,
          stages: ["final-review"],
          owner: "system-architect",
          sha256: sha256Lf(catalogueProjectText),
          text: catalogueProjectText,
          estimatedTokens: Math.ceil(catalogueProjectText.length / 4),
          status: "ok",
        },
      ],
    })

    const res = selectRules({
      index: fixture,
      role: "release-reviewer",
      stage: "final-review",
      projectKey: "acme",
      projectRuleText: "# inline acme rules\n",
      taskRules: "# inline task rules\n",
    })

    expect(res.selected.map((s) => s.id)).toEqual([
      "core",
      "testing",
      "coding",
      "case-override-attempt",
      "custom-project-base",
      "project-acme",
      "task-rules",
    ])
    expect(res.selected.map((s) => s.source)).toEqual([
      "global.md",
      "testing.md",
      "coding.md",
      "cases/override.md",
      "projects/catalogue-base.md",
      "projects/acme.md",
      "task",
    ])
    expect(res.snapshotText).toContain("# catalogue project-layer baseline")
    expect(res.snapshotText).toContain("# inline acme rules")
    expect(res.snapshotText).toContain("# inline task rules")
    expect(res.selectionDiagnostics.conflicts).toContain(
      "priority_clamped_below_core:case-override-attempt"
    )
  })

  it("rejects colliding catalogue rule IDs (project-* and task-rules)", () => {
    for (const collidingId of ["project-acme", "task-rules"]) {
      const fixture = makeFixtureIndex({
        extraEntries: [
          {
            id: collidingId,
            version: 1,
            path: "cases/colliding.md",
            summary: "Colliding ID",
            layer: "project",
            priority: 10,
            always: false,
            required: true,
            stages: ["implementation"],
            sha256: sha256Lf("# colliding\n"),
            text: "# colliding\n",
            estimatedTokens: 3,
            status: "ok",
          },
        ],
      })
      expect(() =>
        selectRules({
          index: fixture,
          role: "developer",
          stage: "implementation",
          projectKey: "acme",
          projectRuleText: "# real acme",
        })
      ).toThrow(/Reserved rule id/)
    }
  })

  it("evaluates tag any-match, match.any OR with stage AND, and project-relative globs against real catalogue", () => {
    const tagAnyRes = selectRules({
      index: realIndex,
      role: "developer",
      stage: "implementation",
      tags: ["performance"],
      budgetTokens: 10_000,
    })
    expect(tagAnyRes.selected.map((s) => s.id)).toContain("topic-cache")

    const stageMatchOr = selectRules({
      index: realIndex,
      role: "developer",
      stage: "implementation",
      tags: ["crud"],
      budgetTokens: 10_000,
    })
    expect(stageMatchOr.selected.map((s) => s.id)).toContain("case-crud-form")

    const stageMismatch = selectRules({
      index: realIndex,
      role: "release-manager",
      stage: "deployment",
      tags: ["crud"],
      budgetTokens: 10_000,
    })
    expect(stageMismatch.selected.map((s) => s.id)).not.toContain(
      "case-crud-form"
    )
    expect(
      stageMismatch.exclusions.find((e) => e.id === "case-crud-form")?.reason
    ).toBe("stage_mismatch")

    const workerRes = selectRules({
      index: realIndex,
      role: "developer",
      stage: "implementation",
      projectPrefix: "mekong-contractors",
      allowedFiles: ["mekong-contractors/app/worker/jobs.ts"],
      budgetTokens: 10_000,
    })
    expect(workerRes.selected.map((s) => s.id)).toContain("topic-workers")
    expect(workerRes.selected.map((s) => s.id)).toContain("tests-backend")
  })

  it("drops optional rules when budget is tight and blocks without truncating when required rules exceed budget", () => {
    const optionalText = "x".repeat(400) // 100 estimated tokens
    const fixture = makeFixtureIndex({
      coreText: "a".repeat(200), // 50 tokens
      codingText: "b".repeat(200), // 50 tokens
      testingText: "c".repeat(200), // 50 tokens
      extraEntries: [
        {
          id: "topic-optional",
          version: 1,
          path: "topics/optional.md",
          summary: "Optional topic",
          layer: "stack",
          priority: 70,
          always: false,
          required: false,
          stages: ["implementation"],
          owner: "developer",
          sha256: sha256Lf(optionalText),
          text: optionalText,
          estimatedTokens: 100,
          status: "ok",
        },
      ],
    })

    // 150 required tokens fit in 200, optional (100) dropped by budget
    const droppedOpt = selectRules({
      index: fixture,
      role: "developer",
      stage: "implementation",
      budgetTokens: 200,
    })
    expect(droppedOpt.status).toBe("ok")
    expect(droppedOpt.budget.estimated).toBe(true)
    expect(droppedOpt.budget.droppedOptionalIds).toEqual(["topic-optional"])
    expect(droppedOpt.exclusions.find((e) => e.id === "topic-optional")?.reason).toBe(
      "budget_exceeded"
    )

    // 150 required tokens exceed 100 -> blocked, NEVER truncated
    const blocked = selectRules({
      index: fixture,
      role: "developer",
      stage: "implementation",
      budgetTokens: 100,
    })
    expect(blocked.status).toBe("blocked")
    expect(blocked.ok).toBe(false)
    expect(blocked.budget.exceeded).toBe(true)
    expect(blocked.selected.find((s) => s.id === "core")?.text).toBe(
      "a".repeat(200)
    )
    expect(blocked.selected.find((s) => s.id === "coding")?.text).toBe(
      "b".repeat(200)
    )
    expect(blocked.selected.find((s) => s.id === "testing")?.text).toBe(
      "c".repeat(200)
    )
  })

  it("fails closed when a required baseline rule for the role is missing from the index", () => {
    const coreOnly = makeFixtureIndex()
    coreOnly.entries = coreOnly.entries.filter((e) => e.id !== "testing")

    expect(() =>
      selectRules({
        index: coreOnly,
        role: "release-reviewer",
        stage: "final-review",
      })
    ).toThrow(/Missing required baseline rule/)
  })
})
