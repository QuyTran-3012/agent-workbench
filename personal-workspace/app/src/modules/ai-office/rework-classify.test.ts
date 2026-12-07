import { describe, expect, it } from "vitest"
import type { ExecutionStage } from "./adapters/types"
import {
  classifyChangedFiles,
  parseTypeTags,
  planReworkStages,
  REWORK_FLAGS,
  REWORK_PATH_RULES,
} from "./rework-classify"

const ALL_STAGES: ExecutionStage[] = [
  "implementation",
  "verification",
  "security",
  "browser-qa",
  "final-review",
  "git",
]

describe("REWORK_PATH_RULES & classifyChangedFiles", () => {
  it("exports non-empty path rules covering every flag", () => {
    const covered = new Set(REWORK_PATH_RULES.map((r) => r.flag))
    for (const flag of REWORK_FLAGS) {
      expect(covered.has(flag)).toBe(true)
    }
  })

  it("classifies docs files with docs only even when uiImporters returns unknown", () => {
    const res = classifyChangedFiles(
      ["README.md", "docs/guide.mdx", "personal-workspace/docs/notes.txt", "docs/diagram.png"],
      { uiImporters: () => "unknown" }
    )
    expect([...res.flags]).toEqual(["docs"])
    expect(res.perFile["README.md"]).toEqual(["docs"])
    expect(res.perFile["docs/diagram.png"]).toEqual(["docs"])
  })

  it("classifies UI files as code + ui or ui", () => {
    const res = classifyChangedFiles(
      [
        "src/components/Button.tsx",
        "src/legacy/Card.jsx",
        "src/app/globals.css",
        "src/styles/theme.scss",
        "src/app/dashboard/page.ts",
        "src/app/layout.js",
        "public/logo.svg",
        "messages/vi.json",
        "locales/en/common.yml",
        "i18n/config.yaml",
      ],
      { uiImporters: () => false }
    )
    expect(res.flags.has("ui")).toBe(true)
    expect(res.flags.has("code")).toBe(true)
    expect(res.flags.has("security")).toBe(false)
    expect(res.perFile["src/components/Button.tsx"]).toEqual(["code", "ui"])
    expect(res.perFile["src/app/globals.css"]).toEqual(["ui"])
    expect(res.perFile["public/logo.svg"]).toEqual(["ui"])
    expect(res.perFile["messages/vi.json"]).toEqual(["code", "ui"])
    expect(res.perFile["src/app/dashboard/page.ts"]).toEqual(["code", "ui"])
  })

  it("classifies backend code and test files as code only when not imported by UI", () => {
    const res = classifyChangedFiles(
      ["src/server/orders.ts", "src/server/orders.test.ts", "scripts/check.mjs", "scripts/seed.cjs", "tsconfig.json"],
      { uiImporters: () => false }
    )
    expect([...res.flags]).toEqual(["code"])
  })

  it("promotes a non-ui code file to ui when imported by .tsx/.jsx or when uiImporters is unknown", () => {
    const byUi = classifyChangedFiles(["src/lib/format.ts"], {
      uiImporters: (p) => p === "src/lib/format.ts",
    })
    expect([...byUi.flags].sort()).toEqual(["code", "ui"])

    const unknown = classifyChangedFiles(["src/lib/format.ts"], {
      uiImporters: () => "unknown",
    })
    expect([...unknown.flags].sort()).toEqual(["code", "ui"])
  })

  it("classifies all security rule families and multi-flag files", () => {
    const res = classifyChangedFiles(
      [
        "package.json",
        "package-lock.json",
        "pnpm-lock.yaml",
        "yarn.lock",
        "prisma/schema.prisma",
        "prisma/migrations/001_init/migration.sql",
        "db/views.sql",
        ".env.example",
        "src/modules/auth/login.ts",
        "src/modules/access/check.ts",
        "src/lib/session-store.ts",
        "src/lib/permission.ts",
        "src/lib/secret-box.ts",
        "src/middleware.ts",
        "src/proxy.ts",
        "Dockerfile.dev",
        "docker-compose.app.yml",
      ],
      { uiImporters: () => false }
    )
    expect(res.flags.has("security")).toBe(true)
    expect(res.perFile["package.json"]).toEqual(["code", "security"])
    expect(res.perFile["pnpm-lock.yaml"]).toEqual(["security"])
    expect(res.perFile["prisma/schema.prisma"]).toEqual(["security"])
    expect(res.perFile["src/modules/auth/login.ts"]).toEqual(["code", "security"])
    expect(res.perFile["src/proxy.ts"]).toEqual(["code", "security"])
    expect(res.perFile["docker-compose.app.yml"]).toEqual(["security"])
  })

  it("assigns code + ui to unmatched file extensions", () => {
    const res = classifyChangedFiles(["ai-office/config/workflows/bugfix.yaml"], {
      uiImporters: () => false,
    })
    expect([...res.flags].sort()).toEqual(["code", "ui"])
    expect(res.perFile["ai-office/config/workflows/bugfix.yaml"]).toEqual(["code", "ui"])
  })
})

