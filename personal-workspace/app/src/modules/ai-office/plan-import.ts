import fsp from "node:fs/promises"
import path from "node:path"
import type { PrismaClient } from "@/generated/prisma/client"
import { writeArtifactAtomic, recordArtifactInDb, getPlanArtifactDir, DEFAULT_ARTIFACTS_ROOT, type WriteArtifactResult } from "./artifacts"
import { recordAuditLog } from "./audit"
import { recordEvent, type PrismaTransactionClient } from "./events"
import { writeTaskBriefs } from "./plan-docs"
import { computePlanDigest, findFileOverlaps, planningStagesFor, resolveTaskWorkflow, STAGE_DEFS, type PlanningStage } from "./planning"
import { addTaskDependency, createPlan, createRequest, createTask } from "./repository"
import { parseAndValidateTasksJson, type TaskPlanItem } from "./validation"
import { loadWorkflows } from "./workflows"

/**
 * Import a plan written outside AI Office (by hand or by another agent) as a planned request.
 * Planning stages whose files are present count as completed; nothing runs an agent.
 */

const SKIPPED_FILE = /(\.brief\.md|\.report\.md)$|^progress\.md$/i
const DOC_FILE = /\.(md|json)$/i

export type PlanSource = {
  dir: string
  /** Top-level .md/.json documents, by file name. */
  docs: Record<string, string>
  /** Entries left out (briefs, reports, progress, subfolders, other types). */
  skipped: string[]
  /** The source already holds task briefs (`<KEY>.brief.md`). */
  hasBriefs: boolean
}

/** Read a plan folder without following symlinks. Throws on a symlink anywhere at the top level. */
export async function readPlanSource(dir: string): Promise<PlanSource> {
  const abs = path.resolve(dir)
  const st = await fsp.lstat(abs)
  if (st.isSymbolicLink()) throw new Error(`source dir is a symlink: ${abs}`)
  if (!st.isDirectory()) throw new Error(`source is not a directory: ${abs}`)
  const docs: Record<string, string> = {}
  const skipped: string[] = []
  let hasBriefs = false
  for (const entry of (await fsp.readdir(abs, { withFileTypes: true })).sort((a, b) => a.name.localeCompare(b.name))) {
    if (entry.isSymbolicLink()) throw new Error(`symlink not allowed in source: ${entry.name}`)
    if (entry.isDirectory()) {
      skipped.push(`${entry.name}/`)
      continue
    }
    if (!entry.isFile()) {
      skipped.push(entry.name)
      continue
    }
    if (/\.brief\.md$/i.test(entry.name)) hasBriefs = true
    if (SKIPPED_FILE.test(entry.name) || !DOC_FILE.test(entry.name)) {
      skipped.push(entry.name)
      continue
    }
    docs[entry.name] = await fsp.readFile(path.join(abs, entry.name), "utf8")
  }
  return { dir: abs, docs, skipped, hasBriefs }
}

export type StageCoverage = { stage: PlanningStage; role: string; satisfied: boolean; missing: string[] }

const VERDICT_PASSED = /^\s*Verdict:\s*PASSED\s*$/im

/** Which planning stages the documents already satisfy: every file present and non-empty (design-validation also PASSED). */
export function stageCoverage(stages: PlanningStage[], docs: Record<string, string>): StageCoverage[] {
  return stages.map((stage) => {
    const def = STAGE_DEFS[stage]
    const missing = def.files.filter((f) => !docs[f]?.trim())
    if (stage === "design-validation" && !missing.length && !VERDICT_PASSED.test(docs["design-validation.md"])) {
      missing.push("design-validation.md (no 'Verdict: PASSED' line)")
    }
    return { stage, role: def.role, satisfied: missing.length === 0, missing }
  })
}

export type ImportInput = {
  projectKey: string
  source: PlanSource
  title: string
  body: string
  workflowId?: string | null
  requiresUi: boolean
  actorId: string
  artifactsRoot?: string
  /** Workflow config dir; defaults to the configured one. */
  workflowsDir?: string
}

