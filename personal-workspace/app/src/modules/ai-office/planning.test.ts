import { describe, it, expect, beforeEach, afterEach, vi } from "vitest"
import * as fs from "node:fs"
import * as path from "node:path"
import * as os from "node:os"
import {
  runPlanningPipeline,
  PlanningSkillMissingError,
  PlanningStageError,
} from "./planning"
import { readArtifact } from "./artifacts"
import type { StageRunner } from "./adapters/types"
import type { HostCommandRunner } from "./process"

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
): StageRunner & { calls: string[] } {
  const calls: string[] = []
  const fn = (async (req: { stage: string; outputDir: string }) => {
    calls.push(req.stage)
    for (const [name, content] of Object.entries(override[req.stage] ?? FILES[req.stage] ?? {})) {
      await fs.promises.mkdir(req.outputDir, { recursive: true })
      await fs.promises.writeFile(path.join(req.outputDir, name), content)
    }
    return { exitCode, timedOut: false, stdoutTail: "boom" }
  }) as unknown as StageRunner & { calls: string[] }
  fn.calls = calls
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

  it("runs requirements, planning, architecture and creates tasks with descriptions", async () => {
    const { db, raw, events } = makeDb()
    const runner = fakeRunner()
    const result = await runPlanningPipeline("req-1", opts(db, runner))

    expect(runner.calls).toEqual(["requirements", "planning", "architecture"])
    expect(result.stages.map((s) => s.stage)).toEqual(["requirements", "planning", "architecture"])
    expect(result.createdTasks.map((t) => t.title)).toEqual(["Add model", "Add page"])
    expect(raw.aiOfficeTask.create).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ description: "Add prisma model Foo in schema.prisma" }) })
    )
    for (const stage of ["requirements", "planning", "architecture"]) {
      expect(events.some((e) => e.type === "run.started" && e.payload.stage === stage)).toBe(true)
      expect(events.some((e) => e.type === "run.completed" && e.payload.stage === stage)).toBe(true)
    }
    expect(raw.aiOfficeAgentRun.create).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ requestId: "req-1" }) })
    )
    const plan = await readArtifact(tempBaseDir, "projects/proj/plans/PLAN-001/plan.md")
    expect(plan.content).toBe("# Plan")
    const gitCalls = git.mock.calls.map((c) => JSON.stringify(c))
    expect(gitCalls.some((c) => c.includes("--detach"))).toBe(true)
    expect(gitCalls.some((c) => c.includes('"remove"'))).toBe(true)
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
})
