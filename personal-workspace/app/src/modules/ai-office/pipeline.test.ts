import { CAPABILITIES, actionDigest, type PermissionState, type PlatformAction } from "./execution-permissions"
import { capturePermissionSnapshots } from "./execution-permissions"
import { buildClaudeArgv } from "./adapters/claude"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { execFileSync } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import type { PrismaClient } from "@/generated/prisma/client"

vi.mock("@/server/db", () => ({ prisma: {} }))
vi.mock("./events", () => ({ recordEvent: vi.fn() }))
vi.mock("./audit", () => ({ recordAuditLog: vi.fn().mockResolvedValue({}) }))
vi.mock("./process", async (orig) => {
  const actual = await orig<typeof import("./process")>()
  return { ...actual, killOwnedProcessTree: vi.fn(actual.killOwnedProcessTree) }
})

import { recordEvent } from "./events"
import { killOwnedProcessTree, runHostCommand } from "./process"
import { createFakeStageRunner, DEFAULT_FAKE_SCRIPT, fakeHandoffStep, type FakeStageStep } from "./adapters/fake"
import type { StageRunner } from "./adapters/types"
import { runTaskPipeline, RESUME_MODE, type PipelineDeps } from "./pipeline"
import { loadWorkflows } from "./workflows"
import { loadSeedProfilesFromYaml } from "./roles-seed"
import { resolveEffectiveProfiles } from "./roles"
import { captureRunContext } from "./run-context"
import { sha256Lf } from "./rule-index"
import { sha256Lf as memorySha256Lf } from "./project-memory-contract"
import * as projectMemory from "./project-memory"
import * as verificationOutput from "./verification-output"
import { createHookExecutionStore, HookTransientError, UnknownSideEffectError } from "./lifecycle-hooks"

type Row = Record<string, any> // eslint-disable-line @typescript-eslint/no-explicit-any

/** Minimal in-memory Prisma stand-in with transaction rollback. */
function makeDb() {
  let state = {
    tasks: [{ id: "t1", projectId: "p1", planId: "plan1", key: "TASK-1", title: "T", state: "QUEUED", version: 1, branch: null, worktreePath: null }] as Row[],
    taskRuns: [{ id: "r1", taskId: "t1", attempt: 1, status: "pending", profileSnapshot: { profiles: [] } }] as Row[],
    plans: [{ id: "plan1", requestId: "req1", request: { id: "req1", requiresUi: false } }] as Row[],
    agentRuns: [] as Row[],
    handoffs: [] as Row[],
    artifacts: [] as Row[],
    events: [] as Row[],
    approvals: [] as Row[],
    dependencies: [] as Row[],
  }
  let seq = 0
  let eventSeq = 0
  const match = (row: Row, where: Row) =>
    Object.entries(where).every(([k, v]) => {
      if (k === "OR") return v.some((clause: Row) => match(row, clause))
      if (v && typeof v === "object" && "notIn" in v) return !v.notIn.includes(row[k])
      if (v && typeof v === "object" && "in" in v) return v.in.includes(row[k])
      return row[k] === v
    })
  const one = (rows: Row[], where: Row) => rows.find((r) => match(r, where)) ?? null
  const must = (rows: Row[], where: Row) => {
    const r = one(rows, where)
    if (!r) throw new Error("not found")
    return r
  }
  const apply = (row: Row, data: Row) => {
    for (const [k, v] of Object.entries(data)) {
      if (v && typeof v === "object" && "increment" in v) row[k] += v.increment
      else row[k] = v
    }
    return row
  }
  const db: Row = {
    aiOfficeTask: {
      findUnique: async ({ where }: Row) => one(state.tasks, where),
      findUniqueOrThrow: async ({ where }: Row) => ({ ...must(state.tasks, where) }),
      updateMany: async ({ where, data }: Row) => {
        const r = one(state.tasks, where)
        if (!r) return { count: 0 }
        apply(r, data)
        return { count: 1 }
      },
      update: async ({ where, data }: Row) => apply(must(state.tasks, where), data),
    },
    aiOfficeTaskDependency: {
      findMany: async ({ where }: Row) => state.dependencies.filter((r) => match(r, where)),
    },
    aiOfficeTaskRun: {
      findFirst: async ({ where }: Row) => one(state.taskRuns, where),
      findUniqueOrThrow: async ({ where }: Row) => ({ ...must(state.taskRuns, where) }),
      update: async ({ where, data }: Row) => apply(must(state.taskRuns, where), data),
    },
    aiOfficePlan: {
      findUnique: async ({ where }: Row) => one(state.plans, where),
      findUniqueOrThrow: async ({ where }: Row) => ({ ...must(state.plans, where) }),
    },
    aiOfficeProject: {
      findUniqueOrThrow: async () => ({ id: "p1", key: "proj", repoRoot: "/repo", defaultBranch: "main", protectedBranches: ["main"] }),
    },
    aiOfficeAgentProfile: { findMany: async () => [] },
    aiOfficeApproval: {
      findFirst: async ({ where }: Row) => state.approvals.filter((r) => match(r, where)).at(-1) ?? null,
    },
    aiOfficeAgentRun: {
      create: async ({ data }: Row) => {
        const row = { id: `ar-${++seq}`, seq, pid: null, ...data }
        state.agentRuns.push(row)
        return { ...row }
      },
      update: async ({ where, data }: Row) => apply(must(state.agentRuns, where), data),
      findUnique: async ({ where }: Row) => one(state.agentRuns, where),
      findFirst: async ({ where }: Row) => [...state.agentRuns].filter((r) => match(r, where)).sort((a, b) => b.seq - a.seq)[0] ?? null,
      count: async ({ where }: Row) => state.agentRuns.filter((r) => match(r, where)).length,
      findMany: async ({ where }: Row) => state.agentRuns.filter((r) => match(r, where)).sort((a, b) => b.seq - a.seq),
    },
    aiOfficeHandoff: {
      create: async ({ data }: Row) => {
        state.handoffs.push({ id: `h-${++seq}`, ...data })
        return { id: `h-${seq}` }
      },
    },
    aiOfficeEvent: {
      create: async ({ data }: Row) => {
        const row = { id: `ev-${++eventSeq}`, ...data }
        state.events.push(row)
        return { ...row }
      },
      findMany: async ({ where }: Row) => {
        return state.events.filter((e) => match(e, where))
      },
    },
    aiOfficeArtifact: {
      create: async ({ data }: Row) => void state.artifacts.push(data),
      findMany: async ({ where }: Row) => state.artifacts.filter((row) => match(row, where)),
    },
    $transaction: async (cb: (tx: unknown) => Promise<unknown>) => {
      const snap = structuredClone(state)
      try {
        return await cb(db)
      } catch (e) {
        state = snap
        throw e
      }
    },
  }
  return {
    db: db as unknown as PrismaClient,
    get: () => state,
    setTaskState: (s: string) => {
      const t = state.tasks[0]
      t.state = s
      t.version += 1
    },
  }
}

let tmp: string
let events: Row[]
const commit = vi.fn()

beforeEach(() => {
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), "aoc-pipe-"))
  events = []
  vi.mocked(recordEvent).mockImplementation(async (_tx, p) => {
    events.push(p)
    if ((_tx as Row)?.aiOfficeEvent?.create) {
      await (_tx as Row).aiOfficeEvent.create({ data: p })
    }
    return {} as never
  })
  commit.mockReset().mockResolvedValue({ sha: "abc123", report: { ignored: [], held: [], outsidePlan: [], deleted: [] } })
  vi.mocked(killOwnedProcessTree).mockClear()
})
afterEach(() => fs.rmSync(tmp, { recursive: true, force: true }))

const deps = (extra: PipelineDeps = {}): PipelineDeps => ({
  run: async (_bin, args) => ({
    exitCode: args.includes("--show-prefix") ? 0 : 1,
    stdout: "",
    stderr: "",
    durationMs: 1,
    timedOut: false,
  }),
  prepareWorktree: async () => ({ generated: [] }),
  ensureWorktree: async () => ({ path: path.join(tmp, "wt"), branch: "ai-office/TASK-1", created: true }),
  provisionProjectDb: async ({ key }) => ({
    key,
    port: 5434,
    composeFile: path.join(tmp, "docker-compose.db.yml"),
    urls: {
      dev: "postgresql://u:p@127.0.0.1:5434/d",
      test: "postgresql://u:p@127.0.0.1:5434/t",
      shadow: "postgresql://u:p@127.0.0.1:5434/s",
    },
  }),
  syncDevDb: async () => ({ kind: "up-to-date" }),
  writeEnvFiles: async () => ({ missing: [] }),
  storageRoot: path.join(tmp, "storage"),
  commit,
  checkFileScope: async (options) => ({ baseCommit: options.baseCommit ?? "HEAD", files: [], ownFiles: [], pendingFiles: [], outsideProject: [], outsidePlan: [], deleted: [], ignored: [], held: [], stagedFiles: [], protectedCandidates: [], mode: options.scopeMode ?? "off", enforcement: options.legacyScope ? "legacy-report-only" : options.scopeMode === "on" ? "strict" : "report-only" }),
  heartbeatMs: 10,
  ...extra,
})
const go = (h: ReturnType<typeof makeDb>, runner: StageRunner, extra?: PipelineDeps) =>
  runTaskPipeline(
    h.db,
    { taskRunId: "r1", runner, artifactsRoot: path.join(tmp, "art"), worktreesRoot: path.join(tmp, "wts"), signal: new AbortController().signal },
    deps(extra)
  )
const stagesRun = (h: ReturnType<typeof makeDb>) => h.get().agentRuns.map((r) => r.stage)
DEFAULT_FAKE_SCRIPT["browser-qa"] = [
  fakeHandoffStep(
    {
      "browser-report.json": '{"passed":1,"failed":0}',
      "browser-qa.md": "# Browser QA\n\nPassed.",
    },
    { from: "browser-qa-engineer", to: "git-manager" }
  ),
]
const script = (over: Record<string, FakeStageStep[]>) => ({ ...DEFAULT_FAKE_SCRIPT, ...over })
const failingTests = fakeHandoffStep({ "test-report.json": '{"passed":1,"failed":2}' })
const changes = fakeHandoffStep({ "final-review.md": "Verdict: changes" })
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))

/** The context a run without a frozen snapshot gets (mode off), for tests that need a specific rollout mode. */
function legacyContext(allowedFiles: string[]) {
  return {
    schemaVersion: 1, verification: "unverified", delivery: "selected", mode: "off", projectId: "p1", taskId: "t1",
    baseCommit: null, inputTreeHash: null, metadata: { allowedFiles }, stages: {}, ruleManifest: [],
    permissionSnapshot: { allowedFiles, enforcementMode: "prompt-only", reason: "test" },
    selectionDiagnostics: [], contextEstimate: { estimated: true, estimateMethod: "chars_div_4_ceil", rulesTokens: 0 },
  }
}