describe("parseTypeTags", () => {
  it("returns empty set when no Type tags exist", () => {
    expect([...parseTypeTags("Verdict: changes\nFile: a.ts\nProblem: bad\nFix: fix it")]).toEqual([])
    expect([...parseTypeTags("")]).toEqual([])
  })

  it("parses case-insensitive Type: lines and JSON type fields", () => {
    expect([...parseTypeTags("Type: ui\n- Type: CODE")]).toEqual(["ui", "code"])
    expect([...parseTypeTags('{"passed":0,"failed":1,"type":"Security"}')]).toEqual(["security"])
    expect([...parseTypeTags("Type: docs")]).toEqual(["docs"])
  })

  it("returns all four flags when any Type value is invalid", () => {
    expect([...parseTypeTags("Type: ui\nType: bogus")].sort()).toEqual([...REWORK_FLAGS].sort())
    expect([...parseTypeTags('{"type":"unknown"}')].sort()).toEqual([...REWORK_FLAGS].sort())
    expect([...parseTypeTags("Type: ")].sort()).toEqual([...REWORK_FLAGS].sort())
  })
})

describe("planReworkStages", () => {
  const allSucceededBeforeReview = new Set<ExecutionStage>([
    "implementation",
    "verification",
    "security",
    "browser-qa",
    "final-review",
  ])

  it("docs-only fix after final-review runs only final-review", () => {
    const plan = planReworkStages({
      stages: ALL_STAGES,
      failedStage: "final-review",
      flags: new Set(["docs"]),
      succeededOnce: allSucceededBeforeReview,
      changedFiles: ["README.md"],
    })
    expect(plan.run).toEqual(["final-review"])
    expect(plan.skipped.map((s) => s.stage)).toEqual(["verification", "security", "browser-qa"])
    expect(plan.skipped[0].reason).toContain("README.md")
  })

  it("backend .ts fix runs verification + final-review", () => {
    const plan = planReworkStages({
      stages: ALL_STAGES,
      failedStage: "final-review",
      flags: new Set(["code"]),
      succeededOnce: allSucceededBeforeReview,
    })
    expect(plan.run).toEqual(["verification", "final-review"])
    expect(plan.skipped.map((s) => s.stage)).toEqual(["security", "browser-qa"])
  })

  it(".tsx fix runs verification + browser-qa (when present) + final-review", () => {
    const withBrowserQa = planReworkStages({
      stages: ALL_STAGES,
      failedStage: "final-review",
      flags: new Set(["code", "ui"]),
      succeededOnce: allSucceededBeforeReview,
    })
    expect(withBrowserQa.run).toEqual(["verification", "browser-qa", "final-review"])

    const withoutBrowserQa = planReworkStages({
      stages: ["implementation", "verification", "security", "final-review", "git"],
      failedStage: "final-review",
      flags: new Set(["code", "ui"]),
      succeededOnce: new Set(["implementation", "verification", "security", "final-review"]),
    })
    expect(withoutBrowserQa.run).toEqual(["verification", "final-review"])
  })

  it("package.json or prisma fix runs verification + security + final-review", () => {
    const plan = planReworkStages({
      stages: ALL_STAGES,
      failedStage: "final-review",
      flags: new Set(["code", "security"]),
      succeededOnce: allSucceededBeforeReview,
    })
    expect(plan.run).toEqual(["verification", "security", "final-review"])
  })

  it("lib/format.ts imported by a .tsx includes browser-qa", () => {
    const classified = classifyChangedFiles(["src/lib/format.ts"], {
      uiImporters: (p) => p === "src/lib/format.ts",
    })
    const plan = planReworkStages({
      stages: ALL_STAGES,
      failedStage: "final-review",
      flags: classified.flags,
      succeededOnce: allSucceededBeforeReview,
    })
    expect(plan.run).toEqual(["verification", "browser-qa", "final-review"])
  })

  it("failedStage browser-qa with docs-only diff still reruns browser-qa + final-review", () => {
    const plan = planReworkStages({
      stages: ALL_STAGES,
      failedStage: "browser-qa",
      flags: new Set(["docs"]),
      succeededOnce: new Set(["implementation", "verification", "security"]),
    })
    expect(plan.run).toEqual(["browser-qa", "final-review"])
    expect(plan.skipped.map((s) => s.stage)).toEqual(["verification", "security"])
  })

  it("verification failure on first cycle runs all later stages", () => {
    const plan = planReworkStages({
      stages: ALL_STAGES,
      failedStage: "verification",
      flags: new Set(["docs"]),
      succeededOnce: new Set(["implementation"]),
    })
    expect(plan.run).toEqual(["verification", "security", "browser-qa", "final-review"])
    expect(plan.skipped).toEqual([])
  })

  it("Type: ui tag on a backend diff adds browser-qa", () => {
    const diff = classifyChangedFiles(["src/server/handler.ts"], { uiImporters: () => false })
    const tagFlags = parseTypeTags("Type: ui")
    const combined = new Set([...diff.flags, ...tagFlags])
    const plan = planReworkStages({
      stages: ALL_STAGES,
      failedStage: "final-review",
      flags: combined,
      succeededOnce: allSucceededBeforeReview,
    })
    expect(plan.run).toEqual(["verification", "browser-qa", "final-review"])
  })

  it("invalid tag runs every stage", () => {
    const diff = classifyChangedFiles(["README.md"], { uiImporters: () => false })
    const tagFlags = parseTypeTags("Type: whatever")
    const combined = new Set([...diff.flags, ...tagFlags])
    const plan = planReworkStages({
      stages: ALL_STAGES,
      failedStage: "final-review",
      flags: combined,
      succeededOnce: allSucceededBeforeReview,
    })
    expect(plan.run).toEqual(["verification", "security", "browser-qa", "final-review"])
  })
})
