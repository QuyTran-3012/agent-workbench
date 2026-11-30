import { buildRulesManifest, captureRunContext, formatProjectMemoryPromptBlock, resolveMemoryMode, resolveRulesMode, selectStageContext, readContextRevision, copySkillResources, type MemoryMode, type RulesMode } from "./run-context"
import type { MemoryFs } from "./project-memory-contract"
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
import { EXECUTION_STAGES, type StageRunner, type StageRunOutcome } from "./adapters/types"
import { resolvePolicy } from "./policy"
import { runHostCommand, type HostCommandRunner, type ProcessExecutionOptions, type ProcessExecutionResult } from "./process"
import { addDetachedWorktree, removeTaskWorktree, taskWorktreePath } from "./worktrees"
import {
  detectGraph,
  graphPromptLines,
  isGraphStage,
  updateGraphBeforePlanning,
  type GraphFs,
  type GraphInfo,
} from "./graphify"
import { loadWorkflows, type WorkflowDef } from "./workflows"
import {
  createHookExecutionStore,
  isUnknownSideEffectError,
  runAfterTaskHook,
  runBeforeHandoffHook,
  runBeforeStageHook,
  runBeforeTaskHook,
  runOnErrorHook,
  safeHookDir,
  type HookExecutionContext,
  type HookExecutionStore,
  type HookPolicyOverrides,
  type PipelineHookOverrides,
} from "./lifecycle-hooks"
import { killOwnedProcessTree } from "./process"