describe("runTaskPipeline", () => {
  it.each([
    ["low", false, "seed", "sonnet", false],
    ["low", true, "seed", "sonnet", true],
    ["medium", false, "seed", "opus", true],
    ["high", false, "seed", "opus", true],
    [undefined, false, "seed", "opus", true],
    ["low", false, "absent", "opus", false],
    ["low", false, "null", "opus", false],
  ] as const)("routes review for risk=%s backend=%s alternate=%s", async (risk, touchesBackend, alternate, expectedModel, securityRan) => {
    const h = makeDb()
    const seed = loadSeedProfilesFromYaml().find((p) => p.stage === "final-review")!
    // Rehydrate only fields present in a persisted Prisma profile; the alternate lives in JSON.
    const persisted = {
      stage: seed.stage, role: seed.role, cli: seed.cli, model: seed.model, effort: seed.effort,
      skills: [], permissions: JSON.parse(JSON.stringify(seed.permissions)) as Record<string, unknown>,
    }
    if (alternate === "absent") delete persisted.permissions.model_low_risk
    if (alternate === "null") persisted.permissions.model_low_risk = null
    h.get().taskRuns[0].profileSnapshot = { profiles: resolveEffectiveProfiles([persisted]) }
    const wf = (await loadWorkflows()).get("backend-feature")!
    h.get().taskRuns[0].policySnapshot = {
      workflow: { ...wf, stages: wf.stages.filter((s) => ["security", "final-review"].includes(s.id)) },
      execution: { risk, touchesBackend },
      runContext: { ...legacyContext([]), mode: "shadow" },
    }
    const fake = createFakeStageRunner(DEFAULT_FAKE_SCRIPT)
    const models: Record<string, string | undefined> = {}
    const runner: StageRunner = async (request) => {
      models[request.stage] = request.model
      return fake(request)
    }
    expect((await go(h, runner)).finalState).toBe("COMPLETED")
    expect(stagesRun(h)).toEqual(securityRan ? ["security", "final-review"] : ["final-review"])
    expect(models["final-review"]).toBe(expectedModel)
    expect(events.find((e) => e.type === "run.started" && e.payload.stage === "final-review")?.payload.model).toBe(expectedModel)
    expect(events.some((e) => e.type === "stage.skipped" && e.payload.stage === "security")).toBe(!securityRan)
  })

  it("with the rules flag off, a low-risk task still runs security and the full review model", async () => {
    const h = makeDb()
    const seed = loadSeedProfilesFromYaml().find((p) => p.stage === "final-review")!
    h.get().taskRuns[0].profileSnapshot = { profiles: resolveEffectiveProfiles([{
      stage: seed.stage, role: seed.role, cli: seed.cli, model: seed.model, effort: seed.effort,
      skills: [], permissions: JSON.parse(JSON.stringify(seed.permissions)) as Record<string, unknown>,
    }]) }
    const wf = (await loadWorkflows()).get("backend-feature")!
    h.get().taskRuns[0].policySnapshot = {
      workflow: { ...wf, stages: wf.stages.filter((s) => ["security", "final-review"].includes(s.id)) },
      execution: { risk: "low", touchesBackend: false },
      runContext: legacyContext([]),
    }
    const fake = createFakeStageRunner(DEFAULT_FAKE_SCRIPT)
    const models: Record<string, string | undefined> = {}
    const runner: StageRunner = async (request) => {
      models[request.stage] = request.model
      return fake(request)
    }
    expect((await go(h, runner)).finalState).toBe("COMPLETED")
    expect(stagesRun(h)).toEqual(["security", "final-review"])
    expect(models["final-review"]).toBe("opus")
  })

  async function frozenContext(mode: "on" | "shadow" | "off" = "on") {
    const rulesDir = path.join(tmp, "rules")
    fs.mkdirSync(rulesDir)
    const rules = [
      { id: "core", path: "global.md", layer: "core", priority: 1000, always: true },
      { id: "coding", path: "coding.md", layer: "workflow", priority: 90 },
      { id: "testing", path: "testing.md", layer: "test", priority: 80 },
      { id: "security", path: "security.md", layer: "workflow", priority: 70 },
      { id: "browser", path: "browser-qa.md", layer: "workflow", priority: 60 },
      { id: "extra", path: "extra.md", layer: "syntax", priority: 50, stages: ["verification"], match: { any: [{ paths: ["app/**/*.tsx"] }] } },
    ].map((r) => ({ version: 1, summary: "fixture", ...r }))
    for (const rule of rules) fs.writeFileSync(path.join(rulesDir, rule.path), `FROZEN ${rule.id}\n`)
    fs.writeFileSync(path.join(rulesDir, "index.yaml"), JSON.stringify({ version: 1, rules }))
    return { rulesDir, context: await captureRunContext({
      mode, rulesDir, projectId: "p1", taskId: "t1", baseCommit: "a".repeat(40), inputTreeHash: "b".repeat(40),
      metadata: { allowedFiles: ["docs/approved.md"] },
      stages: [
        { stage: "implementation", role: "developer" }, { stage: "verification", role: "qa-engineer" },
        { stage: "security", role: "auditor" }, { stage: "browser-qa", role: "browser-qa-engineer" },
        { stage: "final-review", role: "release-reviewer" },
      ],
    }) }
  }
  const contextGit: NonNullable<PipelineDeps["run"]> = async (_command, args) => ({
    exitCode: 0, stderr: "", timedOut: false, durationMs: 1,
    stdout: args.includes("--show-prefix") ? "" : args.includes("--name-only") ? "app/new.tsx\0" : args.includes("--others") ? "" : "a".repeat(40),
  })

  it("inlines frozen stage rules, adds diff applicability without grants and persists manifest", async () => {
    const h = makeDb()
    const { rulesDir, context } = await frozenContext()
    const original = JSON.stringify(context)
    h.get().taskRuns[0].policySnapshot = { runContext: context }
    const fake = createFakeStageRunner(DEFAULT_FAKE_SCRIPT)
    const prompts: Record<string, string> = {}
    const runner: StageRunner = async (request) => {
      prompts[request.stage] = fs.readFileSync(request.promptFile, "utf8")
      if (request.stage === "implementation") {
        fs.writeFileSync(path.join(rulesDir, "extra.md"), "CHANGED")
        fs.unlinkSync(path.join(rulesDir, "global.md"))
      }
      return fake(request)
    }
    expect((await go(h, runner, { run: contextGit })).finalState).toBe("COMPLETED")
    expect(prompts.verification).toContain("FROZEN extra")
    expect(prompts.verification).toContain("FROZEN testing")
    expect(prompts.security).toContain("FROZEN security")
    expect(prompts.security).not.toContain("CHANGED")
    const artifact = h.get().artifacts.find((a) => a.path.endsWith("rules-manifest.json") && a.producedByRunId === h.get().agentRuns[1].id)!
    const manifest = JSON.parse(fs.readFileSync(artifact.path, "utf8"))
    expect(manifest).toMatchObject({ taskRunId: "r1", projectId: "p1", taskId: "t1", stage: "verification", role: "qa-engineer", indexDigest: context.indexDigest })
    expect(manifest.ruleManifest).toEqual(expect.arrayContaining([
      expect.objectContaining({ id: "extra", sha256: sha256Lf("FROZEN extra\n") }),
    ]))
    for (const field of ["catalogue", "stages", "metadata", "projectRule", "permissionSnapshot", "providedPolicy"]) expect(manifest).not.toHaveProperty(field)
    expect(JSON.stringify(manifest)).not.toContain("FROZEN")
    expect(JSON.stringify(manifest)).not.toContain('"text"')
    expect(JSON.stringify(context)).toBe(original)
  })

  it("resume uses the saved on snapshot even after rollout is switched off", async () => {
    const h = makeDb()
    const { rulesDir, context } = await frozenContext()
    h.setTaskState("RUNNING")
    h.get().taskRuns[0].policySnapshot = { runContext: context }
    fs.rmSync(rulesDir, { recursive: true })
    vi.stubEnv("AI_OFFICE_RULES_MODE", "off")
    try {
      expect((await go(h, createFakeStageRunner(DEFAULT_FAKE_SCRIPT), { run: contextGit })).finalState).toBe("COMPLETED")
    } finally { vi.unstubAllEnvs() }
  })

  it("shadow preserves legacy rules and does not inline selected catalogue rules", async () => {
    const h = makeDb()
    const { context } = await frozenContext("shadow")
    h.get().taskRuns[0].policySnapshot = { runContext: context, rolePolicies: Object.fromEntries(["developer", "qa-engineer", "auditor", "browser-qa-engineer", "release-reviewer"].map((role) => [role, { layers: [{ source: "legacy.md", text: "LEGACY RULES" }] }])) }
    const fake = createFakeStageRunner(DEFAULT_FAKE_SCRIPT)
    const runner: StageRunner = async (request) => {
      const prompt = fs.readFileSync(request.promptFile, "utf8")
      expect(prompt).toContain("LEGACY RULES")
      expect(prompt).not.toContain("FROZEN core")
      return fake(request)
    }
    expect((await go(h, runner)).finalState).toBe("COMPLETED")
    const artifact = h.get().artifacts.find((a) => a.path.endsWith("rules-manifest.json"))!
    expect(fs.readFileSync(artifact.path, "utf8")).not.toContain("LEGACY RULES")
  })

  it("adds the registry description to each skill line in the prompt", async () => {
    const h = makeDb()
    h.get().taskRuns[0].profileSnapshot.profiles = [{ stage: "implementation", role: "developer", cli: "agy", enabled: true, skills: ["fixture"] }]
    const skillPath = path.join(tmp, "SKILL.md")
    fs.writeFileSync(skillPath, "SKILL\n")
    const validateSkills = vi.fn().mockResolvedValue({ ok: true, resolved: [{ id: "fixture", version: "1", cli: "agy", kind: "repo-skill", path: skillPath, sha256: sha256Lf("SKILL\n") }] })
    const fake = createFakeStageRunner(DEFAULT_FAKE_SCRIPT)
    const lines: string[] = []
    const runner: StageRunner = async (request) => {
      const prompt = fs.readFileSync(request.promptFile, "utf8")
      lines.push(...prompt.split("\n").filter((l) => l.startsWith("- fixture v1")))
      return fake(request)
    }
    await go(h, runner, { validateSkills, skillRegistry: [{ id: "fixture", description: "Use when   testing\nprompts" }] })
    expect(lines.length).toBeGreaterThan(0)
    expect(lines[0]).toContain("- fixture v1 (Use when testing prompts): ")
  })

  it.each(["off", "shadow"] as const)("%s keeps the legacy SKILL.md prompt when the skill directory contains a symlink", async (mode) => {
    const h = makeDb()
    const { context } = await frozenContext(mode)
    h.get().taskRuns[0].policySnapshot = { runContext: context }
    h.get().taskRuns[0].profileSnapshot.profiles = [{ stage: "implementation", role: "developer", cli: "agy", enabled: true, skills: [] }]
    const skillDir = path.join(tmp, "skill")
    fs.mkdirSync(skillDir)
    const skillPath = path.join(skillDir, "SKILL.md")
    fs.writeFileSync(skillPath, "LEGACY SKILL\n")
    const validateSkills = vi.fn().mockResolvedValue({ ok: true, resolved: [{ id: "fixture", version: "1", cli: "agy", kind: "repo-skill", path: skillPath, sha256: sha256Lf("LEGACY SKILL\n") }] })
    const baseline = makeDb()
    baseline.get().taskRuns[0] = structuredClone(h.get().taskRuns[0])
    const before: Record<string, string> = {}
    const baselineRunner = createFakeStageRunner(DEFAULT_FAKE_SCRIPT)
    expect((await go(baseline, async (request) => {
      before[request.stage] = fs.readFileSync(request.promptFile, "utf8")
      return baselineRunner(request)
    }, { validateSkills })).finalState).toBe("COMPLETED")
    fs.symlinkSync(skillPath, path.join(skillDir, "link"))
    const fake = createFakeStageRunner(DEFAULT_FAKE_SCRIPT)
    const runner: StageRunner = async (request) => {
      const prompt = fs.readFileSync(request.promptFile, "utf8")
      expect(prompt).toBe(before[request.stage])
      const source = request.contextDir ? path.join(request.contextDir, "skill-1/SKILL.md") : skillPath
      expect(prompt.split("Skills: read each SKILL.md before you start and follow it:\n")[1]).toBe(`- fixture v1: ${source}`)
      if (request.contextDir) {
        expect(fs.readFileSync(source, "utf8")).toBe("LEGACY SKILL\n")
        expect(fs.readdirSync(path.dirname(source))).toEqual(["SKILL.md"])
      }
      return fake(request)
    }
    expect((await go(h, runner, { validateSkills })).finalState).toBe("COMPLETED")
  })

  it("blocks a mismatched frozen role before invoking the CLI", async () => {
    const h = makeDb()
    const { context } = await frozenContext()
    context.stages.implementation.role = "auditor"
    h.get().taskRuns[0].policySnapshot = { runContext: context }
    const runner = vi.fn(createFakeStageRunner(DEFAULT_FAKE_SCRIPT))
    expect((await go(h, runner, { run: contextGit })).finalState).toBe("FAILED")
    expect(events).toContainEqual(expect.objectContaining({ type: "task.failed", payload: expect.objectContaining({ errorKind: "blocked" }) }))
    expect(runner).not.toHaveBeenCalled()
  })

  it("fake chain reaches COMPLETED with 5 accepted handoffs in stage order (no git agent run)", async () => {
    const h = makeDb()
    const res = await go(h, createFakeStageRunner(DEFAULT_FAKE_SCRIPT))
    expect(res.finalState).toBe("COMPLETED")
    expect(stagesRun(h)).toEqual(["implementation", "verification", "security", "browser-qa", "final-review"])
    expect(h.get().handoffs.map((x) => x.status)).toEqual(Array(5).fill("accepted"))
    expect(h.get().artifacts.some((a) => a.path.endsWith("git-receipt.json"))).toBe(true)
    expect(commit).toHaveBeenCalledWith(expect.objectContaining({ branch: "ai-office/TASK-1" }))
    expect(h.get().taskRuns[0].status).toBe("succeeded")
    const legacyManifest = h.get().artifacts.find((a) => a.path.endsWith("rules-manifest.json"))!
    expect(JSON.parse(fs.readFileSync(legacyManifest.path, "utf8"))).toMatchObject({ schemaVersion: 1, verification: "unverified", mode: "off" })
    const moves = events.filter((e) => e.type === "task.state_changed").map((e) => e.payload.to)
    expect(moves).toEqual(["RUNNING", "VERIFYING", "REVIEWING", "COMPLETED"])
    const started = events.filter((e) => e.type === "run.started")
    expect(started[0].payload).toMatchObject({ stage: "implementation", role: "developer", cli: "claude" })
    expect(started[0].payload.agentRunId).toBeTruthy()
  })

  it("hands approved checks and accepted evidence to their downstream stages", async () => {
    const h = makeDb()
    h.get().taskRuns[0].policySnapshot = { execution: { allowedFiles: ["src/"], verification: ["npm run lint"] } }
    const fake = createFakeStageRunner(DEFAULT_FAKE_SCRIPT)
    const prompts: Record<string, string> = {}
    const runner: StageRunner = async (request) => {
      prompts[request.stage] = fs.readFileSync(request.promptFile!, "utf8")
      return fake(request)
    }
    expect((await go(h, runner)).finalState).toBe("COMPLETED")
    expect(prompts.implementation).toContain("Approved file scope: src/")
    expect(prompts.verification).toContain("npm run lint")
    expect(prompts.security).toContain("Accepted verification evidence:")
    expect(prompts["final-review"]).toContain("Accepted security evidence:")
    expect(prompts["final-review"]).toContain("Accepted browser-qa evidence:")
  })

  it("gives final review the platform's plan approval record, and only final review", async () => {
    const h = makeDb()
    h.get().approvals.push({ scope: "plan", targetId: "plan1", action: "approve", channel: "web", digest: "d".repeat(64), createdAt: new Date("2026-11-23T11:24:46Z") })
    const fake = createFakeStageRunner(DEFAULT_FAKE_SCRIPT)
    const prompts: Record<string, string> = {}
    const runner: StageRunner = async (request) => {
      prompts[request.stage] = fs.readFileSync(request.promptFile!, "utf8")
      return fake(request)
    }
    expect((await go(h, runner)).finalState).toBe("COMPLETED")
    expect(prompts["final-review"]).toContain("Platform approval record:")
    expect(prompts["final-review"]).toContain("2026-11-23T11:24:46")
    expect(prompts["final-review"]).toContain("d".repeat(64))
    expect(prompts["final-review"]).toContain("not a change request")
    expect(prompts.implementation).not.toContain("Platform approval record")
  })

  it("does not claim an approval record when the plan has none", async () => {
    const h = makeDb()
    const fake = createFakeStageRunner(DEFAULT_FAKE_SCRIPT)
    const prompts: Record<string, string> = {}
    const runner: StageRunner = async (request) => {
      prompts[request.stage] = fs.readFileSync(request.promptFile!, "utf8")
      return fake(request)
    }
    expect((await go(h, runner)).finalState).toBe("COMPLETED")
    expect(prompts["final-review"]).not.toContain("Platform approval record")
  })

  it("gives final review the plan's acceptance documents when the task has no stage context", async () => {
    const h = makeDb()
    const planDir = path.join(tmp, "plan")
    fs.mkdirSync(planDir, { recursive: true })
    fs.writeFileSync(path.join(planDir, "acceptance.md"), "criteria")
    fs.writeFileSync(path.join(planDir, "plan.md"), "plan")
    h.get().plans[0].artifactDir = planDir
    const fake = createFakeStageRunner(DEFAULT_FAKE_SCRIPT)
    const prompts: Record<string, string> = {}
    const runner: StageRunner = async (request) => {
      prompts[request.stage] = fs.readFileSync(request.promptFile!, "utf8")
      return fake(request)
    }
    expect((await go(h, runner)).finalState).toBe("COMPLETED")
    expect(prompts["final-review"]).toContain(path.join(planDir, "acceptance.md"))
    expect(prompts["final-review"]).toContain(path.join(planDir, "plan.md"))
    expect(prompts["final-review"]).not.toContain("requirements.md")
  })

  it("failing verification loops back at most 3 times then FAILED(test_fail)", async () => {
    const h = makeDb()
    const res = await go(h, createFakeStageRunner(script({ verification: [failingTests] })))
    expect(res.finalState).toBe("FAILED")
    expect(stagesRun(h).filter((s) => s === "implementation")).toHaveLength(4)
    expect(stagesRun(h).filter((s) => s === "verification")).toHaveLength(4)
    expect(events.filter((e) => e.type === "test.failed")).toHaveLength(3)
    expect(events.find((e) => e.type === "task.failed")?.payload.errorKind).toBe("test_fail")
    expect(events.some((e) => e.type === "task.needs_input")).toBe(false)
  })

  it("passes the test report to the next implementation as a bug report", async () => {
    const h = makeDb()
    const seen: string[] = []
    const inner = createFakeStageRunner(script({ verification: [failingTests, DEFAULT_FAKE_SCRIPT.verification[0]] }))
    const res = await go(h, async (req) => {
      if (req.stage === "implementation") seen.push(fs.readFileSync(req.promptFile, "utf8"))
      return inner(req)
    })
    expect(res.finalState).toBe("COMPLETED")
    expect(seen[0]).not.toContain("Bug report")
    expect(seen[1]).toContain('"failed":2')
  })

  it("final-review changes get two automatic fix cycles, then the task fails", async () => {
    const h = makeDb()
    const res = await go(
      h,
      createFakeStageRunner(script({ verification: [failingTests, DEFAULT_FAKE_SCRIPT.verification[0]], "final-review": [changes] }))
    )
    expect(res.finalState).toBe("FAILED")
    // 1 verification loop + 2 review loops: 4 implementation runs, and the third review ends the task
    expect(stagesRun(h).filter((s) => s === "implementation")).toHaveLength(4)
    expect(stagesRun(h).filter((s) => s === "final-review")).toHaveLength(3)
    const moves = events.filter((e) => e.type === "task.state_changed").map((e) => `${e.payload.from}>${e.payload.to}`)
    expect(moves).toContain("REVIEWING>RUNNING")
    expect(moves.at(-1)).toBe("REVIEWING>FAILED")
    expect(String(events.find((e) => e.type === "task.failed")?.payload.reason)).toContain("needs human input")
  })

  it("tells the reviewer to give File and Fix for every finding, and the approved file scope", async () => {
    const h = makeDb()
    h.get().taskRuns[0].policySnapshot = { execution: { allowedFiles: ["src/a.ts"] } }
    const fake = createFakeStageRunner(DEFAULT_FAKE_SCRIPT)
    const prompts: Record<string, string> = {}
    await go(h, async (request) => {
      prompts[request.stage] = fs.readFileSync(request.promptFile!, "utf8")
      return fake(request)
    })
    expect(prompts["final-review"]).toContain("Approved file scope: src/a.ts")
    expect(prompts["final-review"]).toContain("`File:`")
    expect(prompts["final-review"]).toContain("`Fix:`")
    expect(prompts["final-review"]).toContain("Never criticise without a `Fix:`")
  })

  it("final-review stops at once when every finding is Owner: human", async () => {
    const h = makeDb()
    const humanOnly = fakeHandoffStep({ "final-review.md": "Verdict: changes\n- plan.md wording\nOwner: human\n- missing approval\nOwner: human" })
    const res = await go(h, createFakeStageRunner(script({ "final-review": [humanOnly] })))
    expect(res.finalState).toBe("FAILED")
    expect(stagesRun(h).filter((s) => s === "implementation")).toHaveLength(1)
    expect(String(events.find((e) => e.type === "task.failed")?.payload.reason)).toContain("Owner: human")
  })

  it("final-review separates Must fix vs Follow-up and implementation fix rerun adds root-cause rule", async () => {
    const h = makeDb()
    const fake = createFakeStageRunner(script({ verification: [failingTests, DEFAULT_FAKE_SCRIPT.verification[0]] }))
    const promptsByStage: Record<string, string[]> = {}
    await go(h, async (request) => {
      ;(promptsByStage[request.stage] ??= []).push(fs.readFileSync(request.promptFile!, "utf8"))
      return fake(request)
    })
    expect(promptsByStage["final-review"][0]).toContain("## Must fix")
    expect(promptsByStage["final-review"][0]).toContain("Write `Verdict: changes` only when Must fix has at least one finding")
    expect(promptsByStage["implementation"][0]).not.toContain("every place with the same flaw")
    expect(promptsByStage["implementation"][1]).toContain("every place with the same flaw")
  })

  it("final-review still loops when one finding is Owner: developer or untagged", async () => {
    const h = makeDb()
    const mixed = fakeHandoffStep({ "final-review.md": "Verdict: changes\nOwner: human\nOwner: developer" })
    await go(h, createFakeStageRunner(script({ "final-review": [mixed, DEFAULT_FAKE_SCRIPT["final-review"][0]] })))
    expect(stagesRun(h).filter((s) => s === "implementation")).toHaveLength(2)
  })

  it("a fix run that leaves the worktree unchanged stops the task before verification", async () => {
    const h = makeDb()
    const run = vi.fn().mockImplementation(async (_bin: string, args: string[]) => ({
      exitCode: 0,
      stdout: args.includes("--show-prefix") ? "" : "same",
      stderr: "",
      durationMs: 1,
      timedOut: false,
    }))
    const res = await go(h, createFakeStageRunner(script({ verification: [failingTests] })), { run })
    expect(res.finalState).toBe("FAILED")
    expect(stagesRun(h)).toEqual(["implementation", "verification", "implementation"])
    expect(String(events.find((e) => e.type === "task.failed")?.payload.reason)).toContain("changed nothing")
    // a retry resumes after implementation: the code is unchanged and already built
    expect(events.find((e) => e.type === "task.failed")?.payload.stage).toBe("verification")
  })

  it("a manual retry that finds the fix already in the worktree goes on to verification", async () => {
    const h = makeDb()
    h.get().taskRuns[0].policySnapshot = { retryCheckpoint: { stage: "implementation", sourceRunId: "previous-run" } }
    const run = vi.fn().mockImplementation(async (_bin: string, args: string[]) => ({
      exitCode: 0,
      stdout: args.includes("--show-prefix") ? "" : "same",
      stderr: "",
      durationMs: 1,
      timedOut: false,
    }))
    const res = await go(h, createFakeStageRunner(script({})), { run })
    expect(res.finalState).toBe("COMPLETED")
  })

  it("a fix run that changes the worktree goes on to verification", async () => {
    const h = makeDb()
    let n = 0
    const run = vi.fn().mockImplementation(async (_bin: string, args: string[]) => ({
      exitCode: 0,
      stdout: args.includes("--show-prefix") ? "" : `v${Math.floor(n++ / 3)}`,
      stderr: "",
      durationMs: 1,
      timedOut: false,
    }))
    const res = await go(h, createFakeStageRunner(script({ verification: [failingTests, DEFAULT_FAKE_SCRIPT.verification[0]] })), { run })
    expect(res.finalState).toBe("COMPLETED")
  })

  it("a fix run that only edits an untracked file still counts as a change", async () => {
    const h = makeDb()
    let blobs = 0
    const run = vi.fn().mockImplementation(async (_bin: string, args: string[]) => ({
      exitCode: 0,
      stdout: args.includes("--show-prefix") ? "" : args.includes("hash-object") ? `blob${blobs++}` : "same",
      stderr: "",
      durationMs: 1,
      timedOut: false,
    }))
    const res = await go(h, createFakeStageRunner(script({ verification: [failingTests, DEFAULT_FAKE_SCRIPT.verification[0]] })), { run })
    expect(res.finalState).toBe("COMPLETED")
    expect(run.mock.calls.some(([, args]) => (args as string[]).includes("hash-object"))).toBe(true)
  })

  it("final-review changes still use the shared budget when verification already spent it", async () => {
    const h = makeDb()
    const res = await go(
      h,
      createFakeStageRunner(script({ verification: [failingTests, failingTests, failingTests, failingTests] }))
    )
    expect(res.finalState).toBe("FAILED")
    expect(stagesRun(h).filter((s) => s === "implementation")).toHaveLength(4)
  })

  it("a rejected handoff never advances state", async () => {
    const h = makeDb()
    const bad: FakeStageStep = {
      exitCode: 0,
      writeFiles: { "implementation.md": "x", "changed-files.json": "[]" },
      handoff: {
        fromRole: "developer",
        toRole: "qa",
        claimedChecks: {},
        artifacts: [
          { path: "implementation.md", type: "md", sha256: "0".repeat(64) },
          { path: "changed-files.json", type: "json", sha256: "0".repeat(64) },
        ],
      },
    }
    const res = await go(h, createFakeStageRunner(script({ implementation: [bad] })))
    expect(res.finalState).toBe("FAILED")
    expect(stagesRun(h)).toEqual(["implementation"])
    expect(h.get().handoffs.map((x) => x.status)).toEqual(["rejected"])
    expect(h.get().agentRuns[0]).toMatchObject({ status: "failed" })
  })

  it("pipeline is idempotent when the same job is delivered twice", async () => {
    const h = makeDb()
    const inner = createFakeStageRunner(DEFAULT_FAKE_SCRIPT)
    const spy = vi.fn(inner)
    await go(h, spy)
    const again = await go(h, spy)
    expect(again.finalState).toBe("COMPLETED")
    expect(spy).toHaveBeenCalledTimes(5)
  })

  it("cancel during implementation kills the tree and ends CANCELLED", async () => {
    const h = makeDb()
    const slow = { ...DEFAULT_FAKE_SCRIPT.implementation[0], delayMs: 400 }
    const p = go(h, createFakeStageRunner(script({ implementation: [slow] })))
    await wait(60)
    h.setTaskState("CANCEL_REQUESTED")
    const res = await p
    expect(res.finalState).toBe("CANCELLED")
    expect(killOwnedProcessTree).toHaveBeenCalledWith(expect.anything(), "ar-1")
    expect(stagesRun(h)).toEqual(["implementation"])
    expect(h.get().agentRuns[0].status).toBe("cancelled")
    expect(h.get().taskRuns[0].status).toBe("cancelled")
  })

  it("does not report CANCELLED when the process could not be killed", async () => {
    const h = makeDb()
    vi.mocked(killOwnedProcessTree).mockResolvedValueOnce("kill_failed")
    const slow = { ...DEFAULT_FAKE_SCRIPT.implementation[0], delayMs: 400 }
    const p = go(h, createFakeStageRunner(script({ implementation: [slow] })))
    await wait(60)
    h.setTaskState("CANCEL_REQUESTED")
    const res = await p
    expect(res.finalState).toBe("CANCEL_REQUESTED")
    expect(h.get().tasks[0].state).toBe("CANCEL_REQUESTED")
    expect(h.get().agentRuns[0].status).toBe("running")
  })

  it("pause ends PAUSED and resume restarts the interrupted stage", async () => {
    expect(RESUME_MODE).toBe("restart-stage")
    const h = makeDb()
    const slow = { ...DEFAULT_FAKE_SCRIPT.implementation[0], delayMs: 400 }
    const runner = createFakeStageRunner(script({ implementation: [slow, DEFAULT_FAKE_SCRIPT.implementation[0]] }))
    const p = go(h, runner)
    await wait(60)
    h.setTaskState("PAUSE_REQUESTED")
    expect((await p).finalState).toBe("PAUSED")
    expect(h.get().agentRuns[0].status).toBe("paused")

    h.setTaskState("QUEUED") // resume
    const res = await go(h, runner)
    expect(res.finalState).toBe("COMPLETED")
    expect(stagesRun(h).filter((s) => s === "implementation")).toHaveLength(2)
    expect(h.get().agentRuns[0].status).toBe("paused")
  })

  it("re-validates skills before a stage and fails the task as blocked", async () => {
    const h = makeDb()
    const validateSkills = vi.fn().mockResolvedValue({ ok: false, issues: [{ skill: "ghost", code: "hash_mismatch" }] })
    const res = await go(h, createFakeStageRunner(DEFAULT_FAKE_SCRIPT), { validateSkills })
    expect(res.finalState).toBe("FAILED")
    expect(validateSkills).toHaveBeenCalledWith(expect.objectContaining({ stage: "implementation", cli: "claude" }))
    expect(h.get().agentRuns).toHaveLength(0)
    expect(events.find((e) => e.type === "task.failed")?.payload).toMatchObject({ errorKind: "blocked" })
  })

  it("puts the frozen rules of each stage's own role and its skills into the prompt", async () => {
    const h = makeDb()
    const layer = (source: string, text: string) => ({ layer: "role", source, sha256: "0".repeat(64), text })
    h.get().taskRuns[0].policySnapshot = {
      rolePolicies: Object.fromEntries(
        ["developer", "qa-engineer", "auditor", "browser-qa-engineer", "git-manager", "release-reviewer"].map((r) => [
          r,
          { sha256: "0".repeat(64), layers: [layer("global.md", "GLOBAL_RULE"), layer(`${r}.md`, `RULE_OF_${r}`)] },
        ])
      ),
    }
    const validateSkills = vi.fn().mockResolvedValue({
      ok: true,
      resolved: [{ id: "grilling", version: "1.0.0", cli: "claude", kind: "repo-skill", path: "/repo/.claude/skills/grilling/SKILL.md", sha256: "0".repeat(64) }],
    })
    const prompts: Record<string, string> = {}
    const inner = createFakeStageRunner(DEFAULT_FAKE_SCRIPT)
    const res = await go(h, async (req) => {
      prompts[req.stage] = fs.readFileSync(req.promptFile, "utf8")
      return inner(req)
    }, { validateSkills })
    expect(res.finalState).toBe("COMPLETED")
    expect(prompts.implementation).toContain("GLOBAL_RULE")
    expect(prompts.implementation).toContain("RULE_OF_developer")
    expect(prompts.security).toContain("RULE_OF_auditor")
    expect(prompts.security).not.toContain("RULE_OF_developer")
    expect(prompts.implementation).toContain("grilling v1.0.0: /repo/.claude/skills/grilling/SKILL.md")
  })

  it("blocks a stage whose role has no frozen rules in the run", async () => {
    const h = makeDb()
    h.get().taskRuns[0].policySnapshot = { rolePolicies: {} }
    const res = await go(h, createFakeStageRunner(DEFAULT_FAKE_SCRIPT))
    expect(res.finalState).toBe("FAILED")
    expect(h.get().agentRuns).toHaveLength(0)
    expect(events.find((e) => e.type === "task.failed")?.payload).toMatchObject({ errorKind: "blocked" })
  })

  it("fails the task as blocked when the commit hits a protected branch", async () => {
    const h = makeDb()
    const { ProtectedBranchError } = await import("./git-policy")
    commit.mockRejectedValue(new ProtectedBranchError("main"))
    const res = await go(h, createFakeStageRunner(DEFAULT_FAKE_SCRIPT))
    expect(res.finalState).toBe("FAILED")
    expect(events.find((e) => e.type === "task.failed")?.payload.errorKind).toBe("blocked")
    expect(stagesRun(h)).toContain("final-review")
    expect(h.get().artifacts.some((a) => a.path.endsWith("git-receipt.json"))).toBe(false)
  })

  it("pause then resume does not burn a fix cycle", async () => {
    const h = makeDb()
    const slow = { ...DEFAULT_FAKE_SCRIPT.implementation[0], delayMs: 300 }
    const runner = createFakeStageRunner(script({ implementation: [slow, DEFAULT_FAKE_SCRIPT.implementation[0]], verification: [failingTests] }))
    const p = go(h, runner)
    await wait(60)
    h.setTaskState("PAUSE_REQUESTED")
    expect((await p).finalState).toBe("PAUSED")
    h.setTaskState("QUEUED")
    const res = await go(h, runner)
    expect(res.finalState).toBe("FAILED")
    const impl = h.get().agentRuns.filter((r) => r.stage === "implementation")
    expect(impl.filter((r) => r.status !== "paused")).toHaveLength(4) // 1 first run + 3 real fix cycles
  })

  it("a runner that ignores abort never yields CANCELLED", async () => {
    const h = makeDb()
    const stubborn: StageRunner = () => wait(300).then(() => ({ exitCode: 0, timedOut: false, stdoutTail: "" }))
    const p = go(h, stubborn, { abortGraceMs: 30 })
    await wait(60)
    h.setTaskState("CANCEL_REQUESTED")
    const res = await p
    expect(res.finalState).toBe("CANCEL_REQUESTED")
    expect(h.get().tasks[0].state).toBe("CANCEL_REQUESTED")
    expect(h.get().agentRuns[0].status).toBe("running")
  })

  it("a runner that settles after abort ends CANCELLED, and the pid is recorded at spawn", async () => {
    const h = makeDb()
    let pidSeen: unknown
    const obedient: StageRunner = async (req) => {
      req.onSpawn?.(4242)
      await wait(20)
      pidSeen = h.get().agentRuns[0].pid
      await new Promise<void>((r) => req.signal.addEventListener("abort", () => r(), { once: true }))
      return { exitCode: 1, timedOut: false, stdoutTail: "" }
    }
    const p = go(h, obedient)
    await wait(80)
    h.setTaskState("CANCEL_REQUESTED")
    expect((await p).finalState).toBe("CANCELLED")
    expect(pidSeen).toBe(4242)
    expect(killOwnedProcessTree).toHaveBeenCalled()
  })

  it("redacts secrets from a git failure reason", async () => {
    const h = makeDb()
    commit.mockRejectedValue(new Error("fatal: push failed token=abc123supersecret"))
    const res = await go(h, createFakeStageRunner(DEFAULT_FAKE_SCRIPT))
    expect(res.finalState).toBe("FAILED")
    const reason = events.find((e) => e.type === "task.failed")?.payload.reason as string
    expect(reason).toContain("REDACTED")
    expect(reason).not.toContain("abc123supersecret")
  })

  it.each([
    ["conflicting verdicts", "Verdict: approve\nVerdict: changes"],
    ["no verdict", "looks fine"],
  ])("final-review with %s fails the handoff (check_failed)", async (_n, body) => {
    const h = makeDb()
    const res = await go(h, createFakeStageRunner(script({ "final-review": [fakeHandoffStep({ "final-review.md": body })] })))
    expect(res.finalState).toBe("FAILED")
    expect(h.get().handoffs.at(-1)).toMatchObject({ status: "rejected" })
    expect(h.get().handoffs.at(-1)?.rejectReason ?? "").toBeDefined()
  })

  it("a control request hitting the final transaction does not leave the agent run running", async () => {
    const h = makeDb()
    commit.mockImplementation(async () => {
      h.setTaskState("PAUSE_REQUESTED")
      return { sha: "abc123", report: { ignored: [], held: [], outsidePlan: [], deleted: [] } }
    })
    const res = await go(h, createFakeStageRunner(DEFAULT_FAKE_SCRIPT))
    expect(res.finalState).toBe("PAUSED")
    const gitRun = h.get().agentRuns.find((r) => r.stage === "git")
    expect(gitRun).toBeUndefined()
    expect(h.get().agentRuns.every((r) => r.status !== "running")).toBe(true)
  })

  // F1 & F3 & F4 Workflow execution tests
  it("F1: UI task skips stages with when: requires_ui:false and emits stage.skipped, non-UI task executes it", async () => {
    // 1. UI task (requiresUi: true)
    const hUi = makeDb()
    hUi.get().plans[0].request.requiresUi = true
    hUi.get().taskRuns[0].policySnapshot = {
      workflow: {
        id: "wf-ui",
        version: 1,
        sha256: "hash-ui",
        stages: [
          { id: "implementation", role: "developer" },
          { id: "security", role: "auditor", when: { requires_ui: false } },
        ],
      },
    }

    const resUi = await go(hUi, createFakeStageRunner(DEFAULT_FAKE_SCRIPT))
    expect(resUi.finalState).toBe("COMPLETED")
    expect(stagesRun(hUi)).toEqual(["implementation"])
    expect(stagesRun(hUi)).not.toContain("security")
    expect(events.some((e) => e.type === "stage.skipped" && e.payload?.stage === "security")).toBe(true)

    // 2. Non-UI task (requiresUi: false)
    events = []
    const hNonUi = makeDb()
    hNonUi.get().plans[0].request.requiresUi = false
    hNonUi.get().taskRuns[0].policySnapshot = {
      workflow: {
        id: "wf-non-ui",
        version: 1,
        sha256: "hash-non-ui",
        stages: [
          { id: "implementation", role: "developer" },
          { id: "security", role: "auditor", when: { requires_ui: false } },
        ],
      },
    }

    const resNonUi = await go(hNonUi, createFakeStageRunner(DEFAULT_FAKE_SCRIPT))
    expect(resNonUi.finalState).toBe("COMPLETED")
    expect(stagesRun(hNonUi)).toEqual(["implementation", "security"])
  })

  it("filters stage skills by task scope and evaluates security when condition (4 cases)", async () => {
    const defaultSkills = [
      "vercel-react-best-practices",
      "shadcn",
      "prisma-client-api",
      "incremental-implementation",
      "test-driven-development",
    ]

    const cases = [
      {
        name: "chỉ UI",
        requiresUi: true,
        execution: { touchesBackend: false },
        expectedSkills: [
          "vercel-react-best-practices",
          "shadcn",
          "incremental-implementation",
          "test-driven-development",
        ],
        securityRan: false,
      },
      {
        name: "chỉ backend",
        requiresUi: false,
        execution: { touchesBackend: true },
        expectedSkills: [
          "prisma-client-api",
          "incremental-implementation",
          "test-driven-development",
        ],
        securityRan: true,
      },
      {
        name: "cả hai",
        requiresUi: true,
        execution: { touchesBackend: true },
        expectedSkills: defaultSkills,
        securityRan: true,
      },
      {
        name: "task cũ",
        requiresUi: true,
        execution: undefined,
        expectedSkills: [
          "vercel-react-best-practices",
          "shadcn",
          "incremental-implementation",
          "test-driven-development",
        ],
        securityRan: false,
      },
    ]

    for (const c of cases) {
      events = []
      const h = makeDb()
      h.get().plans[0].request.requiresUi = c.requiresUi
      h.get().tasks[0].requiresUi = c.requiresUi
      h.get().taskRuns[0].profileSnapshot = {
        profiles: [
          {
            stage: "implementation",
            role: "developer",
            cli: "claude",
            enabled: true,
            skills: defaultSkills,
          },
          {
            stage: "security",
            role: "auditor",
            cli: "claude",
            enabled: true,
            skills: [],
          },
        ],
      }
      h.get().taskRuns[0].policySnapshot = {
        workflow: {
          id: "small-change",
          version: 1,
          sha256: "hash-sc",
          stages: [
            { id: "implementation", role: "developer" },
            { id: "security", role: "auditor", when: { touches_backend: true } },
          ],
        },
        execution: c.execution,
      }

      let capturedImplementationSkills: string[] | undefined
      const validateSkills = vi.fn().mockImplementation(async (input: { stage: string; skills: string[] }) => {
        if (input.stage === "implementation") {
          capturedImplementationSkills = input.skills
        }
        return { ok: true, resolved: [] }
      })

      const res = await go(h, createFakeStageRunner(DEFAULT_FAKE_SCRIPT), { validateSkills })
      expect(res.finalState).toBe("COMPLETED")
      expect(capturedImplementationSkills).toEqual(c.expectedSkills)
      const securitySkipped = events.some((e) => e.type === "stage.skipped" && e.payload?.stage === "security")
      expect(!securitySkipped).toBe(c.securityRan)
    }
  })

  it("task.requiresUi false overrides request true in pipeline stage resolution", async () => {
    const h = makeDb()
    h.get().plans[0].request.requiresUi = true
    h.get().tasks[0].requiresUi = false
    h.get().taskRuns[0].policySnapshot = {
      workflow: {
        id: "wf-ui-override",
        version: 1,
        sha256: "hash-ui-override",
        stages: [
          { id: "implementation", role: "developer" },
          { id: "security", role: "auditor", when: { requires_ui: false } },
        ],
      },
    }

    events = []
    const res = await go(h, createFakeStageRunner(DEFAULT_FAKE_SCRIPT))
    expect(res.finalState).toBe("COMPLETED")
    expect(stagesRun(h)).toEqual(["implementation", "security"])
    expect(events.some((e) => e.type === "stage.skipped" && e.payload?.stage === "security")).toBe(false)
  })

  it("task.requiresUi null falls back to request requiresUi in pipeline stage resolution", async () => {
    const h = makeDb()
    h.get().plans[0].request.requiresUi = true
    h.get().tasks[0].requiresUi = null
    h.get().taskRuns[0].policySnapshot = {
      workflow: {
        id: "wf-ui-fallback",
        version: 1,
        sha256: "hash-ui-fallback",
        stages: [
          { id: "implementation", role: "developer" },
          { id: "security", role: "auditor", when: { requires_ui: false } },
        ],
      },
    }

    events = []
    const res = await go(h, createFakeStageRunner(DEFAULT_FAKE_SCRIPT))
    expect(res.finalState).toBe("COMPLETED")
    expect(stagesRun(h)).toEqual(["implementation"])
    expect(stagesRun(h)).not.toContain("security")
    expect(events.some((e) => e.type === "stage.skipped" && e.payload?.stage === "security")).toBe(true)
  })

  it("F3: human gate is bypassed in execution without runner ever called", async () => {
    const h = makeDb()
    h.get().taskRuns[0].policySnapshot = {
      workflow: {
        id: "wf-human-gate",
        version: 1,
        sha256: "hash-gate",
        stages: [
          { id: "approval", gate: "human" },
          { id: "implementation", role: "developer" },
          { id: "deploy-approval", gate: "human" },
        ],
      },
    }

    const runner = vi.fn().mockImplementation(createFakeStageRunner(DEFAULT_FAKE_SCRIPT))
    const res = await go(h, runner)
    expect(res.finalState).toBe("COMPLETED")
    expect(stagesRun(h)).toEqual(["implementation"])
    // Runner is never called with gate stages
    for (const call of runner.mock.calls) {
      expect(call[0].stage).not.toBe("approval")
      expect(call[0].stage).not.toBe("deploy-approval")
    }
  })

  it("F3: role priority: profile -> stageDef.role -> DEFAULT_ROLE", async () => {
    // 1. stageDef.role overrides DEFAULT_ROLE
    const h1 = makeDb()
    h1.get().taskRuns[0].policySnapshot = {
      workflow: {
        id: "wf-role-def",
        version: 1,
        sha256: "hash-r1",
        stages: [
          { id: "implementation", role: "custom-dev" },
        ],
      },
    }
    await go(h1, createFakeStageRunner(DEFAULT_FAKE_SCRIPT))
    expect(h1.get().agentRuns[0]?.role).toBe("custom-dev")

    // 2. profile overrides stageDef.role
    const h2 = makeDb()
    h2.get().taskRuns[0].profileSnapshot = {
      profiles: [{ stage: "implementation", role: "super-dev", cli: "claude", enabled: true }],
    }
    h2.get().taskRuns[0].policySnapshot = {
      workflow: {
        id: "wf-role-prof",
        version: 1,
        sha256: "hash-r2",
        stages: [
          { id: "implementation", role: "custom-dev" },
        ],
      },
    }
    await go(h2, createFakeStageRunner(DEFAULT_FAKE_SCRIPT))
    expect(h2.get().agentRuns[0]?.role).toBe("super-dev")
  })

  it("F3: stage missing role fails with FAILED(blocked) and runner is never called for that stage", async () => {
    const { DEFAULT_ROLE } = (await import("./pipeline")) as unknown as {
      DEFAULT_ROLE?: Record<string, string | undefined>
    }
    // Simulate missing role across profile, stageDef.role, and DEFAULT_ROLE
    const origRole = DEFAULT_ROLE?.implementation
    if (DEFAULT_ROLE) {
      delete DEFAULT_ROLE.implementation
    }
    try {
      const h = makeDb()
      h.get().taskRuns[0].policySnapshot = {
        workflow: {
          id: "wf-missing-role",
          version: 1,
          sha256: "hash-mr",
          stages: [
            { id: "implementation" }, // no role in stageDef, no profile, DEFAULT_ROLE deleted
          ],
        },
      }
      const runner = vi.fn().mockImplementation(createFakeStageRunner(DEFAULT_FAKE_SCRIPT))
      const res = await go(h, runner)
      expect(res.finalState).toBe("FAILED")
      expect(runner).not.toHaveBeenCalled()
      expect(events.some((e) => e.type === "task.failed" && e.payload?.errorKind === "blocked")).toBe(true)
    } finally {
      if (DEFAULT_ROLE && origRole !== undefined) {
        DEFAULT_ROLE.implementation = origRole
      }
    }
  })

  it("F3: active stage with unknown id fails with FAILED(blocked) and does not silently ignore", async () => {
    const h = makeDb()
    h.get().taskRuns[0].policySnapshot = {
      workflow: {
        id: "wf-unknown-stage",
        version: 1,
        sha256: "hash-unknown",
        stages: [
          { id: "some-unsupported-stage", role: "tester" },
        ],
      },
    }
    const runner = vi.fn().mockImplementation(createFakeStageRunner(DEFAULT_FAKE_SCRIPT))
    const res = await go(h, runner)
    expect(res.finalState).toBe("FAILED")
    expect(runner).not.toHaveBeenCalled()
    expect(events.some((e) => e.type === "task.failed" && e.payload?.errorKind === "blocked")).toBe(true)
  })

  it("F4: workflow with no executable stages transitions to FAILED(blocked) with reason and runner is not called", async () => {
    const h = makeDb()
    h.get().taskRuns[0].policySnapshot = {
      workflow: {
        id: "wf-empty-exec",
        version: 1,
        sha256: "hash-empty",
        stages: [
          { id: "requirements", role: "analyst" },
          { id: "approval", gate: "human" },
        ],
      },
    }
    const runner = vi.fn().mockImplementation(createFakeStageRunner(DEFAULT_FAKE_SCRIPT))
    const res = await go(h, runner)
    expect(res.finalState).toBe("FAILED")
    expect(runner).not.toHaveBeenCalled()
    const failEvent = events.find((e) => e.type === "task.failed")
    expect(failEvent?.payload?.errorKind).toBe("blocked")
    expect(failEvent?.payload?.reason).toContain("workflow has no executable stages")
  })

  it("G1: hotfix workflow with deployment stage does not fail as blocked and completes execution", async () => {
    const h = makeDb()
    h.get().taskRuns[0].policySnapshot = {
      workflow: {
        id: "hotfix",
        version: 1,
        sha256: "hash-hotfix",
        stages: [
          { id: "planning", role: "task-planner" },
          { id: "approval", gate: "human" },
          { id: "implementation", role: "developer" },
          { id: "verification", role: "qa-engineer", on_failure: { goto: "implementation", max_fix_cycles: 3 } },
          { id: "git", role: "git-manager" },
          { id: "final-review", role: "release-reviewer" },
          { id: "deploy-approval", gate: "human" },
          { id: "deployment", role: "release-manager" },
        ],
      },
    }

    const runner = vi.fn().mockImplementation(createFakeStageRunner(DEFAULT_FAKE_SCRIPT))
    const res = await go(h, runner)
    expect(res.finalState).toBe("COMPLETED")
    expect(stagesRun(h)).toEqual(["implementation", "verification", "final-review"])
    expect(events.some((e) => e.type === "task.failed")).toBe(false)
  })

  it("G2: missing plan or request fails task as FAILED(blocked) with clear reason and runner is not called", async () => {
    const h = makeDb()
    h.get().plans = []
    h.get().taskRuns[0].policySnapshot = {
      workflow: {
        id: "wf-test",
        version: 1,
        sha256: "hash-test",
        stages: [{ id: "implementation", role: "developer" }],
      },
    }
    const runner = vi.fn().mockImplementation(createFakeStageRunner(DEFAULT_FAKE_SCRIPT))
    const res = await go(h, runner)
    expect(res.finalState).toBe("FAILED")
    expect(runner).not.toHaveBeenCalled()
    const failEvent = events.find((e) => e.type === "task.failed")
    expect(failEvent?.payload?.errorKind).toBe("blocked")
    expect(failEvent?.payload?.reason).toContain("plan or request not found")
  })

  it("G3: does not re-emit stage.skipped on pipeline re-run/resume for the same taskRunId", async () => {
    const h = makeDb()
    h.get().plans[0].request.requiresUi = true
    h.get().taskRuns[0].policySnapshot = {
      workflow: {
        id: "wf-skip-twice",
        version: 1,
        sha256: "hash-st",
        stages: [
          { id: "implementation", role: "developer" },
          { id: "security", role: "auditor", when: { requires_ui: false } },
        ],
      },
    }

    const runner = createFakeStageRunner(DEFAULT_FAKE_SCRIPT)
    // Run 1
    const res1 = await go(h, runner)
    expect(res1.finalState).toBe("COMPLETED")

    // Count stage.skipped events for security
    const skippedEvents1 = events.filter((e) => e.type === "stage.skipped" && e.payload?.stage === "security")
    expect(skippedEvents1).toHaveLength(1)

    // Reset task state to RUNNING to simulate re-running pipeline for same taskRunId
    h.setTaskState("RUNNING")
    // Run 2 (same taskRunId "r1")
    const res2 = await go(h, runner)
    expect(res2.finalState).toBe("COMPLETED")

    // Assert stage.skipped was NOT re-emitted: total count is still 1
    const skippedEvents2 = events.filter((e) => e.type === "stage.skipped" && e.payload?.stage === "security")
    expect(skippedEvents2).toHaveLength(1)
  })

  it("records workflow.resolved without security stage for frontend-feature workflow", async () => {
    const workflows = await loadWorkflows()
    const wf = workflows.get("frontend-feature")!
    const h = makeDb()
    h.get().plans[0].request.requiresUi = true
    h.get().taskRuns[0].policySnapshot = {
      workflow: wf,
    }

    events = []
    const res = await go(h, createFakeStageRunner(DEFAULT_FAKE_SCRIPT))
    expect(res.finalState).toBe("COMPLETED")
    const resolvedEv = events.find((e) => e.type === "workflow.resolved")
    expect(resolvedEv).toBeDefined()
    expect(resolvedEv?.payload?.workflowId).toBe("frontend-feature")
    expect(resolvedEv?.payload?.stages).toEqual(["implementation", "verification", "final-review", "git"])
    expect(resolvedEv?.payload?.stages).not.toContain("security")

    // Does not re-emit workflow.resolved on pipeline re-run/resume for the same taskRunId
    h.setTaskState("RUNNING")
    await go(h, createFakeStageRunner(DEFAULT_FAKE_SCRIPT))
    const resolvedEvents = events.filter((e) => e.type === "workflow.resolved")
    expect(resolvedEvents).toHaveLength(1)
  })

  it("git stage uses commit-message.md when present, falls back to default otherwise, and creates no agent run", async () => {
    // 1. When commit-message.md is present in implementation artifacts:
    const h1 = makeDb()
    const customCommitScript = script({
      implementation: [
        fakeHandoffStep({
          "implementation.md": "impl",
          "changed-files.json": "[]",
          "commit-message.md": "feat: custom commit title\n\nExtended body description",
        }),
      ],
    })
    const res1 = await go(h1, createFakeStageRunner(customCommitScript))
    expect(res1.finalState).toBe("COMPLETED")
    expect(commit).toHaveBeenCalledWith(
      expect.objectContaining({
        branch: "ai-office/TASK-1",
        message: "feat: custom commit title",
      })
    )
    expect(h1.get().agentRuns.some((r) => r.stage === "git")).toBe(false)
    expect(h1.get().artifacts.some((a) => a.path.endsWith("git-receipt.json"))).toBe(true)

    // 2. When commit-message.md is missing: falls back to <KEY>: <title>
    commit.mockClear()
    const h2 = makeDb()
    h2.get().tasks[0].id = "t2"
    h2.get().tasks[0].key = "TASK-2"
    h2.get().tasks[0].title = "Second task"
    h2.get().taskRuns[0].id = "r2"
    h2.get().taskRuns[0].taskId = "t2"
    const res2 = await runTaskPipeline(
      h2.db,
      { taskRunId: "r2", runner: createFakeStageRunner(DEFAULT_FAKE_SCRIPT), artifactsRoot: path.join(tmp, "art2"), worktreesRoot: path.join(tmp, "wts2"), signal: new AbortController().signal },
      deps()
    )
    expect(res2.finalState).toBe("COMPLETED")
    expect(commit).toHaveBeenCalledWith(
      expect.objectContaining({
        message: "TASK-2: Second task",
      })
    )
    expect(h2.get().agentRuns.some((r) => r.stage === "git")).toBe(false)

    // 3. When commit-message.md has first line > 200 chars: capped to 200
    commit.mockClear()
    const h3 = makeDb()
    h3.get().tasks[0].id = "t3"
    h3.get().taskRuns[0].id = "r3"
    h3.get().taskRuns[0].taskId = "t3"
    const longTitle = "a".repeat(250)
    const longCommitScript = script({
      implementation: [
        fakeHandoffStep({
          "implementation.md": "impl",
          "changed-files.json": "[]",
          "commit-message.md": longTitle,
        }),
      ],
    })
    const res3 = await runTaskPipeline(
      h3.db,
      { taskRunId: "r3", runner: createFakeStageRunner(longCommitScript), artifactsRoot: path.join(tmp, "art3"), worktreesRoot: path.join(tmp, "wts3"), signal: new AbortController().signal },
      deps()
    )
    expect(res3.finalState).toBe("COMPLETED")
    expect(commit).toHaveBeenCalledWith(
      expect.objectContaining({
        message: "a".repeat(200),
      })
    )
    expect(h3.get().agentRuns.some((r) => r.stage === "git")).toBe(false)

    // 4. When commit-message.md is written in worktree:
    commit.mockClear()
    const h4 = makeDb()
    h4.get().tasks[0].id = "t4"
    h4.get().tasks[0].key = "TASK-4"
    h4.get().taskRuns[0].id = "r4"
    h4.get().taskRuns[0].taskId = "t4"
    const res4 = await runTaskPipeline(
      h4.db,
      {
        taskRunId: "r4",
        runner: async (req) => {
          if (req.stage === "implementation") {
            fs.mkdirSync(req.cwd, { recursive: true })
            fs.writeFileSync(path.join(req.cwd, "commit-message.md"), "feat: worktree message\n")
          }
          return createFakeStageRunner(DEFAULT_FAKE_SCRIPT)(req)
        },
        artifactsRoot: path.join(tmp, "art4"),
        worktreesRoot: path.join(tmp, "wts4"),
        signal: new AbortController().signal,
      },
      deps()
    )
    expect(res4.finalState).toBe("COMPLETED")
    expect(commit).toHaveBeenCalledWith(
      expect.objectContaining({
        message: "feat: worktree message",
      })
    )
    expect(h4.get().agentRuns.some((r) => r.stage === "git")).toBe(false)
  })

  it("injects graph prompt lines only for implementation and final-review when graph is available", async () => {
    const h = makeDb()
    const prompts: Record<string, string> = {}
    const runner: StageRunner = async (req) => {
      prompts[req.stage] = fs.readFileSync(req.promptFile, "utf-8")
      return createFakeStageRunner(DEFAULT_FAKE_SCRIPT)(req)
    }

    const detectGraphMock = vi.fn().mockReturnValue({
      available: true,
      commit: "feedbeef",
      wrapperPath: "/repo/tools/graphify.ps1",
    })

    const res = await runTaskPipeline(
      h.db,
      {
        taskRunId: "r1",
        runner,
        artifactsRoot: path.join(tmp, "art-graph"),
        worktreesRoot: path.join(tmp, "wts-graph"),
        signal: new AbortController().signal,
      },
      {
        ...deps(),
        detectGraph: detectGraphMock,
        updateGraph: async ({ info }) => info,
      }
    )

    expect(res.finalState).toBe("COMPLETED")
    // implementation and final-review have graph prompt lines
    expect(prompts["implementation"]).toContain('powershell -NoProfile -File /repo/tools/graphify.ps1 query "<question>"')
    expect(prompts["implementation"]).toContain("Graph built from commit feedbeef;")
    expect(prompts["final-review"]).toContain('powershell -NoProfile -File /repo/tools/graphify.ps1 query "<question>"')
    expect(prompts["final-review"]).toContain("Graph built from commit feedbeef;")

    // verification and security do NOT have graph prompt lines
    expect(prompts["verification"]).not.toContain("powershell -NoProfile -File")
    expect(prompts["security"]).not.toContain("powershell -NoProfile -File")
  })

  it("does not inject graph prompt lines into execution stages when graph is unavailable", async () => {
    const h = makeDb()
    const prompts: Record<string, string> = {}
    const runner: StageRunner = async (req) => {
      prompts[req.stage] = fs.readFileSync(req.promptFile, "utf-8")
      return createFakeStageRunner(DEFAULT_FAKE_SCRIPT)(req)
    }

    const detectGraphMock = vi.fn().mockReturnValue({ available: false })

    const res = await runTaskPipeline(
      h.db,
      {
        taskRunId: "r1",
        runner,
        artifactsRoot: path.join(tmp, "art-nograph"),
        worktreesRoot: path.join(tmp, "wts-nograph"),
        signal: new AbortController().signal,
      },
      {
        ...deps(),
        detectGraph: detectGraphMock,
      }
    )

    expect(res.finalState).toBe("COMPLETED")
    expect(prompts["implementation"]).not.toContain("graphify.ps1")
    expect(prompts["final-review"]).not.toContain("graphify.ps1")
  })

  describe("browser-qa stage in pipeline", () => {
    const failingBrowserQa = fakeHandoffStep(
      {
        "browser-report.json": '{"passed":1,"failed":2}',
        "browser-qa.md": "# Browser QA\n\n2 tests failed",
      },
      { from: "browser-qa-engineer", to: "developer" }
    )

    const passingBrowserQa = fakeHandoffStep(
      {
        "browser-report.json": '{"passed":3,"failed":0}',
        "browser-qa.md": "# Browser QA\n\nAll 3 tests passed",
      },
      { from: "browser-qa-engineer", to: "git-manager" }
    )

    const skippedBrowserQa = fakeHandoffStep(
      {
        "browser-report.json": '{"passed":0,"failed":0,"skipped":true,"reason":"No dev server running in worktree"}',
        "browser-qa.md": "# Browser QA\n\nSkipped: No dev server running in worktree",
      },
      { from: "browser-qa-engineer", to: "git-manager" }
    )

    const browserQAWf = {
      id: "wf-browser-qa",
      version: 1,
      sha256: "hash-bqa",
      stages: [
        { id: "implementation", role: "developer" },
        { id: "verification", role: "qa-engineer" },
        { id: "browser-qa", role: "browser-qa-engineer" },
        { id: "git", role: "git-manager" },
        { id: "final-review", role: "release-reviewer" },
      ],
    }

    it("failing browser-qa report loops back to implementation and records test.failed", async () => {
      const h = makeDb()
      h.get().taskRuns[0].policySnapshot = { workflow: browserQAWf }
      const res = await go(
        h,
        createFakeStageRunner(
          script({
            "browser-qa": [failingBrowserQa, passingBrowserQa],
          })
        )
      )
      expect(res.finalState).toBe("COMPLETED")
      expect(stagesRun(h)).toEqual([
        "implementation",
        "verification",
        "browser-qa",
        "implementation",
        "verification",
        "browser-qa",
        "final-review",
      ])
      const testFailedEvents = events.filter((e) => e.type === "test.failed")
      expect(testFailedEvents).toHaveLength(1)
      expect(testFailedEvents[0].payload).toMatchObject({
        stage: "browser-qa",
        role: "browser-qa-engineer",
        detail: "passed=1 failed=2",
      })
    })

    it("passing browser-qa report goes on to git and final-review", async () => {
      const h = makeDb()
      h.get().taskRuns[0].policySnapshot = { workflow: browserQAWf }
      const res = await go(
        h,
        createFakeStageRunner(
          script({
            "browser-qa": [passingBrowserQa],
          })
        )
      )
      expect(res.finalState).toBe("COMPLETED")
      expect(stagesRun(h)).toEqual([
        "implementation",
        "verification",
        "browser-qa",
        "final-review",
      ])
      expect(events.some((e) => e.type === "browser_qa.skipped")).toBe(false)
      expect(events.some((e) => e.type === "test.failed")).toBe(false)
    })

    it("skipped browser-qa report goes on to git and records browser_qa.skipped", async () => {
      const h = makeDb()
      h.get().taskRuns[0].policySnapshot = { workflow: browserQAWf }
      const res = await go(
        h,
        createFakeStageRunner(
          script({
            "browser-qa": [skippedBrowserQa],
          })
        )
      )
      expect(res.finalState).toBe("COMPLETED")
      expect(stagesRun(h)).toEqual([
        "implementation",
        "verification",
        "browser-qa",
        "final-review",
      ])
      const skippedEv = events.find((e) => e.type === "browser_qa.skipped")
      expect(skippedEv).toBeDefined()
      expect(skippedEv?.payload).toEqual({
        stage: "browser-qa",
        reason: "No dev server running in worktree",
      })
    })

    it("passes browser-report.json to the next implementation as a bug report", async () => {
      const h = makeDb()
      h.get().taskRuns[0].policySnapshot = { workflow: browserQAWf }
      const seen: string[] = []
      const inner = createFakeStageRunner(
        script({
          "browser-qa": [failingBrowserQa, passingBrowserQa],
        })
      )
      const res = await go(h, async (req) => {
        if (req.stage === "implementation") seen.push(fs.readFileSync(req.promptFile, "utf8"))
        return inner(req)
      })
      expect(res.finalState).toBe("COMPLETED")
      expect(seen[0]).not.toContain("Bug report")
      expect(seen[1]).toContain("Bug report")
      expect(seen[1]).toContain('"failed":2')
    })
  })
})