export type ImportPreview = {
  project: { id: string; key: string }
  stages: StageCoverage[]
  tasks: Array<{ key: string; title: string; workflowId: string; requiresUi: boolean; dependencies: string[]; externalDependencies: string[] }>
  overlaps: ReturnType<typeof findFileOverlaps>
  docs: string[]
  skipped: string[]
}

type Db = PrismaClient

/** Check everything an import needs; throws before any write. */
export async function validateImport(
  db: Db,
  input: ImportInput
): Promise<ImportPreview & { items: TaskPlanItem[]; externalKeyToId: Map<string, string> }> {
  const title = input.title.trim()
  if (!title || title.length > 200) throw new Error("title must be 1-200 characters")
  if (!input.body.trim()) throw new Error("body is empty")

  const project = await db.aiOfficeProject.findUnique({ where: { key: input.projectKey }, select: { id: true, key: true } })
  if (!project) throw new Error(`project not found: ${input.projectKey}`)

  const workflows = await loadWorkflows(input.workflowsDir)
  if (input.workflowId && !workflows.has(input.workflowId)) throw new Error(`unknown request workflow: ${input.workflowId}`)

  const stages = stageCoverage(planningStagesFor({ requiresUi: input.requiresUi, workflowId: input.workflowId }), input.source.docs)
  const planning = stages.find((s) => s.stage === "planning")!
  if (!planning.satisfied) throw new Error(`planning stage not satisfied, missing: ${planning.missing.join(", ")}`)

  const items = parseAndValidateTasksJson(input.source.docs["tasks.json"])
  for (const item of items) {
    if (item.workflow && !workflows.has(item.workflow)) throw new Error(`${item.key} names unknown workflow ${item.workflow}`)
    for (const context of Object.values(item.stageContext ?? {})) {
      for (const doc of context.documents) {
        if (!(doc in input.source.docs)) throw new Error(`${item.key} references plan document ${doc}, which is not imported`)
      }
    }
  }

  const keys = items.map((i) => i.key.toUpperCase())
  const keySet = new Set(keys)
  const taken = await db.aiOfficeTask.findMany({ where: { projectId: project.id, key: { in: items.map((i) => i.key) } }, select: { key: true } })
  const takenSet = new Set(taken.map((t) => t.key.toUpperCase()))
  const clash = keys.filter((k) => takenSet.has(k))
  if (clash.length) throw new Error(`task keys already used in ${project.key}: ${clash.join(", ")}`)

  const externalKeys = [...new Set(items.flatMap((i) => i.externalDependencies))]
  for (const item of items) {
    for (const dep of item.externalDependencies) {
      if (keySet.has(dep.toUpperCase())) {
        throw new Error(`${item.key} lists ${dep} in externalDependencies, which belongs to the same plan (use dependencies)`)
      }
    }
  }
  const externalKeyToId = new Map<string, string>()
  if (externalKeys.length) {
    const queryKeys = [...new Set(externalKeys.flatMap((k) => [k, k.toUpperCase()]))]
    const externalRows = await db.aiOfficeTask.findMany({
      where: {
        projectId: project.id,
        key: { in: queryKeys },
        plan: { status: { notIn: ["superseded"] } },
      },
      select: { id: true, key: true, plan: { select: { status: true } } },
    })
    for (const row of externalRows) {
      if (row.plan?.status === "superseded") continue
      externalKeyToId.set(row.key.toUpperCase(), row.id)
    }
    const unknownExternal = externalKeys.filter((k) => !externalKeyToId.has(k.toUpperCase()))
    if (unknownExternal.length) {
      throw new Error(`unknown external dependency keys in ${project.key}: ${unknownExternal.join(", ")}`)
    }
  }

  const dup = await db.aiOfficeRequest.findFirst({ where: { projectId: project.id, title, state: { not: "CANCELLED" } }, select: { id: true } })
  if (dup) throw new Error(`a request titled "${title}" already exists (${dup.id})`)

  const ids = new Set(workflows.keys())
  const request = { requiresUi: input.requiresUi, workflowId: input.workflowId ?? null }
  return {
    project,
    stages,
    items,
    externalKeyToId,
    tasks: items.map((item) => {
      const r = resolveTaskWorkflow(item, request, ids)
      return {
        key: item.key,
        title: item.title,
        workflowId: r.workflowId,
        requiresUi: r.requiresUi,
        dependencies: item.dependencies,
        externalDependencies: item.externalDependencies,
      }
    }),
    overlaps: findFileOverlaps(items),
    docs: Object.keys(input.source.docs).sort(),
    skipped: input.source.skipped,
  }
}