export const PLANNING_STAGES = [
  "requirements",
  "architecture",
  "planning",
  "ui-design",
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
  detectGraph?: (mainRepoDir: string, fsDeps?: GraphFs) => GraphInfo
  rulesMode?: RulesMode
  rulesDir?: string
  memoryMode?: MemoryMode
  memoryFs?: MemoryFs
  graphProcessRunner?: (options: ProcessExecutionOptions) => Promise<ProcessExecutionResult>
  hooks?: PipelineHookOverrides
  hookPolicies?: HookPolicyOverrides
  hookStore?: HookExecutionStore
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

/** Composite SHA-256 over `name:sha256` lines of the plan artifacts, sorted by name. */
export function computePlanDigest(artifacts: Record<string, { sha256: string }>): string {
  const input = Object.keys(artifacts).sort().map((k) => `${k}:${artifacts[k].sha256}`).join("\n")
  return createHash("sha256").update(input).digest("hex")
}

/** The planning lane a request gets: every stage with UI, only planning for small non-UI work. */
export function planningStagesFor(request: { requiresUi?: boolean | null; workflowId?: string | null }): PlanningStage[] {
  if (request.requiresUi) return [...PLANNING_STAGES]
  return ["small-change", "hotfix"].includes(request.workflowId ?? "") ? ["planning"] : ["requirements", "architecture", "planning"]
}

export const STAGE_DEFS: Record<PlanningStage, { role: string; cli: ValidCli; files: string[]; task: string }> = {
  requirements: {
    role: "requirement-analyst",
    cli: "claude",
    files: ["requirements.md", "acceptance.md"],
    task:
      "Analyse the request against the existing code. requirements.md: goal, scope, out of scope, functional requirements, " +
      "and the assumptions you made where the request is vague. acceptance.md: numbered, testable acceptance criteria.",
  },
  architecture: {
    role: "system-architect",
    cli: "claude",
    files: ["architecture.md"],
    task:
      "architecture.md: which existing modules, files, routes and data models change or get added, the data flow, and risks. " +
      "Name real paths from the repository.",
  },
  planning: {
    role: "task-planner",
    cli: "claude",
    files: ["plan.md", "tasks.json"],
    task:
      "Read architecture.md and use it to fill allowedFiles and verification for each task. " +
      "Split the work into tasks by real content (files, modules, screens), in dependency order. plan.md: the approach and the task list. " +
      "tasks.json: the machine-readable tasks (format below).",
  },
  "ui-design": {
    role: "ui-designer",
    cli: "agy",
    files: ["ux-spec.md", "design-spec.md", "tokens.json", "component-spec.md"],
    task:
      "Produce the four UI design artifacts in order: " +
      "1) flows and states in ux-spec.md (users, flows, states, accessibility needs); " +
      "2) desktop/mobile layouts in design-spec.md (screen layouts, components, responsive behavior); " +
      "3) tokens and components in tokens.json (design tokens as JSON) and component-spec.md (components, variants, states, reusing existing design system).",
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
  '  "allowedFiles": ["paths the task may change"], "verification": ["exact commands that prove it works"],',
  '  "workflow": "<id from the list>", "requiresUi": true|false, "touchesBackend": true|false, "workflowReason": "<one sentence>" }',
  'Optional metadata: "tags": ["stack/domain tags"], "productCases": ["applicable product cases"] (at most 32 distinct strings, 80 characters each), "risk": "low|medium|high" (default medium).',
  "Risk: low = docs/text/styling or a small isolated change without auth/data/money/external input; high = auth, permissions, payments, data deletion, migration or secrets.",
  "requiresUi: the task changes UI code; touchesBackend: the task changes server code, API, database or workers. Both can be true.",
  "Keys are TASK-1, TASK-2, ... in order; dependencies only point to earlier keys (no cycles).",
  `Set stageContext to an object keyed by stage ID; the only valid keys are ${EXECUTION_STAGES.join(", ")} (for example "security", not "security-review"). Each entry is {"documents": ["file.md"]} and selects documents from this plan by filename. Include only material relevant to that stage.`,
  'For Node projects whose complete verification uses standard npm scripts, set verificationScripts to {"appDir":"repo-relative package directory or .","scripts":["lint","typecheck","test","build"]}. The only allowed script names are lint, typecheck, test and build: any other check (for example an integration test script) goes in "verification" as a full command. Omit verificationScripts when verification needs other commands or judgment.',
  'For Browser QA, set browserQa to {"appDir":"repo-relative app directory or .","routes":["/affected-route"]}. Use literal paths for allowedFiles and a trailing slash for approved directories.',
  "Use the workflow to determine which stages run. Do not create separate tasks just to repeat workflow checks, review, or commit.",
  "Do not write approval or start gates (for example \"only start after the user approves\") into plan.md or task descriptions. The platform records plan approval separately and only starts approved tasks.",
  "Each task must be small enough for one agent run and leave the app building.",
  "Choosing workflow per task:",
  "- several modules touching both DB/API and UI → full-sdlc",
  "- new UI screen/page → frontend-feature",
  "- new UI screen/page whose design is already approved (wireframes or design system exist) → frontend-implementation",
  "- new backend capability (table, API, worker) → backend-feature",
  "- small fix or tweak to something existing, UI or backend → small-change",
  "- a specific bug → bugfix",
  "- production failure → hotfix",
  "Tasks that touch different files and need no output of each other must have no dependency between them; tasks that touch the same file must depend on each other.",
].join("\n")

export function normalizeFilePath(p: string): string {
  let s = p.trim().replace(/\\/g, "/").toLowerCase()
  while (s.startsWith("./")) {
    s = s.slice(2)
  }
  return s
}

export interface FileOverlap {
  a: string
  b: string
  files: string[]
}

export function findFileOverlaps(
  items: Array<{
    key: string
    dependencies?: string[]
    allowedFiles?: string[]
  }>
): FileOverlap[] {
  const directDeps = new Map<string, string[]>()
  for (const item of items) {
    const k = item.key.toUpperCase()
    directDeps.set(k, (item.dependencies ?? []).map((d) => d.toUpperCase()))
  }

  const allDeps = new Map<string, Set<string>>()
  for (const item of items) {
    const k = item.key.toUpperCase()
    const visited = new Set<string>()
    const queue = [...(directDeps.get(k) ?? [])]
    while (queue.length > 0) {
      const dep = queue.pop()!
      if (!visited.has(dep)) {
        visited.add(dep)
        const next = directDeps.get(dep) ?? []
        for (const n of next) {
          if (!visited.has(n)) {
            queue.push(n)
          }
        }
      }
    }
    allDeps.set(k, visited)
  }

  const taskFiles = items.map((item) => {
    const set = new Set<string>()
    for (const f of item.allowedFiles ?? []) {
      const norm = normalizeFilePath(f)
      if (norm.length > 0) {
        set.add(norm)
      }
    }
    return set
  })

  const overlaps: FileOverlap[] = []
  for (let i = 0; i < items.length; i++) {
    const itemA = items[i]
    const keyA = itemA.key.toUpperCase()
    const filesA = taskFiles[i]
    if (filesA.size === 0) continue

    for (let j = i + 1; j < items.length; j++) {
      const itemB = items[j]
      const keyB = itemB.key.toUpperCase()
      const filesB = taskFiles[j]
      if (filesB.size === 0) continue

      const aDependsOnB = allDeps.get(keyA)?.has(keyB) ?? false
      const bDependsOnA = allDeps.get(keyB)?.has(keyA) ?? false
      if (aDependsOnB || bDependsOnA) {
        continue
      }

      const shared: string[] = []
      for (const f of filesA) {
        if (filesB.has(f)) {
          shared.push(f)
        }
      }

      if (shared.length > 0) {
        shared.sort()
        overlaps.push({
          a: itemA.key,
          b: itemB.key,
          files: shared,
        })
      }
    }
  }

  return overlaps
}

export interface TaskWorkflowResolution {
  workflowId: string
  requiresUi: boolean
  workflowReason: string | null
  warning?: string
}

export function resolveTaskWorkflow(
  item: {
    workflow?: string | null
    requiresUi?: boolean | null
    workflowReason?: string | null
    key?: string
  },
  request: {
    workflowId?: string | null
    requiresUi?: boolean | null
  },
  workflowIds: Set<string>
): TaskWorkflowResolution {
  let workflowId: string
  let warning: string | undefined

  if (item.workflow && workflowIds.has(item.workflow)) {
    workflowId = item.workflow
  } else {
    const fallback =
      // empty set = workflows failed to load: trust the request's own choice
      request.workflowId && (workflowIds.size === 0 || workflowIds.has(request.workflowId))
        ? request.workflowId
        : "full-sdlc"
    workflowId = fallback
    if (item.workflow) {
      warning = `Unknown workflow '${item.workflow}', fallback to '${fallback}'`
    } else {
      warning = `Missing workflow, fallback to '${fallback}'`
    }
  }

  const requiresUi = item.requiresUi ?? request.requiresUi ?? false
  const workflowReason = item.workflowReason ?? null

  return {
    workflowId,
    requiresUi,
    workflowReason,
    ...(warning ? { warning } : {}),
  }
}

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

async function resolveSkillPaths(cli: ValidCli, skills: string[], rulesMode: RulesMode) {
  const { registry, repoRoot, pluginRoot } = await loadDefaultSkillRegistry()
  const r = await validateStageSkills({ skills, cli, registry, repoRoot, pluginRoot })
  if (!r.ok && rulesMode === "on") throw new PlanningSkillMissingError("planning", r.issues[0].skill, r.issues[0].code)
  return r.ok ? r.resolved : []
}

/**
 * Runs the planning stages (requirements, architecture, planning, plus the design stages when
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
  const legacyDir = getPlanArtifactDir(request.project.key, nextPlanVersion, artifactsRoot)
  const planDir = path.join(path.dirname(legacyDir), request.id, path.basename(legacyDir))

  let workflowDefs: Map<string, WorkflowDef> | null = null
  try {
    workflowDefs = await loadWorkflows()
  } catch {
    // omit the list (do not fail planning)
  }
  const loadedWorkflowIds = new Set(workflowDefs?.keys() ?? [])

  const stages = planningStagesFor(request)
  const compact = stages.length === 1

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
  const rulesDir = options.rulesDir ?? path.dirname(resolveConfigPath("rules/global.md"))
  const rulesMode = resolveRulesMode(options.rulesMode)
  const memoryMode = resolveMemoryMode(options.memoryMode)
  const ev = (type: string, payload: Record<string, unknown>) =>
    recordEvent(dbTx, {
      projectId: request.projectId,
      requestId: request.id,
      type,
      payload: {
        requestId: request.id,
        ...payload,
      },
    })

  await ev("plan.stages_resolved", { stages })
  const hookStore = options.hookStore ?? createHookExecutionStore()
  const planRunId = `plan-v${nextPlanVersion}`
  const hookCtx = (): HookExecutionContext => ({
    store: hookStore,
    overrides: options.hooks,
    policyOverrides: options.hookPolicies,
    db,
    recordHookEvent: async (payload) => {
      await ev("hook.executed", payload).catch(() => undefined)
    },
    signal,
  })

  // The CLI reads the real code from a detached worktree at the default branch; nothing it writes there is kept.
  const wtPath = taskWorktreePath(worktreesRoot, request.project.key, `plan-${request.id}`)
  let wtAdded = false
  let current: PlanningStage = stages[0]
  let currentAgentRunId: string | null = null
  let stageUnknownSideEffect = false
  try {
    await addDetachedWorktree({ repoRoot: request.project.repoRoot, worktreesRoot, path: wtPath, ref: request.project.defaultBranch, run })
    wtAdded = true
    const revision: Partial<Awaited<ReturnType<typeof readContextRevision>>> = rulesMode === "on" ? await readContextRevision(wtPath, run) : {}
    let memoryRepoRoot: string | undefined
    let memorySourceCommit: string | undefined
    if (memoryMode === "on") {
      memoryRepoRoot = options.memoryFs
        ? wtPath
        : await fsp.access(wtPath).then(() => wtPath, () => request.project.repoRoot)
      const headRes = revision.baseCommit
        ? null
        : await run("git", ["rev-parse", "HEAD"], { cwd: wtPath }).catch(() => null)
      const headSha = headRes?.exitCode === 0 ? headRes.stdout.trim() : ""
      memorySourceCommit =
        revision.baseCommit ??
        (/^[a-f0-9]{40,64}$/i.test(headSha) ? headSha : request.project.defaultBranch || "HEAD")
    }
    // Freeze every stage before the first CLI; later source edits cannot change the plan's context.
    const runContext = await captureRunContext({
      mode: rulesMode, rulesDir, projectId: request.projectId, requestId: request.id,
      ...revision,
      metadata: { projectKey: request.project.key, requiresUi: request.requiresUi },
      stages: stages.map((stage) => ({ stage, role: STAGE_DEFS[stage].role })),
      ...(memoryMode === "on"
        ? {
            memoryMode,
            projectRepoRoot: memoryRepoRoot,
            memorySourceCommit,
            memoryFs: options.memoryFs,
          }
        : {}),
    })

    const legacyPolicies = new Map<string, Awaited<ReturnType<typeof resolvePolicy>>>()
    if (rulesMode !== "on") {
      for (const stage of stages) legacyPolicies.set(stage, await resolvePolicy({ rulesDir, projectKey: request.project.key, role: STAGE_DEFS[stage].role }))
    }

    const detect = options.detectGraph ?? detectGraph
    let graphInfo = detect(request.project.repoRoot)
    if (graphInfo.available) {
      graphInfo = await updateGraphBeforePlanning({
        mainRepoDir: request.project.repoRoot,
        info: graphInfo,
        db,
        run,
        runProcess: options.graphProcessRunner,
        signal,
        emitWarning: async (reason) => {
          await ev("graph.warning", { reason }).catch(() => undefined)
        },
      })
    }

    const beforeTaskRes = await runBeforeTaskHook(hookCtx(), {
      identity: { projectId: request.projectId, requestId: request.id, taskRunId: planRunId },
      approvalStatus: "not_required",
      dependencies: [],
      allowedFiles: [],
      scopeMode: "off",
      legacyScope: true,
      baseCommit: runContext.baseCommit,
      rulesMode,
    })
    if (beforeTaskRes.status !== "pass") {
      const msg = beforeTaskRes.requiresReconcile
        ? `reconcile required: ${beforeTaskRes.reason ?? beforeTaskRes.reasonCode}`
        : beforeTaskRes.reason ?? beforeTaskRes.reasonCode
      throw new PlanningStageError(stages[0] ?? "planning", msg)
    }

    for (const stage of stages) {
      current = stage
      stageUnknownSideEffect = false
      const def = STAGE_DEFS[stage]
      const profile = profileMap.get(`${stage}::${def.role}`)
      const cli = cliFor(stage)
      const ctx = { stage, role: def.role, cli }

      const policy = legacyPolicies.get(stage)
      const selection = rulesMode === "on" ? selectStageContext(runContext, stage, def.role) : null
      const beforeStageRes = await runBeforeStageHook(hookCtx(), {
        identity: { projectId: request.projectId, requestId: request.id, taskRunId: planRunId, stage },
        role: def.role,
        cli,
        rulesMode,
        hasSelectedContext: Boolean(selection),
        hasLegacyRolePolicy: Boolean(policy),
        expectsRolePolicy: rulesMode !== "on",
        policyDigest: selection?.policyDigest ?? policy?.sha256 ?? null,
        stageAttempt: 1,
      })
      if (beforeStageRes.status !== "pass") {
        throw new PlanningStageError(stage, beforeStageRes.reason ?? beforeStageRes.reasonCode)
      }

      const agentRun = await db.aiOfficeAgentRun.create({
        data: { requestId: request.id, stage, cli, role: def.role, status: "running", startedAt: new Date(), heartbeatAt: new Date() },
      })
      currentAgentRunId = agentRun.id
      await ev("run.started", { ...ctx, agentRunId: agentRun.id })
      const fail = async (reason: string): Promise<never> => {
        await db.aiOfficeAgentRun.update({ where: { id: agentRun.id }, data: { status: "failed", endedAt: new Date(), errorKind: "crash" } }).catch(() => undefined)
        await ev("run.failed", { ...ctx, agentRunId: agentRun.id, reason }).catch(() => undefined)
        currentAgentRunId = null
        throw new PlanningStageError(stage, reason)
      }

      const runDir = assertSafeArtifactPath(artifactsRoot, `planning/${request.id}/${agentRun.id}`)
      const outputDir = path.join(runDir, "out")
      const promptFile = path.join(runDir, "prompt.md")
      const skills = profile?.skills?.length ? await resolveSkillPaths(cli, profile.skills, rulesMode) : []
      const skillContext: string[] = []
      for (let index = 0; index < skills.length; index++) {
        const skill = skills[index]
        const source = rulesMode === "on" ? await copySkillResources(skill, path.join(runDir, "skills", String(index + 1))) : skill.path
        skillContext.push(`- ${skill.id}: ${source}`)
      }
      const earlier = stageResults.flatMap((r) => Object.values(r.artifacts).map((a) => `- ${a.path}`))
      const graphLines = isGraphStage(stage) ? graphPromptLines(graphInfo) : []
      const planningGuideLines =
        stage === "planning"
          ? [
              ...(workflowDefs && workflowDefs.size > 0
                ? [
                    "Workflows (pick one per task):",
                    ...Array.from(workflowDefs.entries()).map(([id, def]) => `- ${id}: ${def.description ?? ""}`),
                    "",
                  ]
                : []),
              TASKS_JSON_GUIDE,
            ].join("\n")
          : ""
      const prompt = [
        `You are the ${def.role} for stage "${stage}" of an AI Office plan. Work only from the repository in the current directory (read it; do not modify it).`,
        "",
        ...graphLines,
        ...(graphLines.length ? [""] : []),
        `## Request: ${request.title}`,
        request.body,
        "",
        `Requires UI design: ${request.requiresUi ? "yes" : "no"}`,
        earlier.length ? ["", "Read the earlier stage outputs first:", ...earlier].join("\n") : "",
        "",
        "## Your job",
        compact && stage === "planning"
          ? "Summarize requirements, acceptance criteria, and any affected architecture directly in plan.md and each task description. Write plan.md and tasks.json."
          : def.task,
        stage === "planning" ? `\n${planningGuideLines}` : "",
        "",
        `Write exactly these files into ${outputDir}: ${def.files.join(", ")}. Write in the language of the request.`,
        "Do not edit, create or delete files anywhere else. Do not commit.",
        "",
        selection ? selection.snapshotText : ["Rules (follow every layer; later layers add to earlier ones):", ...policy!.layers.map((l) => `### ${l.source}\n${l.text.trim()}`)].join("\n"),
        memoryMode === "on" ? formatProjectMemoryPromptBlock(runContext.memoryPromptBlock) : "",
        skills.length ? ["", "Skills: read each SKILL.md before you start and follow it:", ...skillContext].join("\n") : "",
      ]
        .filter((l) => l !== "")
        .join("\n")
      await fsp.mkdir(outputDir, { recursive: true })
      await fsp.writeFile(promptFile, prompt)
      const manifest = await writeArtifactAtomic(planDir, `rules-${stage}.json`, JSON.stringify(buildRulesManifest(runContext, {
        stage, role: def.role, agentRunId: agentRun.id, selection, legacyPolicyDigest: policy?.sha256,
      }), null, 2))
      allArtifacts[`rules-${stage}.json`] = manifest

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
        if (isUnknownSideEffectError(err)) stageUnknownSideEffect = true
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
            const available = new Set(stages.flatMap((id) => STAGE_DEFS[id].files))
            for (const task of tasksJsonItems) {
              for (const context of Object.values(task.stageContext ?? {})) {
                for (const filename of context.documents) {
                  if (!available.has(filename)) throw new Error(`${task.key} references missing plan document ${filename}`)
                }
              }
            }
          } catch (err) {
            return await fail(`tasks.json invalid: ${err instanceof Error ? err.message : String(err)}`)
          }
        }
        written[name] = await writeArtifactAtomic(planDir, name, content)
        allArtifacts[name] = written[name]
      }

      const beforeHandoffRes = await runBeforeHandoffHook(hookCtx(), {
        identity: {
          projectId: request.projectId,
          requestId: request.id,
          taskRunId: planRunId,
          agentRunId: agentRun.id,
          stage,
        },
        verdictOk: true,
        artifacts: Object.entries(written).map(([name, art]) => ({
          path: name,
          sha256: art.sha256,
        })),
        expectedIdentity: {
          projectId: request.projectId,
          requestId: request.id,
          taskRunId: planRunId,
          agentRunId: agentRun.id,
          stage,
        },
      })
      if (beforeHandoffRes.status !== "pass") {
        return await fail(beforeHandoffRes.reason ?? beforeHandoffRes.reasonCode)
      }

      await db.aiOfficeAgentRun.update({ where: { id: agentRun.id }, data: { status: "succeeded", endedAt: new Date() } })
      await ev("run.completed", { ...ctx, agentRunId: agentRun.id, usage: outcome.usage ?? null })
      currentAgentRunId = null
      stageResults.push({ stage, role: def.role, cli, artifacts: written })
    }
  } catch (err) {
    const reason = err instanceof Error ? err.message : String(err)
    const runIdToClean = currentAgentRunId
    await runOnErrorHook(hookCtx(), {
      identity: {
        projectId: request.projectId,
        requestId: request.id,
        taskRunId: planRunId,
        agentRunId: runIdToClean,
        stage: current,
      },
      error: err,
      unknownSideEffect: stageUnknownSideEffect,
      checkpoint: { stage: current },
      cleanupOwnedProcess: runIdToClean
        ? async () => {
            const canQuery =
              typeof (db as unknown as { aiOfficeAgentRun?: { findUnique?: unknown } })
                .aiOfficeAgentRun?.findUnique === "function"
            return canQuery
              ? await killOwnedProcessTree(db, runIdToClean).catch(() => "kill_failed")
              : "not_running"
          }
        : undefined,
    }).catch(() => undefined)
    if (currentAgentRunId) {
      await db.aiOfficeAgentRun.update({ where: { id: currentAgentRunId }, data: { status: "failed", endedAt: new Date(), errorKind: "crash" } }).catch(() => undefined)
      await ev("run.failed", { stage: current, role: STAGE_DEFS[current].role, cli: cliFor(current), agentRunId: currentAgentRunId, reason: reason.slice(0, 500) }).catch(() => undefined)
    }
    await ev("plan.failed", { stage: current, reason: reason.slice(0, 500) }).catch(() => undefined)
    await runAfterTaskHook(hookCtx(), {
      identity: { projectId: request.projectId, requestId: request.id, taskRunId: planRunId },
      finalState: "FAILED",
      codeStatus: "failed",
      integrationStatus: "not_run",
      deploymentStatus: "not_run",
      reason,
      artifactsRoot,
      summaryDir: safeHookDir(artifactsRoot, `planning/${request.id}`),
    }).catch(() => undefined)
    throw err instanceof PlanningStageError ? err : new PlanningStageError(current, reason)
  } finally {
    if (wtAdded) {
      await removeTaskWorktree({ repoRoot: request.project.repoRoot, worktreesRoot, path: wtPath, run }).catch((e) =>
        console.error("[ai-office:planning] worktree cleanup failed:", e)
      )
    }
  }

  // 6. Compute composite SHA-256 digest of all plan artifacts in sorted order
  const compositeDigest = computePlanDigest(allArtifacts)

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
      const resolved = resolveTaskWorkflow(item, request, loadedWorkflowIds)

      const key = taken.has(item.key.toUpperCase()) ? freshKey() : item.key
      taken.add(key.toUpperCase())
      const task = await createTask(tx, {
        projectId: request.projectId,
        planId: submittedPlan.id,
        key,
        title: item.title,
        description: item.description ?? null,
        workflowId: resolved.workflowId,
        requiresUi: resolved.requiresUi,
        workflowReason: resolved.workflowReason,
        phase: item.phase,
        assignedRole: item.assignedRole,
        priority: item.priority,
        state: "WAITING_APPROVAL", // Plan created, waiting for human approval!
      })
      taskKeyToId.set(item.key.toUpperCase(), task.id)
      createdTasks.push({ id: task.id, key: task.key, title: task.title })

      if (resolved.warning) {
        await recordEvent(tx, {
          projectId: request.projectId,
          requestId: request.id,
          type: "plan.workflow_fallback",
          payload: {
            taskKey: task.key,
            given: item.workflow ?? null,
            used: resolved.workflowId,
          },
        })
      }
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

    // Overlap check (§16.1 step 2)
    const overlaps = findFileOverlaps(tasksJsonItems)
    for (const overlap of overlaps) {
      await recordEvent(tx, {
        projectId: request.projectId,
        requestId: request.id,
        type: "plan.file_overlap",
        payload: {
          a: overlap.a,
          b: overlap.b,
          files: overlap.files,
        },
      })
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
        requestId: request.id,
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

  await runAfterTaskHook(hookCtx(), {
    identity: { projectId: request.projectId, requestId: request.id, taskRunId: planRunId },
    finalState: "COMPLETED",
    codeStatus: "succeeded",
    integrationStatus: "not_run",
    deploymentStatus: "not_run",
    artifactsRoot,
    summaryDir: planDir,
  }).catch(() => undefined)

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