describe("Retry stage checkpoint", () => {
  it.each(["verification", "security", "browser-qa", "git", "final-review"])("starts retry at %s without rerunning implementation", async (stage) => {
    const h = makeDb()
    const wt = path.join(tmp, "wt")
    fs.mkdirSync(wt, { recursive: true })
    fs.writeFileSync(path.join(wt, ".git"), "gitdir: test")
    h.get().tasks[0].worktreePath = wt
    h.get().tasks[0].branch = "ai-office/TASK-1"
    h.get().taskRuns[0].policySnapshot = { retryCheckpoint: { stage, sourceRunId: "previous-run" } }
    const seen: string[] = []
    const fake = createFakeStageRunner(script({}))
    const outcome = await go(h, async (request) => {
      seen.push(request.stage)
      return fake(request)
    })
    expect(outcome.finalState).toBe("COMPLETED")
    expect(seen).not.toContain("implementation")
    if (stage !== "git") expect(seen[0]).toBe(stage)
    if (stage === "git") expect(commit).toHaveBeenCalledTimes(1)
  })
})

describe("Retry feedback carry-over", () => {
  const seedPrev = (h: ReturnType<typeof makeDb>, stage: string, file: string, body: string) => {
    h.get().agentRuns.push({ id: "prev-rev", seq: 0, taskRunId: "previous-run", stage, status: "succeeded", createdAt: new Date() })
    const dir = path.join(tmp, "art", "t1", "prev-rev", "out")
    fs.mkdirSync(dir, { recursive: true })
    fs.writeFileSync(path.join(dir, file), body)
    h.get().taskRuns[0].policySnapshot = { retryCheckpoint: { stage: "implementation", sourceRunId: "previous-run" } }
  }
  const implPrompt = async (h: ReturnType<typeof makeDb>) => {
    const fake = createFakeStageRunner(script({}))
    let prompt = ""
    await go(h, async (request) => {
      if (request.stage === "implementation") prompt = fs.readFileSync(request.promptFile!, "utf8")
      return fake(request)
    })
    return prompt
  }

  it("gives a retried implementation the standing review findings of the failed run", async () => {
    const h = makeDb()
    seedPrev(h, "final-review", "final-review.md", "Verdict: changes\nFile: src/a.ts\nFix: rename x to y\nOwner: developer")
    const prompt = await implPrompt(h)
    expect(prompt).toContain("Fix: rename x to y")
    expect(prompt).toContain("Apply each finding's Fix:")
  })

  it("does not carry over a review that approved", async () => {
    const h = makeDb()
    seedPrev(h, "final-review", "final-review.md", "Verdict: approve")
    expect(await implPrompt(h)).not.toContain("Bug report")
  })
})