async function recordStageEvents(
  tx: PrismaTransactionClient,
  ids: { projectId: string; requestId: string },
  stages: StageCoverage[]
) {
  const ev = (type: string, payload: Record<string, unknown>) =>
    recordEvent(tx, { ...ids, type, payload: { requestId: ids.requestId, ...payload } })
  await ev("plan.stages_resolved", { stages: stages.map((s) => s.stage) })
  for (const s of stages.filter((x) => x.satisfied)) {
    const ctx = { stage: s.stage, role: s.role, cli: "import", imported: true }
    await ev("run.started", ctx)
    await ev("run.completed", { ...ctx, usage: null })
  }
}

export type ImportResult = { requestId: string; planId: string; planDir: string; taskKeys: string[]; stages: StageCoverage[] }

/** Validate, then write the request, plan, artifacts, tasks and events in one transaction. */
export async function applyImport(db: Db, input: ImportInput): Promise<ImportResult> {
  const preview = await validateImport(db, input)
  const root = input.artifactsRoot ?? DEFAULT_ARTIFACTS_ROOT
  const workflowIds = new Set((await loadWorkflows(input.workflowsDir)).keys())
  let planDir: string | null = null

  try {
    const result = await db.$transaction(
      async (tx) => {
        const request = await createRequest(tx, {
          projectId: preview.project.id,
          source: "web",
          title: input.title.trim(),
          body: input.body,
          workflowId: input.workflowId ?? null,
          requiresUi: input.requiresUi,
          state: "PLANNED",
          createdBy: input.actorId,
        })
        const ids = { projectId: preview.project.id, requestId: request.id }
        await recordEvent(tx, { ...ids, type: "request.created", payload: { title: request.title, imported: true } })

        planDir = path.join(path.dirname(getPlanArtifactDir(preview.project.key, 1, root)), request.id, "PLAN-001")
        const written: Record<string, WriteArtifactResult> = {}
        for (const name of preview.docs) written[name] = await writeArtifactAtomic(planDir, name, input.source.docs[name])

        const plan = await createPlan(tx, {
          requestId: request.id,
          planVersion: 1,
          digest: computePlanDigest(written),
          status: "active",
          artifactDir: planDir,
        })
        await recordEvent(tx, {
          ...ids,
          type: "plan.created",
          payload: { planId: plan.id, planVersion: 1, digest: plan.digest, imported: true },
        })
        for (const [name, art] of Object.entries(written)) {
          await recordArtifactInDb(tx, {
            planId: plan.id,
            path: art.path,
            type: name.endsWith(".json") ? "application/json" : "text/markdown",
            sha256: art.sha256,
            version: 1,
          })
        }

        await recordStageEvents(tx, ids, preview.stages)

        const keyToId = new Map<string, string>()
        const created: Array<{ key: string; item: TaskPlanItem }> = []
        for (const item of preview.items) {
          const resolved = resolveTaskWorkflow(item, { requiresUi: input.requiresUi, workflowId: input.workflowId ?? null }, workflowIds)
          const task = await createTask(tx, {
            projectId: preview.project.id,
            planId: plan.id,
            key: item.key,
            title: item.title,
            description: item.description ?? null,
            workflowId: resolved.workflowId,
            requiresUi: resolved.requiresUi,
            workflowReason: resolved.workflowReason,
            phase: item.phase,
            assignedRole: item.assignedRole,
            priority: item.priority,
            state: "WAITING_APPROVAL",
          })
          keyToId.set(item.key.toUpperCase(), task.id)
          created.push({ key: task.key, item })
          if (resolved.warning) {
            await recordEvent(tx, {
              ...ids,
              type: "plan.workflow_fallback",
              payload: { taskKey: task.key, given: item.workflow ?? null, used: resolved.workflowId },
            })
          }
        }
        for (const item of preview.items) {
          for (const dep of item.dependencies) {
            await addTaskDependency(tx, keyToId.get(item.key.toUpperCase())!, keyToId.get(dep.toUpperCase())!)
          }
        }
        for (const item of preview.items) {
          for (const dep of item.externalDependencies) {
            await addTaskDependency(
              tx,
              keyToId.get(item.key.toUpperCase())!,
              preview.externalKeyToId.get(dep.toUpperCase())!
            )
          }
        }
        for (const o of preview.overlaps) {
          await recordEvent(tx, { ...ids, type: "plan.file_overlap", payload: { a: o.a, b: o.b, files: o.files } })
        }
        await recordEvent(tx, {
          ...ids,
          type: "plan.tasks_created",
          payload: { requestId: request.id, planId: plan.id, planVersion: 1, taskCount: created.length, taskKeys: created.map((c) => c.key) },
        })
        await recordAuditLog(tx, {
          actor: input.actorId,
          action: "plan.import",
          target: plan.id,
          after: {
            requestId: request.id,
            source: input.source.dir,
            digest: plan.digest,
            completedStages: preview.stages.filter((s) => s.satisfied).map((s) => s.stage),
          },
        })
        return { requestId: request.id, planId: plan.id, planDir: planDir!, created }
      },
      { timeout: 60_000 }
    )

    if (!input.source.hasBriefs) await writeTaskBriefs(result.planDir, result.created)
    else {
      for (const { key } of result.created) {
        const brief = `${key}.brief.md`
        await fsp.copyFile(path.join(input.source.dir, brief), path.join(result.planDir, brief)).catch(() => undefined)
      }
    }
    return { requestId: result.requestId, planId: result.planId, planDir: result.planDir, taskKeys: result.created.map((c) => c.key), stages: preview.stages }
  } catch (err) {
    if (planDir) await fsp.rm(planDir, { recursive: true, force: true }).catch(() => undefined)
    throw err
  }
}

