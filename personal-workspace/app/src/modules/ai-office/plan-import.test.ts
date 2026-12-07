import { randomUUID } from "node:crypto"
import fsp from "node:fs/promises"
import os from "node:os"
import path from "node:path"
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import type { PrismaClient } from "@/generated/prisma/client"
import { prisma } from "@/server/db"
import { applyImport, backfillStages, readPlanSource, stageCoverage, validateImport, type ImportInput } from "./plan-import"
import { createProjectService } from "./service"

const tasks = (keys: string[], extra: Record<string, unknown> = {}) =>
  JSON.stringify(
    keys.map((key, i) => ({
      key,
      title: `Task ${key}`,
      dependencies: i ? [keys[i - 1]] : [],
      allowedFiles: [`src/${key}.ts`],
      ...extra,
    }))
  )

async function makeDir(files: Record<string, string>): Promise<string> {
  const dir = await fsp.mkdtemp(path.join(os.tmpdir(), "plan-import-"))
  for (const [name, content] of Object.entries(files)) {
    await fsp.mkdir(path.dirname(path.join(dir, name)), { recursive: true })
    await fsp.writeFile(path.join(dir, name), content)
  }
  return dir
}

describe("readPlanSource", () => {
  it("keeps top-level md/json docs and skips briefs, reports, progress and folders", async () => {
    const dir = await makeDir({
      "plan.md": "# plan",
      "tasks.json": "[]",
      "TASK-1.brief.md": "brief",
      "TASK-1.report.md": "report",
      "progress.md": "p",
      "notes.txt": "x",
      "diagrams/a.svg": "<svg/>",
    })
    const src = await readPlanSource(dir)
    expect(Object.keys(src.docs).sort()).toEqual(["plan.md", "tasks.json"])
    expect(src.skipped).toEqual(expect.arrayContaining(["TASK-1.brief.md", "TASK-1.report.md", "progress.md", "notes.txt", "diagrams/"]))
    expect(src.hasBriefs).toBe(true)
  })

  it("refuses a symlink inside the source", async () => {
    const dir = await makeDir({ "plan.md": "x" })
    await fsp.symlink("/etc/hostname", path.join(dir, "evil.md"))
    await expect(readPlanSource(dir)).rejects.toThrow(/symlink/)
  })

  it("refuses a symlinked source dir", async () => {
    const dir = await makeDir({ "plan.md": "x" })
    const link = `${dir}-link`
    await fsp.symlink(dir, link)
    await expect(readPlanSource(link)).rejects.toThrow(/symlink/)
  })
})

describe("stageCoverage", () => {
  it("marks a stage satisfied only when every file is present and non-empty", () => {
    const cov = stageCoverage(["requirements", "architecture", "planning"], {
      "requirements.md": "r",
      "acceptance.md": "  ",
      "architecture.md": "a",
      "plan.md": "p",
      "tasks.json": "[]",
    })
    expect(cov.map((c) => [c.stage, c.satisfied])).toEqual([
      ["requirements", false],
      ["architecture", true],
      ["planning", true],
    ])
    expect(cov[0].missing).toEqual(["acceptance.md"])
  })

  it("needs a Verdict: PASSED line for design-validation", () => {
    expect(stageCoverage(["design-validation"], { "design-validation.md": "Verdict: FAILED" })[0].satisfied).toBe(false)
    expect(stageCoverage(["design-validation"], { "design-validation.md": "# x\nVerdict: PASSED\n" })[0].satisfied).toBe(true)
  })
})