describe("Project directory isolation", () => {
  it("runs every stage with cwd = project path", async () => {
    const h = makeDb()
    const wtPath = path.join(tmp, "wt")
    const projPath = path.join(wtPath, "mekong-contractors")
    fs.mkdirSync(projPath, { recursive: true })
    const cwds: string[] = []
    const prompts: string[] = []
    const fake = createFakeStageRunner(DEFAULT_FAKE_SCRIPT)
    const res = await go(
      h,
      async (req) => {
        cwds.push(req.cwd)
        prompts.push(fs.readFileSync(req.promptFile, "utf8"))
        return fake(req)
      },
      {
        run: async (_bin, args) => ({
          exitCode: 0,
          stdout: args.includes("--show-prefix") ? "mekong-contractors/\n" : "",
          stderr: "",
          durationMs: 1,
          timedOut: false,
        }),
      }
    )
    expect(res.finalState).toBe("COMPLETED")
    expect(cwds.length).toBeGreaterThan(0)
    expect(cwds.every((cwd) => cwd === projPath)).toBe(true)
    expect(prompts.every((p) => p.includes(`Thư mục project: ${projPath}.`))).toBe(true)
    // Plan paths and verification commands are written from the repository root, so the agent is told where that is.
    expect(prompts.every((p) => p.includes("Gốc repo:") && p.includes("tính từ gốc repo"))).toBe(true)
  })

  it("does not mention a separate repository root when the project is the repository root", async () => {
    const h = makeDb()
    const prompts: string[] = []
    const fake = createFakeStageRunner(DEFAULT_FAKE_SCRIPT)
    const res = await go(h, async (req) => {
      prompts.push(fs.readFileSync(req.promptFile, "utf8"))
      return fake(req)
    })
    expect(res.finalState).toBe("COMPLETED")
    expect(prompts.length).toBeGreaterThan(0)
    expect(prompts.some((p) => p.includes("Gốc repo:"))).toBe(false)
  })

  it("verification appDir resolves from project path", async () => {
    const h = makeDb()
    const wtPath = path.join(tmp, "wt")
    const appPath = path.join(wtPath, "mekong-contractors", "app")
    fs.mkdirSync(appPath, { recursive: true })
    h.get().taskRuns[0].policySnapshot = {
      execution: { verificationScripts: { appDir: "app", scripts: ["test"] } },
      runContext: { ...legacyContext([]), mode: "shadow" },
    }
    let verificationPrompt = ""
    const fake = createFakeStageRunner(DEFAULT_FAKE_SCRIPT)
    const res = await go(
      h,
      async (req) => {
        if (req.stage === "verification") {
          verificationPrompt = fs.readFileSync(req.promptFile, "utf8")
        }
        return fake(req)
      },
      {
        runNodeScript: async () => ({ exitCode: 0, stdout: "", stderr: "", durationMs: 1, timedOut: true }),
        run: async (_bin, args) => ({
          exitCode: 0,
          stdout: args.includes("--show-prefix") ? "mekong-contractors/\n" : "a".repeat(40),
          stderr: "",
          durationMs: 1,
          timedOut: false,
        }),
      }
    )
    expect(res.finalState).toBe("FAILED")
    expect(verificationPrompt).toContain(`Verification directory: ${appPath}.`)
  })

  it("calls prepareWorktree with projectPath and unions setup/generated.json", async () => {
    const h = makeDb()
    const wtPath = path.join(tmp, "wt")
    const projPath = path.join(wtPath, "mekong-contractors")
    fs.mkdirSync(projPath, { recursive: true })
    const setupDir = path.join(tmp, "art", "t1", "setup")
    fs.mkdirSync(setupDir, { recursive: true })
    fs.writeFileSync(path.join(setupDir, "generated.json"), JSON.stringify(["app/old.ts"]))

    const prepPaths: string[] = []
    const res = await go(h, createFakeStageRunner(DEFAULT_FAKE_SCRIPT), {
      run: async (_bin, args) => ({
        exitCode: 0,
        stdout: args.includes("--show-prefix") ? "mekong-contractors/\n" : "",
        stderr: "",
        durationMs: 1,
        timedOut: false,
      }),
      prepareWorktree: async (p) => {
        prepPaths.push(p)
        return { generated: ["app/new.ts", "app/old.ts"] }
      },
    })
    expect(res.finalState).toBe("COMPLETED")
    expect(prepPaths).toEqual([projPath])
    const saved = JSON.parse(fs.readFileSync(path.join(setupDir, "generated.json"), "utf8"))
    expect(saved).toEqual(["app/new.ts", "app/old.ts"])
  })

  it("runs scope check even without stageContext", async () => {
    const h = makeDb()
    fs.mkdirSync(path.join(tmp, "wt", "mekong-contractors"), { recursive: true })
    h.get().taskRuns[0].policySnapshot = { execution: { allowedFiles: ["mekong-contractors/src/"] } }
    const { OutsideProjectError } = await import("./git-policy")
    commit
      .mockRejectedValueOnce(new OutsideProjectError(["other-project/bad.txt"]))
      .mockResolvedValueOnce({
        sha: "def456",
        report: {
          ignored: [{ file: ".env", layer: 1, pattern: ".env*" }],
          held: [{ file: "big.bin", reason: "large" }],
          outsidePlan: ["mekong-contractors/extra.txt"],
          deleted: ["mekong-contractors/old.txt"],
        },
      })
    const res = await go(h, createFakeStageRunner(DEFAULT_FAKE_SCRIPT), {
      run: async (_bin, args) => ({
        exitCode: args.includes("--show-prefix") ? 0 : 1,
        stdout: args.includes("--show-prefix") ? "mekong-contractors/\n" : "",
        stderr: "",
        durationMs: 1,
        timedOut: false,
      }),
    })
    expect(res.finalState).toBe("COMPLETED")
    expect(commit).toHaveBeenCalledTimes(2)
    expect(commit).toHaveBeenCalledWith(
      expect.objectContaining({
        projectDir: "mekong-contractors/",
        allowedFiles: ["mekong-contractors/src/"],
        generated: [],
      })
    )
    const reportPath = path.join(tmp, "art", "t1", "git", "git-report.md")
    const reportText = fs.readFileSync(reportPath, "utf8")
    expect(reportText).toContain("## File đã ignore")
    expect(reportText).toContain("## File ngoài plan")
    expect(reportText).toContain("## File chưa commit")
    expect(reportText).toContain("## File đã xóa")
    const receipt = JSON.parse(fs.readFileSync(path.join(tmp, "art", "t1", "git", "git-receipt.json"), "utf8"))
    expect(receipt.reportPath).toBe("t1/git/git-report.md")
  })
})

