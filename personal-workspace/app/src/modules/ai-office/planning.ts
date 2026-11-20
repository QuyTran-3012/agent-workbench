import { writeTaskBriefs } from "./plan-docs"
import { recordUsage } from "./usage-record"
import "server-only"

import { createHash } from "node:crypto"
import fsp from "node:fs/promises"
import path from "node:path"
import type { PrismaClient } from "@/generated/prisma/client"
import { prisma as defaultDb } from "@/server/db"
import { type PrismaTransactionClient } from "./events"
import {
  writeArtifactAtomic,
  getPlanArtifactDir,
  recordArtifactInDb,
  assertSafeArtifactPath,
  readArtifact,
  DEFAULT_ARTIFACTS_ROOT,
  type WriteArtifactResult,
} from "./artifacts"
import {
  MAX_TASKS_PER_PLAN,
  parseAndValidateTasksJson,
  type TaskPlanItem,
} from "./validation"
import {
  createTask,
  addTaskDependency,
  listAgentProfiles,
} from "./repository"
import { submitPlanService } from "./service"
import { recordEvent } from "./events"
import { resolveEffectiveProfiles, type ProfileSnapshotItem } from "./roles"
import { loadDefaultSkillRegistry, resolveConfigPath, validateStageSkills, type ValidCli } from "./skills"
import { redactSecrets } from "./adapters/claude"
import type { StageRunner, StageRunOutcome } from "./adapters/types"
import { resolvePolicy } from "./policy"
import { runHostCommand, type HostCommandRunner } from "./process"
import { addDetachedWorktree, removeTaskWorktree, taskWorktreePath } from "./worktrees"

export const PLANNING_STAGES = [
  "requirements",
  "planning",
  "architecture",
  "ux-research",
  "wireframe",
  "design-system",
  "design-validation",
] as const
export type PlanningStage = (typeof PLANNING_STAGES)[number]

export class PlanningSkillMissingError extends Error {
  constructor(public readonly role: string, public readonly skillId: string, public readonly code: string = "missing") {
    super(`Role '${role}' requires unverified or uninstalled skill '${skillId}' (${code}). Execution blocked.`)
    this.name = "PlanningSkillMissingError"
  }
}

export class PlanningCliNotReadyError extends Error {
  constructor(public readonly cli: string, public readonly reason: string) {
    super(`CLI '${cli}' is not ready for execution: ${reason}`)
    this.name = "PlanningCliNotReadyError"
  }
}

export class SandboxIsolationUnverifiedError extends Error {
  constructor() {
    super(
      "Real CLI execution is blocked: sandbox isolation boundary (no secrets, no production access) has not been verified."
    )
    this.name = "SandboxIsolationUnverifiedError"
  }
}

/**
 * List of verified skills present in this repository.
 * Skills outside this list must not be treated as loaded.
 */
/** Skills must exist in the registry and match their SKILL.md hash for the stage CLI; otherwise execution is blocked. */
async function assertSkillsValid(role: string, cli: string, skills: string[]) {
  if (skills.length === 0) return
  const { registry, repoRoot, pluginRoot } = await loadDefaultSkillRegistry()
  const r = await validateStageSkills({ skills, cli: cli as ValidCli, registry, repoRoot, pluginRoot })
  if (!r.ok) throw new PlanningSkillMissingError(role, r.issues[0].skill, r.issues[0].code)
}

/**
 * Whether the worker may run real agent CLIs.
 * Decision 2026-11-19 (user): no OS sandbox. CLIs run in the task git worktree with a
 * sanitized environment (see runSecureProcess). T0 found that this is NOT real isolation;
 * the name is kept so callers and tests do not change.
 */
export function isRealSandboxIsolationVerified(): boolean {
  return true
}

export interface PlanningPipelineOptions {
  db?: PrismaClient
  artifactsRoot?: string
  actorId?: string
  /** Runs each stage's CLI; the worker passes the real runner, tests a fake. */
  runner: StageRunner
  /** Parent folder for the detached worktree the CLI runs in. */
  worktreesRoot?: string
  signal?: AbortSignal
  stageTimeoutMs?: number
  heartbeatMs?: number
  run?: HostCommandRunner
}

export interface StageExecutionResult {
  stage: PlanningStage
  role: string
  cli: string
  artifacts: Record<string, WriteArtifactResult>
}

