import { describe, it, expect, beforeEach, afterEach, vi } from "vitest"
import * as fs from "node:fs"
import * as path from "node:path"
import * as os from "node:os"
import {
  runPlanningPipeline,
  PLANNING_STAGES,
  PlanningSkillMissingError,
  PlanningStageError,
  resolveTaskWorkflow,
  findFileOverlaps,
} from "./planning"
import { readArtifact } from "./artifacts"
import type { StageRunner } from "./adapters/types"
import type { HostCommandRunner } from "./process"
import * as skills from "./skills"
import * as projectMemory from "./project-memory"
import { UnknownSideEffectError } from "./lifecycle-hooks"

const forced = vi.hoisted(() => ({ issue: null as null | { skill: string; code: string } }))
vi.mock("./skills", async (orig) => {
  const actual = await orig<typeof import("./skills")>()
  return {
    ...actual,
    validateStageSkills: (i: Parameters<typeof actual.validateStageSkills>[0]) =>
      forced.issue ? Promise.resolve({ ok: false as const, issues: [forced.issue] }) : actual.validateStageSkills(i),
  }
})
import { type PrismaClient } from "@/generated/prisma/client"

const TASKS = [
  { key: "TASK-1", title: "Add model", description: "Add prisma model Foo in schema.prisma", priority: "high" },
  { key: "TASK-2", title: "Add page", description: "Page at app/foo/page.tsx", dependencies: ["TASK-1"] },
]
const FILES: Record<string, Record<string, string>> = {
  requirements: { "requirements.md": "# Req", "acceptance.md": "# AC" },
  planning: { "plan.md": "# Plan", "tasks.json": JSON.stringify(TASKS) },
  architecture: { "architecture.md": "# Arch" },
}

/** Fake CLI: writes the files each stage must produce; `override` replaces one stage's files. */
function fakeRunner(
  override: Record<string, Record<string, string>> = {},
  exitCode = 0
): StageRunner & { calls: string[]; prompts: Record<string, string> } {
  const calls: string[] = []
  const prompts: Record<string, string> = {}
  const fn = (async (req: { stage: string; outputDir: string; promptFile?: string }) => {
    calls.push(req.stage)
    if (req.promptFile) {
      prompts[req.stage] = await fs.promises.readFile(req.promptFile, "utf-8")
    }
    for (const [name, content] of Object.entries(override[req.stage] ?? FILES[req.stage] ?? {})) {
      await fs.promises.mkdir(req.outputDir, { recursive: true })
      await fs.promises.writeFile(path.join(req.outputDir, name), content)
    }
    return { exitCode, timedOut: false, stdoutTail: "boom" }
  }) as unknown as StageRunner & { calls: string[]; prompts: Record<string, string> }
  fn.calls = calls
  fn.prompts = prompts
  return fn
}

function makeDb(profiles: unknown[] = []) {
  const events: Array<{ type: string; payload: Record<string, unknown> }> = []
  /* eslint-disable @typescript-eslint/no-explicit-any */
  const db: any = {
    aiOfficeRequest: {
      findUniqueOrThrow: vi.fn().mockResolvedValue({
        id: "req-1", projectId: "proj-1", title: "Add Foo", body: "Build foo", requiresUi: false,
        project: { id: "proj-1", key: "proj", repoRoot: "/repo", defaultBranch: "main" },
      }),
      updateMany: vi.fn().mockResolvedValue({ count: 1 }),
    },
    aiOfficePlan: {
      findFirst: vi.fn().mockResolvedValue(null),
      findUnique: vi.fn().mockResolvedValue({ id: "plan-1", request: { projectId: "proj-1" } }),
      create: vi.fn().mockResolvedValue({ id: "plan-1", requestId: "req-1", planVersion: 1, digest: "d", status: "active" }),
      updateMany: vi.fn().mockResolvedValue({ count: 0 }),
    },
    aiOfficeAgentProfile: { findMany: vi.fn().mockResolvedValue(profiles) },
    aiOfficeAgentRun: {
      count: vi.fn().mockResolvedValue(0),
      create: vi.fn().mockImplementation(({ data }: any) => Promise.resolve({ id: `run-${data.stage}`, ...data })),
      update: vi.fn().mockResolvedValue({}),
    },
    aiOfficeTask: {
      count: vi.fn().mockResolvedValue(0),
      updateMany: vi.fn().mockResolvedValue({ count: 0 }),
      findMany: vi.fn().mockResolvedValue([]),
      findUnique: vi.fn().mockImplementation(({ where }: any) => Promise.resolve({ id: where.id, projectId: "proj-1" })),
      create: vi.fn().mockImplementation(({ data }: any) =>
        Promise.resolve({ id: `task-${String(data.key).toLowerCase()}`, ...data, version: 1 })),
    },
    aiOfficeTaskDependency: { upsert: vi.fn().mockResolvedValue({}), findMany: vi.fn().mockResolvedValue([]) },
    aiOfficeArtifact: { create: vi.fn().mockResolvedValue({ id: "art-1" }) },
    aiOfficeAuditLog: { create: vi.fn().mockResolvedValue({ id: "audit-1" }) },
    aiOfficeEvent: {
      create: vi.fn().mockImplementation(({ data }: any) => {
        events.push({ type: data.type, payload: data.payload })
        return Promise.resolve({ id: BigInt(events.length), createdAt: new Date(), ...data })
      }),
    },
    $queryRaw: vi.fn().mockResolvedValue([]),
    $executeRaw: vi.fn().mockResolvedValue(1),
  }
  db.$transaction = vi.fn().mockImplementation((cb: any) => cb(db))
  return { db: db as PrismaClient, raw: db, events }
  /* eslint-enable @typescript-eslint/no-explicit-any */
}