describe("Preflight and NEEDS_INPUT isolation", () => {
  it("preflight skips DB isolation for personal-workspace", async () => {
    const h = makeDb()
    ;(h.db as unknown as Row).aiOfficeProject.findUniqueOrThrow = async () => ({
      id: "p1",
      key: "personal-workspace",
      repoRoot: "/repo",
      defaultBranch: "main",
      protectedBranches: ["main"],
    })
    const provisionProjectDb = vi.fn()
    const syncDevDb = vi.fn()
    const writeEnvFiles = vi.fn()
    const res = await go(h, createFakeStageRunner(DEFAULT_FAKE_SCRIPT), {
      provisionProjectDb,
      syncDevDb,
      writeEnvFiles,
    })
    expect(res.finalState).toBe("COMPLETED")
    expect(provisionProjectDb).not.toHaveBeenCalled()
    expect(syncDevDb).not.toHaveBeenCalled()
    expect(writeEnvFiles).not.toHaveBeenCalled()
  })

  it("preflight missing env sets NEEDS_INPUT before any agent runs", async () => {
    const h = makeDb()
    const runner = vi.fn()
    const res = await go(h, runner, {
      writeEnvFiles: async () => ({
        missing: [{ key: "OPENAI_API_KEY", comment: "API key for LLM" }],
      }),
    })
    expect(res.finalState).toBe("NEEDS_INPUT")
    expect(runner).not.toHaveBeenCalled()
    const ev = events.find((e) => e.type === "task.needs_input")
    expect(ev?.payload).toMatchObject({
      inputKind: "missing_env",
      itemLabels: ["OPENAI_API_KEY"],
      htmlPath: "t1/input/input-request.html",
    })
    const html = fs.readFileSync(path.join(tmp, "art", "t1", "input", "input-request.html"), "utf8")
    expect(html).toContain("OPENAI_API_KEY")
    expect(html).toContain("API key for LLM")
  })

  it("destructive pending migration sets approve_db_delete", async () => {
    const h = makeDb()
    const runner = vi.fn()
    const res = await go(h, runner, {
      syncDevDb: async () => ({
        kind: "needs-approval",
        migrations: [
          {
            name: "20261126_drop_legacy",
            statements: ['DROP TABLE "LegacyItem"'],
          },
        ],
      }),
    })
    expect(res.finalState).toBe("NEEDS_INPUT")
    expect(runner).not.toHaveBeenCalled()
    const ev = events.find((e) => e.type === "task.needs_input")
    expect(ev?.payload).toMatchObject({
      inputKind: "approve_db_delete",
      itemLabels: ["20261126_drop_legacy"],
      htmlPath: "t1/input/input-request.html",
    })
    const html = fs.readFileSync(path.join(tmp, "art", "t1", "input", "input-request.html"), "utf8")
    expect(html).toContain("20261126_drop_legacy")
    expect(html).toContain("DROP TABLE")
  })

  it("approve_db_delete approval digest must match before drop runs", async () => {
    const h = makeDb()
    fs.mkdirSync(path.join(tmp, "wt", "mekong-contractors"), { recursive: true })
    ;(h.db as unknown as Row).aiOfficeProject.findUniqueOrThrow = async () => ({
      id: "p1",
      key: "mekong-contractors",
      repoRoot: "/repo",
      defaultBranch: "main",
      protectedBranches: ["main"],
    })
    // Seed an approval with a mismatched digest
    h.get().approvals.push({
      scope: "db_delete",
      targetId: "t1",
      digest: "0".repeat(64),
      action: "approve",
      createdAt: new Date(),
    })

    const runMock = vi.fn().mockImplementation(async (bin: string, args: string[]) => {
      if (bin === "git" && args.includes("--show-prefix")) {
        return { exitCode: 0, stdout: "mekong-contractors/\n", stderr: "", durationMs: 1, timedOut: false }
      }
      if (bin === "docker" && args.includes("-At")) {
        return { exitCode: 0, stdout: "mekong_dev|mekong\n", stderr: "", durationMs: 1, timedOut: false }
      }
      return { exitCode: 0, stdout: "", stderr: "", durationMs: 1, timedOut: false }
    })

    const runner = vi.fn()
    const res = await go(h, runner, { run: runMock })
    expect(res.finalState).toBe("NEEDS_INPUT")
    expect(runner).not.toHaveBeenCalled()
    // Ensure the DROP DATABASE command was NOT executed when digest didn't match
    const dropCalls = runMock.mock.calls.filter(
      ([bin, args, opts]) =>
        bin === "docker" &&
        Array.isArray(args) &&
        args.includes("ON_ERROR_STOP=1") &&
        typeof opts?.input === "string" &&
        opts.input.includes("DROP DATABASE")
    )
    expect(dropCalls).toHaveLength(0)

    // Now compute the exact matching digest and approve it
    const { computeInputDigest } = await import("./input-request")
    const items = [
      {
        label: "Xóa DB cũ trên app-db-1 (cổng 5433)",
        detail: ['DROP DATABASE IF EXISTS "mekong_dev";', 'DROP ROLE IF EXISTS "mekong";'],
      },
    ]
    h.get().approvals.push({
      scope: "db_delete",
      targetId: "t1",
      digest: computeInputDigest(items),
      action: "approve",
      createdAt: new Date(),
    })
    h.setTaskState("QUEUED")
    const res2 = await go(h, createFakeStageRunner(DEFAULT_FAKE_SCRIPT), { run: runMock })
    expect(res2.finalState).toBe("COMPLETED")
    const dropCallsAfter = runMock.mock.calls.filter(
      ([bin, args, opts]) =>
        bin === "docker" &&
        Array.isArray(args) &&
        args.includes("ON_ERROR_STOP=1") &&
        typeof opts?.input === "string" &&
        opts.input.includes('DROP DATABASE IF EXISTS "mekong_dev"')
    )
    expect(dropCallsAfter).toHaveLength(1)
  })

  it("preflight provisions in project.repoRoot itself, not repoRoot + projectDir", async () => {
    const h = makeDb()
    fs.mkdirSync(path.join(tmp, "wt", "mekong-contractors"), { recursive: true })
    ;(h.db as unknown as Row).aiOfficeProject.findUniqueOrThrow = async () => ({
      id: "p1",
      key: "other-project",
      repoRoot: "/repo/mekong-contractors",
      defaultBranch: "main",
      protectedBranches: ["main"],
    })
    const runMock = vi.fn().mockImplementation(async (bin: string, args: string[]) => {
      if (bin === "git" && args.includes("--show-prefix")) {
        return { exitCode: 0, stdout: "mekong-contractors/\n", stderr: "", durationMs: 1, timedOut: false }
      }
      return { exitCode: 0, stdout: "", stderr: "", durationMs: 1, timedOut: false }
    })
    const provisionProjectDb = vi.fn(async () => ({
      key: "other-project",
      port: 5434,
      composeFile: "/repo/mekong-contractors/docker-compose.db.yml",
      urls: { dev: "d", test: "t", shadow: "s" },
    }))
    const res = await go(h, createFakeStageRunner(DEFAULT_FAKE_SCRIPT), {
      run: runMock,
      provisionProjectDb,
      syncDevDb: async () => ({ kind: "up-to-date" }),
      writeEnvFiles: async () => ({ missing: [] }),
    })
    expect(res.finalState).toBe("COMPLETED")
    expect(provisionProjectDb).toHaveBeenCalledWith(
      expect.objectContaining({ projectPath: "/repo/mekong-contractors" })
    )
  })

  it("a rejected destructive migration fails the task instead of asking again", async () => {
    const h = makeDb()
    const migrations = [{ name: "20261126_drop_legacy", statements: ['DROP TABLE "LegacyItem"'] }]
    const { computeInputDigest } = await import("./input-request")
    h.get().approvals.push({
      scope: "db_delete",
      targetId: "t1",
      digest: computeInputDigest(migrations.map((m) => ({ label: m.name, detail: m.statements }))),
      action: "revoke",
      createdAt: new Date(),
    })
    const runner = vi.fn()
    const res = await go(h, runner, {
      syncDevDb: async () => ({ kind: "needs-approval", migrations }),
    })
    expect(res.finalState).toBe("FAILED")
    expect(runner).not.toHaveBeenCalled()
    expect(events.some((e) => e.type === "task.needs_input")).toBe(false)
  })

  it("refreshes the graph once per run, after preflight, and uses the refreshed commit in prompts", async () => {
    const h = makeDb()
    const prompts: Record<string, string> = {}
    const runner: StageRunner = async (req) => {
      prompts[req.stage] = fs.readFileSync(req.promptFile, "utf8")
      return createFakeStageRunner(DEFAULT_FAKE_SCRIPT)(req)
    }
    const order: string[] = []
    const updateGraph = vi.fn(async ({ info }: { info: { available: boolean; commit?: string; wrapperPath?: string } }) => {
      order.push("update")
      return { ...info, commit: "newcommit" }
    })
    const res = await runTaskPipeline(
      h.db,
      {
        taskRunId: "r1",
        runner,
        artifactsRoot: path.join(tmp, "art-graph2"),
        worktreesRoot: path.join(tmp, "wts-graph2"),
        signal: new AbortController().signal,
      },
      {
        ...deps(),
        detectGraph: () => ({ available: true, commit: "oldcommit", wrapperPath: "/repo/tools/graphify.sh" }),
        updateGraph,
        provisionProjectDb: async () => {
          order.push("preflight")
          return { key: "proj", port: 5434, composeFile: "/x", urls: { dev: "d", test: "t", shadow: "s" } }
        },
        syncDevDb: async () => ({ kind: "up-to-date" }),
        writeEnvFiles: async () => ({ missing: [] }),
      }
    )
    expect(res.finalState).toBe("COMPLETED")
    expect(updateGraph).toHaveBeenCalledTimes(1)
    expect(order).toEqual(["preflight", "update"])
    expect(prompts["implementation"]).toContain("Graph built from commit newcommit;")
  })

  it("does not refresh the graph when none is available", async () => {
    const h = makeDb()
    const updateGraph = vi.fn(async ({ info }: { info: unknown }) => info as never)
    const res = await go(h, createFakeStageRunner(DEFAULT_FAKE_SCRIPT), {
      detectGraph: () => ({ available: false }),
      updateGraph,
    })
    expect(res.finalState).toBe("COMPLETED")
    expect(updateGraph).not.toHaveBeenCalled()
  })

  it("fails before any agent runs when a prerequisite task is not COMPLETED", async () => {
    const h = makeDb()
    h.get().dependencies.push({
      taskId: "t1",
      dependsOnTask: { key: "TASK-0", branch: "ai-office/TASK-0", state: "FAILED" },
    })
    const runner = vi.fn()
    const res = await go(h, runner)
    expect(res.finalState).toBe("FAILED")
    expect(runner).not.toHaveBeenCalled()
    const failed = events.find((e) => e.type === "task.failed")
    expect(String(failed?.payload?.reason)).toContain("TASK-0 chưa COMPLETED")
  })

  it("merges a COMPLETED prerequisite branch into the worktree before preflight", async () => {
    const h = makeDb()
    h.get().dependencies.push({
      taskId: "t1",
      dependsOnTask: { key: "TASK-0", branch: "ai-office/TASK-0", state: "COMPLETED" },
    })
    const calls: string[][] = []
    const runMock = vi.fn().mockImplementation(async (bin: string, args: string[]) => {
      calls.push([bin, ...args])
      if (bin === "git" && args[0] === "merge-base") {
        return { exitCode: 1, stdout: "", stderr: "", durationMs: 1, timedOut: false }
      }
      return { exitCode: 0, stdout: "", stderr: "", durationMs: 1, timedOut: false }
    })
    const res = await go(h, createFakeStageRunner(DEFAULT_FAKE_SCRIPT), { run: runMock })
    expect(res.finalState).toBe("COMPLETED")
    expect(calls.some((c) => c[0] === "git" && c[1] === "merge" && c.includes("refs/heads/ai-office/TASK-0"))).toBe(true)
  })

  describe("stage Push: shared branch", () => {
    const sharedProject = {
      id: "p1",
      key: "proj",
      repoRoot: "/repo",
      defaultBranch: "main",
      protectedBranches: ["main"],
      deployConfig: { integrationBranch: "shared" },
    }
    const okRun = async (_bin: string, args: string[]) => ({
      exitCode: 0,
      stdout: args.includes("--show-prefix") ? "" : "",
      stderr: "",
      durationMs: 1,
      timedOut: false,
    })

    it("cuts the task from the shared branch, then merges and pushes it after COMPLETED", async () => {
      const h = makeDb()
      ;(h.db as unknown as Row).aiOfficeProject.findUniqueOrThrow = async () => sharedProject
      const baseBranches: string[] = []
      const integrate = vi.fn(async () => ({ sha: "abc123", merged: true, pushed: true }))
      const res = await go(h, createFakeStageRunner(DEFAULT_FAKE_SCRIPT), {
        run: okRun as never,
        ensureWorktree: async (o) => {
          baseBranches.push(o.baseBranch)
          return { path: path.join(tmp, "wt"), branch: "ai-office/TASK-1", created: true }
        },
        ensureIntegrationWorktree: async () => path.join(tmp, "integration-wt"),
        integrateTask: integrate,
      })
      expect(res.finalState).toBe("COMPLETED")
      expect(baseBranches).toEqual(["shared"])
      expect(integrate).toHaveBeenCalledTimes(1)
      expect(integrate).toHaveBeenCalledWith(
        expect.objectContaining({ branch: "shared", taskBranch: "ai-office/TASK-1", taskKey: "TASK-1", remote: "origin", protectedBranches: ["main"] })
      )
      expect(integrate).toHaveBeenCalledWith(expect.not.objectContaining({ verify: expect.any(Function) }))
      const ev = events.find((e) => e.type === "task.integrated")
      expect(ev?.payload).toMatchObject({ branch: "shared", sha: "abc123", merged: true, pushed: true })
    })

    function integrationChecksFixture(scripts: string[]) {
      const h = makeDb()
      ;(h.db as unknown as Row).aiOfficeProject.findUniqueOrThrow = async () => sharedProject
      fs.mkdirSync(path.join(tmp, "wt", "nested", "app"), { recursive: true })
      fs.mkdirSync(path.join(tmp, "integration-wt", "nested", "app"), { recursive: true })
      h.get().taskRuns[0].policySnapshot = {
        execution: { allowedFiles: ["nested/app/a.ts"], verificationScripts: { appDir: "nested/app", scripts } },
      }
      const run: NonNullable<PipelineDeps["run"]> = async (_command, args) => ({
        exitCode: args[0] === "status" ? 1 : 0, stderr: "", timedOut: false, durationMs: 1,
        stdout: args.includes("--show-prefix") ? "nested/" : args.includes("--others") || args.includes("--name-only") ? "" : "a".repeat(40),
      })
      return { h, run }
    }

    it("reports failing post-merge checks and fails the task at Push", async () => {
      const { IntegrationChecksFailedError } = await import("./integration-branch")
      const { h, run } = integrationChecksFixture(["typecheck", "test", "lint", "build"])
      const integrationWt = path.join(tmp, "integration-wt")
      const integrationApp = path.join(integrationWt, "nested", "app")
      const checked: string[] = []
      const prepare = vi.fn(async () => ({ generated: [] }))
      const deploy = vi.fn()
      const res = await go(h, createFakeStageRunner(DEFAULT_FAKE_SCRIPT), {
        run, prepareWorktree: prepare,
        ensureIntegrationWorktree: async () => integrationWt,
        runNodeScript: async (_script, args, opts) => {
          const failed = opts.cwd === integrationApp && args[1] === "test"
          if (opts.cwd === integrationApp) {
            expect(opts.timeoutMs).toBe(15 * 60_000)
            expect(prepare).toHaveBeenCalledWith(path.join(integrationWt, "nested"), expect.any(AbortSignal))
            checked.push(args[1])
          }
          return { exitCode: failed ? 1 : 0, stdout: "", stderr: failed ? `prefix ${"x".repeat(800)}\nassertion failed api_key=sk-secret1234567890` : "", durationMs: 1, timedOut: false }
        },
        integrateTask: async (opts) => {
          expect(opts.verify).toBeTypeOf("function")
          const check = await opts.verify!(integrationWt)
          expect(check.ok).toBe(false)
          throw new IntegrationChecksFailedError(check.summary)
        },
        deployProject: deploy,
      })
      expect(res.finalState).toBe("FAILED")
      expect(h.get().tasks[0].state).toBe("FAILED")
      expect(events.some((e) => e.type === "task.completed")).toBe(false)
      expect(checked).toEqual(["typecheck", "test"])
      const reason = events.find((e) => e.type === "task.integration_failed")?.payload.reason
      expect(reason).toContain("checks failed after merge: typecheck=0, test=1")
      expect(reason).toContain("assertion failed")
      expect(reason).not.toContain("sk-secret1234567890")
      expect(reason).not.toContain("prefix")
      expect(reason.length).toBeLessThanOrEqual(500)
      expect(events.filter((e) => e.payload?.stage === "push").map((e) => e.type)).toEqual(["run.started", "run.failed", "task.failed"])
      expect(events.some((e) => e.type === "task.integrated")).toBe(false)
      expect(deploy).not.toHaveBeenCalled()
    })

    it("checks only listed lint/typecheck/test scripts after merge and skips build", async () => {
      const { h, run } = integrationChecksFixture(["build", "lint", "typecheck", "test"])
      const integrationWt = path.join(tmp, "integration-wt")
      const checked: string[] = []
      const res = await go(h, createFakeStageRunner(DEFAULT_FAKE_SCRIPT), {
        run, ensureIntegrationWorktree: async () => integrationWt,
        runNodeScript: async (_script, args, opts) => {
          if (opts.cwd === path.join(integrationWt, "nested", "app")) checked.push(args[1])
          return { exitCode: 0, stdout: "", stderr: "", durationMs: 1, timedOut: false }
        },
        integrateTask: async (opts) => {
          expect(await opts.verify!(integrationWt)).toEqual({ ok: true, summary: "lint=0, typecheck=0, test=0" })
          return { sha: "abc123", merged: true, pushed: true }
        },
      })
      expect(res.finalState).toBe("COMPLETED")
      expect(checked).toEqual(["lint", "typecheck", "test"])
      expect(events.some((e) => e.type === "task.integrated")).toBe(true)
    })

    it("holds the integration lock for the whole post-merge check budget", async () => {
      const { h, run } = integrationChecksFixture(["lint", "typecheck", "test"])
      const db = h.db as unknown as Row
      const inner = db.$transaction
      const options: unknown[] = []
      db.$executeRaw = async () => 0
      db.$transaction = async (cb: (tx: unknown) => Promise<unknown>, opts?: unknown) => {
        if (opts) options.push(opts)
        return inner(async (tx: Row) => cb({ ...tx, $executeRaw: async () => 0 }))
      }
      const res = await go(h, createFakeStageRunner(DEFAULT_FAKE_SCRIPT), {
        run, ensureIntegrationWorktree: async () => path.join(tmp, "integration-wt"),
        runNodeScript: async () => ({ exitCode: 0, stdout: "", stderr: "", durationMs: 1, timedOut: false }),
        integrateTask: async () => ({ sha: "abc123", merged: true, pushed: true }),
      })
      expect(res.finalState).toBe("COMPLETED")
      expect(options).toContainEqual({ timeout: 20 * 60_000 + 3 * 15 * 60_000, maxWait: 60_000 })
    })

    it.each(["prepare", "throw", "timeout"])("blocks post-merge push on %s failure", async (failure) => {
      const { h, run } = integrationChecksFixture(["test"])
      const integrationWt = path.join(tmp, "integration-wt")
      const { IntegrationChecksFailedError } = await import("./integration-branch")
      const res = await go(h, createFakeStageRunner(DEFAULT_FAKE_SCRIPT), {
        run, ensureIntegrationWorktree: async () => integrationWt,
        prepareWorktree: async (cwd) => {
          if (cwd === path.join(integrationWt, "nested") && failure === "prepare") throw new Error("setup failed")
          return { generated: [] }
        },
        runNodeScript: async (_script, _args, opts) => {
          const afterMerge = opts.cwd.startsWith(integrationWt)
          if (afterMerge && failure === "throw") throw new Error("runner failed")
          return { exitCode: 0, stdout: "", stderr: "", durationMs: 1, timedOut: afterMerge && failure === "timeout" }
        },
        integrateTask: async (opts) => {
          const check = await opts.verify!(integrationWt)
          expect(check.ok).toBe(false)
          throw new IntegrationChecksFailedError(check.summary)
        },
      })
      expect(res.finalState).toBe("FAILED")
      expect(events.find((e) => e.type === "task.integration_failed")?.payload.reason).toContain("checks failed after merge:")
      expect(events.some((e) => e.type === "run.failed" && e.payload?.stage === "push")).toBe(true)
      expect(events.some((e) => e.type === "task.integrated")).toBe(false)
    })

    it("reports a conflict as task.integration_failed and fails the task", async () => {
      const { IntegrationConflictError } = await import("./integration-branch")
      const h = makeDb()
      ;(h.db as unknown as Row).aiOfficeProject.findUniqueOrThrow = async () => sharedProject
      const res = await go(h, createFakeStageRunner(DEFAULT_FAKE_SCRIPT), {
        run: okRun as never,
        ensureIntegrationWorktree: async () => path.join(tmp, "integration-wt"),
        integrateTask: async () => {
          throw new IntegrationConflictError("TASK-1", "shared", ["src/a.ts", "src/b.ts"])
        },
      })
      expect(res.finalState).toBe("FAILED")
      const ev = events.find((e) => e.type === "task.integration_failed")
      expect(String(ev?.payload?.reason)).toContain("xung đột")
      expect(ev?.payload?.files).toEqual(["src/a.ts", "src/b.ts"])
      expect(events.some((e) => e.type === "task.integrated")).toBe(false)
    })

    it("does not sync the dev DB from the main checkout when a shared branch is configured", async () => {
      const h = makeDb()
      ;(h.db as unknown as Row).aiOfficeProject.findUniqueOrThrow = async () => sharedProject
      const syncDevDb = vi.fn(async () => ({ kind: "up-to-date" as const }))
      const res = await go(h, createFakeStageRunner(DEFAULT_FAKE_SCRIPT), {
        run: okRun as never,
        ensureIntegrationWorktree: async () => path.join(tmp, "integration-wt"),
        integrateTask: async () => ({ sha: "abc123", merged: true, pushed: true }),
        syncDevDb,
      })
      expect(res.finalState).toBe("COMPLETED")
      expect(syncDevDb).not.toHaveBeenCalled()
    })

    it("still syncs the dev DB from the main checkout when there is no shared branch", async () => {
      const h = makeDb()
      const syncDevDb = vi.fn(async () => ({ kind: "up-to-date" as const }))
      const res = await go(h, createFakeStageRunner(DEFAULT_FAKE_SCRIPT), { syncDevDb })
      expect(res.finalState).toBe("COMPLETED")
      expect(syncDevDb).toHaveBeenCalledTimes(1)
    })

    it("does not touch git when the project has no shared branch", async () => {
      const h = makeDb()
      const integrate = vi.fn()
      const res = await go(h, createFakeStageRunner(DEFAULT_FAKE_SCRIPT), { integrateTask: integrate as never })
      expect(res.finalState).toBe("COMPLETED")
      expect(integrate).not.toHaveBeenCalled()
    })

    it("fails the task before any agent runs when the configured shared branch does not exist", async () => {
      const h = makeDb()
      ;(h.db as unknown as Row).aiOfficeProject.findUniqueOrThrow = async () => sharedProject
      const runner = vi.fn()
      const res = await go(h, runner, {
        run: (async (_bin: string, args: string[]) => ({
          exitCode: args[0] === "rev-parse" && args.includes("--verify") ? 1 : 0,
          stdout: "",
          stderr: "",
          durationMs: 1,
          timedOut: false,
        })) as never,
      })
      expect(res.finalState).toBe("FAILED")
      expect(runner).not.toHaveBeenCalled()
      expect(String(events.find((e) => e.type === "task.failed")?.payload?.reason)).toContain("chưa tồn tại")
    })

    describe("stage Deployment", () => {
      const deployProject_ = { ...sharedProject, deployConfig: { integrationBranch: "shared", deploy: { composeFile: "docker-compose.app.yml", projectName: "app-x", appDir: "app", port: 3200 } } }
      const base = {
        run: okRun as never,
        ensureIntegrationWorktree: async () => path.join(tmp, "integration-wt"),
        integrateTask: async () => ({ sha: "abc123", merged: true, pushed: true }),
        deploymentSkipReason: () => null,
      }
      const stageEvents = (stage: string) => events.filter((e) => e.payload?.stage === stage).map((e) => e.type)

      it("rebuilds the app after a successful push and shows both stages as completed", async () => {
        const h = makeDb()
        ;(h.db as unknown as Row).aiOfficeProject.findUniqueOrThrow = async () => deployProject_
        const deploy = vi.fn(async () => ({ status: "deployed" as const, sha: "abc123", projectName: "app-x", port: 3200 }))
        const res = await go(h, createFakeStageRunner(DEFAULT_FAKE_SCRIPT), { ...base, deployProject: deploy })
        expect(res.finalState).toBe("COMPLETED")
        expect(deploy).toHaveBeenCalledWith(
          expect.objectContaining({ integrationWorktree: path.join(tmp, "integration-wt"), sha: "abc123", config: expect.objectContaining({ projectName: "app-x", port: 3200 }) })
        )
        expect(stageEvents("push")).toEqual(["run.started", "run.completed"])
        expect(stageEvents("deployment")).toEqual(["run.started", "run.completed"])
        expect(events.find((e) => e.type === "task.deployed")?.payload).toMatchObject({ sha: "abc123", projectName: "app-x", port: 3200 })
      })

      it("a failed build turns only the Deployment stage red and fails the task", async () => {
        const h = makeDb()
        ;(h.db as unknown as Row).aiOfficeProject.findUniqueOrThrow = async () => deployProject_
        const res = await go(h, createFakeStageRunner(DEFAULT_FAKE_SCRIPT), {
          ...base,
          deployProject: async () => ({ status: "failed" as const, reason: "docker compose up lỗi (1): boom" }),
        })
        expect(res.finalState).toBe("FAILED")
        expect(stageEvents("push")).toEqual(["run.started", "run.completed"])
        expect(stageEvents("deployment")).toEqual(["run.started", "run.failed", "task.failed"])
        expect(String(events.find((e) => e.type === "task.deployment_failed")?.payload?.reason)).toContain("boom")
      })

      it("skips quietly, without ever showing Deployment as running, when the shared branch has no Docker setup yet", async () => {
        const h = makeDb()
        ;(h.db as unknown as Row).aiOfficeProject.findUniqueOrThrow = async () => deployProject_
        const deploy = vi.fn()
        await go(h, createFakeStageRunner(DEFAULT_FAKE_SCRIPT), {
          ...base,
          deploymentSkipReason: () => "chưa có docker-compose.app.yml trong nhánh chung",
          deployProject: deploy as never,
        })
        expect(deploy).not.toHaveBeenCalled()
        expect(events.find((e) => e.type === "stage.skipped" && e.payload?.stage === "deployment")?.payload?.reason).toContain("docker-compose.app.yml")
        expect(stageEvents("deployment")).toEqual(["stage.skipped"])
      })

      it("never deploys when the merge into the shared branch conflicts, and shows Push red", async () => {
        const { IntegrationConflictError } = await import("./integration-branch")
        const h = makeDb()
        ;(h.db as unknown as Row).aiOfficeProject.findUniqueOrThrow = async () => deployProject_
        const deploy = vi.fn()
        await go(h, createFakeStageRunner(DEFAULT_FAKE_SCRIPT), {
          ...base,
          integrateTask: async () => {
            throw new IntegrationConflictError("TASK-1", "shared", ["a.ts"])
          },
          deployProject: deploy as never,
        })
        expect(deploy).not.toHaveBeenCalled()
        expect(stageEvents("push")).toEqual(["run.started", "run.failed", "task.failed"])
      })

      it("a push that fails after a good merge fails the task at Push without deploying", async () => {
        const h = makeDb()
        ;(h.db as unknown as Row).aiOfficeProject.findUniqueOrThrow = async () => deployProject_
        const deploy = vi.fn(async () => ({ status: "deployed" as const, sha: "abc123", projectName: "app-x" }))
        const res = await go(h, createFakeStageRunner(DEFAULT_FAKE_SCRIPT), {
          ...base,
          integrateTask: async () => ({ sha: "abc123", merged: true, pushed: false, pushError: "no remote" }),
          deployProject: deploy,
        })
        expect(res.finalState).toBe("FAILED")
        expect(stageEvents("push")).toEqual(["run.started", "run.failed", "task.failed"])
        expect(deploy).not.toHaveBeenCalled()
      })

      it("a retry from Push re-integrates without re-running any agent stage", async () => {
        const h = makeDb()
        ;(h.db as unknown as Row).aiOfficeProject.findUniqueOrThrow = async () => deployProject_
        h.get().taskRuns[0].policySnapshot = { retryCheckpoint: { stage: "push", sourceRunId: "run-old" } }
        const wt = path.join(tmp, "wt")
        fs.mkdirSync(wt, { recursive: true })
        fs.writeFileSync(path.join(wt, ".git"), "gitdir: test")
        h.get().tasks[0].worktreePath = wt
        h.get().tasks[0].branch = "ai-office/TASK-1"
        const runner = vi.fn()
        const deploy = vi.fn(async () => ({ status: "deployed" as const, sha: "abc123", projectName: "app-x" }))
        const res = await go(h, runner, { ...base, deployProject: deploy })
        expect(res.finalState).toBe("COMPLETED")
        expect(h.get().tasks[0].state).toBe("COMPLETED")
        expect(runner).not.toHaveBeenCalled()
        expect(deploy).toHaveBeenCalledTimes(1)
        expect(events.filter((e) => e.type === "task.completed")).toHaveLength(1)
      })
    })
  })

  describe("final-review before git reorder", () => {
    const reviewBeforeGitWf = {
      id: "wf-review-before-git",
      version: 1,
      sha256: "hash-rbg",
      stages: [
        { id: "implementation", role: "developer" },
        { id: "verification", role: "qa-engineer", on_failure: { goto: "implementation", max_fix_cycles: 3 } },
        { id: "final-review", role: "release-reviewer" },
        { id: "git", role: "git-manager" },
      ],
    }

    it("final-review approve runs git and reaches COMPLETED without an illegal state transition", async () => {
      const h = makeDb()
      h.get().taskRuns[0].policySnapshot = { workflow: reviewBeforeGitWf }
      const res = await go(h, createFakeStageRunner(DEFAULT_FAKE_SCRIPT))
      expect(res.finalState).toBe("COMPLETED")
      expect(stagesRun(h)).toEqual(["implementation", "verification", "final-review"])
      expect(commit).toHaveBeenCalledTimes(1)
      expect(h.get().artifacts.some((a) => a.path.endsWith("git-receipt.json"))).toBe(true)
      const moves = events.filter((e) => e.type === "task.state_changed").map((e) => e.payload.to)
      expect(moves).toEqual(["RUNNING", "VERIFYING", "REVIEWING", "COMPLETED"])
      expect(events.some((e) => e.type === "task.failed")).toBe(false)
    })

    it("final-review Verdict: changes loops back to implementation and git does not run in that cycle", async () => {
      const h = makeDb()
      h.get().taskRuns[0].policySnapshot = { workflow: reviewBeforeGitWf }
      let commitCallsAtSecondImpl = -1
      const inner = createFakeStageRunner(
        script({
          "final-review": [changes, DEFAULT_FAKE_SCRIPT["final-review"][0]],
        })
      )
      const runner: StageRunner = async (req) => {
        if (req.stage === "implementation" && stagesRun(h).filter((s) => s === "implementation").length === 1) {
          commitCallsAtSecondImpl = commit.mock.calls.length
        }
        return inner(req)
      }
      const res = await go(h, runner)
      expect(res.finalState).toBe("COMPLETED")
      expect(stagesRun(h)).toEqual([
        "implementation",
        "verification",
        "final-review",
        "implementation",
        "verification",
        "final-review",
      ])
      expect(commitCallsAtSecondImpl).toBe(0)
      expect(commit).toHaveBeenCalledTimes(1)
    })

    it("resuming in REVIEWING after final-review succeeded goes to git, not final-review again", async () => {
      const h = makeDb()
      h.get().taskRuns[0].policySnapshot = { workflow: reviewBeforeGitWf }
      // First run pauses right when git starts (i.e. after final-review succeeded in REVIEWING)
      commit.mockImplementationOnce(async () => {
        h.setTaskState("PAUSE_REQUESTED")
        return { sha: "deadbeef", report: { ignored: [], held: [], outsidePlan: [], deleted: [] } }
      })
      const r1 = await go(h, createFakeStageRunner(DEFAULT_FAKE_SCRIPT))
      expect(r1.finalState).toBe("PAUSED")
      expect(stagesRun(h)).toEqual(["implementation", "verification", "final-review"])

      // Simulate interruption before git completed: remove git receipt/event or just test startStage when state is REVIEWING
      // Reset state to REVIEWING directly (simulating a crash/interruption after final-review succeeded, before git ran)
      commit.mockClear()
      h.setTaskState("REVIEWING")
      const r2 = await go(h, createFakeStageRunner(DEFAULT_FAKE_SCRIPT))
      expect(r2.finalState).toBe("COMPLETED")
      // final-review must NOT have run a second time
      expect(stagesRun(h).filter((s) => s === "final-review")).toHaveLength(1)
      expect(commit).toHaveBeenCalledTimes(1)
    })

    it("final-review prompt contains the merge-base diff and untracked files instructions", async () => {
      const h = makeDb()
      h.get().taskRuns[0].policySnapshot = { workflow: reviewBeforeGitWf }
      const prompts: Record<string, string> = {}
      const inner = createFakeStageRunner(DEFAULT_FAKE_SCRIPT)
      await go(h, async (req) => {
        prompts[req.stage] = fs.readFileSync(req.promptFile, "utf8")
        return inner(req)
      })
      expect(prompts["final-review"]).toContain("not committed yet")
      expect(prompts["final-review"]).toContain("git diff $(git merge-base HEAD main)")
      expect(prompts["final-review"]).toContain("git status --porcelain -uall")
    })
  })

  describe("selective rerun (fix loop)", () => {
    function setupGitWorktree(): string {
      const wtDir = path.join(tmp, "wt-real")
      fs.mkdirSync(path.join(wtDir, "src"), { recursive: true })
      fs.writeFileSync(path.join(wtDir, "README.md"), "# Initial\n", "utf8")
      fs.writeFileSync(path.join(wtDir, "src/server.ts"), "export const v = 1\n", "utf8")
      fs.writeFileSync(path.join(wtDir, "src/Page.tsx"), "export const Page = () => 'hi'\n", "utf8")
      fs.writeFileSync(
        path.join(wtDir, "tsconfig.json"),
        JSON.stringify({ compilerOptions: { paths: { "@/*": ["./src/*"] } } }),
        "utf8"
      )
      execFileSync("git", ["init", "-b", "main"], { cwd: wtDir })
      execFileSync("git", ["add", "-A"], { cwd: wtDir })
      execFileSync("git", ["-c", "user.name=test", "-c", "user.email=test@test", "commit", "-m", "init"], {
        cwd: wtDir,
      })
      return wtDir
    }

    function realGitDb(wtDir: string) {
      const h = makeDb()
      ;(h.db as unknown as Row).aiOfficeProject.findUniqueOrThrow = async () => ({
        id: "p1",
        key: "proj",
        repoRoot: wtDir,
        defaultBranch: "main",
        protectedBranches: ["main"],
      })
      return h
    }

    it("mode off keeps today's full rework order and emits no rework.planned event", async () => {
      const wtDir = setupGitWorktree()
      const h = realGitDb(wtDir)
      const prompts: Array<{ stage: string; text: string }> = []
      let implCalls = 0
      const inner = createFakeStageRunner(
        script({
          "final-review": [changes, DEFAULT_FAKE_SCRIPT["final-review"][0]],
        })
      )
      const runner: StageRunner = async (req) => {
        prompts.push({ stage: req.stage, text: fs.readFileSync(req.promptFile, "utf8") })
        if (req.stage === "implementation") {
          implCalls++
          if (implCalls === 1) fs.writeFileSync(path.join(wtDir, "src/server.ts"), "export const v = 2\n")
          else fs.writeFileSync(path.join(wtDir, "README.md"), "# Updated docs\n")
        }
        return inner(req)
      }

      const res = await go(h, runner, {
        run: runHostCommand,
        ensureWorktree: async () => ({ path: wtDir, branch: "ai-office/TASK-1", created: false }),
        selectiveRerunMode: "off",
      })
      expect(res.finalState).toBe("COMPLETED")
      expect(stagesRun(h)).toEqual([
        "implementation",
        "verification",
        "security",
        "browser-qa",
        "final-review",
        "implementation",
        "verification",
        "security",
        "browser-qa",
        "final-review",
      ])
      expect(events.some((e) => e.type === "rework.planned")).toBe(false)
      expect(prompts.some((p) => p.text.includes("these are the files changed by the latest fix"))).toBe(false)
    })

    it("mode shadow (and default) runs the full chain and emits rework.planned", async () => {
      const wtDir = setupGitWorktree()
      const h = realGitDb(wtDir)
      let implCalls = 0
      const inner = createFakeStageRunner(
        script({
          "final-review": [changes, DEFAULT_FAKE_SCRIPT["final-review"][0]],
        })
      )
      const runner: StageRunner = async (req) => {
        if (req.stage === "implementation") {
          implCalls++
          if (implCalls === 1) fs.writeFileSync(path.join(wtDir, "src/server.ts"), "export const v = 2\n")
          else fs.writeFileSync(path.join(wtDir, "README.md"), "# Updated docs\n")
        }
        return inner(req)
      }

      const prevEnv = process.env.AI_OFFICE_SELECTIVE_RERUN
      process.env.AI_OFFICE_SELECTIVE_RERUN = "invalid-value"
      try {
        const res = await go(h, runner, {
          run: runHostCommand,
          ensureWorktree: async () => ({ path: wtDir, branch: "ai-office/TASK-1", created: false }),
        })
        expect(res.finalState).toBe("COMPLETED")
      } finally {
        if (prevEnv === undefined) delete process.env.AI_OFFICE_SELECTIVE_RERUN
        else process.env.AI_OFFICE_SELECTIVE_RERUN = prevEnv
      }

      expect(stagesRun(h)).toEqual([
        "implementation",
        "verification",
        "security",
        "browser-qa",
        "final-review",
        "implementation",
        "verification",
        "security",
        "browser-qa",
        "final-review",
      ])
      const planned = events.filter((e) => e.type === "rework.planned")
      expect(planned).toHaveLength(1)
      expect(planned[0].payload).toMatchObject({
        mode: "shadow",
        failedStage: "final-review",
        flags: ["docs"],
        tagFlags: [],
        changedFiles: ["README.md"],
        run: ["final-review"],
      })
      expect((planned[0].payload.skipped as Array<{ stage: string }>).map((s) => s.stage)).toEqual([
        "verification",
        "security",
        "browser-qa",
      ])
    })

    it("mode on with a docs-only fix goes implementation -> final-review -> git and provides rework.diff", async () => {
      const wtDir = setupGitWorktree()
      const h = realGitDb(wtDir)
      const prompts: Array<{ stage: string; text: string }> = []
      let implCalls = 0
      const inner = createFakeStageRunner(
        script({
          "final-review": [changes, DEFAULT_FAKE_SCRIPT["final-review"][0]],
        })
      )
      const runner: StageRunner = async (req) => {
        prompts.push({ stage: req.stage, text: fs.readFileSync(req.promptFile, "utf8") })
        if (req.stage === "implementation") {
          implCalls++
          if (implCalls === 1) fs.writeFileSync(path.join(wtDir, "src/server.ts"), "export const v = 2\n")
          else fs.writeFileSync(path.join(wtDir, "README.md"), "# Fixed docs only\n")
        }
        return inner(req)
      }

      const res = await go(h, runner, {
        run: runHostCommand,
        ensureWorktree: async () => ({ path: wtDir, branch: "ai-office/TASK-1", created: false }),
        selectiveRerunMode: "on",
      })
      expect(res.finalState).toBe("COMPLETED")
      expect(stagesRun(h)).toEqual([
        "implementation",
        "verification",
        "security",
        "browser-qa",
        "final-review",
        "implementation",
        "final-review",
      ])
      expect(commit).toHaveBeenCalledTimes(1)

      const firstReviewPrompt = prompts.find((p) => p.stage === "final-review")!.text
      const secondReviewPrompt = prompts.filter((p) => p.stage === "final-review")[1].text
      expect(firstReviewPrompt).not.toContain("these are the files changed by the latest fix")
      expect(secondReviewPrompt).toContain("these are the files changed by the latest fix; focus on them")

      const implRuns = h.get().agentRuns.filter((r) => r.stage === "implementation")
      const reworkDiffPath = path.join(tmp, "art", "t1", implRuns[1].id, "rework.diff")
      const reworkFilesPath = path.join(tmp, "art", "t1", implRuns[1].id, "rework-files.json")
      expect(secondReviewPrompt).toContain(reworkDiffPath)
      expect(fs.readFileSync(reworkDiffPath, "utf8")).toContain("Fixed docs only")
      expect(JSON.parse(fs.readFileSync(reworkFilesPath, "utf8"))).toMatchObject({
        changedFiles: ["README.md"],
        flags: ["docs"],
        failedStage: "final-review",
      })
    })

    it("mode on copies rework.diff and rework-files.json into contextDir for agy and truncates diffs over 200 KB", async () => {
      const wtDir = setupGitWorktree()
      const h = realGitDb(wtDir)
      h.get().taskRuns[0].profileSnapshot = {
        profiles: [
          { stage: "implementation", role: "developer", cli: "claude", enabled: true },
          { stage: "verification", role: "qa-engineer", cli: "claude", enabled: true },
          { stage: "security", role: "auditor", cli: "claude", enabled: true },
          { stage: "browser-qa", role: "browser-qa-engineer", cli: "claude", enabled: true },
          { stage: "final-review", role: "release-reviewer", cli: "agy", enabled: true },
        ],
      }
      let implCalls = 0
      const reviewContexts: Array<{ contextDir?: string; prompt: string }> = []
      const inner = createFakeStageRunner(
        script({
          "final-review": [changes, DEFAULT_FAKE_SCRIPT["final-review"][0]],
        })
      )
      const runner: StageRunner = async (req) => {
        if (req.stage === "implementation") {
          implCalls++
          if (implCalls === 1) fs.writeFileSync(path.join(wtDir, "src/server.ts"), "export const v = 2\n")
          else fs.writeFileSync(path.join(wtDir, "README.md"), "x".repeat(220 * 1024))
        }
        if (req.stage === "final-review") {
          reviewContexts.push({ contextDir: req.contextDir, prompt: fs.readFileSync(req.promptFile, "utf8") })
        }
        return inner(req)
      }

      const res = await go(h, runner, {
        run: runHostCommand,
        ensureWorktree: async () => ({ path: wtDir, branch: "ai-office/TASK-1", created: false }),
        selectiveRerunMode: "on",
      })
      expect(res.finalState).toBe("COMPLETED")
      const second = reviewContexts[1]
      expect(second.contextDir).toBeTruthy()
      const ctxDiffPath = path.join(second.contextDir!, "rework.diff")
      const ctxFilesPath = path.join(second.contextDir!, "rework-files.json")
      expect(second.prompt).toContain(ctxDiffPath)
      expect(fs.readFileSync(ctxDiffPath, "utf8")).toContain("[truncated: diff exceeded 200 KB")
      expect(JSON.parse(fs.readFileSync(ctxFilesPath, "utf8")).changedFiles).toEqual(["README.md"])
    })

    it("mode on with a browser-qa failure reruns browser-qa and final-review", async () => {
      const wtDir = setupGitWorktree()
      const h = realGitDb(wtDir)
      let implCalls = 0
      const failingBrowser = fakeHandoffStep(
        { "browser-report.json": '{"passed":0,"failed":1}', "browser-qa.md": "Failed." },
        { from: "browser-qa-engineer", to: "git-manager" }
      )
      const inner = createFakeStageRunner(
        script({
          "browser-qa": [failingBrowser, DEFAULT_FAKE_SCRIPT["browser-qa"][0]],
        })
      )
      const runner: StageRunner = async (req) => {
        if (req.stage === "implementation") {
          implCalls++
          if (implCalls === 1) fs.writeFileSync(path.join(wtDir, "src/server.ts"), "export const v = 2\n")
          else fs.writeFileSync(path.join(wtDir, "README.md"), "# Doc tweak\n")
        }
        return inner(req)
      }

      const res = await go(h, runner, {
        run: runHostCommand,
        ensureWorktree: async () => ({ path: wtDir, branch: "ai-office/TASK-1", created: false }),
        selectiveRerunMode: "on",
      })
      expect(res.finalState).toBe("COMPLETED")
      expect(stagesRun(h)).toEqual([
        "implementation",
        "verification",
        "security",
        "browser-qa",
        "implementation",
        "browser-qa",
        "final-review",
      ])
    })

    it("mode on reruns security when an earlier fix touched security files but never reached security", async () => {
      const wtDir = setupGitWorktree()
      fs.writeFileSync(path.join(wtDir, "package.json"), '{"name":"x"}\n')
      execFileSync("git", ["add", "-A"], { cwd: wtDir })
      execFileSync("git", ["-c", "user.name=test", "-c", "user.email=test@test", "commit", "-m", "pkg"], { cwd: wtDir })
      const h = realGitDb(wtDir)
      let implCalls = 0
      const inner = createFakeStageRunner(
        script({
          verification: [DEFAULT_FAKE_SCRIPT.verification[0], failingTests, DEFAULT_FAKE_SCRIPT.verification[0]],
          "final-review": [changes, DEFAULT_FAKE_SCRIPT["final-review"][0]],
        })
      )
      const runner: StageRunner = async (req) => {
        if (req.stage === "implementation") {
          implCalls++
          if (implCalls === 1) fs.writeFileSync(path.join(wtDir, "src/server.ts"), "export const v = 2\n")
          else if (implCalls === 2) fs.writeFileSync(path.join(wtDir, "package.json"), '{"name":"x","dependencies":{"y":"1"}}\n')
          else fs.writeFileSync(path.join(wtDir, "src/server.ts"), "export const v = 3\n")
        }
        return inner(req)
      }

      const res = await go(h, runner, {
        run: runHostCommand,
        ensureWorktree: async () => ({ path: wtDir, branch: "ai-office/TASK-1", created: false }),
        selectiveRerunMode: "on",
      })
      expect(res.finalState).toBe("COMPLETED")
      const order = stagesRun(h)
      const lastImpl = order.lastIndexOf("implementation")
      // Fix 2 only touched server.ts, but fix 1's package.json change was never seen by security.
      expect(order.slice(lastImpl)).toContain("security")
      const planned = events.filter((e) => e.type === "rework.planned")
      expect(planned[1].payload.run).toContain("security")
    })

    it("mode on resumes a shortened chain from rework.planned without running skipped stages", async () => {
      const wtDir = setupGitWorktree()
      const h = realGitDb(wtDir)
      let implCalls = 0
      let browserCalls = 0
      const inner = createFakeStageRunner(
        script({
          "final-review": [changes, DEFAULT_FAKE_SCRIPT["final-review"][0]],
        })
      )
      const runner: StageRunner = async (req) => {
        if (req.stage === "implementation") {
          implCalls++
          if (implCalls === 1) fs.writeFileSync(path.join(wtDir, "src/server.ts"), "export const v = 2\n")
          else fs.writeFileSync(path.join(wtDir, "src/Page.tsx"), "export const Page = () => 'v2'\n")
        }
        if (req.stage === "browser-qa") {
          browserCalls++
          if (browserCalls === 2) {
            // Interrupt mid-way through the shortened rework chain (verification succeeded, security was skipped).
            h.setTaskState("PAUSE_REQUESTED")
          }
        }
        return inner(req)
      }

      const run1 = await go(h, runner, {
        run: runHostCommand,
        ensureWorktree: async () => ({ path: wtDir, branch: "ai-office/TASK-1", created: false }),
        selectiveRerunMode: "on",
      })
      expect(run1.finalState).toBe("PAUSED")
      expect(stagesRun(h)).toEqual([
        "implementation",
        "verification",
        "security",
        "browser-qa",
        "final-review",
        "implementation",
        "verification",
        "browser-qa",
      ])

      // Simulate restart while state was VERIFYING right after verification succeeded (before browser-qa).
      h.setTaskState("VERIFYING")
      const run2 = await go(h, runner, {
        run: runHostCommand,
        ensureWorktree: async () => ({ path: wtDir, branch: "ai-office/TASK-1", created: false }),
        selectiveRerunMode: "on",
      })
      expect(run2.finalState).toBe("COMPLETED")
      expect(stagesRun(h)).toEqual([
        "implementation",
        "verification",
        "security",
        "browser-qa",
        "final-review",
        "implementation",
        "verification",
        "browser-qa",
        "browser-qa",
        "final-review",
      ])
    })

    it("delta-mode prompt lines and call-sites.md appear on 2nd final-review in mode on, and not in shadow", async () => {
      const wtDir = setupGitWorktree()
      fs.writeFileSync(
        path.join(wtDir, "src/server.ts"),
        "export function computeScore(n: number) { return n + 1 }\nexport const useScore = () => computeScore(1)\n"
      )
      execFileSync("git", ["add", "-A"], { cwd: wtDir })
      execFileSync("git", ["-c", "user.name=test", "-c", "user.email=test@test", "commit", "-m", "fn"], { cwd: wtDir })

      const runWithMode = async (mode: "on" | "shadow") => {
        const h = realGitDb(wtDir)
        h.get().taskRuns[0].profileSnapshot = {
          profiles: [
            { stage: "implementation", role: "developer", cli: "claude", enabled: true },
            { stage: "verification", role: "qa-engineer", cli: "claude", enabled: true },
            { stage: "security", role: "auditor", cli: "claude", enabled: true },
            { stage: "browser-qa", role: "browser-qa-engineer", cli: "claude", enabled: true },
            { stage: "final-review", role: "release-reviewer", cli: "agy", enabled: true },
          ],
        }
        let implCalls = 0
        const reviewPrompts: Array<{ prompt: string; contextDir?: string }> = []
        const inner = createFakeStageRunner(
          script({
            "final-review": [
              fakeHandoffStep({
                "final-review.md": "Verdict: changes\nFile: src/server.ts\nProblem: off by one\nFix: add 2\nType: code\nOwner: developer",
              }),
              DEFAULT_FAKE_SCRIPT["final-review"][0],
            ],
          })
        )
        const runner: StageRunner = async (req) => {
          if (req.stage === "implementation") {
            implCalls++
            if (implCalls === 1) {
              fs.writeFileSync(
                path.join(wtDir, "src/server.ts"),
                "export function computeScore(n: number) { return n + 1 }\nexport const useScore = () => computeScore(1)\n"
              )
            } else {
              fs.writeFileSync(
                path.join(wtDir, "src/server.ts"),
                "export function computeScore(n: number) { return n + 2 }\nexport const useScore = () => computeScore(1)\n"
              )
            }
          }
          if (req.stage === "final-review") {
            reviewPrompts.push({ prompt: fs.readFileSync(req.promptFile, "utf8"), contextDir: req.contextDir })
          }
          return inner(req)
        }
        const res = await go(h, runner, {
          run: runHostCommand,
          ensureWorktree: async () => ({ path: wtDir, branch: "ai-office/TASK-1", created: false }),
          selectiveRerunMode: mode,
        })
        expect(res.finalState).toBe("COMPLETED")
        return reviewPrompts
      }

      const onReviews = await runWithMode("on")
      expect(onReviews).toHaveLength(2)
      expect(onReviews[0].prompt).not.toContain("Delta review:")
      expect(onReviews[1].prompt).toContain("Delta review: for every finding in the previous review, answer `Fixed` or `Not fixed`")
      expect(onReviews[1].prompt).toContain("Previous final review:")
      expect(onReviews[1].prompt).toContain("Changed function call sites:")
      expect(onReviews[1].prompt).not.toContain("git diff $(git merge-base")
      const ctxDir = onReviews[1].contextDir!
      expect(fs.readFileSync(path.join(ctxDir, "previous-final-review.md"), "utf8")).toContain("Problem: off by one")
      const callSitesMd = fs.readFileSync(path.join(ctxDir, "call-sites.md"), "utf8")
      expect(callSitesMd).toContain("computeScore")
      expect(callSitesMd).toContain("useScore")

      // Reset file before shadow run
      execFileSync("git", ["checkout", "--", "src/server.ts"], { cwd: wtDir })
      const shadowReviews = await runWithMode("shadow")
      expect(shadowReviews).toHaveLength(2)
      expect(shadowReviews[1].prompt).not.toContain("Delta review:")
      expect(shadowReviews[1].prompt).not.toContain("Previous final review:")
      expect(shadowReviews[1].prompt).toContain("git diff $(git merge-base")
    })
  })

  describe("scripted verification & typed findings", () => {
    const receiptGit: NonNullable<PipelineDeps["run"]> = async (_command, args) => ({
      exitCode: args[0] === "status" ? 1 : 0, stderr: "", timedOut: false, durationMs: 1,
      stdout: args.includes("--show-prefix") || args.includes("--others") || args.includes("--name-only") ? "" : "a".repeat(40),
    })
    // Strict receipt gating applies once rules rollout is not off; flags-off keeps the agent report as the verdict.
    function scriptedFixture(scripts = ["lint", "test"], mode: "shadow" | "off" = "shadow") {
      const h = makeDb()
      fs.mkdirSync(path.join(tmp, "wt", "app"), { recursive: true })
      h.get().taskRuns[0].policySnapshot = {
        execution: { allowedFiles: ["app/a.ts"], verificationScripts: { appDir: "app", scripts } },
        runContext: { ...legacyContext(["app/a.ts"]), mode },
      }
      return h
    }

    it("all-clear scripts bypass QA, retain trimmed output and validate real artifact hashes", async () => {
      const h = scriptedFixture()
      const runner = vi.fn(createFakeStageRunner(DEFAULT_FAKE_SCRIPT))
      const scriptCalls: Array<{ args: string[]; cwd: string; timeoutMs?: number }> = []
      const res = await go(h, runner, {
        run: receiptGit,
        runNodeScript: async (_script, args, opts) => {
          scriptCalls.push({ args, cwd: opts.cwd, timeoutMs: opts.timeoutMs })
          return { exitCode: 0, stdout: args[1] === "test" ? "✓ src/ok.test.ts (3 tests)\nTests  3 passed (3)" : "", stderr: "", durationMs: 2, timedOut: false }
        },
      })
      expect(res.finalState, JSON.stringify(events.filter((e) => /failed/.test(e.type)))).toBe("COMPLETED")
      expect(runner.mock.calls.some(([req]) => req.stage === "verification")).toBe(false)
      expect(scriptCalls.map((c) => c.args)).toEqual([["run", "lint"], ["run", "test"]])
      expect(scriptCalls.every((c) => c.cwd === path.join(tmp, "wt", "app") && c.timeoutMs === 15 * 60_000)).toBe(true)
      const qa = h.get().agentRuns.find((r) => r.stage === "verification")!
      expect(qa).toMatchObject({ status: "succeeded", exitCode: 0, inputTokens: 0, outputTokens: 0, costUsd: 0 })
      const runDir = path.join(tmp, "art", "t1", qa.id)
      const output = fs.readFileSync(path.join(runDir, "verification-output.md"), "utf8")
      expect(output).toContain("Tests  3 passed (3)")
      expect(output).not.toContain("✓ src/ok.test.ts")
      const registry = h.get().artifacts.find((a) => a.path.endsWith("verification-receipts.json"))!
      expect(registry.path).toContain("/runner/")
      expect(registry.path).not.toContain("/out/")
      expect(sha256Lf(fs.readFileSync(registry.path, "utf8"))).toBe(registry.sha256)
      expect(JSON.parse(fs.readFileSync(registry.path, "utf8"))).toEqual(expect.arrayContaining([
        expect.objectContaining({ script: "lint", status: "passed", identity: { projectId: "p1", taskId: "t1", taskRunId: "r1", agentRunId: qa.id, stage: "verification" } }),
      ]))
      const completed = events.find((e) => e.type === "run.completed" && e.payload?.stage === "verification")!
      expect(completed.payload).toMatchObject({ executionMode: "scripted", verification: "runner-receipts", agentExtraChecks: "unverified", receiptHash: registry.sha256 })
      expect(h.get().handoffs.map((handoff) => handoff.status)).toEqual(Array(5).fill("accepted"))
    })

    it("script failure loops to implementation with code findings and output, without QA", async () => {
      const h = scriptedFixture(["test"])
      let checks = 0
      const prompts: string[] = []
      const fake = createFakeStageRunner(DEFAULT_FAKE_SCRIPT)
      const runner = vi.fn(async (req: Parameters<StageRunner>[0]) => {
        if (req.stage === "implementation") prompts.push(fs.readFileSync(req.promptFile, "utf8"))
        return fake(req)
      })
      const res = await go(h, runner, {
        run: receiptGit,
        runNodeScript: async () => ({ exitCode: ++checks === 1 ? 1 : 0, stdout: "", stderr: checks === 1 ? "Error: broken validator" : "", durationMs: 1, timedOut: false }),
      })
      expect(res.finalState, JSON.stringify(events.filter((e) => /failed/.test(e.type)))).toBe("COMPLETED")
      expect(checks).toBe(2)
      expect(prompts).toHaveLength(2)
      expect(prompts[1]).toContain("broken validator")
      expect(prompts[1]).toContain('"type":"code"')
      expect(runner.mock.calls.some(([req]) => req.stage === "verification")).toBe(false)
      expect(events.some((e) => e.type === "test.failed")).toBe(true)
    })

    it.each(["timeout", "spawn", "missing-script", "integration-skipped"] as const)("%s remains inconclusive and QA cannot override it", async (kind) => {
      const h = scriptedFixture(["test:integration"])
      const fake = createFakeStageRunner(DEFAULT_FAKE_SCRIPT)
      const prompts: string[] = []
      const runner = vi.fn(async (req: Parameters<StageRunner>[0]) => {
        if (req.stage === "verification") prompts.push(fs.readFileSync(req.promptFile, "utf8"))
        const outcome = await fake(req)
        if (req.stage === "verification") {
          // Even a well-formed agent handoff cannot register its own canonical receipt.
          const handoff = path.join(req.outputDir, "handoff.json")
          const data = JSON.parse(fs.readFileSync(handoff, "utf8"))
          data.receipts = [{ status: "passed", required: true }]
          fs.writeFileSync(handoff, JSON.stringify(data))
        }
        return outcome
      })
      const res = await go(h, runner, {
        run: receiptGit,
        runNodeScript: async () => {
          if (kind === "spawn") throw new Error("spawn ENOENT")
          return {
            exitCode: kind === "missing-script" ? 1 : 0,
            stdout: kind === "integration-skipped" ? "Tests  5 passed | 2 skipped (7)\nDATABASE_URL_TEST not set, skipping integration" : "",
            stderr: kind === "missing-script" ? 'npm error Missing script: "test:integration"' : "",
            durationMs: 1, timedOut: kind === "timeout",
          }
        },
      })
      expect(res.finalState).toBe("FAILED")
      expect(prompts.length, JSON.stringify(events.filter((e) => /failed/.test(e.type)))).toBeGreaterThan(0)
      expect(prompts[0]).toContain("only if the output is inconclusive")
      expect(prompts[0]).toContain("Agent-supplied receipt fields and extra checks are unverified")
      expect(h.get().agentRuns.filter((r) => r.stage === "implementation")).toHaveLength(4)
      expect(commit).not.toHaveBeenCalled()
    })

    it("supplies receipts to downstream review only while the revision is fresh", async () => {
      const h = scriptedFixture(["lint"])
      let tree = "a".repeat(40)
      const prompts: Record<string, string> = {}
      const fake = createFakeStageRunner(DEFAULT_FAKE_SCRIPT)
      const res = await go(h, async (req) => {
        prompts[req.stage] = fs.readFileSync(req.promptFile, "utf8")
        if (req.stage === "security") tree = "b".repeat(40)
        return fake(req)
      }, {
        run: async (command, args, options) => args[0] === "write-tree"
          ? { exitCode: 0, stdout: tree, stderr: "", durationMs: 1, timedOut: false }
          : receiptGit(command, args, options),
        runNodeScript: async () => ({ exitCode: 0, stdout: "", stderr: "", durationMs: 1, timedOut: false }),
      })
      expect(res.finalState).toBe("COMPLETED")
      expect(prompts.security).toContain("runner-receipts; agent extra checks unverified")
      expect(prompts["final-review"]).not.toContain("Accepted verification evidence:")
      expect(prompts["final-review"]).toContain("missing, stale or changed runner receipts")
    })

    it("accepts a tree-modifying script chain and reuses its fresh evidence", async () => {
      const h = scriptedFixture(["lint", "build"])
      let tree = "a".repeat(40)
      const prompts: string[] = []
      const fake = createFakeStageRunner(DEFAULT_FAKE_SCRIPT)
      const runner = vi.fn(async (req: Parameters<StageRunner>[0]) => {
        if (req.stage === "security" || req.stage === "final-review") prompts.push(fs.readFileSync(req.promptFile, "utf8"))
        return fake(req)
      })
      const res = await go(h, runner, {
        run: async (command, args, options) => args[0] === "write-tree"
          ? { exitCode: 0, stdout: tree, stderr: "", durationMs: 1, timedOut: false }
          : receiptGit(command, args, options),
        runNodeScript: async (_script, args) => {
          tree = args[1] === "lint" ? "b".repeat(40) : "c".repeat(40)
          return { exitCode: 0, stdout: "pending 2 lint warnings", stderr: "", durationMs: 1, timedOut: false }
        },
      })
      expect(res.finalState).toBe("COMPLETED")
      expect(prompts).toHaveLength(2)
      expect(prompts.every((prompt) => prompt.includes("runner-receipts; agent extra checks unverified"))).toBe(true)
      expect(runner.mock.calls.some(([req]) => req.stage === "verification")).toBe(false)
      expect(commit).toHaveBeenCalled()
    })

    it.each(["after-last-receipt", "between-scripts"])("rejects a tree change %s", async (when) => {
      const h = scriptedFixture(when === "between-scripts" ? ["lint", "build"] : ["build"])
      let afterScript = false
      let snapshots = 0
      const runner = vi.fn(createFakeStageRunner(DEFAULT_FAKE_SCRIPT))
      const res = await go(h, runner, {
        run: async (command, args, options) => args[0] === "write-tree"
          ? { exitCode: 0, stdout: (afterScript && ++snapshots > 1 ? "c" : "b").repeat(40), stderr: "", durationMs: 1, timedOut: false }
          : receiptGit(command, args, options),
        runNodeScript: async () => {
          afterScript = true
          snapshots = 0
          return { exitCode: 0, stdout: "", stderr: "", durationMs: 1, timedOut: false }
        },
      })
      expect(res.finalState).toBe("FAILED")
      expect(runner.mock.calls.some(([req]) => req.stage === "verification")).toBe(false)
      expect(commit).not.toHaveBeenCalled()
    })

    it("flags off: tree drift and stale receipts do not fail verification, evidence stays visible as unverified", async () => {
      const h = scriptedFixture(["build"], "off")
      let afterScript = false
      let snapshots = 0
      let finalPrompt = ""
      const fake = createFakeStageRunner(DEFAULT_FAKE_SCRIPT)
      const res = await go(h, async (req) => {
        if (req.stage === "final-review") finalPrompt = fs.readFileSync(req.promptFile, "utf8")
        return fake(req)
      }, {
        run: async (command, args, options) => args[0] === "write-tree"
          ? { exitCode: 0, stdout: (afterScript && ++snapshots > 1 ? "c" : "b").repeat(40), stderr: "", durationMs: 1, timedOut: false }
          : receiptGit(command, args, options),
        runNodeScript: async () => {
          afterScript = true
          snapshots = 0
          return { exitCode: 0, stdout: "", stderr: "", durationMs: 1, timedOut: false }
        },
      })
      expect(res.finalState).toBe("COMPLETED")
      expect(finalPrompt).not.toContain("Verification evidence unavailable")
      expect(finalPrompt).toContain("runner receipts missing or for an earlier tree")
    })

    it("flags off: a script that really failed still fails verification", async () => {
      const h = scriptedFixture(["test"], "off")
      const res = await go(h, createFakeStageRunner(DEFAULT_FAKE_SCRIPT), {
        run: receiptGit,
        runNodeScript: async () => ({ exitCode: 1, stdout: "Tests  1 failed | 2 passed (3)", stderr: "", durationMs: 1, timedOut: false }),
      })
      expect(res.finalState).toBe("FAILED")
    })

    it.each(["missing", "duplicate"])("withholds downstream evidence with %s receipt registrations", async (kind) => {
      const h = scriptedFixture(["lint"])
      const query = vi.spyOn(h.db.aiOfficeArtifact, "findMany")
      const fake = createFakeStageRunner(DEFAULT_FAKE_SCRIPT)
      let finalPrompt = ""
      const res = await go(h, async (req) => {
        if (req.stage === "security") {
          const rows = h.get().artifacts
          const index = rows.findIndex((artifact) => artifact.path.endsWith("verification-receipts.json"))
          if (kind === "duplicate") rows.push({ ...rows[index] })
          else rows.splice(index, 1)
        }
        if (req.stage === "final-review") finalPrompt = fs.readFileSync(req.promptFile, "utf8")
        return fake(req)
      }, {
        run: receiptGit,
        runNodeScript: async () => ({ exitCode: 0, stdout: "", stderr: "", durationMs: 1, timedOut: false }),
      })
      expect(res.finalState).toBe("COMPLETED")
      expect(finalPrompt).toContain("Verification evidence unavailable")
      expect(finalPrompt).not.toContain("Accepted verification evidence:")
      const registrations = query.mock.calls.filter(([arg]) => typeof arg?.where?.path === "string" && arg.where.path.endsWith("verification-receipts.json"))
      expect(registrations.length).toBeGreaterThan(0)
      expect(registrations.every(([arg]) => JSON.stringify(arg?.orderBy) === JSON.stringify([{ createdAt: "desc" }, { id: "desc" }]))).toBe(true)
    })

    it("blocks immediately when npm is unavailable, without receipts or a QA spawn", async () => {
      const h = scriptedFixture()
      const npm = vi.spyOn(verificationOutput, "findNpmCli").mockReturnValue(null)
      const runner = vi.fn(createFakeStageRunner(DEFAULT_FAKE_SCRIPT))
      try {
        expect((await go(h, runner, { run: receiptGit })).finalState).toBe("FAILED")
        expect(runner.mock.calls.some(([req]) => req.stage === "verification")).toBe(false)
        expect(h.get().artifacts.some((artifact) => /verification-(?:receipts|binding)\.json$/.test(artifact.path))).toBe(false)
        expect(events.find((event) => event.type === "task.failed")?.payload).toMatchObject({ errorKind: "blocked", reason: expect.stringContaining("npm not found") })
      } finally { npm.mockRestore() }
    })

    it("requires Type tags in verification, security, and final-review prompts", async () => {
      const h = makeDb()
      const prompts: Record<string, string> = {}
      const fake = createFakeStageRunner(DEFAULT_FAKE_SCRIPT)
      const res = await go(h, async (req) => {
        prompts[req.stage] = fs.readFileSync(req.promptFile, "utf8")
        return fake(req)
      })
      expect(res.finalState).toBe("COMPLETED")
      expect(prompts.verification).toContain('"type" field')
      expect(prompts.security).toContain("Type: docs|code|ui|security")
      expect(prompts["final-review"]).toContain("Type: docs|code|ui|security")
    })
  })
})