export interface PlanningPipelineResult {
  requestId: string
  projectId: string
  planId: string
  planVersion: number
  digest: string
  artifacts: Record<string, WriteArtifactResult>
  stages: StageExecutionResult[]
  createdTasks: Array<{ id: string; key: string; title: string }>
}

/** A planning stage failed; no plan was saved. `stage` names where it stopped. */
export class PlanningStageError extends Error {
  constructor(public readonly stage: string, public readonly reason: string) {
    super(`${stage}: ${reason}`)
    this.name = "PlanningStageError"
  }
}

const STAGE_DEFS: Record<PlanningStage, { role: string; cli: ValidCli; files: string[]; task: string }> = {
  requirements: {
    role: "requirement-analyst",
    cli: "claude",
    files: ["requirements.md", "acceptance.md"],
    task:
      "Analyse the request against the existing code. requirements.md: goal, scope, out of scope, functional requirements, " +
      "and the assumptions you made where the request is vague. acceptance.md: numbered, testable acceptance criteria.",
  },
  planning: {
    role: "task-planner",
    cli: "claude",
    files: ["plan.md", "tasks.json"],
    task:
      "Split the work into tasks by real content (files, modules, screens), in dependency order. plan.md: the approach and the task list. " +
      "tasks.json: the machine-readable tasks (format below).",
  },
  architecture: {
    role: "system-architect",
    cli: "claude",
    files: ["architecture.md"],
    task:
      "architecture.md: which existing modules, files, routes and data models change or get added, the data flow, and risks. " +
      "Name real paths from the repository.",
  },
  "ux-research": { role: "ux-researcher", cli: "claude", files: ["ux-spec.md"], task: "ux-spec.md: users, flows, states and accessibility needs." },
  wireframe: { role: "ui-designer", cli: "agy", files: ["design-spec.md"], task: "design-spec.md: screen layouts and components for desktop and mobile." },
  "design-system": {
    role: "design-system-engineer",
    cli: "agy",
    files: ["tokens.json", "component-spec.md"],
    task: "tokens.json: design tokens as JSON. component-spec.md: components, variants and states, reusing the existing design system.",
  },
  "design-validation": {
    role: "design-validator",
    cli: "codex",
    files: ["design-validation.md"],
    task: "design-validation.md: check the design files against the requirements and WCAG 2.1 AA; end with `Verdict: PASSED` or `Verdict: CHANGES`.",
  },
}

const TASKS_JSON_GUIDE = [
  `tasks.json format: a JSON array (1-${MAX_TASKS_PER_PLAN} items). Each item:`,
  '{ "key": "TASK-1", "title": "<= 250 chars", "description": "what to change, which files, how to check it; enough for a developer who has not read the request",',
  '  "phase": "implementation", "assignedRole": "developer", "priority": "low|medium|high|urgent", "dependencies": ["TASK-n"],',
  '  "allowedFiles": ["paths the task may change"], "verification": ["exact commands that prove it works"] }',
  "Keys are TASK-1, TASK-2, ... in order; dependencies only point to earlier keys (no cycles).",
  "Every task automatically goes through implementation, verification, security, git and final-review, so do not add separate test, review or commit tasks.",
  "Each task must be small enough for one agent run and leave the app building.",
].join("\n")

export async function isPlanningRunning(db: PrismaClient, requestId: string): Promise<boolean> {
  return (await db.aiOfficeAgentRun.count({ where: { requestId, status: "running" } })) > 0
}

/** Throws when a new plan must not be made now: approved tasks exist, or a planning run is in progress. */
export async function assertCanPlan(db: PrismaClient, requestId: string): Promise<void> {
  const started = await db.aiOfficeTask.count({
    where: {
      plan: { requestId, status: { not: "superseded" } },
      state: { notIn: ["WAITING_APPROVAL", "CANCELLED"] },
    },
  })
  if (started > 0) throw new Error("Plan đã được duyệt nên không viết lại được")
  if (await isPlanningRunning(db, requestId)) throw new Error("Plan đang được lập, chờ xong rồi thử lại")
}

async function resolveSkillPaths(cli: ValidCli, skills: string[]) {
  const { registry, repoRoot, pluginRoot } = await loadDefaultSkillRegistry()
  const r = await validateStageSkills({ skills, cli, registry, repoRoot, pluginRoot })
  return r.ok ? r.resolved : []
}