export type BackfillResult = { requestId: string; stages: StageCoverage[]; applied: boolean }

/**
 * Add the planning-stage events a request imported before this script existed is missing (P01).
 * Refuses when the request already has `plan.stages_resolved`.
 */
export async function backfillStages(db: Db, requestId: string, opts: { apply: boolean; actorId: string }): Promise<BackfillResult> {
  const request = await db.aiOfficeRequest.findUnique({ where: { id: requestId } })
  if (!request) throw new Error(`request not found: ${requestId}`)
  const plan = await db.aiOfficePlan.findFirst({ where: { requestId, status: "active" }, orderBy: { planVersion: "desc" } })
  if (!plan?.artifactDir) throw new Error("request has no active plan with an artifact dir")
  const existing = await db.aiOfficeEvent.findFirst({ where: { requestId, type: "plan.stages_resolved" }, select: { id: true } })
  if (existing) throw new Error("request already has plan.stages_resolved; nothing to backfill")

  const source = await readPlanSource(plan.artifactDir)
  const stages = stageCoverage(planningStagesFor(request), source.docs)
  if (opts.apply) {
    await db.$transaction(async (tx) => {
      await recordStageEvents(tx, { projectId: request.projectId, requestId }, stages)
      await recordAuditLog(tx, {
        actor: opts.actorId,
        action: "plan.backfill_stages",
        target: plan.id,
        after: { requestId, completedStages: stages.filter((s) => s.satisfied).map((s) => s.stage) },
      })
    })
  }
  return { requestId, stages, applied: opts.apply }
}