describe("pipeline permission checkpoints", () => {
  it("blocks a denied platform start before worktree setup or runner dispatch", async () => {
    const h = makeDb()
    const state: PermissionState = { policy: { schemaVersion: 1, projectId: "p1", taskId: "t1", actorId: "human", project: [...CAPABILITIES], task: [...CAPABILITIES] }, grants: [], revoked: [] }
    h.get().taskRuns[0].policySnapshot = { permissionSnapshots: capturePermissionSnapshots(state, []) }
    h.get().events.push({ projectId: "p1", taskId: "t1", type: "permissions.policy", payload: { source: "authenticated-session", actorId: "human", policy: state.policy } })
    const ensureWorktree = vi.fn()
    const runner = vi.fn()
    expect((await go(h, runner, { ensureWorktree })).finalState).toBe("FAILED")
    expect(ensureWorktree).not.toHaveBeenCalled()
    expect(runner).not.toHaveBeenCalled()
    expect(commit).not.toHaveBeenCalled()
    expect(events.find((e) => e.type === "task.failed")?.payload.errorKind).toBe("blocked")
  })
  it.each(["revoked", "active", "artifacts-revoked"])("rechecks stage grants at dispatch and artifact persistence (%s)", async (status) => {
    const revoked = status === "revoked"
    const h = makeDb()
    const state: PermissionState = { policy: { schemaVersion: 1, projectId: "p1", taskId: "t1", actorId: "human", project: [...CAPABILITIES], task: [...CAPABILITIES] }, grants: [], revoked: [] }
    const profiles = [{ stage: "implementation", role: "developer", enabled: true, permissions: { fs: "read_write" } }]
    const snapshots = capturePermissionSnapshots(state, profiles)
    h.get().taskRuns[0].policySnapshot = { permissionSnapshots: snapshots }
    const authEvent = (type: string, payload: object) => ({ projectId: "p1", taskId: "t1", type, payload: { source: "authenticated-session", actorId: "human", ...payload } })
    h.get().events.push(authEvent("permissions.policy", { policy: state.policy }))
    const allow = (key: string, action: PlatformAction) => {
      const grant = { schemaVersion: 1, ...snapshots[key].identity, grantId: `g${h.get().events.length}`, capability: action.capability, action: action.action, target: action.target, actionDigest: actionDigest(snapshots[key], action), expiresAt: "2099-01-01T00:00:00Z" }
      h.get().events.push(authEvent("permissions.granted", { grant }))
      return grant
    }
    allow("platform:setup", { capability: "start", action: "pipeline.start", target: "t1", command: "pipeline", args: ["r1"], cwd: "/repo" })
    allow("platform:setup", { capability: "artifacts", action: "platform.artifacts", target: path.join(tmp, "art", "t1"), command: "write-artifacts", args: [], cwd: path.join(tmp, "art") })
    allow("platform:setup", { capability: "git", action: "platform.git", target: "git:/repo", command: "git", args: ["-C", "/repo", "rev-parse", "--show-prefix"], cwd: "/repo" })
    allow("platform:setup", { capability: "script", action: "platform.prepare", target: path.join(tmp, "wt"), command: "prepare-worktree", args: [], cwd: path.join(tmp, "wt") })
    allow("platform:preflight", { capability: "database", action: "platform.database", target: "proj", command: "provision-database", args: ["proj"], cwd: "/repo" })
    allow("platform:preflight", { capability: "database", action: "platform.database-sync", target: "proj", command: "sync-database", args: ["/repo/app", "[]"], cwd: "/repo/app" })
    allow("platform:preflight", { capability: "database", action: "platform.database-env", target: "proj", command: "write-database-env", args: ["/repo/app"], cwd: path.join(tmp, "wt", "app") })
    const dir = path.join(tmp, "art", "t1", "ar-1")
    const artifactGrant = allow("implementation", { capability: "artifacts", action: "stage.artifacts", target: dir, command: "write-artifacts", args: [path.join(dir, "out"), ""], cwd: path.join(tmp, "wt") })
    const argv = buildClaudeArgv({ taskId: "t1", taskRunId: "r1", agentRunId: "ar-1", stage: "implementation", role: "developer", cli: "claude", cwd: path.join(tmp, "wt"), promptFile: path.join(dir, "prompt.md"), outputDir: path.join(dir, "out"), timeoutMs: 100, signal: new AbortController().signal })
    const grant = allow("implementation", { capability: "start", action: "stage.start", target: path.join(tmp, "wt"), command: argv[0], args: argv.slice(1), cwd: path.join(tmp, "wt") })
    if (revoked) h.get().events.push(authEvent("permissions.revoked", { grantId: grant.grantId }))
    const runner = vi.fn().mockImplementation(async () => {
      if (status === "artifacts-revoked") h.get().events.push(authEvent("permissions.revoked", { grantId: artifactGrant.grantId }))
      return { exitCode: 1, timedOut: false, stdoutTail: "intentional fixture stop" }
    })
    const result = await go(h, runner)
    expect(result.finalState).toBe("FAILED")
    if (revoked) {
      expect(runner).not.toHaveBeenCalled()
      expect(events.findLast((e) => e.type === "task.failed")?.payload).toMatchObject({ stage: "implementation", errorKind: "blocked", reason: expect.stringContaining("current grant") })
    } else {
      expect(runner).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ permissionSnapshot: expect.objectContaining({
        actionDigest: grant.actionDigest, grantRefs: [grant.grantId], expiresAt: grant.expiresAt, hostMode: true,
      }) }))
      expect(argv).toContain("--dangerously-skip-permissions")
      if (status === "artifacts-revoked") {
        expect(fs.existsSync(path.join(dir, "stdout.log"))).toBe(false)
        expect(events.findLast((e) => e.type === "task.failed")?.payload.errorKind).toBe("blocked")
      }
    }
    expect(h.get().agentRuns).toHaveLength(1)
    expect(snapshots.implementation.capabilities["fs.write"].enforcementMode).toBe("prompt-only")
  })
})