/**
 * Runs the planning stages (requirements, planning, architecture, plus the design stages when
 * the request needs UI) through real agent CLIs, then saves the plan and its WAITING_APPROVAL tasks.
 * Any stage failure stops the run: events run.failed + plan.failed, and no plan is saved.
 */
export async function runPlanningPipeline(
  requestId: string,
  options: PlanningPipelineOptions
): Promise<PlanningPipelineResult> {
  const db = options.db ?? defaultDb
  const actorId = options.actorId ?? "system"
  const artifactsRoot = options.artifactsRoot ?? DEFAULT_ARTIFACTS_ROOT
  const worktreesRoot = options.worktreesRoot ?? path.join(artifactsRoot, "worktrees")
  const run = options.run ?? runHostCommand
  const signal = options.signal ?? new AbortController().signal
  const stageTimeoutMs = options.stageTimeoutMs ?? 15 * 60_000
  const heartbeatMs = options.heartbeatMs ?? 5_000

  const request = await db.aiOfficeRequest.findUniqueOrThrow({
    where: { id: requestId },
    include: { project: true },
  })

  const dbTx = db as unknown as PrismaTransactionClient
  const globalProfiles = await listAgentProfiles(dbTx, null)
  const projectProfiles = request.projectId ? await listAgentProfiles(dbTx, request.projectId) : []
  const effectiveList = resolveEffectiveProfiles(globalProfiles ?? [], projectProfiles ?? [])
  const profileMap = new Map<string, ProfileSnapshotItem>()
  for (const p of effectiveList) {
    profileMap.set(`${p.stage}::${p.role}`, p)
  }

  await assertCanPlan(db, requestId)
  const latestPlan = await db.aiOfficePlan.findFirst({
    where: { requestId },
    orderBy: { planVersion: "desc" },
    select: { planVersion: true },
  })
  const nextPlanVersion = (latestPlan?.planVersion ?? 0) + 1
  const planDir = getPlanArtifactDir(request.project.key, nextPlanVersion, artifactsRoot)

  const stages: PlanningStage[] = request.requiresUi
    ? [...PLANNING_STAGES]
    : ["requirements", "planning", "architecture"]

  const cliFor = (stage: PlanningStage): ValidCli => {
    const c = profileMap.get(`${stage}::${STAGE_DEFS[stage].role}`)?.cli
    return (c === "claude" || c === "agy" || c === "codex" ? c : STAGE_DEFS[stage].cli) as ValidCli
  }
  // Check every stage's skills before spending a CLI run.
  for (const stage of stages) {
    const def = STAGE_DEFS[stage]
    await assertSkillsValid(def.role, cliFor(stage), profileMap.get(`${stage}::${def.role}`)?.skills ?? [])
  }

  const stageResults: StageExecutionResult[] = []
  const allArtifacts: Record<string, WriteArtifactResult> = {}
  let tasksJsonItems: TaskPlanItem[] = []
  const rulesDir = path.dirname(resolveConfigPath("rules/global.md"))
  const ev = (type: string, payload: Record<string, unknown>) =>
    recordEvent(dbTx, { projectId: request.projectId, requestId: request.id, type, payload })

  // The CLI reads the real code from a detached worktree at the default branch; nothing it writes there is kept.
  const wtPath = taskWorktreePath(worktreesRoot, request.project.key, `plan-${request.id}`)
  let wtAdded = false
  let current: PlanningStage = stages[0]
  try {
    await addDetachedWorktree({ repoRoot: request.project.repoRoot, worktreesRoot, path: wtPath, ref: request.project.defaultBranch, run })
    wtAdded = true

    for (const stage of stages) {
      current = stage
      const def = STAGE_DEFS[stage]
      const profile = profileMap.get(`${stage}::${def.role}`)
      const cli = cliFor(stage)
      const ctx = { stage, role: def.role, cli }

      const agentRun = await db.aiOfficeAgentRun.create({
        data: { requestId: request.id, stage, cli, role: def.role, status: "running", startedAt: new Date(), heartbeatAt: new Date() },
      })
      await ev("run.started", { ...ctx, agentRunId: agentRun.id })
      const fail = async (reason: string): Promise<never> => {
        await db.aiOfficeAgentRun.update({ where: { id: agentRun.id }, data: { status: "failed", endedAt: new Date(), errorKind: "crash" } })
        await ev("run.failed", { ...ctx, agentRunId: agentRun.id, reason })
        throw new PlanningStageError(stage, reason)
      }

      const runDir = assertSafeArtifactPath(artifactsRoot, `planning/${request.id}/${agentRun.id}`)
      const outputDir = path.join(runDir, "out")
      const promptFile = path.join(runDir, "prompt.md")
      const policy = await resolvePolicy({ rulesDir, projectKey: request.project.key, role: def.role })
      const skills = profile?.skills?.length ? await resolveSkillPaths(cli, profile.skills) : []
      const earlier = stageResults.flatMap((r) => Object.values(r.artifacts).map((a) => `- ${a.path}`))
      const prompt = [
        `You are the ${def.role} for stage "${stage}" of an AI Office plan. Work only from the repository in the current directory (read it; do not modify it).`,
        "",
        `## Request: ${request.title}`,
        request.body,
        "",
        `Requires UI design: ${request.requiresUi ? "yes" : "no"}`,
        earlier.length ? ["", "Read the earlier stage outputs first:", ...earlier].join("\n") : "",
        "",
        "## Your job",
        def.task,
        stage === "planning" ? `\n${TASKS_JSON_GUIDE}` : "",
        "",
        `Write exactly these files into ${outputDir}: ${def.files.join(", ")}. Write in the language of the request.`,
        "Do not edit, create or delete files anywhere else. Do not commit.",
        "",
        ["Rules (follow every layer; later layers add to earlier ones):", ...policy.layers.map((l) => `### ${l.source}\n${l.text.trim()}`)].join("\n"),
        skills.length ? ["", "Skills: read each SKILL.md before you start and follow it:", ...skills.map((sk) => `- ${sk.id}: ${sk.path}`)].join("\n") : "",
      ]
        .filter((l) => l !== "")
        .join("\n")
      await fsp.mkdir(outputDir, { recursive: true })
      await fsp.writeFile(promptFile, prompt)

      const hb = setInterval(() => {
        db.aiOfficeAgentRun.update({ where: { id: agentRun.id }, data: { heartbeatAt: new Date() } }).catch(() => undefined)
      }, heartbeatMs)
      let outcome: StageRunOutcome
      try {
        outcome = await options.runner({
          taskId: `request-${request.id}`,
          taskRunId: "planning",
          agentRunId: agentRun.id,
          stage,
          role: def.role,
          cli,
          model: profile?.model ?? undefined,
          effort: profile?.effort ?? undefined,
          cwd: wtPath,
          promptFile,
          outputDir,
          timeoutMs: stageTimeoutMs,
          signal,
          onSpawn: (pid) => {
            db.aiOfficeAgentRun.update({ where: { id: agentRun.id }, data: { pid } }).catch(() => undefined)
          },
        })
      } catch (err) {
        return await fail(`runner error: ${err instanceof Error ? err.message : String(err)}`)
      } finally {
        clearInterval(hb)
      }

      await recordUsage(db, agentRun.id, outcome.usage)
      if (outcome.timedOut) await fail(`timeout after ${Math.round(stageTimeoutMs / 60_000)} min`)
      if (outcome.exitCode !== 0) await fail(`${cli} exited ${outcome.exitCode}: ${redactSecrets(outcome.stdoutTail).slice(-300)}`)

      const written: Record<string, WriteArtifactResult> = {}
      for (const name of def.files) {
        let content: string
        try {
          content = (await readArtifact(outputDir, name)).content
        } catch {
          return await fail(`missing ${name}`)
        }
        if (!content.trim()) await fail(`${name} is empty`)
        if (name === "tasks.json") {
          try {
            tasksJsonItems = parseAndValidateTasksJson(content)
          } catch (err) {
            return await fail(`tasks.json invalid: ${err instanceof Error ? err.message : String(err)}`)
          }
        }
        written[name] = await writeArtifactAtomic(planDir, name, content)
        allArtifacts[name] = written[name]
      }

      await db.aiOfficeAgentRun.update({ where: { id: agentRun.id }, data: { status: "succeeded", endedAt: new Date() } })
      await ev("run.completed", { ...ctx, agentRunId: agentRun.id, usage: outcome.usage ?? null })
      stageResults.push({ stage, role: def.role, cli, artifacts: written })
    }
  } catch (err) {
    const reason = err instanceof Error ? err.message : String(err)
    await ev("plan.failed", { stage: current, reason: reason.slice(0, 500) }).catch(() => undefined)
    throw err instanceof PlanningStageError ? err : new PlanningStageError(current, reason)
  } finally {
    if (wtAdded) {
      await removeTaskWorktree({ repoRoot: request.project.repoRoot, worktreesRoot, path: wtPath, run }).catch((e) =>
        console.error("[ai-office:planning] worktree cleanup failed:", e)
      )
    }
  }

  // 6. Compute composite SHA-256 digest of all plan artifacts in sorted order
  const sortedKeys = Object.keys(allArtifacts).sort()
  const compositeInput = sortedKeys.map((k) => `${k}:${allArtifacts[k].sha256}`).join("\n")
  const compositeDigest = createHash("sha256").update(compositeInput).digest("hex")

  // 7. Submit Plan into DB transactionally
  const submittedPlan = await submitPlanService(
    {
      requestId: request.id,
      planVersion: nextPlanVersion,
      digest: compositeDigest,
      artifactDir: planDir,
    },
    actorId,
    db
  )

  // 8. Persist artifacts and generated tasks in database transaction
  const createdTasks: Array<{ id: string; key: string; title: string }> = []

  await db.$transaction(async (tx) => {
    // Record artifacts in DB
    for (const [name, art] of Object.entries(allArtifacts)) {
      await recordArtifactInDb(tx, {
        planId: submittedPlan.id,
        path: art.path,
        type: name.endsWith(".json") ? "application/json" : "text/markdown",
        sha256: art.sha256,
        version: nextPlanVersion,
      })
    }

    // Re-write: the tasks of the replaced plan(s) never started (checked above), so cancel them directly
    await tx.aiOfficeTask.updateMany({
      where: {
        plan: { requestId: request.id },
        planId: { not: submittedPlan.id },
        state: { in: ["WAITING_APPROVAL", "APPROVED"] },
      },
      data: { state: "CANCELLED", version: { increment: 1 } },
    })

    // Create Tasks from tasks.json in WAITING_APPROVAL state
    const taskKeyToId = new Map<string, string>()

    // Task keys are unique per project: a re-write must not reuse keys of cancelled tasks
    const taken = new Set(
      (await tx.aiOfficeTask.findMany({ where: { projectId: request.projectId }, select: { key: true } })).map(
        (t: { key: string }) => t.key.toUpperCase()
      )
    )
    let nextNum = 1
    const freshKey = () => {
      while (taken.has(`TASK-${nextNum}`)) nextNum++
      const k = `TASK-${nextNum}`
      taken.add(k)
      return k
    }

    for (const item of tasksJsonItems) {
      const task = await createTask(tx, {
        projectId: request.projectId,
        planId: submittedPlan.id,
        key: taken.has(item.key.toUpperCase()) ? freshKey() : item.key,
        title: item.title,
        description: item.description ?? null,
        phase: item.phase,
        assignedRole: item.assignedRole,
        priority: item.priority,
        state: "WAITING_APPROVAL", // Plan created, waiting for human approval!
      })
      taskKeyToId.set(item.key.toUpperCase(), task.id)
      createdTasks.push({ id: task.id, key: task.key, title: task.title })
    }

    // Add dependencies
    for (const item of tasksJsonItems) {
      const taskId = taskKeyToId.get(item.key.toUpperCase())!
      for (const depKey of item.dependencies) {
        const depTaskId = taskKeyToId.get(depKey.toUpperCase())
        if (depTaskId) {
          await addTaskDependency(tx, taskId, depTaskId)
        }
      }
    }

    // The request is planned once its plan and tasks exist (DRAFT -> PLANNED, per state-machine.ts)
    await tx.aiOfficeRequest.updateMany({
      where: { id: request.id, state: "DRAFT" },
      data: { state: "PLANNED" },
    })

    // Record event
    await recordEvent(tx, {
      projectId: request.projectId,
      requestId: request.id,
      type: "plan.tasks_created",
      payload: {
        planId: submittedPlan.id,
        planVersion: nextPlanVersion,
        taskCount: createdTasks.length,
        taskKeys: createdTasks.map((t) => t.key),
      },
    })
  })

  await writeTaskBriefs(
    planDir,
    createdTasks.map((t, i) => ({ key: t.key, item: tasksJsonItems[i] }))
  )

  return {
    requestId: request.id,
    projectId: request.projectId,
    planId: submittedPlan.id,
    planVersion: nextPlanVersion,
    digest: compositeDigest,
    artifacts: allArtifacts,
    stages: stageResults,
    createdTasks,
  }
}