describe("plan import externalDependencies (fake Prisma)", () => {
  interface FakeTask {
    id: string
    projectId: string
    planId: string
    key: string
    planStatus: string
  }

  function createFakeDb(seedTasks: FakeTask[]) {
    const project = { id: "prj-1", key: "demo" }
    const tasks: FakeTask[] = [...seedTasks]
    const deps: Array<{ taskId: string; dependsOnTaskId: string }> = []
    let seq = 0

    const db = {
      aiOfficeProject: {
        findUnique: async ({ where }: { where: { key?: string; id?: string } }) =>
          where.key === project.key || where.id === project.id ? project : null,
      },
      aiOfficeRequest: {
        findFirst: async () => null,
        create: async ({ data }: { data: Record<string, unknown> }) => ({ id: `req-${++seq}`, ...data }),
      },
      aiOfficePlan: {
        create: async ({ data }: { data: Record<string, unknown> }) => ({ id: `plan-${++seq}`, ...data }),
        findUnique: async ({ where }: { where: { id: string } }) => ({
          id: where.id,
          request: { projectId: project.id },
        }),
      },
      aiOfficeArtifact: {
        create: async ({ data }: { data: Record<string, unknown> }) => ({ id: `art-${++seq}`, ...data }),
      },
      aiOfficeTask: {
        findMany: async ({
          where,
        }: {
          where: { projectId: string; key?: { in: string[] }; plan?: { status?: { notIn?: string[] } } }
        }) => {
          const wantedKeys = where.key?.in.map((k) => k.toUpperCase())
          const excludedStatuses = new Set(where.plan?.status?.notIn ?? [])
          return tasks
            .filter(
              (t) =>
                t.projectId === where.projectId &&
                (!wantedKeys || wantedKeys.includes(t.key.toUpperCase())) &&
                !excludedStatuses.has(t.planStatus)
            )
            .map((t) => ({ id: t.id, key: t.key, plan: { status: t.planStatus } }))
        },
        findUnique: async ({ where }: { where: { id: string } }) =>
          tasks.find((t) => t.id === where.id) ?? null,
        create: async ({ data }: { data: { projectId: string; planId: string; key: string } }) => {
          const row: FakeTask = {
            id: `task-${++seq}`,
            projectId: data.projectId,
            planId: data.planId,
            key: data.key,
            planStatus: "active",
          }
          tasks.push(row)
          return row
        },
      },
      aiOfficeTaskDependency: {
        findMany: async ({ where }: { where: { taskId: string } }) =>
          deps.filter((d) => d.taskId === where.taskId),
        upsert: async ({
          create,
        }: {
          create: { taskId: string; dependsOnTaskId: string }
        }) => {
          const existing = deps.find(
            (d) => d.taskId === create.taskId && d.dependsOnTaskId === create.dependsOnTaskId
          )
          if (existing) return existing
          deps.push(create)
          return create
        },
      },
      aiOfficeEvent: {
        create: async ({ data }: { data: Record<string, unknown> }) => ({ id: BigInt(++seq), createdAt: new Date(), ...data }),
      },
      aiOfficeAuditLog: {
        create: async ({ data }: { data: Record<string, unknown> }) => ({ id: `audit-${++seq}`, createdAt: new Date(), ...data }),
      },
      $executeRaw: async () => 1,
      $transaction: async <T>(cb: (tx: unknown) => Promise<T>): Promise<T> => cb(db),
    }

    return { db: db as unknown as PrismaClient, deps, tasks }
  }

  async function buildImportInput(tasksJson: unknown): Promise<ImportInput> {
    const dir = await makeDir({
      "plan.md": "# Plan",
      "tasks.json": JSON.stringify(tasksJson),
    })
    const artifactsRoot = await fsp.mkdtemp(path.join(os.tmpdir(), "plan-import-ext-"))
    return {
      projectKey: "demo",
      source: await readPlanSource(dir),
      title: `Plan ${randomUUID().slice(0, 6)}`,
      body: "plan body",
      requiresUi: false,
      actorId: "admin-1",
      artifactsRoot,
    }
  }

  it("resolves externalDependencies in existing non-superseded plans and creates edges after intra-plan edges", async () => {
    const { db, deps, tasks } = createFakeDb([
      { id: "ext-201", projectId: "prj-1", planId: "plan-old", key: "TASK-201", planStatus: "active" },
    ])
    const input = await buildImportInput([
      { key: "TASK-301", title: "Step 1", externalDependencies: ["TASK-201"] },
      { key: "TASK-302", title: "Step 2", dependencies: ["TASK-301"] },
    ])

    const preview = await validateImport(db, input)
    expect(preview.tasks[0].externalDependencies).toEqual(["TASK-201"])

    await applyImport(db, input)
    const t301 = tasks.find((t) => t.key === "TASK-301")!
    const t302 = tasks.find((t) => t.key === "TASK-302")!
    expect(deps).toEqual([
      { taskId: t302.id, dependsOnTaskId: t301.id },
      { taskId: t301.id, dependsOnTaskId: "ext-201" },
    ])
  })

  it("rejects unknown externalDependencies key naming the key", async () => {
    const { db } = createFakeDb([])
    const input = await buildImportInput([
      { key: "TASK-301", title: "Step 1", externalDependencies: ["TASK-999"] },
    ])
    await expect(validateImport(db, input)).rejects.toThrow(/TASK-999/)
  })

  it("ignores tasks from superseded plans when resolving externalDependencies", async () => {
    const { db } = createFakeDb([
      { id: "ext-201", projectId: "prj-1", planId: "plan-sup", key: "TASK-201", planStatus: "superseded" },
    ])
    const input = await buildImportInput([
      { key: "TASK-301", title: "Step 1", externalDependencies: ["TASK-201"] },
    ])
    await expect(validateImport(db, input)).rejects.toThrow(/TASK-201/)
  })

  it("rejects externalDependencies key belonging to the same plan with 'use dependencies'", async () => {
    const { db } = createFakeDb([])
    const input = await buildImportInput([
      { key: "TASK-301", title: "Step 1" },
      { key: "TASK-302", title: "Step 2", externalDependencies: ["TASK-301"] },
    ])
    await expect(validateImport(db, input)).rejects.toThrow(/use dependencies/)
  })
})