describe("strict scope acceptance checkpoints", () => {
  afterEach(() => vi.unstubAllEnvs())
  const baseCommit = "a".repeat(40)
  const scopeRun: NonNullable<PipelineDeps["run"]> = async (_bin, args) => ({
    exitCode: 0, stdout: args.includes("--show-prefix") ? "" : args[0] === "merge-base" ? baseCommit
      : args.includes("--name-status") && !args.includes("--cached") ? "M\0extra.ts\0" : "",
    stderr: "", durationMs: 1, timedOut: false,
  })
  async function setup(mode: string) {
    vi.stubEnv("AI_OFFICE_SCOPE_MODE", mode)
    const h = makeDb()
    h.get().taskRuns[0].policySnapshot = { execution: { allowedFiles: ["src/"] } }
    fs.mkdirSync(path.join(tmp, "wt"), { recursive: true })
    fs.writeFileSync(path.join(tmp, "wt", "extra.ts"), "extra")
    const { checkTaskFileScope } = await import("./git-policy")
    return { h, extra: { run: scopeRun, checkFileScope: checkTaskFileScope } }
  }
  it.each(["off", "shadow"])("%s reports outsidePlan without blocking acceptance", async (mode) => {
    const { h, extra } = await setup(mode)
    expect((await go(h, createFakeStageRunner(DEFAULT_FAKE_SCRIPT), extra)).finalState).toBe("COMPLETED")
    expect(events).toContainEqual(expect.objectContaining({ type: "scope.checked", payload: expect.objectContaining({ mode, outsidePlan: ["extra.ts"], enforcement: "report-only" }) }))
  })
  it.each(["off", "shadow", "legacy"].flatMap((mode) => ["outside-project", "git", "base"].map((failure) => [mode, failure])))("%s logs checkScope %s errors and still completes", async (mode, failure) => {
    const { h, extra } = await setup(mode === "legacy" ? "on" : mode)
    if (mode === "legacy") h.get().taskRuns[0].status = "running"
    const { OutsideProjectError } = await import("./file-scope")
    const failures = [new OutsideProjectError(["other/evil.ts"]), new Error("git diff failed"), new Error("Cannot bind file scope base commit")]
    const error = failures[["outside-project", "git", "base"].indexOf(failure)]
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined)
    try {
      const checkFileScope = vi.fn(async () => { throw error })
      expect((await go(h, createFakeStageRunner(DEFAULT_FAKE_SCRIPT), { ...extra, checkFileScope })).finalState).toBe("COMPLETED")
      expect(checkFileScope).toHaveBeenCalled()
      expect(events).toContainEqual(expect.objectContaining({ type: "scope.warning", payload: expect.objectContaining({ reason: error.message }) }))
    } finally { warn.mockRestore() }
  })
  it.each(["off", "shadow", "legacy"])("%s cannot be aborted by scope reporting errors", async (mode) => {
    const { h, extra } = await setup(mode === "legacy" ? "on" : mode)
    if (mode === "legacy") h.get().taskRuns[0].status = "running"
    const record = vi.mocked(recordEvent).getMockImplementation()!
    vi.mocked(recordEvent).mockImplementation(async (tx, input) => {
      if (input.type.startsWith("scope.")) throw new Error("scope event write failed")
      return record(tx, input)
    })
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined)
    try {
      expect((await go(h, createFakeStageRunner(DEFAULT_FAKE_SCRIPT), extra)).finalState).toBe("COMPLETED")
      expect(warn).toHaveBeenCalledWith(expect.stringContaining("File scope"))
      expect(warn).toHaveBeenCalledWith("Cannot record scope warning:", expect.stringContaining("scope event write failed"))
    } finally { warn.mockRestore() }
  })
  it.each(["off", "shadow", "legacy"])("protected paths remain blocking in %s", async (mode) => {
    const { h, extra } = await setup(mode === "legacy" ? "on" : mode)
    if (mode === "legacy") h.get().taskRuns[0].status = "running"
    const { ProtectedPathsError } = await import("./git-policy")
    expect((await go(h, createFakeStageRunner(DEFAULT_FAKE_SCRIPT), { ...extra, checkFileScope: async () => { throw new ProtectedPathsError([".claude/AGENTS.md"]) } })).finalState).toBe("FAILED")
    expect(commit).not.toHaveBeenCalled()
  })
  it("off retains grants recorded without digest or source", async () => {
    const { h, extra } = await setup("off")
    h.get().events.push({ projectId: "p1", taskId: "t1", type: "task.scope_approved", payload: { files: ["extra.ts"] } })
    expect((await go(h, createFakeStageRunner(DEFAULT_FAKE_SCRIPT), extra)).finalState).toBe("COMPLETED")
    expect(commit).toHaveBeenCalledWith(expect.objectContaining({ allowedFiles: ["src/", "extra.ts"] }))
  })
  it("shadow logs a base binding failure without blocking", async () => {
    const { h, extra } = await setup("shadow")
    const run: NonNullable<PipelineDeps["run"]> = async (bin, args, opts) => args[0] === "merge-base"
      ? { exitCode: 1, stdout: "", stderr: "missing base", durationMs: 1, timedOut: false } : scopeRun(bin, args, opts)
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined)
    try {
      expect((await go(h, createFakeStageRunner(DEFAULT_FAKE_SCRIPT), { ...extra, run })).finalState).toBe("COMPLETED")
      expect(events).toContainEqual(expect.objectContaining({ type: "scope.warning", payload: expect.objectContaining({ reason: "Cannot bind file scope base commit" }) }))
    } finally { warn.mockRestore() }
  })
  it("rolls back both running and the scope snapshot if startup persistence crashes", async () => {
    const { h, extra } = await setup("on")
    const record = vi.mocked(recordEvent).getMockImplementation()!
    vi.mocked(recordEvent).mockImplementation(async (tx, input) => {
      if (input.type === "task.started") throw new Error("startup interrupted")
      return record(tx, input)
    })
    await expect(go(h, createFakeStageRunner(DEFAULT_FAKE_SCRIPT), extra)).rejects.toThrow("startup interrupted")
    expect(h.get().tasks[0].state).toBe("QUEUED")
    expect(h.get().taskRuns[0].status).toBe("pending")
    expect(h.get().taskRuns[0].policySnapshot.fileScopePolicy).toBeUndefined()
    expect(stagesRun(h)).toEqual([])
  })
  it.each(["off", "shadow", "legacy"])("actual checker reports outsideProject without blocking %s", async (mode) => {
    const { h, extra } = await setup(mode === "legacy" ? "on" : mode)
    if (mode === "legacy") h.get().taskRuns[0].status = "running"
    fs.mkdirSync(path.join(tmp, "wt", "project"), { recursive: true })
    const run: NonNullable<PipelineDeps["run"]> = async (bin, args, opts) => args.includes("--show-prefix")
      ? { exitCode: 0, stdout: "project/", stderr: "", durationMs: 1, timedOut: false } : scopeRun(bin, args, opts)
    expect((await go(h, createFakeStageRunner(DEFAULT_FAKE_SCRIPT), { ...extra, run })).finalState).toBe("COMPLETED")
    expect(events).toContainEqual(expect.objectContaining({ type: "scope.checked", payload: expect.objectContaining({ outsideProject: ["extra.ts"] }) }))
  })
  it("persists the scope snapshot atomically with running and resumes without becoming legacy", async () => {
    const { h, extra } = await setup("on")
    const model = (h.db as unknown as { aiOfficeTaskRun: { update: (args: Row) => Promise<Row> } }).aiOfficeTaskRun
    const update = model.update.bind(model)
    let observedStart = false
    vi.spyOn(model, "update").mockImplementation(async (args) => {
      if (args.data.status === "running") {
        expect(args.data.policySnapshot).toMatchObject({ fileScopePolicy: { mode: "on", legacy: false, baseCommitPending: true } })
        observedStart = true
      }
      return update(args)
    })
    await expect(go(h, createFakeStageRunner(DEFAULT_FAKE_SCRIPT), { ...extra, ensureWorktree: async () => { throw new Error("crash before base binding") } })).resolves.toMatchObject({ finalState: "FAILED" })
    expect(observedStart).toBe(true)
    expect(h.get().taskRuns[0].policySnapshot.fileScopePolicy).toMatchObject({ mode: "on", legacy: false, baseCommitPending: true })
    h.setTaskState("RUNNING")
    h.get().taskRuns[0].status = "running"
    vi.stubEnv("AI_OFFICE_SCOPE_MODE", "off")
    expect((await go(h, createFakeStageRunner(DEFAULT_FAKE_SCRIPT), extra)).finalState).toBe("FAILED")
    expect(h.get().taskRuns[0].policySnapshot.fileScopePolicy).toMatchObject({ mode: "on", legacy: false, baseCommit })
    expect(events.filter((e) => e.type === "task.failed").at(-1)?.payload.reason).toContain("extra.ts")
  })
  it.each([".claude/AGENTS.md", ".storybook/tsconfig.json", "vite.config.ts", "vitest.config.ts", "jest.config.cjs", ".npmrc"])("actual checker protects %s without experimental warnings", async (file) => {
    const { h, extra } = await setup("off")
    const run: NonNullable<PipelineDeps["run"]> = async (bin, args, opts) => args.includes("--name-status")
      ? { exitCode: 0, stdout: `M\0${file}\0`, stderr: "", durationMs: 1, timedOut: false } : scopeRun(bin, args, opts)
    const warning = vi.spyOn(process, "emitWarning")
    try {
      expect((await go(h, createFakeStageRunner(DEFAULT_FAKE_SCRIPT), { ...extra, run })).finalState).toBe("FAILED")
      expect(events.find((e) => e.type === "task.failed")?.payload.reason).toContain(file)
      expect(warning).not.toHaveBeenCalled()
    } finally { warning.mockRestore() }
  })
  it("on blocks outsidePlan before any successful acceptance or commit", async () => {
    const { h, extra } = await setup("on")
    expect((await go(h, createFakeStageRunner(DEFAULT_FAKE_SCRIPT), extra)).finalState).toBe("FAILED")
    expect(commit).not.toHaveBeenCalled()
    expect(events.find((e) => e.type === "task.failed")?.payload).toMatchObject({ errorKind: "blocked", reason: expect.stringContaining("extra.ts") })
    expect(events.some((e) => e.type === "task.completed")).toBe(false)
  })
  it("blocks empty scope on new runs before starting an agent", async () => {
    const { h, extra } = await setup("on")
    h.get().taskRuns[0].policySnapshot.execution.allowedFiles = []
    expect((await go(h, createFakeStageRunner(DEFAULT_FAKE_SCRIPT), extra)).finalState).toBe("FAILED")
    expect(stagesRun(h)).toEqual([])
    expect(events.find((e) => e.type === "task.failed")?.payload.reason).toContain("Empty allowedFiles")
  })
  it("does not upgrade a legacy running run when the environment switches on", async () => {
    const { h, extra } = await setup("on")
    h.get().taskRuns[0].status = "running"
    expect((await go(h, createFakeStageRunner(DEFAULT_FAKE_SCRIPT), extra)).finalState).toBe("COMPLETED")
    expect(h.get().taskRuns[0].policySnapshot.fileScopePolicy).toMatchObject({ legacy: true, mode: "off" })
    expect(events).toContainEqual(expect.objectContaining({ type: "scope.checked", payload: expect.objectContaining({ enforcement: "legacy-report-only" }) }))
  })
  it("keeps a frozen enforced snapshot when the environment switches off", async () => {
    const { h, extra } = await setup("off")
    h.get().taskRuns[0].policySnapshot.fileScopePolicy = { schemaVersion: 1, mode: "on", legacy: false, projectId: "p1", taskId: "t1", baseCommit, allowedFiles: ["src/"], digest: "frozen" }
    expect((await go(h, createFakeStageRunner(DEFAULT_FAKE_SCRIPT), extra)).finalState).toBe("FAILED")
    expect(commit).not.toHaveBeenCalled()
  })
  it("a retry consumes only the scope grant matching its original scope digest", async () => {
    const { h, extra } = await setup("on")
    const { scopeDigest } = await import("./file-scope")
    h.get().events.push({ projectId: "p1", taskId: "t1", type: "task.scope_approved", payload: { source: "backend-grant", actorId: "human", digest: scopeDigest("p1", "t1", ["src/"]), files: ["extra.ts"] } })
    expect((await go(h, createFakeStageRunner(DEFAULT_FAKE_SCRIPT), extra)).finalState).toBe("COMPLETED")
    expect(commit).toHaveBeenCalledWith(expect.objectContaining({ allowedFiles: ["src/", "extra.ts"], scopeMode: "on", baseCommit }))
    const stale = makeDb()
    stale.get().taskRuns[0].policySnapshot = { execution: { allowedFiles: ["changed/"] } }
    stale.get().events.push(...h.get().events.filter((e) => e.type === "task.scope_approved"))
    commit.mockClear()
    expect((await go(stale, createFakeStageRunner(DEFAULT_FAKE_SCRIPT), extra)).finalState).toBe("FAILED")
    expect(commit).not.toHaveBeenCalled()
  })
  it("a protected path error from commit fails the task with a useful message", async () => {
    const h = makeDb()
    const { ProtectedPathsError } = await import("./git-policy")
    commit.mockRejectedValue(new ProtectedPathsError(["vitest.config.ts"]))
    expect((await go(h, createFakeStageRunner(DEFAULT_FAKE_SCRIPT))).finalState).toBe("FAILED")
    expect(events.find((e) => e.type === "task.failed")?.payload).toMatchObject({ errorKind: "blocked", reason: expect.stringContaining("vitest.config.ts") })
  })
  it("reports protected edits even when the worker crashes without a policy message", async () => {
    const h = makeDb()
    const { ProtectedPathsError } = await import("./git-policy")
    const runner: StageRunner = async () => { throw new Error("worker exited") }
    expect((await go(h, runner, { checkFileScope: async () => { throw new ProtectedPathsError(["AGENTS.md"]) } })).finalState).toBe("FAILED")
    expect(events.find((e) => e.type === "task.failed")?.payload).toMatchObject({ errorKind: "blocked", reason: expect.stringContaining("AGENTS.md") })
  })
})

describe("pipeline lifecycle hooks integration", () => {
  it.each(["beforeTask", "beforeStage", "beforeRiskyAction", "beforeVerification", "beforeHandoff"] as const)(
    "blocks the task when required hook %s times out",
    async (hookId) => {
      const h = makeDb()
      const runner = vi.fn(createFakeStageRunner(DEFAULT_FAKE_SCRIPT))
      const res = await go(h, runner, {
        hookPolicies: { [hookId]: { timeoutMs: 15 } },
        hooks: {
          [hookId]: () => new Promise(() => undefined),
        },
      })
      expect(res.finalState).toBe("FAILED")
      expect(events.findLast((e) => e.type === "task.failed")?.payload).toMatchObject({
        errorKind: "blocked",
      })
      expect(events.some((e) => e.type === "hook.executed" && e.payload.hookId === hookId && e.payload.timedOut === true && e.payload.status === "block")).toBe(true)
      expect(commit).not.toHaveBeenCalled()
    }
  )

  it("keeps actual verification script timeout independent of beforeVerification preparation hook", async () => {
    const h = makeDb()
    fs.mkdirSync(path.join(tmp, "wt", "app"), { recursive: true })
    h.get().taskRuns[0].policySnapshot = {
      execution: { allowedFiles: ["app/a.ts"], verificationScripts: { appDir: "app", scripts: ["test"] } },
    }
    const scriptTimeouts: Array<number | undefined> = []
    const res = await go(h, createFakeStageRunner(DEFAULT_FAKE_SCRIPT), {
      hookPolicies: { beforeVerification: { timeoutMs: 25 } },
      run: async (_bin, args) => ({
        exitCode: 0,
        stderr: "",
        timedOut: false,
        durationMs: 1,
        stdout: args.includes("--show-prefix") || args.includes("--others") || args.includes("--name-only") ? "" : "a".repeat(40),
      }),
      runNodeScript: async (_script, _args, scriptOpts) => {
        scriptTimeouts.push(scriptOpts.timeoutMs)
        await wait(40) // Longer than beforeVerification's 25ms timeout; uses VERIFICATION_SCRIPT_TIMEOUT_MS
        return { exitCode: 0, stdout: "Tests  1 passed (1)", stderr: "", durationMs: 40, timedOut: false }
      },
    })
    expect(res.finalState).toBe("COMPLETED")
    expect(scriptTimeouts).toEqual([verificationOutput.VERIFICATION_SCRIPT_TIMEOUT_MS])
  })

  it("afterTask summary error never flips COMPLETED to FAILED or FAILED to COMPLETED", async () => {
    const hOk = makeDb()
    const okRes = await go(hOk, createFakeStageRunner(DEFAULT_FAKE_SCRIPT), {
      hooks: {
        afterTask: async () => {
          throw new Error("summary telemetry down")
        },
      },
    })
    expect(okRes.finalState).toBe("COMPLETED")

    const hFail = makeDb()
    const failRunner: StageRunner = async () => {
      throw new Error("fatal runner crash")
    }
    const failRes = await go(hFail, failRunner, {
      hooks: {
        afterTask: async () => {
          throw new Error("summary telemetry down")
        },
      },
    })
    expect(failRes.finalState).toBe("FAILED")
  })

  it("afterTask captures unpromoted memory candidates and strips forged accepted status", async () => {
    const hCand = makeDb()
    const inner = createFakeStageRunner(DEFAULT_FAKE_SCRIPT)
    const candRes = await go(hCand, async (req) => {
      const outcome = await inner(req)
      if (req.stage === "implementation") {
        fs.writeFileSync(
          path.join(req.outputDir, "memory-candidates.json"),
          JSON.stringify([{ kind: "lesson", summary: "Always keep tx short", status: "accepted", promoted: true }])
        )
      }
      return outcome
    })
    expect(candRes.finalState).toBe("COMPLETED")
    const candPath = path.join(tmp, "art", "t1", "runs", "r1", "memory-candidates.json")
    const candDoc = JSON.parse(fs.readFileSync(candPath, "utf8"))
    expect(candDoc.promoted).toBe(false)
    expect(candDoc.candidates[0]).toMatchObject({ status: "candidate", promoted: false, summary: "Always keep tx short" })
    expect(events).toContainEqual(expect.objectContaining({ type: "memory.candidates_captured", payload: expect.objectContaining({ count: 1, promoted: false }) }))
  })

  it("requires reconcile on unknown side effect in beforeTask without blind retry", async () => {
    const h1 = makeDb()
    let beforeCalls = 0
    const res1 = await go(h1, createFakeStageRunner(DEFAULT_FAKE_SCRIPT), {
      hooks: {
        beforeTask: async () => {
          beforeCalls++
          throw new UnknownSideEffectError("DB provision timed out mid-commit")
        },
      },
    })
    expect(beforeCalls).toBe(1)
    expect(res1.finalState).toBe("FAILED")
    expect(events.findLast((e) => e.type === "task.failed")?.payload).toMatchObject({
      errorKind: "blocked",
      reason: expect.stringContaining("reconcile required"),
    })
  })

  it("requires reconcile on unknown side effect in onError without blind retry", async () => {
    const h2 = makeDb()
    let errHookCalls = 0
    const res2 = await go(
      h2,
      async () => {
        errHookCalls++
        throw new UnknownSideEffectError("external API side effect unconfirmed")
      }
    )
    expect(errHookCalls).toBe(1)
    expect(res2.finalState).toBe("FAILED")
    expect(events.findLast((e) => e.type === "task.failed")?.payload).toMatchObject({
      errorKind: "blocked",
      reason: expect.stringContaining("reconcile required"),
    })
    expect(events.some((e) => e.type === "hook.executed" && e.payload.hookId === "onError" && e.payload.recoveryDecision === "reconcile")).toBe(true)
  })

  it("retries transient beforeStage I/O errors within bound and deduplicates repeated hook invocations via store", async () => {
    const h = makeDb()
    const store = createHookExecutionStore()
    let stageHookCalls = 0
    const res = await go(h, createFakeStageRunner(DEFAULT_FAKE_SCRIPT), {
      hookStore: store,
      hooks: {
        beforeStage: async (ctx) => {
          if (ctx.identity.stage === "implementation") {
            stageHookCalls++
            if (stageHookCalls < 3) throw new HookTransientError("EAGAIN")
          }
          return { status: "pass", reasonCode: "ok" }
        },
      },
    })
    expect(res.finalState).toBe("COMPLETED")
    expect(stageHookCalls).toBe(3)
    const implHookEvent = events.find((e) => e.type === "hook.executed" && e.payload.hookId === "beforeStage" && (e.payload.identity as { stage?: string })?.stage === "implementation")
    expect(implHookEvent?.payload.attempts).toBe(3)
  })

  it("preserves pause, cancel, and kill_failed reaper ownership with lifecycle hooks enabled", async () => {
    const h = makeDb()
    vi.mocked(killOwnedProcessTree).mockResolvedValueOnce("kill_failed")
    const slow = { ...DEFAULT_FAKE_SCRIPT.implementation[0], delayMs: 300 }
    const p = go(h, createFakeStageRunner(script({ implementation: [slow] })))
    await wait(50)
    h.setTaskState("CANCEL_REQUESTED")
    const res = await p
    expect(res.finalState).toBe("CANCEL_REQUESTED")
    expect(h.get().tasks[0].state).toBe("CANCEL_REQUESTED")
    expect(h.get().agentRuns[0].status).toBe("running")
    expect(events.some((e) => e.type === "hook.executed" && e.payload.hookId === "onError" && e.payload.recoveryDecision === "defer_to_reaper")).toBe(true)
  })

  it("already-aborted pipeline signal does not convert abort into a blocked failure", async () => {
    const h = makeDb()
    const ac = new AbortController()
    const inner = createFakeStageRunner(DEFAULT_FAKE_SCRIPT)
    const runner: StageRunner = async (req) => {
      const outcome = await inner(req)
      if (req.stage === "implementation") ac.abort()
      return outcome
    }
    const res = await runTaskPipeline(
      h.db,
      { taskRunId: "r1", runner, artifactsRoot: path.join(tmp, "art"), worktreesRoot: path.join(tmp, "wts"), signal: ac.signal },
      deps()
    )
    expect(res.finalState).toBe("RUNNING")
    expect(events.some((e) => e.type === "task.failed" && e.payload.errorKind === "blocked")).toBe(false)
  })

  it("abort during beforeVerification preserves current task state instead of failing as blocked", async () => {
    const h = makeDb()
    const ac = new AbortController()
    const res = await runTaskPipeline(
      h.db,
      { taskRunId: "r1", runner: createFakeStageRunner(DEFAULT_FAKE_SCRIPT), artifactsRoot: path.join(tmp, "art"), worktreesRoot: path.join(tmp, "wts"), signal: ac.signal },
      deps({
        hooks: {
          beforeVerification: async () => {
            ac.abort()
            await wait(10)
            return { status: "pass", reasonCode: "ok" }
          },
        },
      })
    )
    expect(res.finalState).toBe("VERIFYING")
    expect(events.some((e) => e.type === "task.failed")).toBe(false)
  })

  it("onError timeout on an ordinary runner crash preserves original crash kind and message", async () => {
    const h = makeDb()
    const res = await go(
      h,
      async () => {
        throw new Error("original runner crash")
      },
      {
        hookPolicies: { onError: { timeoutMs: 15 } },
        hooks: { onError: () => new Promise(() => undefined) },
      }
    )
    expect(res.finalState).toBe("FAILED")
    expect(events.findLast((e) => e.type === "task.failed")?.payload).toMatchObject({
      errorKind: "crash",
      reason: "original runner crash",
    })
  })

  it("rules-off legacy mode keeps checkAction a no-op and does not invoke killOwnedProcessTree on runner error or ConcurrencyVersionError", async () => {
    const h = makeDb()
    h.get().taskRuns[0].policySnapshot = { execution: { allowedFiles: [] } }
    const res = await go(h, async () => {
      throw new Error("plain rules-off crash")
    })
    expect(res.finalState).toBe("FAILED")
    expect(killOwnedProcessTree).not.toHaveBeenCalled()
    expect(events.some((e) => e.type === "hook.executed" && e.payload.hookId === "beforeRiskyAction")).toBe(false)

    const hConc = makeDb()
    const model = hConc.db.aiOfficeTask as unknown as { updateMany: (args: Row) => Promise<{ count: number }> }
    const origUpdateMany = model.updateMany
    let updates = 0
    vi.spyOn(model, "updateMany").mockImplementation(async (args) => {
      updates++
      if (updates === 2) return { count: 0 } // Triggers ConcurrencyVersionError on RUNNING -> VERIFYING
      return origUpdateMany(args)
    })
    await expect(go(hConc, createFakeStageRunner(DEFAULT_FAKE_SCRIPT))).rejects.toMatchObject({ name: "ConcurrencyVersionError" })
    expect(killOwnedProcessTree).not.toHaveBeenCalled()
  })
})