describe("ai-office planning pipeline (real runner)", () => {
  let tempBaseDir: string
  let git: ReturnType<typeof vi.fn>

  beforeEach(async () => {
    tempBaseDir = await fs.promises.mkdtemp(path.join(os.tmpdir(), "ai-office-planning-test-"))
    git = vi.fn().mockResolvedValue({ exitCode: 0, stdout: "", stderr: "" })
  })

  afterEach(async () => {
    await fs.promises.rm(tempBaseDir, { recursive: true, force: true }).catch(() => undefined)
    vi.restoreAllMocks()
  })

  const opts = (db: PrismaClient, runner: StageRunner) => ({
    db, runner, artifactsRoot: tempBaseDir, actorId: "admin-user",
    run: git as unknown as HostCommandRunner, heartbeatMs: 60_000,
  })

  async function rulesFixture() {
    const rulesDir = path.join(tempBaseDir, "rules")
    await fs.promises.mkdir(rulesDir)
    const rules = [
      { id: "core", path: "global.md", layer: "core", priority: 1000, always: true },
      { id: "architecture", path: "architecture.md", layer: "workflow", priority: 50 },
      { id: "selected", path: "selected.md", layer: "workflow", priority: 20, stages: ["planning"] },
    ].map((r) => ({ version: 1, summary: "fixture", ...r }))
    for (const r of rules) await fs.promises.writeFile(path.join(rulesDir, r.path), `FROZEN ${r.id}`)
    await fs.promises.writeFile(path.join(rulesDir, "index.yaml"), JSON.stringify({ version: 1, rules }))
    git.mockImplementation(async (_command: string, args: string[]) => ({ exitCode: 0, stdout: args.includes("--show-prefix") ? "" : "a".repeat(40), stderr: "" }))
    return rulesDir
  }

  it("parses risk, defaults medium and rejects an invalid risk in tasks.json", async () => {
    const { parseAndValidateTasksJson } = await import("./validation")
    expect(parseAndValidateTasksJson(JSON.stringify([{ key: "TASK-1", title: "T", risk: "high", tags: ["api"], productCases: ["payments"] }]))[0])
      .toMatchObject({ risk: "high", tags: ["api"], productCases: ["payments"] })
    expect(parseAndValidateTasksJson(JSON.stringify([{ key: "TASK-1", title: "T" }]))[0].risk).toBe("medium")
    expect(() => parseAndValidateTasksJson(JSON.stringify([{ key: "TASK-1", title: "T", risk: "urgent" }]))).toThrow()
  })

  it("inlines selected rules, freezes every planning stage and persists bound manifests", async () => {
    const rulesDir = await rulesFixture()
    const { db, raw } = makeDb()
    const fake = fakeRunner()
    const runner: StageRunner = async (request) => {
      if (request.stage === "requirements") {
        await fs.promises.writeFile(path.join(rulesDir, "global.md"), "CHANGED CORE")
        await fs.promises.unlink(path.join(rulesDir, "selected.md"))
      }
      return fake(request)
    }
    const result = await runPlanningPipeline("req-1", { ...opts(db, runner), rulesMode: "on", rulesDir })
    expect(fake.prompts.planning).toContain("FROZEN selected")
    expect(fake.prompts.architecture).toContain("FROZEN architecture")
    expect(fake.prompts.planning).not.toContain("CHANGED CORE")
    const manifest = JSON.parse(await fs.promises.readFile(result.artifacts["rules-planning.json"].path, "utf8"))
    expect(manifest).toMatchObject({ schemaVersion: 2, projectId: "proj-1", requestId: "req-1", agentRunId: "run-planning", stage: "planning", role: "task-planner", baseCommit: "a".repeat(40) })
    expect(manifest.ruleManifest.map((r: { id: string }) => r.id)).toContain("selected")
    expect(manifest.ruleManifest).toContainEqual(expect.objectContaining({ id: "selected", sha256: expect.stringMatching(/^[a-f0-9]{64}$/) }))
    for (const field of ["catalogue", "stages", "metadata", "projectRule", "permissionSnapshot", "providedPolicy"]) expect(manifest).not.toHaveProperty(field)
    expect(JSON.stringify(manifest)).not.toContain("FROZEN")
    expect(JSON.stringify(manifest)).not.toContain('"text"')
    expect(raw.aiOfficeArtifact.create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ path: result.artifacts["rules-planning.json"].path }) }))
  })

  it("shadow preserves the off prompt despite a required-budget failure; on blocks before any CLI", async () => {
    const rulesDir = await rulesFixture()
    await fs.promises.writeFile(path.join(rulesDir, "selected.md"), "x".repeat(17000))
    const off = fakeRunner()
    await runPlanningPipeline("req-1", { ...opts(makeDb().db, off), rulesMode: "off", rulesDir })
    const shadow = fakeRunner()
    const result = await runPlanningPipeline("req-1", { ...opts(makeDb().db, shadow), rulesMode: "shadow", rulesDir })
    expect(shadow.prompts).toEqual(off.prompts)
    const manifest = JSON.parse(await fs.promises.readFile(result.artifacts["rules-planning.json"].path, "utf8"))
    expect(manifest).toMatchObject({ mode: "shadow", verification: "unverified", ruleManifest: [] })
    expect(JSON.stringify(manifest)).not.toContain('"text"')
    const enforce = fakeRunner()
    await expect(runPlanningPipeline("req-1", { ...opts(makeDb().db, enforce), rulesMode: "on", rulesDir })).rejects.toThrow(/budget/)
    expect(enforce.calls).toEqual([])
  })

  it.each(["off", "shadow", "on"] as const)("%s handles a skill becoming invalid after preflight according to mode", async (mode) => {
    const rulesDir = await rulesFixture()
    const { db } = makeDb([
      { projectId: "proj-1", stage: "requirements", role: "requirement-analyst", cli: "claude", skills: ["fixture"], enabled: true },
    ])
    vi.spyOn(skills, "validateStageSkills")
      .mockResolvedValueOnce({ ok: true, resolved: [] })
      .mockResolvedValue({ ok: false, issues: [{ skill: "fixture", code: "missing" }] })
    const runner = fakeRunner()
    const result = runPlanningPipeline("req-1", { ...opts(db, runner), rulesMode: mode, rulesDir })
    if (mode === "on") {
      await expect(result).rejects.toThrow(/fixture/)
      expect(runner.calls).toEqual([])
    } else {
      await result
      expect(runner.calls).toEqual(["requirements", "architecture", "planning"])
      expect(runner.prompts.requirements).not.toContain("Skills:")
    }
  })

  it.each([
    ["update", "prompt"], ["event", "prompt"], ["both", "prompt"],
    ["update", "exit"], ["event", "exit"], ["both", "exit"],
  ])("preserves the original stage error when failure recording fails: %s / %s", async (failure, source) => {
    const { db, raw } = makeDb()
    const reason = source === "prompt" ? "original prompt write failure" : "claude exited 1: boom"
    if (source === "prompt") vi.spyOn(fs.promises, "writeFile").mockRejectedValueOnce(new Error(reason))
    if (failure !== "event") raw.aiOfficeAgentRun.update.mockRejectedValue(new Error("update unavailable"))
    if (failure !== "update") {
      const create = raw.aiOfficeEvent.create.getMockImplementation()
      raw.aiOfficeEvent.create.mockImplementation((args: { data: { type: string } }) => {
        if (args.data.type === "run.failed") return Promise.reject(new Error("event unavailable"))
        return create(args)
      })
    }
    await expect(runPlanningPipeline("req-1", opts(db, fakeRunner({}, source === "exit" ? 1 : 0)))).rejects.toMatchObject({
      name: "PlanningStageError", stage: "requirements", message: expect.stringContaining(reason),
    })
    expect(raw.aiOfficeAgentRun.update).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ status: "failed" }) }))
    expect(raw.aiOfficeEvent.create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ type: "run.failed" }) }))
    expect(raw.aiOfficeEvent.create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ type: "plan.failed" }) }))
    expect(raw.aiOfficePlan.create).not.toHaveBeenCalled()
    expect(git.mock.calls.some((c) => JSON.stringify(c).includes('"remove"'))).toBe(true)
  })

  it("runs requirements, architecture, planning and creates tasks with descriptions", async () => {
    const { db, raw, events } = makeDb()
    const runner = fakeRunner()
    const result = await runPlanningPipeline("req-1", opts(db, runner))

    expect(runner.calls).toEqual(["requirements", "architecture", "planning"])
    expect(result.stages.map((s) => s.stage)).toEqual(["requirements", "architecture", "planning"])
    expect(result.createdTasks.map((t) => t.title)).toEqual(["Add model", "Add page"])
    expect(raw.aiOfficeTask.create).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ description: "Add prisma model Foo in schema.prisma" }) })
    )
    for (const stage of ["requirements", "architecture", "planning"]) {
      expect(events.some((e) => e.type === "run.started" && e.payload.stage === stage)).toBe(true)
      expect(events.some((e) => e.type === "run.completed" && e.payload.stage === stage)).toBe(true)
    }
    expect(raw.aiOfficeAgentRun.create).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ requestId: "req-1" }) })
    )
    const plan = await readArtifact(tempBaseDir, "projects/proj/plans/req-1/PLAN-001/plan.md")
    expect(plan.content).toBe("# Plan")
    const gitCalls = git.mock.calls.map((c) => JSON.stringify(c))
    expect(gitCalls.some((c) => c.includes("--detach"))).toBe(true)
    expect(gitCalls.some((c) => c.includes('"remove"'))).toBe(true)
  })

  it("uses a single planning stage for a small change without UI", async () => {
    const { db, raw } = makeDb()
    const request = await raw.aiOfficeRequest.findUniqueOrThrow()
    raw.aiOfficeRequest.findUniqueOrThrow.mockResolvedValue({ ...request, workflowId: "small-change" })
    const runner = fakeRunner()
    await runPlanningPipeline("req-1", opts(db, runner))
    expect(runner.calls).toEqual(["planning"])
    expect(runner.prompts.planning).toContain("acceptance criteria")
  })

  it("planning prompt keeps approval gates out of plan.md and task descriptions", async () => {
    const { db } = makeDb()
    const runner = fakeRunner()
    await runPlanningPipeline("req-1", opts(db, runner))
    expect(runner.prompts.planning).toContain("Do not write approval or start gates")
  })

  it("planning prompt instructs on touchesBackend and omits skill registry instructions", async () => {
    const { db } = makeDb()
    const runner = fakeRunner()
    await runPlanningPipeline("req-1", opts(db, runner))
    expect(runner.prompts.planning).toContain("touchesBackend")
    expect(runner.prompts.planning).not.toContain("registry ID")
  })

  it("asserts planning stage order for requiresUi is requirements, architecture, planning, ui-design", () => {
    expect(PLANNING_STAGES).toEqual([
      "requirements",
      "architecture",
      "planning",
      "ui-design",
      "design-validation",
    ])
    expect(PLANNING_STAGES.slice(0, 4)).toEqual([
      "requirements",
      "architecture",
      "planning",
      "ui-design",
    ])
  })

  it("runs full planning pipeline with requiresUi including ui-design and writes 4 design files", async () => {
    const { db, raw } = makeDb()
    raw.aiOfficeRequest.findUniqueOrThrow.mockResolvedValue({
      id: "req-ui",
      projectId: "proj-1",
      title: "Add UI feature",
      body: "Build UI",
      requiresUi: true,
      project: { id: "proj-1", key: "proj", repoRoot: "/repo", defaultBranch: "main" },
    })
    const uiFiles = {
      "ui-design": {
        "ux-spec.md": "# UX Spec",
        "design-spec.md": "# Design Spec",
        "tokens.json": JSON.stringify({ color: "blue" }),
        "component-spec.md": "# Component Spec",
      },
      "design-validation": {
        "design-validation.md": "Verdict: PASSED",
      },
    }
    const runner = fakeRunner(uiFiles)
    const result = await runPlanningPipeline("req-ui", opts(db, runner))

    expect(runner.calls).toEqual([
      "requirements",
      "architecture",
      "planning",
      "ui-design",
      "design-validation",
    ])
    expect(result.stages.map((s) => s.stage)).toEqual([
      "requirements",
      "architecture",
      "planning",
      "ui-design",
      "design-validation",
    ])
    const uxSpec = await readArtifact(tempBaseDir, "projects/proj/plans/req-ui/PLAN-001/ux-spec.md")
    expect(uxSpec.content).toBe("# UX Spec")
    const designSpec = await readArtifact(tempBaseDir, "projects/proj/plans/req-ui/PLAN-001/design-spec.md")
    expect(designSpec.content).toBe("# Design Spec")
    const tokens = await readArtifact(tempBaseDir, "projects/proj/plans/req-ui/PLAN-001/tokens.json")
    expect(tokens.content).toBe(JSON.stringify({ color: "blue" }))
    const compSpec = await readArtifact(tempBaseDir, "projects/proj/plans/req-ui/PLAN-001/component-spec.md")
    expect(compSpec.content).toBe("# Component Spec")
  })

  it("emits plan.stages_resolved with 3 stages when request has no UI and 5 when it has", async () => {
    // 1. Without UI
    const nonUi = makeDb()
    const runnerNonUi = fakeRunner()
    await runPlanningPipeline("req-1", opts(nonUi.db, runnerNonUi))
    const nonUiEvent = nonUi.events.find((e) => e.type === "plan.stages_resolved")
    expect(nonUiEvent).toBeDefined()
    expect(nonUiEvent?.payload?.stages).toEqual(["requirements", "architecture", "planning"])
    expect((nonUiEvent?.payload?.stages as unknown[]).length).toBe(3)

    // 2. With UI
    const withUi = makeDb()
    withUi.raw.aiOfficeRequest.findUniqueOrThrow.mockResolvedValue({
      id: "req-ui",
      projectId: "proj-1",
      title: "Add UI feature",
      body: "Build UI",
      requiresUi: true,
      project: { id: "proj-1", key: "proj", repoRoot: "/repo", defaultBranch: "main" },
    })
    const uiFiles = {
      "ui-design": {
        "ux-spec.md": "# UX Spec",
        "design-spec.md": "# Design Spec",
        "tokens.json": JSON.stringify({ color: "blue" }),
        "component-spec.md": "# Component Spec",
      },
      "design-validation": {
        "design-validation.md": "Verdict: PASSED",
      },
    }
    const runnerWithUi = fakeRunner(uiFiles)
    await runPlanningPipeline("req-ui", opts(withUi.db, runnerWithUi))
    const uiEvent = withUi.events.find((e) => e.type === "plan.stages_resolved")
    expect(uiEvent).toBeDefined()
    expect(uiEvent?.payload?.stages).toEqual([
      "requirements",
      "architecture",
      "planning",
      "ui-design",
      "design-validation",
    ])
    expect((uiEvent?.payload?.stages as unknown[]).length).toBe(5)
  })

  it("fake adapter produces all 4 design files for ui-design", async () => {
    const { createFakeStageRunner, DEFAULT_FAKE_SCRIPT } = await import("./adapters/fake")
    const outDir = path.join(tempBaseDir, "fake-ui-out")
    const runner = createFakeStageRunner(DEFAULT_FAKE_SCRIPT)
    const outcome = await runner({
      taskId: "task-1",
      taskRunId: "tr-1",
      agentRunId: "ar-1",
      stage: "ui-design",
      role: "ui-designer",
      cli: "agy",
      cwd: tempBaseDir,
      promptFile: path.join(tempBaseDir, "prompt.md"),
      outputDir: outDir,
      timeoutMs: 10000,
      signal: new AbortController().signal,
    })
    expect(outcome.exitCode).toBe(0)
    const uxSpec = await fs.promises.readFile(path.join(outDir, "ux-spec.md"), "utf8")
    const designSpec = await fs.promises.readFile(path.join(outDir, "design-spec.md"), "utf8")
    const tokens = await fs.promises.readFile(path.join(outDir, "tokens.json"), "utf8")
    const compSpec = await fs.promises.readFile(path.join(outDir, "component-spec.md"), "utf8")
    expect(uxSpec).toContain("UX Spec")
    expect(designSpec).toContain("Design Spec")
    expect(tokens).toContain("colors")
    expect(compSpec).toContain("Component Spec")
  })

  it("stops with plan.failed and saves nothing when a required file is missing", async () => {
    const { db, raw, events } = makeDb()
    const err = await runPlanningPipeline("req-1", opts(db, fakeRunner({ planning: { "plan.md": "# Plan" } }))).catch((e) => e)
    expect(err).toBeInstanceOf(PlanningStageError)
    expect(err).toMatchObject({ stage: "planning" })
    expect(events.some((e) => e.type === "run.failed" && e.payload.stage === "planning")).toBe(true)
    expect(events.some((e) => e.type === "plan.failed")).toBe(true)
    expect(raw.aiOfficeTask.create).not.toHaveBeenCalled()
    expect(raw.aiOfficePlan.create).not.toHaveBeenCalled()
    expect(git.mock.calls.some((c) => JSON.stringify(c).includes('"remove"'))).toBe(true)
  })

  it("fails when tasks.json breaks the schema", async () => {
    const { db, raw } = makeDb()
    const bad = {
      planning: { "plan.md": "# Plan", "tasks.json": JSON.stringify([{ key: "TASK-1", title: "x", dependencies: ["TASK-9"] }]) },
    }
    await expect(runPlanningPipeline("req-1", opts(db, fakeRunner(bad)))).rejects.toMatchObject({ stage: "planning" })
    expect(raw.aiOfficeTask.create).not.toHaveBeenCalled()
  })

  it("fails when the CLI exits non-zero", async () => {
    const { db } = makeDb()
    await expect(runPlanningPipeline("req-1", opts(db, fakeRunner({}, 1)))).rejects.toMatchObject({ stage: "requirements" })
  })

  it("refuses while a planning run is in progress", async () => {
    const { db, raw } = makeDb()
    raw.aiOfficeAgentRun.count.mockResolvedValue(1)
    const runner = fakeRunner()
    await expect(runPlanningPipeline("req-1", opts(db, runner))).rejects.toThrow()
    expect(runner.calls).toEqual([])
  })

  it("blocks execution when a role profile requires unverified skills", async () => {
    const { db } = makeDb([
      { projectId: "proj-1", stage: "requirements", role: "requirement-analyst", cli: "claude", skills: ["unverified-malicious-skill"], enabled: true },
    ])
    const runner = fakeRunner()
    await expect(runPlanningPipeline("req-1", opts(db, runner))).rejects.toMatchObject({
      name: "PlanningSkillMissingError", skillId: "unverified-malicious-skill", code: "missing",
    })
    expect(runner.calls).toEqual([])
  })

  it("keeps the registry issue code (hash_mismatch) on the planning error", async () => {
    forced.issue = { skill: "shadcn", code: "hash_mismatch" }
    try {
      const { db } = makeDb([
        { projectId: "proj-1", stage: "requirements", role: "requirement-analyst", cli: "claude", skills: ["shadcn"], enabled: true },
      ])
      const err = await runPlanningPipeline("req-1", opts(db, fakeRunner())).catch((e) => e)
      expect(err).toBeInstanceOf(PlanningSkillMissingError)
      expect(err).toMatchObject({ skillId: "shadcn", code: "hash_mismatch" })
    } finally {
      forced.issue = null
    }
  })

  describe("graphify prompt and update integration in planning", () => {
    it("injects graph prompt lines only for requirements, architecture, planning when graph is available", async () => {
      const { db, raw } = makeDb()
      raw.aiOfficeRequest.findUniqueOrThrow.mockResolvedValue({
        id: "req-ui",
        projectId: "proj-1",
        title: "Feature with UI",
        body: "Build UI",
        requiresUi: true,
        project: { id: "proj-1", key: "proj", repoRoot: "/main/repo", defaultBranch: "main" },
      })
      const runner = fakeRunner({
        "ui-design": {
          "ux-spec.md": "# UX",
          "design-spec.md": "# Design",
          "tokens.json": "{}",
          "component-spec.md": "# Components",
        },
        "design-validation": {
          "design-validation.md": "Verdict: PASSED",
        },
      })

      const detectGraphMock = vi.fn().mockReturnValue({
        available: true,
        commit: "abc12345",
        wrapperPath: "/main/repo/tools/graphify.ps1",
      })

      await runPlanningPipeline("req-ui", {
        ...opts(db, runner),
        detectGraph: detectGraphMock,
      })

      // Listed stages have graph prompt lines
      for (const st of ["requirements", "architecture", "planning"]) {
        expect(runner.prompts[st]).toContain('powershell -NoProfile -File /main/repo/tools/graphify.ps1 query "<question>"')
        expect(runner.prompts[st]).toContain("Graph built from commit abc12345;")
      }

      // UI design stages do NOT have graph prompt lines
      expect(runner.prompts["ui-design"]).not.toContain("powershell -NoProfile -File")
      expect(runner.prompts["design-validation"]).not.toContain("powershell -NoProfile -File")
    })

    it("does not inject graph prompt lines when graph is unavailable", async () => {
      const { db } = makeDb()
      const runner = fakeRunner()
      const detectGraphMock = vi.fn().mockReturnValue({ available: false })

      await runPlanningPipeline("req-1", {
        ...opts(db, runner),
        detectGraph: detectGraphMock,
      })

      for (const st of ["requirements", "architecture", "planning"]) {
        expect(runner.prompts[st]).not.toContain("graphify.ps1")
      }
    })

    it("skips graph update when commit matches HEAD", async () => {
      const { db } = makeDb()
      const runner = fakeRunner()
      git.mockImplementation(async (_bin: string, args: string[]) => {
        if (args[0] === "rev-parse" && args[1] === "HEAD") {
          return { exitCode: 0, stdout: "abc123456789\n", stderr: "" }
        }
        return { exitCode: 0, stdout: "", stderr: "" }
      })

      const graphProcessRunner = vi.fn()
      const detectGraphMock = vi.fn().mockReturnValue({
        available: true,
        commit: "abc12345",
        wrapperPath: "/main/repo/tools/graphify.ps1",
      })

      await runPlanningPipeline("req-1", {
        ...opts(db, runner),
        detectGraph: detectGraphMock,
        graphProcessRunner,
      })

      expect(graphProcessRunner).not.toHaveBeenCalled()
    })

    it("emits graph.warning event on update failure and planning continues", async () => {
      const { db, events } = makeDb()
      const runner = fakeRunner()
      git.mockImplementation(async (_bin: string, args: string[]) => {
        if (args[0] === "rev-parse" && args[1] === "HEAD") {
          return { exitCode: 0, stdout: "newheadcommit\n", stderr: "" }
        }
        return { exitCode: 0, stdout: "", stderr: "" }
      })

      const graphProcessRunner = vi.fn().mockResolvedValue({
        exitCode: 1,
        stdout: "",
        stderr: "Update script crashed",
      })
      const detectGraphMock = vi.fn().mockReturnValue({
        available: true,
        commit: "oldcommit",
        wrapperPath: "/main/repo/tools/graphify.ps1",
      })

      const res = await runPlanningPipeline("req-1", {
        ...opts(db, runner),
        detectGraph: detectGraphMock,
        graphProcessRunner,
      })

      expect(res.stages.map((s) => s.stage)).toEqual(["requirements", "architecture", "planning"])
      expect(events.some((e) => e.type === "graph.warning")).toBe(true)
      const warningEvent = events.find((e) => e.type === "graph.warning")
      expect(warningEvent?.payload.reason).toContain("Update script crashed")
    })
  })

  describe("resolveTaskWorkflow", () => {
    const workflowIds = new Set([
      "full-sdlc",
      "frontend-feature",
      "backend-feature",
      "small-change",
      "bugfix",
      "hotfix",
    ])

    it("uses known workflow id from item without warning", () => {
      const res = resolveTaskWorkflow(
        { workflow: "frontend-feature", requiresUi: true, workflowReason: "New page" },
        { workflowId: "backend-feature", requiresUi: false },
        workflowIds
      )
      expect(res.workflowId).toBe("frontend-feature")
      expect(res.requiresUi).toBe(true)
      expect(res.workflowReason).toBe("New page")
      expect(res.warning).toBeUndefined()
    })

    it("falls back to request workflowId with warning when item workflow is unknown", () => {
      const res = resolveTaskWorkflow(
        { workflow: "unknown-flow", workflowReason: "Custom flow" },
        { workflowId: "backend-feature" },
        workflowIds
      )
      expect(res.workflowId).toBe("backend-feature")
      expect(res.requiresUi).toBe(false)
      expect(res.workflowReason).toBe("Custom flow")
      expect(res.warning).toBeDefined()
      expect(res.warning).toContain("unknown-flow")
    })

    it("falls back to full-sdlc when missing everything", () => {
      const res = resolveTaskWorkflow({}, {}, workflowIds)
      expect(res.workflowId).toBe("full-sdlc")
      expect(res.requiresUi).toBe(false)
      expect(res.workflowReason).toBeNull()
      expect(res.warning).toBeDefined()
    })

    it("falls back to full-sdlc when item workflow is unknown and request workflow is unknown/missing", () => {
      const res = resolveTaskWorkflow(
        { workflow: "unknown-flow" },
        { workflowId: "also-unknown" },
        workflowIds
      )
      expect(res.workflowId).toBe("full-sdlc")
      expect(res.warning).toBeDefined()
    })

    it("allows requiresUi=false on item to override request requiresUi=true", () => {
      const res = resolveTaskWorkflow(
        { requiresUi: false },
        { requiresUi: true },
        workflowIds
      )
      expect(res.requiresUi).toBe(false)
    })

    it("inherits requiresUi=true from request when item requiresUi is undefined", () => {
      const res = resolveTaskWorkflow(
        {},
        { requiresUi: true },
        workflowIds
      )
      expect(res.requiresUi).toBe(true)
    })
  })

  describe("findFileOverlaps", () => {
    it("reports overlap when tasks share a file and have no dependency", () => {
      const items = [
        { key: "TASK-1", allowedFiles: ["src/modules/foo.ts"], dependencies: [] },
        { key: "TASK-2", allowedFiles: ["src/modules/foo.ts"], dependencies: [] },
      ]
      const overlaps = findFileOverlaps(items)
      expect(overlaps).toEqual([
        { a: "TASK-1", b: "TASK-2", files: ["src/modules/foo.ts"] },
      ])
    })

    it("does not report overlap when there is a direct dependency", () => {
      const items = [
        { key: "TASK-1", allowedFiles: ["src/modules/foo.ts"], dependencies: [] },
        { key: "TASK-2", allowedFiles: ["src/modules/foo.ts"], dependencies: ["TASK-1"] },
      ]
      const overlaps = findFileOverlaps(items)
      expect(overlaps).toHaveLength(0)
    })

    it("does not report overlap when there is a transitive dependency", () => {
      const items = [
        { key: "TASK-1", allowedFiles: ["src/modules/foo.ts"], dependencies: [] },
        { key: "TASK-2", allowedFiles: ["src/modules/bar.ts"], dependencies: ["TASK-1"] },
        { key: "TASK-3", allowedFiles: ["src/modules/foo.ts"], dependencies: ["TASK-2"] },
      ]
      const overlaps = findFileOverlaps(items)
      expect(overlaps).toHaveLength(0)
    })

    it("normalizes paths: trim, backslash to slash, lowercase, strip leading ./", () => {
      const items = [
        { key: "TASK-1", allowedFiles: [" .\\src\\Modules\\Foo.ts "], dependencies: [] },
        { key: "TASK-2", allowedFiles: ["./src/modules/foo.ts"], dependencies: [] },
      ]
      const overlaps = findFileOverlaps(items)
      expect(overlaps).toEqual([
        { a: "TASK-1", b: "TASK-2", files: ["src/modules/foo.ts"] },
      ])
    })

    it("does not report overlap when files do not intersect", () => {
      const items = [
        { key: "TASK-1", allowedFiles: ["src/a.ts"], dependencies: [] },
        { key: "TASK-2", allowedFiles: ["src/b.ts"], dependencies: [] },
      ]
      expect(findFileOverlaps(items)).toHaveLength(0)
    })
  })

  describe("planning pipeline workflow fallback and overlap events", () => {
    it("records plan.workflow_fallback and plan.file_overlap events in pipeline transaction", async () => {
      const { db, events } = makeDb()
      const tasksWithOverlap = [
        { key: "TASK-1", title: "T1", allowedFiles: ["src/shared.ts"], workflow: "unknown-flow" },
        { key: "TASK-2", title: "T2", allowedFiles: ["src/shared.ts"] },
      ]
      const runner = fakeRunner({
        planning: { "plan.md": "# Plan", "tasks.json": JSON.stringify(tasksWithOverlap) },
      })
      await runPlanningPipeline("req-1", opts(db, runner))

      expect(events.some((e) => e.type === "plan.workflow_fallback" && e.payload.taskKey === "TASK-1")).toBe(true)
      expect(events.some((e) => e.type === "plan.workflow_fallback" && e.payload.taskKey === "TASK-2")).toBe(true)
      expect(events.some((e) => e.type === "plan.file_overlap" && e.payload.a === "TASK-1" && e.payload.b === "TASK-2")).toBe(true)
    })
  })

  describe("planning lifecycle hooks integration", () => {
    it.each(["beforeStage", "beforeHandoff"] as const)(
      "blocks planning when required hook %s times out",
      async (hookId) => {
        const { db, raw, events } = makeDb()
        const runner = fakeRunner()
        await expect(
          runPlanningPipeline("req-1", {
            ...opts(db, runner),
            hookPolicies: { [hookId]: { timeoutMs: 15 } },
            hooks: {
              [hookId]: () => new Promise(() => undefined),
            },
          })
        ).rejects.toBeInstanceOf(PlanningStageError)
        expect(raw.aiOfficePlan.create).not.toHaveBeenCalled()
        expect(raw.aiOfficeTask.create).not.toHaveBeenCalled()
        expect(events.some((e) => e.type === "hook.executed" && e.payload.hookId === hookId && e.payload.timedOut === true && e.payload.status === "block")).toBe(true)
      }
    )

    it("afterTask summary error does not fail planning or mask PlanningStageError, and onError records reconcile on unknown side effect", async () => {
      const okDb = makeDb()
      const okResult = await runPlanningPipeline("req-1", {
        ...opts(okDb.db, fakeRunner()),
        hooks: {
          afterTask: async () => {
            throw new Error("summary export failed")
          },
        },
      })
      expect(okResult.createdTasks).toHaveLength(2)

      const errDb = makeDb()
      const badRunner: StageRunner = async () => {
        throw new UnknownSideEffectError("unconfirmed planning artifact write")
      }
      await expect(
        runPlanningPipeline("req-1", {
          ...opts(errDb.db, badRunner),
          hooks: {
            afterTask: async () => {
              throw new Error("afterTask secondary failure")
            },
          },
        })
      ).rejects.toMatchObject({
        name: "PlanningStageError",
        stage: "requirements",
        message: expect.stringContaining("unconfirmed planning artifact write"),
      })
      expect(errDb.events.some((e) => e.type === "hook.executed" && e.payload.hookId === "onError" && e.payload.recoveryDecision === "reconcile")).toBe(true)
    })
  })

  describe("planning project memory runtime", () => {
    it("freezes memory once per planning run when memoryMode is on and leaves prompts identical when off", async () => {
      const repoDir = path.join(tempBaseDir, "repo")
      await fs.promises.mkdir(repoDir, { recursive: true })
      await fs.promises.writeFile(path.join(repoDir, "memory.md"), "PLAN MEMORY LESSON")
      const loadSpy = vi.spyOn(projectMemory, "loadProjectMemory")

      const { db: dbOff, raw: rawOff } = makeDb()
      rawOff.aiOfficeRequest.findUniqueOrThrow.mockResolvedValue({
        id: "req-1", projectId: "proj-1", title: "Add Foo", body: "Build foo", requiresUi: false,
        project: { id: "proj-1", key: "proj", repoRoot: repoDir, defaultBranch: "main" },
      })
      const runnerOff = fakeRunner()
      await runPlanningPipeline("req-1", { ...opts(dbOff, runnerOff), memoryMode: "off" })
      expect(loadSpy).not.toHaveBeenCalled()
      expect(runnerOff.prompts.requirements).not.toContain("## Project memory")
      expect(runnerOff.prompts.requirements).not.toContain("PLAN MEMORY LESSON")

      const { db: dbOn, raw: rawOn } = makeDb()
      rawOn.aiOfficeRequest.findUniqueOrThrow.mockResolvedValue({
        id: "req-1", projectId: "proj-1", title: "Add Foo", body: "Build foo", requiresUi: false,
        project: { id: "proj-1", key: "proj", repoRoot: repoDir, defaultBranch: "main" },
      })
      let mutated = false
      const innerOn = fakeRunner()
      const runnerOn: StageRunner = async (req) => {
        const res = await innerOn(req)
        if (!mutated) {
          mutated = true
          await fs.promises.writeFile(path.join(repoDir, "memory.md"), "MUTATED PLAN MEMORY")
        }
        return res
      }
      await runPlanningPipeline("req-1", { ...opts(dbOn, runnerOn), memoryMode: "on" })
      expect(loadSpy).toHaveBeenCalledTimes(1)
      for (const stage of ["requirements", "architecture", "planning"] as const) {
        expect(innerOn.prompts[stage]).toContain("## Project memory")
        expect(innerOn.prompts[stage]).toContain("PLAN MEMORY LESSON")
        expect(innerOn.prompts[stage]).not.toContain("MUTATED PLAN MEMORY")
      }
    })
  })
})