const hasTestDb = Boolean(process.env.DATABASE_URL_TEST)

describe.skipIf(!hasTestDb)("plan import (personal_workspace_test)", () => {
  const suffix = randomUUID().slice(0, 8)
  const ownerId = `qa-import-${suffix}`
  const projectKey = `import-${suffix}`
  let projectId: string
  let artifactsRoot: string

  const baseInput = async (files: Record<string, string>, over: Partial<ImportInput> = {}): Promise<ImportInput> => ({
    projectKey,
    source: await readPlanSource(await makeDir(files)),
    title: `Import ${randomUUID().slice(0, 6)}`,
    body: "imported plan",
    requiresUi: false,
    actorId: ownerId,
    artifactsRoot,
    ...over,
  })

  beforeAll(async () => {
    artifactsRoot = await fsp.mkdtemp(path.join(os.tmpdir(), "plan-import-root-"))
    await prisma.user.create({ data: { id: ownerId, name: "QA import", email: `${ownerId}@example.test`, role: "user" } })
    projectId = (await createProjectService({ key: projectKey, name: "Import test", repoRoot: "/tmp/import-repo", ownerId }, ownerId)).id
  })

  afterAll(async () => {
    try {
      await prisma.aiOfficeEvent.deleteMany({ where: { projectId } })
      await prisma.aiOfficeAuditLog.deleteMany({ where: { actor: ownerId } })
      await prisma.aiOfficeProject.deleteMany({ where: { id: projectId } })
      await prisma.user.delete({ where: { id: ownerId } })
    } catch {
      // ignore teardown errors
    }
  })

  const fullDocs = {
    "requirements.md": "req",
    "acceptance.md": "acc",
    "architecture.md": "arch",
    "plan.md": "plan",
  }

  it("imports a plan: request PLANNED, artifacts registered with matching sha, tasks and stage events", async () => {
    const input = await baseInput({ ...fullDocs, "tasks.json": tasks(["TASK-901", "TASK-902"]) })
    const res = await applyImport(prisma, input)

    const request = await prisma.aiOfficeRequest.findUniqueOrThrow({ where: { id: res.requestId } })
    expect(request.state).toBe("PLANNED")
    const artifacts = await prisma.aiOfficeArtifact.findMany({ where: { planId: res.planId } })
    expect(artifacts.map((a) => path.basename(a.path)).sort()).toEqual(
      ["acceptance.md", "architecture.md", "plan.md", "requirements.md", "tasks.json"]
    )
    for (const a of artifacts) expect(a.path.startsWith(res.planDir)).toBe(true)

    const created = await prisma.aiOfficeTask.findMany({ where: { planId: res.planId }, include: { dependencies: true } })
    expect(created.map((t) => t.state)).toEqual(["WAITING_APPROVAL", "WAITING_APPROVAL"])
    expect(created.find((t) => t.key === "TASK-902")!.dependencies).toHaveLength(1)

    const events = await prisma.aiOfficeEvent.findMany({ where: { requestId: res.requestId }, orderBy: { id: "asc" } })
    const completed = events.filter((e) => e.type === "run.completed").map((e) => (e.payload as { stage: string }).stage)
    expect(completed).toEqual(["requirements", "architecture", "planning"])
    expect(events.some((e) => e.type === "plan.tasks_created")).toBe(true)
    await expect(fsp.stat(path.join(res.planDir, "TASK-901.brief.md"))).resolves.toBeTruthy()
  })

  it("leaves unsatisfied stages pending", async () => {
    const input = await baseInput({ "plan.md": "p", "tasks.json": tasks(["TASK-911"]) })
    const res = await applyImport(prisma, input)
    expect(res.stages.filter((s) => s.satisfied).map((s) => s.stage)).toEqual(["planning"])
  })

  it("fails before writing when a task key is taken, a workflow is unknown, or planning is missing", async () => {
    await expect(validateImport(prisma, await baseInput({ ...fullDocs, "tasks.json": tasks(["TASK-901"]) }))).rejects.toThrow(/already used/)
    await expect(
      validateImport(prisma, await baseInput({ ...fullDocs, "tasks.json": tasks(["TASK-921"], { workflow: "no-such-flow" }) }))
    ).rejects.toThrow(/unknown workflow/)
    await expect(validateImport(prisma, await baseInput(fullDocs))).rejects.toThrow(/planning stage not satisfied/)
    await expect(
      validateImport(
        prisma,
        await baseInput({ ...fullDocs, "tasks.json": tasks(["TASK-922"], { stageContext: { implementation: { documents: ["missing.md"] } } }) })
      )
    ).rejects.toThrow(/not imported/)
  })

  it("refuses a second import with the same title", async () => {
    const input = await baseInput({ ...fullDocs, "tasks.json": tasks(["TASK-931"]) })
    await applyImport(prisma, input)
    const again = { ...input, source: await readPlanSource(await makeDir({ ...fullDocs, "tasks.json": tasks(["TASK-932"]) })) }
    await expect(applyImport(prisma, again)).rejects.toThrow(/already exists/)
    expect(await prisma.aiOfficeTask.count({ where: { projectId, key: "TASK-932" } })).toBe(0)
  })

  it("backfills stage events once for a request without them", async () => {
    const input = await baseInput({ ...fullDocs, "tasks.json": tasks(["TASK-941"]) })
    const res = await applyImport(prisma, input)
    await prisma.aiOfficeEvent.deleteMany({ where: { requestId: res.requestId, type: { in: ["plan.stages_resolved", "run.started", "run.completed"] } } })

    const dry = await backfillStages(prisma, res.requestId, { apply: false, actorId: ownerId })
    expect(dry.applied).toBe(false)
    expect(await prisma.aiOfficeEvent.count({ where: { requestId: res.requestId, type: "run.completed" } })).toBe(0)

    await backfillStages(prisma, res.requestId, { apply: true, actorId: ownerId })
    expect(await prisma.aiOfficeEvent.count({ where: { requestId: res.requestId, type: "run.completed" } })).toBe(3)
    await expect(backfillStages(prisma, res.requestId, { apply: true, actorId: ownerId })).rejects.toThrow(/already has/)
  })
})