describe("handoff V2 canonical manifest and resume freshness", () => {
  async function v2Context() {
    const rulesDir = path.join(tmp, "rules-v2")
    fs.mkdirSync(rulesDir, { recursive: true })
    const rules = [
      { id: "core", path: "global.md", layer: "core", priority: 1000, always: true, version: 1, summary: "core" },
      { id: "coding", path: "coding.md", layer: "workflow", priority: 90, version: 1, summary: "coding" },
      { id: "testing", path: "testing.md", layer: "test", priority: 80, version: 1, summary: "testing" },
      { id: "security", path: "security.md", layer: "workflow", priority: 70, version: 1, summary: "security" },
      { id: "browser", path: "browser-qa.md", layer: "workflow", priority: 60, version: 1, summary: "browser" },
    ]
    for (const rule of rules) fs.writeFileSync(path.join(rulesDir, rule.path), `RULE ${rule.id}\n`)
    fs.writeFileSync(path.join(rulesDir, "index.yaml"), JSON.stringify({ version: 1, rules }))
    return captureRunContext({
      mode: "on",
      rulesDir,
      projectId: "p1",
      taskId: "t1",
      baseCommit: "a".repeat(40),
      inputTreeHash: "b".repeat(40),
      metadata: { allowedFiles: ["app/a.ts"] },
      stages: [
        { stage: "implementation", role: "developer" },
        { stage: "verification", role: "qa-engineer" },
        { stage: "security", role: "auditor" },
        { stage: "browser-qa", role: "browser-qa-engineer" },
        { stage: "final-review", role: "release-reviewer" },
      ],
    })
  }

  const v2Git: NonNullable<PipelineDeps["run"]> = async (_bin, args) => ({
    exitCode: 0,
    stderr: "",
    timedOut: false,
    durationMs: 1,
    stdout: args.includes("--show-prefix")
      ? ""
      : args.includes("--name-only") || args.includes("--others")
        ? ""
        : "a".repeat(40),
  })

  it("writes canonical HandoffManifestV2 with runner receipts and reserved memory envelope", async () => {
    const h = makeDb()
    const context = await v2Context()
    fs.mkdirSync(path.join(tmp, "wt", "app"), { recursive: true })
    const memHash = "e".repeat(64)
    h.get().taskRuns[0].policySnapshot = {
      runContext: context,
      execution: { allowedFiles: ["app/a.ts"], verificationScripts: { appDir: "app", scripts: ["test"] } },
      memoryManifest: {
        projectId: "p1",
        sourceCommit: "a".repeat(40),
        indexDigest: memHash,
        entries: [{ id: "mem-1", version: 1, sha256: memHash, status: "accepted" }],
        memoryDigest: memHash,
      },
    }
    const fake = createFakeStageRunner(DEFAULT_FAKE_SCRIPT)
    const res = await go(h, fake, {
      run: v2Git,
      runNodeScript: async () => ({
        exitCode: 0,
        stdout: "Tests  2 passed (2)",
        stderr: "",
        durationMs: 5,
        timedOut: false,
      }),
    })
    expect(res.finalState).toBe("COMPLETED")
    const manifestArtifacts = h.get().artifacts.filter((a) => a.path.endsWith("handoff-manifest.json"))
    expect(manifestArtifacts).toHaveLength(5)
    const verRun = h.get().agentRuns.find((r) => r.stage === "verification")!
    const verManifest = JSON.parse(
      fs.readFileSync(path.join(tmp, "art", "t1", verRun.id, "handoff-manifest.json"), "utf8")
    )
    expect(verManifest).toMatchObject({
      schemaVersion: 2,
      handoffBinding: "platform-canonical",
      identity: {
        projectId: "p1",
        taskId: "t1",
        taskRunId: "r1",
        agentRunId: verRun.id,
        fromStage: "verification",
        fromRole: "qa-engineer",
      },
      baseCommit: "a".repeat(40),
      outputTreeHash: "a".repeat(40),
      branch: "ai-office/TASK-1",
      checksTrust: "runner-receipts",
      memory: { projectId: "p1", memoryDigest: memHash },
    })
    expect(verManifest.checks).toHaveLength(1)
    expect(verManifest.checks[0]).toMatchObject({ script: "test", status: "passed", exitCode: 0 })
    expect(events.some((e) => e.type === "handoff.accepted" && e.payload.schemaVersion === 2)).toBe(true)
  })

  it("rejects agent canonical overrides and wrong role in V2 and never promotes self-reported checks", async () => {
    const hOverride = makeDb()
    hOverride.get().taskRuns[0].policySnapshot = { runContext: await v2Context() }
    const forgedStep: FakeStageStep = {
      exitCode: 0,
      writeFiles: { "implementation.md": "impl", "changed-files.json": "[]" },
      handoff: {
        fromRole: "developer",
        toRole: "qa-engineer",
        identity: { taskId: "forged-task" },
        artifacts: [
          { path: "implementation.md", type: "text/markdown", sha256: sha256Lf("impl") },
          { path: "changed-files.json", type: "application/json", sha256: sha256Lf("[]") },
        ],
      },
    }
    const resOverride = await go(hOverride, createFakeStageRunner(script({ implementation: [forgedStep] })), { run: v2Git })
    expect(resOverride.finalState).toBe("FAILED")
    expect(events.findLast((e) => e.type === "task.failed")?.payload).toMatchObject({
      errorKind: "blocked",
      reason: expect.stringContaining("canonical_override"),
    })
    expect(commit).not.toHaveBeenCalled()

    events = []
    const hRole = makeDb()
    hRole.get().taskRuns[0].policySnapshot = { runContext: await v2Context() }
    const wrongRoleStep: FakeStageStep = {
      exitCode: 0,
      writeFiles: { "implementation.md": "impl", "changed-files.json": "[]" },
      handoff: {
        fromRole: "auditor",
        toRole: "qa-engineer",
        artifacts: [
          { path: "implementation.md", type: "text/markdown", sha256: sha256Lf("impl") },
          { path: "changed-files.json", type: "application/json", sha256: sha256Lf("[]") },
        ],
      },
    }
    const resRole = await go(hRole, createFakeStageRunner(script({ implementation: [wrongRoleStep] })), { run: v2Git })
    expect(resRole.finalState).toBe("FAILED")
    expect(events.findLast((e) => e.type === "task.failed")?.payload).toMatchObject({
      errorKind: "blocked",
      reason: expect.stringContaining("identity_mismatch"),
    })

    events = []
    const hSelfReport = makeDb()
    hSelfReport.get().taskRuns[0].policySnapshot = { runContext: await v2Context() }
    const selfReportVer: FakeStageStep = {
      exitCode: 0,
      writeFiles: { "test-report.json": '{"passed":5,"failed":0}' },
      handoff: {
        fromRole: "qa-engineer",
        toRole: "auditor",
        claimedChecks: { passed: 99, verified: true },
        extraChecks: [{ name: "self-smoke", status: "passed" }],
        artifacts: [{ path: "test-report.json", type: "application/json", sha256: sha256Lf('{"passed":5,"failed":0}') }],
      },
    }
    const resSelf = await go(hSelfReport, createFakeStageRunner(script({ verification: [selfReportVer] })), { run: v2Git })
    expect(resSelf.finalState).toBe("COMPLETED")
    const verRun = hSelfReport.get().agentRuns.find((r) => r.stage === "verification")!
    const verManifest = JSON.parse(
      fs.readFileSync(path.join(tmp, "art", "t1", verRun.id, "handoff-manifest.json"), "utf8")
    )
    expect(verManifest.checksTrust).toBe("agent-reported/unverified")
    expect(verManifest.checks).toEqual([])
    expect(verManifest.agentExtraChecks[0].verification).toBe("agent-reported/unverified")
  })

  it("labels legacy V1 runs as unknown/unverified without backfilling to V2", async () => {
    const h = makeDb()
    const res = await go(h, createFakeStageRunner(DEFAULT_FAKE_SCRIPT))
    expect(res.finalState).toBe("COMPLETED")
    expect(h.get().artifacts.some((a) => a.path.endsWith("handoff-manifest.json"))).toBe(false)
    expect(h.get().handoffs[0].claimedChecks).toMatchObject({
      schemaVersion: 1,
      verification: "unknown/unverified",
    })
    expect(
      events.some(
        (e) =>
          e.type === "handoff.accepted" &&
          e.payload.schemaVersion === 1 &&
          e.payload.verification === "unknown/unverified"
      )
    ).toBe(true)
  })

  it("enforces resume lease ownership, approval freshness, branch/revision checks, and no native session resume", async () => {
    expect(RESUME_MODE).toBe("restart-stage")

    // 1. Competing active taskRun prevents second run from executing
    const hCompete = makeDb()
    hCompete.get().taskRuns.push({ id: "r2", taskId: "t1", attempt: 2, status: "running", profileSnapshot: { profiles: [] } })
    const runnerCompete = vi.fn(createFakeStageRunner(DEFAULT_FAKE_SCRIPT))
    await go(hCompete, runnerCompete)
    expect(runnerCompete).not.toHaveBeenCalled()

    // 2. Active agentRun lease prevents double-execution
    const hActiveLease = makeDb()
    hActiveLease.setTaskState("RUNNING")
    hActiveLease.get().taskRuns[0].status = "running"
    hActiveLease.get().agentRuns.push({
      id: "ar-live",
      seq: 1,
      taskRunId: "r1",
      stage: "implementation",
      status: "running",
      heartbeatAt: new Date(),
    })
    const runnerActive = vi.fn(createFakeStageRunner(DEFAULT_FAKE_SCRIPT))
    await go(hActiveLease, runnerActive)
    expect(runnerActive).not.toHaveBeenCalled()

    // 3. Expired agentRun lease fails as blocked requiring reconcile
    const hExpiredLease = makeDb()
    hExpiredLease.setTaskState("RUNNING")
    hExpiredLease.get().taskRuns[0].status = "running"
    hExpiredLease.get().agentRuns.push({
      id: "ar-dead",
      seq: 1,
      taskRunId: "r1",
      stage: "implementation",
      status: "running",
      heartbeatAt: new Date(Date.now() - 180_000),
    })
    const resExpired = await go(hExpiredLease, vi.fn(createFakeStageRunner(DEFAULT_FAKE_SCRIPT)))
    expect(resExpired.finalState).toBe("FAILED")
    expect(events.findLast((e) => e.type === "task.failed")?.payload).toMatchObject({
      errorKind: "blocked",
      reason: expect.stringContaining("expired lease"),
    })

    // 4. Revoked plan approval blocks resume
    const hRevoked = makeDb()
    hRevoked.get().approvals.push({
      scope: "plan",
      targetId: "plan1",
      action: "revoke",
      digest: "d".repeat(64),
      createdAt: new Date(),
    })
    const resRevoked = await go(hRevoked, vi.fn(createFakeStageRunner(DEFAULT_FAKE_SCRIPT)))
    expect(resRevoked.finalState).toBe("FAILED")
    expect(events.findLast((e) => e.type === "task.failed")?.payload).toMatchObject({
      errorKind: "blocked",
      reason: expect.stringContaining("approved plan"),
    })

    // 5. Branch mismatch on resume blocks execution
    const hBranch = makeDb()
    hBranch.setTaskState("RUNNING")
    hBranch.get().tasks[0].branch = "ai-office/OLD-BRANCH"
    const resBranch = await go(hBranch, vi.fn(createFakeStageRunner(DEFAULT_FAKE_SCRIPT)))
    expect(resBranch.finalState).toBe("FAILED")
    expect(events.findLast((e) => e.type === "task.failed")?.payload).toMatchObject({
      errorKind: "blocked",
      reason: expect.stringContaining("resume branch mismatch"),
    })

    // 6. Restart-stage resume never forwards native sessionId into StageRunRequest
    const hNoSession = makeDb()
    const slow = { ...DEFAULT_FAKE_SCRIPT.implementation[0], delayMs: 250 }
    const seenSessionIds: Array<unknown> = []
    const inner = createFakeStageRunner(script({ implementation: [slow, DEFAULT_FAKE_SCRIPT.implementation[0]] }))
    const p = go(hNoSession, async (req) => {
      seenSessionIds.push((req as unknown as { sessionId?: unknown }).sessionId)
      return inner(req)
    })
    await wait(50)
    hNoSession.setTaskState("PAUSE_REQUESTED")
    expect((await p).finalState).toBe("PAUSED")
    hNoSession.setTaskState("QUEUED")
    expect(
      (
        await go(hNoSession, async (req) => {
          seenSessionIds.push((req as unknown as { sessionId?: unknown }).sessionId)
          return inner(req)
        })
      ).finalState
    ).toBe("COMPLETED")
    expect(seenSessionIds.every((id) => id === undefined)).toBe(true)
  })

  it("refuses to reuse stale rework.diff and stale upstream evidence after worktree tree changes", async () => {
    const wtDir = path.join(tmp, "wt-stale")
    fs.mkdirSync(path.join(wtDir, "src"), { recursive: true })
    execFileSync("git", ["init", "-b", "main"], { cwd: wtDir })
    fs.writeFileSync(path.join(wtDir, "src/a.ts"), "export const v = 1\n")
    fs.writeFileSync(path.join(wtDir, "README.md"), "# Init\n")
    execFileSync("git", ["add", "-A"], { cwd: wtDir })
    execFileSync("git", ["-c", "user.name=test", "-c", "user.email=test@test", "commit", "-m", "init"], { cwd: wtDir })

    const h = makeDb()
    ;(h.db as unknown as Row).aiOfficeProject.findUniqueOrThrow = async () => ({
      id: "p1",
      key: "proj",
      repoRoot: wtDir,
      defaultBranch: "main",
      protectedBranches: ["main"],
    })
    h.get().taskRuns[0].policySnapshot = {
      execution: { allowedFiles: ["README.md", "src/a.ts"] },
    }
    let implCalls = 0
    const reviewPrompts: string[] = []
    const inner = createFakeStageRunner(
      script({
        "final-review": [changes, DEFAULT_FAKE_SCRIPT["final-review"][0]],
      })
    )
    const runner: StageRunner = async (req) => {
      if (req.stage === "implementation") {
        implCalls++
        if (implCalls === 1) fs.writeFileSync(path.join(wtDir, "src/a.ts"), "export const v = 2\n")
        else fs.writeFileSync(path.join(wtDir, "src/a.ts"), "export const v = 3\n")
      }
      if (req.stage === "verification" && implCalls === 2) {
        // Mutate worktree after rework.diff/rework-files.json were captured on implementation 2
        fs.writeFileSync(path.join(wtDir, "src/a.ts"), "export const v = 999\n")
      }
      if (req.stage === "final-review") {
        reviewPrompts.push(fs.readFileSync(req.promptFile, "utf8"))
      }
      return inner(req)
    }

    const res = await go(h, runner, {
      run: runHostCommand,
      ensureWorktree: async () => ({ path: wtDir, branch: "ai-office/TASK-1", created: false }),
      selectiveRerunMode: "on",
    })
    expect(res.finalState).toBe("COMPLETED")
    // Second final-review must NOT receive stale rework.diff after tree mutated
    expect(reviewPrompts[1]).not.toContain("rework.diff")
  })

  it("refuses to reuse stale V2 upstream handoff-manifest evidence when tree changes", async () => {
    const wtDir = path.join(tmp, "wt-v2-stale")
    fs.mkdirSync(path.join(wtDir, "src"), { recursive: true })
    execFileSync("git", ["init", "-b", "main"], { cwd: wtDir })
    fs.writeFileSync(path.join(wtDir, "src/a.ts"), "export const v = 1\n")
    execFileSync("git", ["add", "-A"], { cwd: wtDir })
    execFileSync("git", ["-c", "user.name=test", "-c", "user.email=test@test", "commit", "-m", "init"], { cwd: wtDir })
    const head = execFileSync("git", ["rev-parse", "HEAD"], { cwd: wtDir, encoding: "utf8" }).trim()
    const tree = execFileSync("git", ["rev-parse", "HEAD^{tree}"], { cwd: wtDir, encoding: "utf8" }).trim()

    const rulesDir = path.join(tmp, "rules-v2-stale")
    fs.mkdirSync(rulesDir, { recursive: true })
    const rules = [
      { id: "core", path: "global.md", layer: "core", priority: 1000, always: true, version: 1, summary: "core" },
      { id: "coding", path: "coding.md", layer: "workflow", priority: 90, version: 1, summary: "coding" },
      { id: "testing", path: "testing.md", layer: "test", priority: 80, version: 1, summary: "testing" },
      { id: "security", path: "security.md", layer: "workflow", priority: 70, version: 1, summary: "security" },
      { id: "browser", path: "browser-qa.md", layer: "workflow", priority: 60, version: 1, summary: "browser" },
    ]
    for (const r of rules) fs.writeFileSync(path.join(rulesDir, r.path), `RULE ${r.id}\n`)
    fs.writeFileSync(path.join(rulesDir, "index.yaml"), JSON.stringify({ version: 1, rules }))

    const context = await captureRunContext({
      mode: "on",
      rulesDir,
      projectId: "p1",
      taskId: "t1",
      baseCommit: head,
      inputTreeHash: tree,
      metadata: { allowedFiles: ["src/a.ts"] },
      stages: [
        { stage: "implementation", role: "developer" },
        { stage: "verification", role: "qa-engineer" },
        { stage: "security", role: "auditor" },
        { stage: "browser-qa", role: "browser-qa-engineer" },
        { stage: "final-review", role: "release-reviewer" },
      ],
    })

    const h = makeDb()
    ;(h.db as unknown as Row).aiOfficeProject.findUniqueOrThrow = async () => ({
      id: "p1",
      key: "proj",
      repoRoot: wtDir,
      defaultBranch: "main",
      protectedBranches: ["main"],
    })
    h.get().taskRuns[0].policySnapshot = { runContext: context, execution: { allowedFiles: ["src/a.ts"] } }
    let securityPrompt = ""
    const inner = createFakeStageRunner(DEFAULT_FAKE_SCRIPT)
    const runner: StageRunner = async (req) => {
      const outcome = await inner(req)
      if (req.stage === "security") {
        securityPrompt = fs.readFileSync(req.promptFile, "utf8")
      }
      return outcome
    }
    let mutated = false
    const res = await go(h, runner, {
      run: runHostCommand,
      ensureWorktree: async () => ({ path: wtDir, branch: "ai-office/TASK-1", created: false }),
      validateSkills: async ({ stage }) => {
        if (stage === "security" && !mutated) {
          mutated = true
          fs.writeFileSync(path.join(wtDir, "src/a.ts"), "export const v = 999\n")
        }
        return { ok: true, resolved: [] }
      },
    })
    expect(res.finalState).toBe("COMPLETED")
    expect(securityPrompt).toContain("Stale verification evidence")
    expect(securityPrompt).not.toContain("Accepted verification evidence:")
  })

  describe("project memory runtime integration", () => {
    function setupMemoryRepo(wtDir: string, memoryMd: string, topics: Array<{ id: string; text: string; tags: string[] }> = []) {
      fs.mkdirSync(path.join(wtDir, "ai-office/memory/topics"), { recursive: true })
      fs.writeFileSync(path.join(wtDir, "memory.md"), memoryMd)
      const indexLines: string[] = []
      for (const t of topics) {
        fs.writeFileSync(path.join(wtDir, "ai-office/memory/topics", `${t.id}.md`), t.text)
        indexLines.push(
          `- id: ${t.id}`,
          "  kind: lesson",
          `  summary: ${t.id}`,
          `  sourcePath: ai-office/memory/topics/${t.id}.md`,
          `  sectionId: ${t.id}`,
          `  contentHash: ${memorySha256Lf(t.text)}`,
          "  sourceTaskId: t1",
          "  status: accepted",
          `  tags: ${JSON.stringify(t.tags)}`,
          "  files: []",
          "  stackVersions: {}"
        )
      }
      fs.writeFileSync(path.join(wtDir, "ai-office/memory/index.yaml"), indexLines.join("\n") + (indexLines.length ? "\n" : ""))
    }

    it("memory mode off leaves prompt and artifacts identical", async () => {
      const wtDir = path.join(tmp, "wt")
      setupMemoryRepo(wtDir, "SECRET MEMORY RULE", [{ id: "t1", text: "TOPIC LESSON", tags: ["db"] }])
      const loadSpy = vi.spyOn(projectMemory, "loadProjectMemory")

      const h1 = makeDb()
      const ctx1 = await v2Context()
      h1.get().taskRuns[0].policySnapshot = { runContext: ctx1, execution: { allowedFiles: ["app/a.ts"], tags: ["db"] } }
      const prompts1: Record<string, string> = {}
      const fake1 = createFakeStageRunner(DEFAULT_FAKE_SCRIPT)
      const res1 = await go(h1, async (req) => {
        prompts1[req.stage] = fs.readFileSync(req.promptFile, "utf8")
        return fake1(req)
      }, { run: v2Git, memoryMode: "off" })

      expect(res1.finalState).toBe("COMPLETED")
      expect(loadSpy).not.toHaveBeenCalled()
      expect(prompts1.implementation).not.toContain("## Project memory")
      expect(prompts1.implementation).not.toContain("SECRET MEMORY RULE")
      const verRun1 = h1.get().agentRuns.find((r) => r.stage === "verification")!
      const manifest1 = JSON.parse(fs.readFileSync(path.join(tmp, "art", "t1", verRun1.id, "handoff-manifest.json"), "utf8"))
      expect("memory" in manifest1).toBe(false)

      // Remove memory files and compare with another off run: prompts and manifest artifacts match identically.
      fs.rmSync(path.join(wtDir, "memory.md"))
      fs.rmSync(path.join(wtDir, "ai-office"), { recursive: true, force: true })
      const h2 = makeDb()
      const ctx2 = await v2Context()
      h2.get().taskRuns[0].policySnapshot = { runContext: ctx2, execution: { allowedFiles: ["app/a.ts"], tags: ["db"] } }
      const prompts2: Record<string, string> = {}
      const fake2 = createFakeStageRunner(DEFAULT_FAKE_SCRIPT)
      await go(h2, async (req) => {
        prompts2[req.stage] = fs.readFileSync(req.promptFile, "utf8")
        return fake2(req)
      }, { run: v2Git, memoryMode: "off" })

      for (const stage of Object.keys(prompts1)) {
        expect(prompts1[stage].replace(/t1\/ar-\d+/g, "RUN")).toBe(prompts2[stage].replace(/t1\/ar-\d+/g, "RUN"))
      }
      expect(events.some((e) => e.type.startsWith("memory."))).toBe(false)
      loadSpy.mockRestore()
    })

    it("a malformed memory-candidates.json does not turn a failed task into passed", async () => {
      const wtDir = path.join(tmp, "wt")
      setupMemoryRepo(wtDir, "REQUIRED MEMORY")
      const h = makeDb()
      const failingStep = fakeHandoffStep({
        "test-report.json": '{"passed":0,"failed":1}',
        "memory-candidates.json": "{not valid json",
      })
      const fake = createFakeStageRunner(script({ verification: [failingStep, failingStep, failingStep, failingStep] }))
      const res = await go(h, fake, { memoryMode: "on" })
      expect(res.finalState).toBe("FAILED")
      expect(events.some((e) => e.type === "memory.candidate_recorded")).toBe(false)
      expect(fs.readFileSync(path.join(wtDir, "memory.md"), "utf8")).toBe("REQUIRED MEMORY")
    })

    it("a candidate not yet integrated is absent from the next task's prompt", async () => {
      const wtDir = path.join(tmp, "wt")
      setupMemoryRepo(wtDir, "EXISTING PROJECT MEMORY")

      // Task 1 finishes and writes a valid memory candidate; it is recorded but NOT integrated into memory.md.
      const h1 = makeDb()
      const stepWithCandidate = fakeHandoffStep({
        "implementation.md": "impl",
        "changed-files.json": "[]",
        "memory-candidates.json": JSON.stringify([
          {
            lesson: "UNINTEGRATED CANDIDATE LESSON",
            kind: "lesson",
            confidence: "high",
            evidence: ["test.log"],
            applicability: { tags: ["db"], files: [] },
          },
        ]),
      }, { from: "developer", to: "qa-engineer" })
      const fake1 = createFakeStageRunner(script({ implementation: [stepWithCandidate] }))
      const res1 = await go(h1, fake1, { memoryMode: "on" })
      expect(res1.finalState).toBe("COMPLETED")
      expect(events.filter((e) => e.type === "memory.candidate_recorded")).toHaveLength(1)
      expect(fs.readFileSync(path.join(wtDir, "memory.md"), "utf8")).toBe("EXISTING PROJECT MEMORY")

      // Task 2 runs against the same repo/artifactsRoot; the unintegrated candidate must NOT appear in its prompt.
      const h2 = makeDb()
      h2.get().tasks[0].id = "t2"
      h2.get().tasks[0].key = "TASK-2"
      h2.get().taskRuns[0].id = "r2"
      h2.get().taskRuns[0].taskId = "t2"
      let task2Prompt = ""
      const fake2 = createFakeStageRunner(DEFAULT_FAKE_SCRIPT)
      const res2 = await runTaskPipeline(
        h2.db,
        { taskRunId: "r2", runner: async (req) => {
          if (req.stage === "implementation") task2Prompt = fs.readFileSync(req.promptFile, "utf8")
          return fake2(req)
        }, artifactsRoot: path.join(tmp, "art"), worktreesRoot: path.join(tmp, "wts"), signal: new AbortController().signal },
        deps({ memoryMode: "on" })
      )
      expect(res2.finalState).toBe("COMPLETED")
      expect(task2Prompt).toContain("## Project memory")
      expect(task2Prompt).toContain("EXISTING PROJECT MEMORY")
      expect(task2Prompt).not.toContain("UNINTEGRATED CANDIDATE LESSON")
    })

    it("resume reuses the stored manifest and does not call loadProjectMemory again", async () => {
      const wtDir = path.join(tmp, "wt")
      setupMemoryRepo(wtDir, "FROZEN MEMORY V1", [{ id: "t1", text: "FROZEN TOPIC V1", tags: ["db"] }])
      const loadSpy = vi.spyOn(projectMemory, "loadProjectMemory")

      const h = makeDb()
      const ctx = await v2Context()
      h.get().taskRuns[0].policySnapshot = { runContext: ctx, execution: { allowedFiles: ["app/a.ts"], tags: ["db"] } }

      const ac = new AbortController()
      const prompts: Record<string, string> = {}
      const fake = createFakeStageRunner(DEFAULT_FAKE_SCRIPT)
      const firstRun = await runTaskPipeline(
        h.db,
        {
          taskRunId: "r1",
          runner: async (req) => {
            prompts[req.stage] = fs.readFileSync(req.promptFile, "utf8")
            return fake(req)
          },
          artifactsRoot: path.join(tmp, "art"),
          worktreesRoot: path.join(tmp, "wts"),
          signal: ac.signal,
        },
        deps({
          run: v2Git,
          memoryMode: "on",
          hooks: {
            beforeVerification: async () => {
              ac.abort()
              await wait(10)
              return { status: "pass", reasonCode: "ok" }
            },
          },
        })
      )
      expect(firstRun.finalState).toBe("VERIFYING")
      expect(loadSpy).toHaveBeenCalledTimes(1)

      // The aborted run left its verification agent run open; a real restart marks it cancelled before resuming.
      for (const r of h.get().agentRuns) if (r.status === "running") r.status = "cancelled"
      h.get().taskRuns[0].status = "pending"
      // Mutate memory.md on disk before resuming the same run.
      fs.writeFileSync(path.join(wtDir, "memory.md"), "MUTATED MEMORY V2")
      const resumed = await go(
        h,
        async (req) => {
          prompts[req.stage] = fs.readFileSync(req.promptFile, "utf8")
          return fake(req)
        },
        { run: v2Git, memoryMode: "on" }
      )
      expect(resumed.finalState).toBe("COMPLETED")
      expect(loadSpy).toHaveBeenCalledTimes(1)
      expect(prompts.verification).toContain("FROZEN MEMORY V1")
      expect(prompts.verification).not.toContain("MUTATED MEMORY V2")

      const verRun = h.get().agentRuns.filter((r) => r.stage === "verification").at(-1)!
      const verManifest = JSON.parse(fs.readFileSync(path.join(tmp, "art", "t1", verRun.id, "handoff-manifest.json"), "utf8"))
      expect(verManifest.memory?.memoryDigest).toMatch(/^[a-f0-9]{64}$/)
      loadSpy.mockRestore()
    })

    it("retry freezes a new snapshot and reports memoryDelta in event, and replay emits candidate_recorded once", async () => {
      const wtDir = path.join(tmp, "wt")
      setupMemoryRepo(wtDir, "MEMORY V1", [{ id: "t1", text: "LESSON A", tags: ["db"] }])

      const h = makeDb()
      h.get().taskRuns[0].policySnapshot = { ...(h.get().taskRuns[0].policySnapshot as object), execution: { allowedFiles: [], tags: ["db"] } }
      const candidatePayload = JSON.stringify([
        {
          lesson: "REPLAY CANDIDATE LESSON",
          kind: "lesson",
          confidence: "medium",
          evidence: ["e1"],
          applicability: { tags: ["db"], files: [] },
        },
      ])
      const implWithCandidate = fakeHandoffStep({
        "implementation.md": "impl",
        "changed-files.json": "[]",
        "memory-candidates.json": candidatePayload,
      }, { from: "developer", to: "qa-engineer" })
      const failVer = fakeHandoffStep({
        "test-report.json": '{"passed":0,"failed":1}',
        "memory-candidates.json": candidatePayload,
      })
      const fake1 = createFakeStageRunner(script({
        implementation: [implWithCandidate],
        verification: [failVer, failVer, failVer, failVer],
      }))
      const res1 = await go(h, fake1, { memoryMode: "on" })
      expect(res1.finalState).toBe("FAILED")
      // Two stages wrote identical candidate JSON for the same runId -> emitOnce + file dedup emits only ONCE.
      expect(events.filter((e) => e.type === "memory.candidate_recorded")).toHaveLength(1)

      // Update memory on disk and start a retry (new taskRun r2 pointing to sourceRunId r1).
      setupMemoryRepo(wtDir, "MEMORY V2", [
        { id: "t1", text: "LESSON A UPDATED", tags: ["db"] },
        { id: "t2", text: "LESSON B", tags: ["db"] },
      ])
      h.get().tasks[0].state = "QUEUED"
      h.get().tasks[0].version += 1
      h.get().taskRuns.push({
        id: "r2",
        taskId: "t1",
        attempt: 2,
        status: "pending",
        profileSnapshot: { profiles: [] },
        policySnapshot: { retryCheckpoint: { sourceRunId: "r1", stage: "implementation" }, execution: { allowedFiles: [], tags: ["db"] } },
      })
      const fake2 = createFakeStageRunner(DEFAULT_FAKE_SCRIPT)
      const res2 = await runTaskPipeline(
        h.db,
        { taskRunId: "r2", runner: fake2, artifactsRoot: path.join(tmp, "art"), worktreesRoot: path.join(tmp, "wts"), signal: new AbortController().signal },
        deps({ memoryMode: "on" })
      )
      expect(res2.finalState).toBe("COMPLETED")
      const retryFrozenEvent = events.find((e) => e.type === "memory.snapshot_frozen" && e.payload.sourceRunId === "r1")
      expect(retryFrozenEvent?.payload.memoryDelta).toEqual({
        added: ["t2"],
        removed: [],
        changed: ["t1"],
      })
    })
  })
})
