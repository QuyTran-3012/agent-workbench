import { checkProcessPermission, loadPermissionState, PermissionDeniedError, type Capability, type PermissionGuard, type PermissionSnapshot, type PlatformAction } from "./execution-permissions"
import { buildClaudeArgv } from "./adapters/claude"
import { buildAgyArgv } from "./adapters/agy"
import { buildCodexArgv } from "./adapters/codex"
import { buildRulesManifest, captureRunContext, formatProjectMemoryPromptBlock, resolveMemoryMode, selectStageContext, copySkillResources, readContextRevision, type MemoryMode, type RunContext } from "./run-context"
import { loadProjectMemory, nodeMemoryFs } from "./project-memory"
import type { MemoryFs, MemoryManifest } from "./project-memory-contract"
import type { MemoryCandidate } from "./project-memory-candidate"
import { recordMemoryCandidate, type ReviewDeps } from "./project-memory-review"
import { captureCandidates, freezeMemorySnapshot, memoryDelta } from "./project-memory-runtime"
import type { RuleSelectionResult } from "./rule-selection"
import type { TaskPlanItem } from "./validation"
import { projectRelativeAppDir, resolveTaskDirectory } from "./task-execution"
import { projectPathIn, resolveProjectDir } from "./project-dir"
import { briefPath, reportPath, writePlanProgress } from "./plan-docs"
import { recordUsage } from "./usage-record"
import "server-only"

import { createHash } from "node:crypto"
import fsp from "node:fs/promises"
import os from "node:os"
import path from "node:path"
import type { PrismaClient } from "@/generated/prisma/client"
import { redactSecrets } from "./adapters/claude"
import { writeStageRunLogs } from "./run-log-writer"
import { EXECUTION_STAGES, type ExecutionStage, type StageRunner } from "./adapters/types"
import { assertNoSymlinks, assertSafeArtifactPath, DEFAULT_ARTIFACTS_ROOT, getPlanArtifactDir, readArtifact, writeArtifactAtomic, recordArtifactInDb } from "./artifacts"
import { recordAuditLog } from "./audit"
import { provisionProjectDb } from "./db-provision"
import { mergeDependencyBranches } from "./dependency-merge"
import { deployConfigOf, deployProject, deploymentSkipReason } from "./deployment"
import {
  IntegrationChecksFailedError,
  IntegrationConflictError,
  ensureIntegrationWorktree,
  integrateTask,
  integrationBranchExists,
  integrationBranchOf,
  syncTaskWithIntegration,
} from "./integration-branch"
import { syncDevDb } from "./dev-db-sync"
import { writeEnvFiles } from "./env-writer"
import { recordEvent, type PrismaTransactionClient } from "./events"
import { commitTaskBranch, checkTaskFileScope, OutsideProjectError, ProtectedBranchError, ProtectedPathsError, type CommitTaskReport } from "./git-policy"
import { OutsidePlanError, resolveScopeMode, scopeDigest, normalizeScopePath, type FileScopePolicy, type FileScopeOptions } from "./file-scope"
import { approvedScopeGrants } from "./human-decision"
import {
  evaluateAgentLease,
  HandoffMemoryEnvelopeSchema,
  toHandoffMemoryEnvelope,
  type HandoffManifestV2,
  type HandoffMemoryEnvelope,
} from "./handoff-contract"
import {
  persistHandoffVerdict,
  REQUIRED_ARTIFACTS,
  verifyCanonicalHandoffOnDisk,
  verifyHandoff,
  writeCanonicalHandoffManifest,
} from "./handoffs"
import {
  computeInputDigest,
  LEGACY_DBS,
  SELF_HOSTED_PROJECT_KEYS,
  writeInputRequestArtifact,
  type InputRequest,
} from "./input-request"
import { SandboxUnverifiedError, withStageProcessPermission, killOwnedProcessTree, runHostCommand, runNodeScript, type HostCommandRunner } from "./process"
import { ConcurrencyVersionError, updateTaskStateWithVersion } from "./repository"
import { captureProfileSnapshot, type ProfileSnapshot, type ProfileSnapshotItem } from "./roles"
import type { PolicySnapshot } from "./policy"
import {
  detectGraph,
  updateGraphBeforePlanning,
  graphPromptLines,
  isGraphStage,
  type GraphFs,
  type GraphInfo,
} from "./graphify"
import { resolveTaskScope, filterSkillsByScope } from "./skill-scope"
import { cliReportsSkillLoad, loadDefaultSkillRegistry, validateStageSkills, type SkillIssue, type ResolvedSkill, type SkillRegistryEntry } from "./skills"
import { assertValidTaskTransition } from "./state-machine"
import { type ErrorKind, type TaskState } from "./types"
import {
  browserQaPassed,
  fixCyclesUsed,
  MAX_FIX_CYCLES,
  MAX_REVIEW_FIX_CYCLES,
  readBrowserReport,
  readTestReport,
  verificationPassed,
} from "./verification"
import { ensureTaskWorktree } from "./worktrees"
import { prepareWorktree } from "./worktree-setup"
import { resolveWorkflowStages, type WorkflowSnapshot } from "./workflows"
import {
  classifyChangedFiles,
  parseTypeTags,
  planReworkStages,
  REWORK_FLAGS,
  stageNeededByFlags,
  type ReworkFlag,
} from "./rework-classify"
import { scanUiImporters } from "./rework-imports"
import {
  decideFinalReviewMode,
  formatCallSitesMarkdown,
  parseReworkFilesJson,
  type CallSiteGroup,
} from "./review-delta"
import {
  findNpmCli,
  formatVerificationOutput,
  VERIFICATION_SCRIPT_TIMEOUT_MS,
  type ScriptCheckResult,
} from "./verification-output"

import {
  createVerificationReceipt, classifyRequiredReceipts, requiredReceiptsPassed,
  verifyRegisteredReceipts, writeScriptedVerificationArtifacts,
  type ReceiptBinding, type VerificationReceipt,
} from "./verification-receipts"
import {
  createHookExecutionStore,
  isUnknownSideEffectError,
  runAfterTaskHook,
  runBeforeHandoffHook,
  runBeforeRiskyActionHook,
  runBeforeStageHook,
  runBeforeTaskHook,
  runBeforeVerificationHook,
  runOnErrorHook,
  safeHookDir,
  type HookExecutionContext,
  type HookExecutionStore,
  type HookPolicyOverrides,
  type PipelineHookOverrides,
} from "./lifecycle-hooks"

export type SelectiveRerunMode = "off" | "shadow" | "on"

const REWORK_DIFF_MAX_BYTES = 200 * 1024
const REWORK_CONTEXT_STAGES = new Set<ExecutionStage>(["verification", "security", "browser-qa", "final-review"])
const TREE_HASH_RE = /^[0-9a-f]{40,64}$/i

function resolveSelectiveRerunMode(override?: SelectiveRerunMode): SelectiveRerunMode {
  const raw = override ?? process.env.AI_OFFICE_SELECTIVE_RERUN
  if (raw === "off" || raw === "shadow" || raw === "on") return raw
  return "shadow"
}

function buildActiveReworkChain(stages: readonly ExecutionStage[], plannedRun: readonly ExecutionStage[]): ExecutionStage[] {
  const implIdx = stages.indexOf("implementation")
  const prefix = implIdx >= 0 ? stages.slice(0, implIdx + 1) : []
  const reviewIdx = stages.indexOf("final-review")
  const gitIdx = stages.indexOf("git")
  const afterWindowIdx = reviewIdx >= 0 ? reviewIdx + 1 : gitIdx >= 0 ? gitIdx : stages.length
  return [...prefix, ...plannedRun, ...stages.slice(afterWindowIdx)]
}

function truncateDiffUtf8(diff: string, maxBytes = REWORK_DIFF_MAX_BYTES): string {
  const buf = Buffer.from(diff, "utf8")
  if (buf.length <= maxBytes) return diff
  const sliced = buf.subarray(0, maxBytes).toString("utf8").replace(/\uFFFD$/, "")
  return `${sliced}\n\n[truncated: diff exceeded 200 KB (${buf.length} bytes total); run git diff in the worktree to inspect the remainder]\n`
}

/** No sandbox yet, so a CLI session cannot be resumed: an interrupted stage restarts with a new agent run (D4). */
export const RESUME_MODE = "restart-stage" as const

const ACTOR = "system:worker:pipeline"
const STAGE_STATE: Record<ExecutionStage, TaskState> = {
  implementation: "RUNNING",
  verification: "VERIFYING",
  security: "VERIFYING",
  "browser-qa": "VERIFYING",
  git: "REVIEWING",
  "final-review": "REVIEWING",
}
export const DEFAULT_ROLE: Record<string, string | undefined> = {
  implementation: "developer",
  verification: "qa-engineer",
  security: "auditor",
  "browser-qa": "browser-qa-engineer",
  "final-review": "release-reviewer",
  "ui-design": "ui-designer",
  "ux-research": "ux-researcher",
  wireframe: "ui-designer",
  "design-system": "design-system-engineer",
}
const KNOWN_PLANNING_DESIGN_STAGES = new Set([
  "requirements",
  "planning",
  "architecture",
  "ui-design",
  "ux-research",
  "wireframe",
  "design-system",
  "design-validation",
])
const RELEASE_STAGES = new Set([
  "deployment",
])
const FORWARD: TaskState[] = ["RUNNING", "VERIFYING", "REVIEWING", "COMPLETED"]

function formatGitReport(report: CommitTaskReport): string {
  const lines: string[] = ["# Báo cáo Git", ""]

  if (report.scope) lines.push(`Scope mode: ${report.scope.mode}; enforcement: ${report.scope.enforcement}`, "")
  lines.push("## File đã ignore")
  if (report.ignored.length === 0) {
    lines.push("- Không có")
  } else {
    for (const item of report.ignored) {
      lines.push(`- \`${item.file}\` (lớp ${item.layer}, pattern: \`${item.pattern}\`)`)
    }
  }
  lines.push("")

  lines.push("## File ngoài plan")
  if (report.outsidePlan.length === 0) {
    lines.push("- Không có")
  } else {
    for (const file of report.outsidePlan) {
      lines.push(`- \`${file}\``)
    }
  }
  lines.push("")

  lines.push("## File chưa commit")
  if (report.held.length === 0) {
    lines.push("- Không có")
  } else {
    for (const item of report.held) {
      lines.push(`- \`${item.file}\` (${item.reason})`)
    }
  }
  lines.push("")

  lines.push("## File đã xóa")
  if (report.deleted.length === 0) {
    lines.push("- Không có")
  } else {
    for (const file of report.deleted) {
      lines.push(`- \`${file}\``)
    }
  }
  lines.push("")

  return lines.join("\n")
}

type Control = "PAUSE_REQUESTED" | "CANCEL_REQUESTED"
const isControl = (s: string): s is Control => s === "PAUSE_REQUESTED" || s === "CANCEL_REQUESTED"

class ControlInterrupt extends Error {
  /** Set by executeStage so the interrupted agent run is not left "running". */
  agentRunId: string | null = null
  constructor(public readonly control: Control) {
    super(`Task has ${control}`)
  }
}

export interface PipelineOptions {
  taskRunId: string
  runner: StageRunner
  artifactsRoot: string
  worktreesRoot: string
  signal: AbortSignal
  resolveStages?: (snapshot: ProfileSnapshot) => ExecutionStage[]
}

export interface PipelineDeps {
  run?: HostCommandRunner
  runNodeScript?: typeof runNodeScript
  ensureWorktree?: typeof ensureTaskWorktree
  ensureIntegrationWorktree?: typeof ensureIntegrationWorktree
  integrateTask?: typeof integrateTask
  deployProject?: typeof deployProject
  deploymentSkipReason?: typeof deploymentSkipReason
  /** Installs dependencies in the worktree when missing (retries after a failed first try); tests inject a no-op. */
  prepareWorktree?: typeof prepareWorktree
  commit?: typeof commitTaskBranch
  checkFileScope?: typeof checkTaskFileScope
  heartbeatMs?: number
  stageTimeoutMs?: number
  /** How long to wait for the runner to exit after abort before treating the kill as failed. */
  abortGraceMs?: number
  /** Skill re-validation before each stage; defaults to the registry + hash check. Tests inject it. */
  validateSkills?: (input: {
    stage: ExecutionStage
    cli: "claude" | "agy" | "codex"
    skills: string[]
  }) => Promise<{ ok: true; resolved: ResolvedSkill[] } | { ok: false; issues: SkillIssue[] }>
  skillRegistry?: (Pick<SkillRegistryEntry, "id" | "appliesTo"> & Partial<Pick<SkillRegistryEntry, "description">>)[]
  detectGraph?: (mainRepoDir: string, fsDeps?: GraphFs) => GraphInfo
  updateGraph?: typeof updateGraphBeforePlanning
  provisionProjectDb?: typeof provisionProjectDb
  syncDevDb?: typeof syncDevDb
  writeEnvFiles?: typeof writeEnvFiles
  storageRoot?: string
  selectiveRerunMode?: SelectiveRerunMode
  memoryMode?: MemoryMode
  memoryFs?: MemoryFs
  recordCandidate?: (c: MemoryCandidate) => Promise<void>
  hooks?: PipelineHookOverrides
  hookPolicies?: HookPolicyOverrides
  hookStore?: HookExecutionStore
}

type Decision =
  | { kind: "next" }
  | { kind: "loop"; reason: string }
  /** retryStage: where a manual retry resumes, when that is not the stage that ended the task. */
  | { kind: "fail"; errorKind: ErrorKind; reason: string; retryStage?: ExecutionStage; input?: InputRequest }

type StageStep = { done: true; state: TaskState } | { done: false; next: ExecutionStage | undefined }

export async function runTaskPipeline(
  db: PrismaClient,
  opts: PipelineOptions,
  deps: PipelineDeps = {}
): Promise<{ finalState: TaskState }> {
  const rawRun = deps.run ?? runHostCommand
  const rawRunScript = deps.runNodeScript ?? runNodeScript
  // All platform subprocesses, including injected runners, pass the same authorization seam.
  let platformStage = "setup"
  const run: HostCommandRunner = async (binary, args, options) => {
    const guard = permissionGuard(binary === "docker" ? (platformStage === "deployment" ? "deploy" : "database") : "git",
      `platform.${binary}`, `${binary}:${options.cwd}`, `platform:${platformStage}`)
    await checkProcessPermission(guard, { command: binary, args, cwd: options.cwd, input: options.input, env: options.env })
    return rawRun(binary, args, { ...options, permissionGuard: guard })
  }
  const runScript: typeof runNodeScript = async (script, args, options) => {
    const guard = permissionGuard("script", "platform.script", script, activeAgentStage ?? `platform:${platformStage}`)
    await checkProcessPermission(guard, { command: process.execPath, args: [script, ...args], cwd: options.cwd, env: options.env })
    return rawRunScript(script, args, { ...options, permissionGuard: guard })
  }
  let activeAgentStage: string | undefined
  let activeAgentRunId: string | undefined
  const ensureWorktree = deps.ensureWorktree ?? ensureTaskWorktree
  const rawPrepare = deps.prepareWorktree ?? prepareWorktree
  const prepare: typeof prepareWorktree = async (cwd, signal) => {
    await checkAction(`platform:${platformStage}`, { capability: "script", action: "platform.prepare", target: cwd,
      command: "prepare-worktree", args: [], cwd }, `platform.prepare.${platformStage}`)
    return rawPrepare(cwd, signal)
  }
  const commit = deps.commit ?? commitTaskBranch
  const provisionDb = deps.provisionProjectDb ?? provisionProjectDb
  const rawSyncDb = deps.syncDevDb ?? syncDevDb
  const syncDb: typeof syncDevDb = async (input) => {
    await checkAction(`platform:${platformStage}`, { capability: "database", action: "platform.database-sync", target: input.db.key,
      command: "sync-database", args: [input.appDirInMain, JSON.stringify(input.approvedMigrations ?? [])], cwd: input.appDirInMain }, "platform.database-sync")
    return rawSyncDb(input)
  }
  const writeEnv = deps.writeEnvFiles ?? writeEnvFiles
  const storageRoot =
    deps.storageRoot ??
    (process.env.CLAUDE_STORAGE_LOCAL
      ? path.join(process.env.CLAUDE_STORAGE_LOCAL, "ai-office")
      : DEFAULT_ARTIFACTS_ROOT)
  const heartbeatMs = deps.heartbeatMs ?? 5_000
  const stageTimeoutMs = deps.stageTimeoutMs ?? 30 * 60_000
  const abortGraceMs = deps.abortGraceMs ?? 10_000
  const selectiveRerunMode = resolveSelectiveRerunMode(deps.selectiveRerunMode)
  const memoryMode = resolveMemoryMode(deps.memoryMode)
  const memoryFs = deps.memoryFs ?? nodeMemoryFs
  const validateSkills =
    deps.validateSkills ??
    (async ({ cli, skills }) => {
      if (skills.length === 0) return { ok: true as const, resolved: [] }
      const { registry, repoRoot, pluginRoot } = await loadDefaultSkillRegistry()
      return validateStageSkills({ skills, cli, registry, repoRoot, pluginRoot })
    })

  let cachedRegistry = deps.skillRegistry
  const getSkillRegistry = async () => {
    if (!cachedRegistry) {
      cachedRegistry = (await loadDefaultSkillRegistry()).registry
    }
    return cachedRegistry
  }

  const taskRun = await db.aiOfficeTaskRun.findUniqueOrThrow({ where: { id: opts.taskRunId } })
  const taskId = taskRun.taskId
  const task0 = await db.aiOfficeTask.findUniqueOrThrow({ where: { id: taskId } })
  const project = await db.aiOfficeProject.findUniqueOrThrow({ where: { id: task0.projectId } })
  const projectId = project.id
  const detect = deps.detectGraph ?? detectGraph
  let graphInfo = detect(project.repoRoot)
  // Request text, plan file paths and dependency tasks, so a stage works from the plan and not only the title. Best effort: a lookup failure must not block the run.
  async function scopedArtifact(source: string, contextDir: string, target = path.basename(source)) {
    try {
      const { content } = await readArtifact(path.dirname(source), path.basename(source))
      return (await writeArtifactAtomic(contextDir, target, content)).path
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return null
      throw error
    }
  }

  const planContextLines = async (stage: ExecutionStage, contextDir?: string): Promise<string[]> => {
    const stageContext = execution?.stageContext?.[stage]
    try {
      const plan = await db.aiOfficePlan.findUnique({ where: { id: task0.planId }, include: { request: true } })
      const deps = stage === "implementation" ? await db.aiOfficeTaskDependency.findMany({ where: { taskId }, include: { dependsOnTask: true } }) : []
      const lines: string[] = []
      if (plan?.request && stage === "implementation" && !stageContext) lines.push(`Request: ${plan.request.title}
${plan.request.body ?? ""}`.trim())
      const planDir = plan ? plan.artifactDir ?? getPlanArtifactDir(project.key, plan.planVersion, opts.artifactsRoot) : null
      if (planDir) {
        const names = stageContext?.documents ?? (stage === "implementation"
          ? ["requirements.md", "plan.md", "architecture.md", ...(task0.requiresUi ?? plan?.request?.requiresUi
            ? ["system-design.md", "ux-spec.md", "component-spec.md", "design-spec.md"] : [])]
          // The reviewer needs the acceptance criteria; missing files are filtered out below.
          : stage === "final-review" ? ["requirements.md", "acceptance.md", "plan.md"] : [])
        const files = (await Promise.all(names.map(async (name) => {
          const source = path.join(planDir, name)
          if (stageContext) {
            const artifact = await db.aiOfficeArtifact.findFirst({
              where: { planId: task0.planId, path: source }, select: { sha256: true },
            })
            if (!artifact) throw new Error(`Plan document is not registered: ${name}`)
            const document = await readArtifact(planDir, name, artifact.sha256)
            return contextDir ? (await writeArtifactAtomic(contextDir, name, document.content)).path : source
          }
          if (contextDir) return scopedArtifact(source, contextDir)
          return fsp.access(source).then(() => source, () => null)
        }))).filter(Boolean)
        if (files.length) lines.push(`Plan: read ${files.join(", ")} before you start.`)
        const source = briefPath(planDir, task0.key)
        const brief = contextDir ? await scopedArtifact(source, contextDir) : source
        if (brief && (contextDir || await fsp.access(brief).then(() => true, () => false))) lines.push(`Task brief: ${brief}`)
      }
      if (stage === "implementation" && deps.length) {
        const reports = await Promise.all(deps.map(async ({ dependsOnTask }) => {
          const source = planDir ? reportPath(planDir, dependsOnTask.key) : null
          const report = source && contextDir ? await scopedArtifact(source, contextDir) : source
          return `- ${dependsOnTask.key}: ${dependsOnTask.title}${report ? ` (report: ${report})` : ""}`
        }))
        lines.push(["Depends on (already done):", ...reports].join("\n"))
      }
      return lines
    } catch (error) {
      if (stageContext) throw error
      return []
    }
  }
  const readTask = () => db.aiOfficeTask.findUniqueOrThrow({ where: { id: taskId } })

  let snapshot = taskRun.profileSnapshot as unknown as ProfileSnapshot | null
  if (!snapshot || !Array.isArray(snapshot.profiles)) snapshot = await captureProfileSnapshot(db, projectId)
  const profiles = snapshot.profiles

  const policySnapshot = taskRun.policySnapshot as Record<string, unknown> | null
  const execution = policySnapshot?.execution as TaskPlanItem | undefined
  let fileScopePolicy = policySnapshot?.fileScopePolicy as FileScopePolicy | undefined
  let effectiveAllowedFiles = fileScopePolicy?.allowedFiles ?? execution?.allowedFiles ?? []
  const permissionSnapshots = policySnapshot?.permissionSnapshots as Record<string, PermissionSnapshot> | null | undefined
  function permissionGuard(capability: Capability, action: string, target: string, key: string): PermissionGuard | undefined {
    if (!permissionSnapshots) return undefined // explicit legacy compatibility, not native isolation
    const snapshot = permissionSnapshots[key]
    if (!snapshot || snapshot.identity.projectId !== projectId || snapshot.identity.taskId !== taskId) {
      throw new PermissionDeniedError(`missing or mismatched permission snapshot: ${key}`)
    }
    return { snapshot, action: { capability, action, target }, readCurrent: () => loadPermissionState(db, projectId, taskId) }
  }
  let riskyActionSeq = 0
  async function checkAction(key: string, action: PlatformAction, actionId?: string) {
    const guard = permissionGuard(action.capability, action.action, action.target, key)
    if (!guard && runContext.mode === "off" && !deps.hooks?.beforeRiskyAction) return undefined
    // Omit opts.signal so an already-aborted pipeline signal does not convert into a blocked PermissionDeniedError;
    // checkStageArtifacts("post") still verifies grants before returning the task's current state.
    const { result, permissionSnapshot } = await runBeforeRiskyActionHook({ ...hookCtx(), signal: undefined }, {
      identity: {
        projectId,
        taskId,
        taskRunId: opts.taskRunId,
        agentRunId: activeAgentRunId ?? null,
        stage: activeAgentStage ?? platformStage,
      },
      actionId: actionId ?? `${action.action}#${++riskyActionSeq}`,
      action,
      guard,
    })
    if (result.status !== "pass") {
      throw new PermissionDeniedError(result.reason ?? `${action.action} blocked (${result.reasonCode})`)
    }
    return permissionSnapshot
  }

  // Legacy runs remain readable and unverified; rollout changes never upgrade an active run.
  let runContext: RunContext = (policySnapshot?.runContext as RunContext | undefined) ?? await captureRunContext({
    mode: "off", rulesDir: "", projectId, taskId, stages: [], metadata: { allowedFiles: execution?.allowedFiles },
  })
  let frozenMemoryEnvelope: HandoffMemoryEnvelope | undefined =
    memoryMode === "on" && runContext.memoryManifest && runContext.memoryDigest
      ? toHandoffMemoryEnvelope({ manifest: runContext.memoryManifest, memoryDigest: runContext.memoryDigest })
      : undefined
  const workflowSnapshot = policySnapshot?.workflow as WorkflowSnapshot | undefined
  // Absent on runs started before per-role rules existed; those run without rule text as before.
  const rolePolicies = policySnapshot?.rolePolicies as Record<string, PolicySnapshot> | undefined

  const taskPlan = await db.aiOfficePlan.findUnique({
    where: { id: task0.planId },
    include: { request: true },
  })
  const requiresUi = Boolean(task0.requiresUi ?? taskPlan?.request?.requiresUi)
  const scope = resolveTaskScope({ requiresUi, execution })

  const ev = (tx: PrismaTransactionClient, type: string, payload: Record<string, unknown>) =>
    recordEvent(tx, { projectId, taskId, runId: opts.taskRunId, type, payload })

  const hookStore = deps.hookStore ?? createHookExecutionStore()
  const hookCtx = (signalOverride?: AbortSignal): HookExecutionContext => ({
    store: hookStore,
    overrides: deps.hooks,
    policyOverrides: deps.hookPolicies,
    db,
    recordHookEvent: async (payload) => {
      await db.$transaction((tx) => ev(tx, "hook.executed", payload)).catch(() => undefined)
    },
    signal: signalOverride ?? opts.signal,
  })
  let integrationStatus: "not_run" | "integrated" | "failed" = "not_run"
  let deploymentStatus: "not_run" | "deployed" | "skipped" | "failed" = "not_run"
  let terminalReason: string | undefined

  async function captureTaskCandidates(agentRuns: Array<{ id: string; stage: string }>): Promise<void> {
    if (memoryMode !== "on") return
    const hasRecordedEvent = async (pid: string, type: string, idempotencyKey: string): Promise<boolean> => {
      if (typeof db.aiOfficeEvent?.findFirst === "function") {
        const found = await db.aiOfficeEvent.findFirst({
          where: { projectId: pid, type, payload: { path: ["idempotencyKey"], equals: idempotencyKey } },
          select: { id: true },
        })
        return found !== null
      }
      const rows = await db.aiOfficeEvent.findMany({ where: { projectId: pid, type } }).catch(() => [])
      return rows.some((r) => (r.payload as Record<string, unknown> | null)?.idempotencyKey === idempotencyKey)
    }
    const reviewDeps: ReviewDeps = {
      baseDir: opts.artifactsRoot,
      now: () => new Date(),
      resolveProject: async (pid) =>
        pid === project.id ? { id: project.id, key: project.key, repoRoot: project.repoRoot } : null,
      loadMemory: (proj) => loadProjectMemory({ project: proj, sourceCommit: "working-tree", fs: memoryFs }),
      emitEvent: async (pid, type, payload) => {
        const idempotencyKey = typeof payload.idempotencyKey === "string" ? payload.idempotencyKey : null
        if (idempotencyKey && (await hasRecordedEvent(pid, type, idempotencyKey))) return
        await db.$transaction((tx) => ev(tx, type, payload))
      },
      hasEvent: hasRecordedEvent,
      fs: {
        async readFile(root, rel) {
          const target = assertSafeArtifactPath(root, rel)
          await assertNoSymlinks(target, root)
          try {
            return await fsp.readFile(target, "utf8")
          } catch (error) {
            if ((error as NodeJS.ErrnoException).code === "ENOENT") return null
            throw error
          }
        },
        async list(root, rel) {
          const target = assertSafeArtifactPath(root, rel)
          await assertNoSymlinks(target, root)
          try {
            return await fsp.readdir(target)
          } catch (error) {
            if ((error as NodeJS.ErrnoException).code === "ENOENT") return []
            throw error
          }
        },
      },
    }
    const recordCandidate = deps.recordCandidate ?? (async (candidate: MemoryCandidate) => {
      await recordMemoryCandidate(candidate, reviewDeps)
    })
    for (const ar of agentRuns) {
      try {
        const runDir = assertSafeArtifactPath(opts.artifactsRoot, `${taskId}/${ar.id}`)
        const outputDir = assertSafeArtifactPath(opts.artifactsRoot, `${taskId}/${ar.id}/out`)
        let artifactText: string | null = null
        for (const candidateDir of [outputDir, runDir]) {
          try {
            artifactText = (await readArtifact(candidateDir, "memory-candidates.json")).content
            break
          } catch (err) {
            if ((err as NodeJS.ErrnoException)?.code === "ENOENT") continue
            artifactText = "{invalid"
            break
          }
        }
        await captureCandidates(
          artifactText,
          { projectId, taskId, runId: opts.taskRunId },
          { recordCandidate }
        )
      } catch {
        // Never throws and never alters the task outcome.
      }
    }
  }

  async function finalizeTerminal(finalState: TaskState, reason?: string): Promise<TaskState> {
    if (!["COMPLETED", "FAILED", "NEEDS_INPUT", "CANCELLED"].includes(finalState)) {
      return finalState
    }
    const agentRuns = await db.aiOfficeAgentRun
      .findMany({ where: { taskRunId: opts.taskRunId }, select: { id: true, stage: true } })
      .catch(() => [] as Array<{ id: string; stage: string }>)
    if (finalState === "COMPLETED" || finalState === "FAILED") {
      await captureTaskCandidates(agentRuns).catch(() => undefined)
    }
    const codeStatus =
      finalState === "COMPLETED"
        ? "succeeded"
        : finalState === "CANCELLED"
          ? "cancelled"
          : finalState === "NEEDS_INPUT"
            ? "needs_input"
            : "failed"
    await runAfterTaskHook(hookCtx(), {
      identity: { projectId, taskId, taskRunId: opts.taskRunId },
      finalState,
      codeStatus,
      integrationStatus,
      deploymentStatus,
      reason: reason ?? terminalReason,
      artifactsRoot: opts.artifactsRoot,
      agentRuns,
    }).catch(() => undefined)
    return finalState
  }

  let stages: ExecutionStage[]
  if (opts.resolveStages) {
    stages = opts.resolveStages(snapshot)
  } else if (workflowSnapshot?.stages) {
    if (!taskPlan || !taskPlan.request) {
      return { finalState: await finalizeTerminal(await failTask(null, "blocked", `plan or request not found for task '${taskId}'`)) }
    }
    const resolved = resolveWorkflowStages(workflowSnapshot, {
      requiresUi: scope.requiresUi,
      touchesBackend: scope.touchesBackend,
      // Risk routing (min_risk skips) is part of the rules upgrade: with the flag off every stage runs as before.
      risk: runContext.mode === "off" ? undefined : execution?.risk,
      releaseRequested: false,
      browserQaRequested: Boolean(task0.browserQaRequested),
    })

    // Query already recorded stage.skipped events for this taskRunId so resuming does not re-emit them
    const existingSkippedEvents = await db.aiOfficeEvent.findMany({
      where: { runId: opts.taskRunId, type: "stage.skipped" },
    })
    const alreadySkipped = new Set(
      existingSkippedEvents
        .map((e) => (e.payload && typeof e.payload === "object" ? (e.payload as Record<string, unknown>).stage : undefined))
        .filter((s): s is string => typeof s === "string")
    )

    // Emit stage.skipped for any stage skipped by when condition
    for (const r of resolved) {
      if (r.skipped && !alreadySkipped.has(r.id)) {
        await db.$transaction(async (tx) => {
          await ev(tx, "stage.skipped", { stage: r.id, reason: "when_condition_unmet" })
        })
      }
    }

    const activeExecution: ExecutionStage[] = []
    for (const r of resolved) {
      if (r.skipped) continue
      if (r.gate === "human") {
        // Human gates are satisfied via approval recorded prior to task start; bypassed in execution pipeline.
        continue
      }
      if (KNOWN_PLANNING_DESIGN_STAGES.has(r.id)) {
        // Planning and design stages run before approval/Start; skipped in execution pipeline.
        continue
      }
      if (RELEASE_STAGES.has(r.id)) {
        // Release and deployment stages are handled by the release/deploy service; bypassed in task execution pipeline.
        continue
      }
      if ((EXECUTION_STAGES as readonly string[]).includes(r.id)) {
        const stageDef = workflowSnapshot.stages.find((s) => s.id === r.id)
        const profile = profiles.find((p: ProfileSnapshotItem) => p.stage === r.id && p.enabled !== false)
        const role = profile?.role ?? stageDef?.role ?? DEFAULT_ROLE[r.id]
        if (!role && r.id !== "git") {
          return { finalState: await finalizeTerminal(await failTask(null, "blocked", `missing role for required stage '${r.id}'`, { stage: r.id })) }
        }
        activeExecution.push(r.id as ExecutionStage)
      } else {
        return { finalState: await finalizeTerminal(await failTask(null, "blocked", `unknown or unsupported stage '${r.id}' in workflow`, { stage: r.id })) }
      }
    }

    if (activeExecution.length === 0) {
      return { finalState: await finalizeTerminal(await failTask(null, "blocked", "workflow has no executable stages")) }
    }

    const existingResolvedEvents = await db.aiOfficeEvent.findMany({
      where: { runId: opts.taskRunId, type: "workflow.resolved" },
    })
    if (existingResolvedEvents.length === 0) {
      await db.$transaction(async (tx) => {
        await ev(tx, "workflow.resolved", {
          workflowId: workflowSnapshot.id,
          workflowVersion: workflowSnapshot.version,
          stages: activeExecution,
        })
      })
    }

    stages = activeExecution
  } else {
    stages = [...EXECUTION_STAGES]
  }

  /** One guarded state hop: version-checked UPDATE + event + audit (+ pg_notify inside recordEvent). */
  async function hop(tx: PrismaTransactionClient, next: TaskState, extra: Record<string, unknown> = {}) {
    const cur = await tx.aiOfficeTask.findUniqueOrThrow({ where: { id: taskId } })
    if (isControl(cur.state) && next !== "PAUSED" && next !== "CANCELLED") throw new ControlInterrupt(cur.state)
    assertValidTaskTransition(cur.state as TaskState, next)
    await updateTaskStateWithVersion(tx, { taskId, expectedVersion: cur.version, nextState: next })
    await ev(tx, "task.state_changed", { from: cur.state, to: next, ...extra })
    await recordAuditLog(tx, {
      actor: ACTOR,
      action: "task.state_changed",
      target: taskId,
      before: { state: cur.state },
      after: { state: next, runId: opts.taskRunId },
    })
  }

  /** Moves to `target`, passing through intermediate forward states (e.g. RUNNING -> VERIFYING -> REVIEWING). */
  async function moveTo(tx: PrismaTransactionClient, target: TaskState) {
    const cur = (await tx.aiOfficeTask.findUniqueOrThrow({ where: { id: taskId } })).state as TaskState
    if (cur === target) return
    const a = FORWARD.indexOf(cur)
    const b = FORWARD.indexOf(target)
    if (a >= 0 && b > a) for (const mid of FORWARD.slice(a + 1, b)) await hop(tx, mid)
    await hop(tx, target)
  }

  async function failTask(
    agentRunId: string | null,
    errorKind: ErrorKind,
    reason: string,
    ctx: { stage?: string; role?: string; cli?: string; input?: InputRequest } = {}
  ): Promise<TaskState> {
    terminalReason = reason
    const { input, ...restCtx } = ctx
    let inputMeta: { inputKind: InputRequest["kind"]; itemLabels: string[]; htmlPath: string } | null = null
    if (input) {
      const { htmlPath } = await writeInputRequestArtifact({
        artifactsRoot: opts.artifactsRoot,
        taskId,
        taskKey: task0.key,
        taskTitle: task0.title,
        stage: restCtx.stage ?? "preflight",
        request: input,
      })
      const itemLabels =
        input.kind === "missing_env"
          ? input.items.map((item) => item.key)
          : input.items.map((item) => item.label)
      inputMeta = { inputKind: input.kind, itemLabels, htmlPath }
    }

    const to: TaskState = inputMeta ? "NEEDS_INPUT" : "FAILED"
    await db.$transaction(async (tx) => {
      const cur = await tx.aiOfficeTask.findUniqueOrThrow({ where: { id: taskId } })
      if (cur.state === "QUEUED") {
        await hop(tx, "RUNNING")
      }
      const base = { ...restCtx, agentRunId, errorKind, reason: redactSecrets(reason).slice(0, 500) }
      if (agentRunId) {
        await tx.aiOfficeAgentRun.update({
          where: { id: agentRunId },
          data: { status: "failed", errorKind, endedAt: new Date() },
        })
        await ev(tx, "run.failed", base)
      }
      await tx.aiOfficeTaskRun.update({ where: { id: opts.taskRunId }, data: { status: "failed", endedAt: new Date() } })
      await hop(tx, to)
      if (inputMeta) {
        await ev(tx, "task.needs_input", { ...base, ...inputMeta })
      } else {
        await ev(tx, "task.failed", base)
      }
    })
    return to
  }

  async function handleControl(control: Control, agentRunId: string | null, killed?: string): Promise<TaskState> {
    const kill = agentRunId ? (killed ?? (await killOwnedProcessTree(db, agentRunId))) : "not_running"
    if (kill === "kill_failed") {
      // The process may still be alive: leave the request pending and the run "running" so the reaper retries.
      await db.$transaction((tx) => ev(tx, "agent.progress", { agentRunId, killFailed: true, control }))
      await runOnErrorHook(hookCtx(), {
        identity: { projectId, taskId, taskRunId: opts.taskRunId, agentRunId, stage: activeAgentStage ?? platformStage },
        error: new Error(`Control ${control} process kill failed`),
        controlState: control,
        killResult: kill,
      }).catch(() => undefined)
      return control
    }
    const pausing = control === "PAUSE_REQUESTED"
    await db.$transaction(async (tx) => {
      if (agentRunId)
        await tx.aiOfficeAgentRun.update({
          where: { id: agentRunId },
          data: { status: pausing ? "paused" : "cancelled", endedAt: new Date() },
        })
      if (!pausing)
        await tx.aiOfficeTaskRun.update({ where: { id: opts.taskRunId }, data: { status: "cancelled", endedAt: new Date() } })
      await hop(tx, pausing ? "PAUSED" : "CANCELLED")
      await ev(tx, pausing ? "task.paused" : "task.cancelled", { agentRunId, resumeMode: RESUME_MODE })
    })
    return pausing ? "PAUSED" : "CANCELLED"
  }

  let activeStages: ExecutionStage[] = [...stages]

  async function readReport(agentRunId: string, file: string, maxChars = 8000): Promise<string> {
    try {
      const dir = assertSafeArtifactPath(opts.artifactsRoot, `${taskId}/${agentRunId}/out`)
      const text = redactSecrets((await readArtifact(dir, file)).content)
      return maxChars > 0 ? text.slice(0, maxChars) : text
    } catch {
      return ""
    }
  }

  function reportFileForStage(stageName: string | undefined): string | null {
    if (stageName === "verification") return "test-report.json"
    if (stageName === "browser-qa") return "browser-report.json"
    if (stageName === "final-review") return "final-review.md"
    return null
  }

  async function loopContextFor(): Promise<{ bug: string; fullReport: string; failedStage: ExecutionStage | null }> {
    const prev = await db.aiOfficeAgentRun.findFirst({
      where: { taskRunId: opts.taskRunId, status: "succeeded" },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    })
    // git loops do not create an agentRun row, so check if the latest git event failed after prev.
    let gitLooped = false
    try {
      const runEvents = await db.aiOfficeEvent.findMany({
        where: { runId: opts.taskRunId, type: { in: ["run.completed", "run.failed"] } },
        orderBy: { id: "asc" },
      })
      const lastRunEv = runEvents[runEvents.length - 1]
      const lastPayload = lastRunEv?.payload as Record<string, unknown> | null | undefined
      if (lastRunEv?.type === "run.failed" && lastPayload?.stage === "git") {
        gitLooped = true
      }
    } catch {
      // ignore if event lookup fails
    }
    if (gitLooped) {
      return { bug: "", fullReport: "", failedStage: "git" }
    }
    const file = reportFileForStage(prev?.stage)
    if (prev && file) {
      const fullReport = await readReport(prev.id, file, 65_536)
      return { bug: fullReport.slice(0, 8000), fullReport, failedStage: prev.stage as ExecutionStage }
    }
    if (prev && (EXECUTION_STAGES as readonly string[]).includes(prev.stage) && prev.stage !== "implementation") {
      return { bug: "", fullReport: "", failedStage: prev.stage as ExecutionStage }
    }
    // A manual retry starts a new task run with no accepted stage yet: carry over the feedback that still stands from the failed run.
    const source = (policySnapshot?.retryCheckpoint as { sourceRunId?: string } | undefined)?.sourceRunId
    if (!prev && source) {
      const last = await db.aiOfficeAgentRun.findFirst({
        where: { taskRunId: source, status: "succeeded", stage: { in: ["verification", "browser-qa", "final-review"] } },
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      })
      const lastFile = reportFileForStage(last?.stage)
      if (last && lastFile) {
        const fullReport = await readReport(last.id, lastFile, 65_536)
        // A passing report is not a bug report.
        const stands = last.stage === "final-review" ? /^\s*Verdict:\s*changes\s*$/im.test(fullReport) : /"failed"\s*:\s*[1-9]/.test(fullReport)
        return stands
          ? { bug: fullReport.slice(0, 8000), fullReport, failedStage: last.stage as ExecutionStage }
          : { bug: "", fullReport: "", failedStage: null }
      }
    }
    return { bug: "", fullReport: "", failedStage: null }
  }

  async function recoverActiveReworkStages(): Promise<ExecutionStage[] | null> {
    if (selectiveRerunMode !== "on") return null
    try {
      const rows = await db.aiOfficeEvent.findMany({
        where: { runId: opts.taskRunId, type: { in: ["run.completed", "rework.planned"] } },
        orderBy: { id: "asc" },
      })
      let lastImplCompletedIdx = -1
      for (let i = rows.length - 1; i >= 0; i--) {
        const payload = rows[i]?.payload as Record<string, unknown> | null | undefined
        if (rows[i]?.type === "run.completed" && payload?.stage === "implementation") {
          lastImplCompletedIdx = i
          break
        }
      }
      if (lastImplCompletedIdx < 0) return null
      for (let i = rows.length - 1; i > lastImplCompletedIdx; i--) {
        if (rows[i]?.type !== "rework.planned") continue
        const payload = rows[i]?.payload as Record<string, unknown> | null | undefined
        if (payload?.mode !== "on" || !Array.isArray(payload.run)) return null
        const valid = payload.run.filter(
          (s): s is ExecutionStage =>
            typeof s === "string" &&
            (EXECUTION_STAGES as readonly string[]).includes(s) &&
            stages.includes(s as ExecutionStage)
        )
        if (valid.length !== payload.run.length) return null
        if (wt.path) {
          const currentTree = await snapshotWorktreeTree(wt.path)
          const currentHead = await readHeadCommit(wt.path)
          const latestImpl = await db.aiOfficeAgentRun.findFirst({
            where: { taskRunId: opts.taskRunId, stage: "implementation", status: "succeeded" },
            orderBy: [{ createdAt: "desc" }, { id: "desc" }],
            select: { id: true },
          })
          if (latestImpl && (currentTree || currentHead)) {
            const implDir = assertSafeArtifactPath(opts.artifactsRoot, `${taskId}/${latestImpl.id}`)
            try {
              const filesRaw = (await readArtifact(implDir, "rework-files.json")).content
              const parsed = JSON.parse(filesRaw) as { outputTreeHash?: string | null; baseCommit?: string | null }
              if (currentTree && parsed.outputTreeHash && parsed.outputTreeHash !== currentTree) return null
              if (currentHead && parsed.baseCommit && parsed.baseCommit !== currentHead) return null
            } catch {
              // No rework-files.json (e.g. non-fix run) -> check canonical manifest if present.
            }
            if (runContext.mode === "on") {
              const check = await verifyCanonicalHandoffOnDisk({
                manifestDir: implDir,
                expected: {
                  projectId,
                  taskId,
                  taskRunId: opts.taskRunId,
                  agentRunId: latestImpl.id,
                  fromStage: "implementation",
                  ...(currentTree ? { outputTreeHash: currentTree } : {}),
                  ...(currentHead ? { baseCommit: currentHead } : {}),
                  ...(runContext.memoryDigest ? { memoryDigest: runContext.memoryDigest } : {}),
                },
              })
              if (!check.ok) return null
            }
          }
        }
        return buildActiveReworkChain(stages, valid)
      }
      return null
    } catch {
      return null
    }
  }

  /** Where to continue, from the last accepted stage and the task state (state moves are atomic with stage completion). */
  async function startStage(state: string): Promise<ExecutionStage | undefined> {
    const last = await db.aiOfficeAgentRun.findFirst({
      where: { taskRunId: opts.taskRunId, status: "succeeded" },
      orderBy: { createdAt: "desc" },
    })
    // RUNNING after a completed stage only happens through a fix loop (or a resumed implementation).
    if (!last) {
      activeStages = [...stages]
      const checkpoint = policySnapshot?.retryCheckpoint as { stage?: ExecutionStage } | undefined
      if (checkpoint?.stage) {
        if (!stages.includes(checkpoint.stage)) throw new Error("Retry stage is absent from the current workflow")
        return checkpoint.stage
      }
      return stages[0]
    }
    if (state === "RUNNING") {
      activeStages = [...stages]
      return stages[0]
    }
    const recovered = await recoverActiveReworkStages()
    if (recovered && recovered.includes(last.stage as ExecutionStage)) {
      activeStages = recovered
      return activeStages[activeStages.indexOf(last.stage as ExecutionStage) + 1]
    }
    activeStages = [...stages]
    if (state === "REVIEWING" && stages.includes("final-review") && last.stage !== "final-review" && last.stage !== "git") {
      return "final-review"
    }
    return stages[stages.indexOf(last.stage as ExecutionStage) + 1]
  }

  async function loopOrFail(reason: string): Promise<Decision> {
    // MAX_FIX_CYCLES counts every implementation re-run, whether triggered by tests or by final review.
    return (await fixCyclesUsed(db, opts.taskRunId)) < MAX_FIX_CYCLES
      ? { kind: "loop", reason }
      : { kind: "fail", errorKind: "test_fail", reason: `fix cycles exhausted: ${reason}` }
  }

  /** Read current git HEAD commit hash, or null if unavailable. */
  async function readHeadCommit(cwd: string): Promise<string | null> {
    if (!cwd) return null
    try {
      const res = await run("git", ["rev-parse", "HEAD"], { cwd })
      const sha = res.stdout.trim()
      return res.exitCode === 0 && TREE_HASH_RE.test(sha) ? sha : null
    } catch {
      return null
    }
  }

  /** Snapshot working tree into a temporary git index without touching the real index, HEAD, or branches. */
  async function snapshotWorktreeTree(cwd: string): Promise<string | null> {
    let tmpDir: string | null = null
    try {
      tmpDir = await fsp.mkdtemp(path.join(os.tmpdir(), "ai-office-idx-"))
      const indexFile = path.join(tmpDir, "index")
      const gitOpts = { cwd, timeoutMs: 60_000, env: { GIT_INDEX_FILE: indexFile } }
      const addRes = await run("git", ["add", "-A"], gitOpts)
      if (addRes.exitCode !== 0) return null
      const treeRes = await run("git", ["write-tree"], gitOpts)
      if (treeRes.exitCode !== 0) return null
      const tree = treeRes.stdout.trim()
      return TREE_HASH_RE.test(tree) ? tree : null
    } catch {
      return null
    } finally {
      if (tmpDir) await fsp.rm(tmpDir, { recursive: true, force: true }).catch(() => undefined)
    }
  }

  async function computeWorktreeReworkDiff(
    cwd: string,
    treeBefore: string | null,
    treeAfter: string | null
  ): Promise<{ ok: boolean; changedFiles: string[]; diff: string }> {
    if (!treeBefore || !treeAfter) return { ok: false, changedFiles: [], diff: "" }
    try {
      const namesRes = await run("git", ["diff", "--name-only", "-z", "--no-renames", treeBefore, treeAfter], {
        cwd,
        timeoutMs: 60_000,
      })
      if (namesRes.exitCode !== 0) return { ok: false, changedFiles: [], diff: "" }
      const changedFiles = [...new Set(namesRes.stdout.split("\0").map((s) => s.trim()).filter(Boolean))]
      if (changedFiles.length === 0) return { ok: false, changedFiles: [], diff: "" }
      const diffRes = await run("git", ["diff", "--no-renames", treeBefore, treeAfter], {
        cwd,
        timeoutMs: 60_000,
      })
      if (diffRes.exitCode !== 0) return { ok: false, changedFiles: [], diff: "" }
      return { ok: true, changedFiles, diff: diffRes.stdout }
    } catch {
      return { ok: false, changedFiles: [], diff: "" }
    }
  }

  function nextStageInChain(stage: ExecutionStage): ExecutionStage | undefined {
    const idx = activeStages.indexOf(stage)
    return idx >= 0 ? activeStages[idx + 1] : stages[stages.indexOf(stage) + 1]
  }

  /** Shared next-stage resolver for executeStage and executeGitStage. */
  function resolveNextStage(stage: ExecutionStage, decision: Decision): ExecutionStage | undefined {
    if (decision.kind === "loop") {
      activeStages = [...stages]
      return stages[0]
    }
    return nextStageInChain(stage)
  }

  /**
   * Stages that succeeded at least once AND have not missed a change they would need: an earlier fix whose
   * stage was planned but never reached (e.g. verification failed first) still counts against that stage.
   * Any lookup failure returns an empty set, so every stage runs.
   */
  async function stagesThatSawEveryFix(currentAgentRunId: string): Promise<Set<ExecutionStage>> {
    try {
      const runs = (
        await db.aiOfficeAgentRun.findMany({
          where: { taskRunId: opts.taskRunId, status: "succeeded", id: { notIn: [currentAgentRunId] } },
          orderBy: [{ createdAt: "desc" }, { id: "desc" }],
          select: { id: true, stage: true },
        })
      ).reverse()
      const planned = await db.aiOfficeEvent.findMany({
        where: { runId: opts.taskRunId, type: { in: ["rework.planned"] } },
        orderBy: { id: "asc" },
      })
      const flagsByImplRun = new Map<string, ReworkFlag[]>()
      for (const row of planned) {
        const p = row.payload as Record<string, unknown> | null
        if (typeof p?.agentRunId === "string" && Array.isArray(p.flags)) {
          flagsByImplRun.set(p.agentRunId, p.flags.filter((f): f is ReworkFlag => (REWORK_FLAGS as readonly string[]).includes(f as string)))
        }
      }
      const seen = new Set<ExecutionStage>()
      for (const stage of stages) {
        if (stage === "implementation") continue
        const lastOk = runs.map((r) => r.stage).lastIndexOf(stage)
        if (lastOk < 0) continue
        const missed = new Set<ReworkFlag>()
        for (const r of runs.slice(lastOk + 1)) {
          if (r.stage !== "implementation") continue
          // A fix without a recorded plan is unknown: assume it needs everything.
          for (const f of flagsByImplRun.get(r.id) ?? REWORK_FLAGS) missed.add(f)
        }
        if (!stageNeededByFlags(stage, missed)) seen.add(stage)
      }
      return seen
    } catch {
      return new Set()
    }
  }

  async function planReworkAfterImplementation(input: {
    agentRunId: string
    implRunDir: string
    failedStage: ExecutionStage | null
    reportText: string
    snapshotBefore: string | null
    snapshotAfter: string | null
  }): Promise<Record<string, unknown>> {
    const diffResult = await computeWorktreeReworkDiff(wt.path, input.snapshotBefore, input.snapshotAfter)
    const succeededOnce = await stagesThatSawEveryFix(input.agentRunId)
    const tagFlags = parseTypeTags(input.reportText)
    let flags: Set<ReworkFlag>
    let perFile: Record<string, ReworkFlag[]> = {}

    if (!diffResult.ok) {
      flags = new Set<ReworkFlag>(REWORK_FLAGS)
    } else {
      const importScan = await scanUiImporters(projectPath, { baseDir: wt.path })
      const classified = classifyChangedFiles(diffResult.changedFiles, { uiImporters: importScan.uiImporters })
      flags = new Set<ReworkFlag>([...classified.flags, ...tagFlags])
      perFile = classified.perFile
    }

    const plan = planReworkStages({
      stages,
      failedStage: input.failedStage,
      flags,
      succeededOnce,
      changedFiles: diffResult.changedFiles,
    })

    const payload = {
      mode: selectiveRerunMode,
      agentRunId: input.agentRunId,
      failedStage: input.failedStage,
      flags: REWORK_FLAGS.filter((f) => flags.has(f)),
      tagFlags: REWORK_FLAGS.filter((f) => tagFlags.has(f)),
      changedFiles: diffResult.changedFiles.slice(0, 50),
      run: plan.run,
      skipped: plan.skipped,
    }

    if (selectiveRerunMode === "on") {
      if (diffResult.ok) {
        const baseCommit = await readHeadCommit(wt.path)
        await writeArtifactAtomic(input.implRunDir, "rework.diff", truncateDiffUtf8(diffResult.diff))
        await writeArtifactAtomic(
          input.implRunDir,
          "rework-files.json",
          JSON.stringify(
            {
              changedFiles: diffResult.changedFiles,
              flags: payload.flags,
              perFile,
              failedStage: input.failedStage,
              baseCommit,
              outputTreeHash: input.snapshotAfter,
            },
            null,
            2
          )
        )
      }
      activeStages = buildActiveReworkChain(stages, plan.run)
    }

    return payload
  }

  async function readLatestReworkArtifacts(): Promise<{ implDir: string; diff: string; filesRaw: string } | null> {
    const implRuns = await db.aiOfficeAgentRun.findMany({
      where: { taskRunId: opts.taskRunId, stage: "implementation", status: "succeeded" },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      select: { id: true },
    })
    const latestImpl = implRuns[0]
    if (!latestImpl) return null
    const implDir = assertSafeArtifactPath(opts.artifactsRoot, `${taskId}/${latestImpl.id}`)
    try {
      const [diffArt, filesArt] = await Promise.all([
        readArtifact(implDir, "rework.diff"),
        readArtifact(implDir, "rework-files.json"),
      ])
      const currentTree = wt.path ? await snapshotWorktreeTree(wt.path) : null
      const currentHead = wt.path ? await readHeadCommit(wt.path) : null
      const parsedFiles = JSON.parse(filesArt.content) as {
        outputTreeHash?: string | null
        baseCommit?: string | null
      }
      if (currentTree && parsedFiles.outputTreeHash && parsedFiles.outputTreeHash !== currentTree) {
        return null
      }
      if (currentHead && parsedFiles.baseCommit && parsedFiles.baseCommit !== currentHead) {
        return null
      }
      if (runContext.mode === "on") {
        const manifestPathRel = `${taskId}/${latestImpl.id}/handoff-manifest.json`
        const manifestRegs = await db.aiOfficeArtifact.findMany({
          where: {
            taskId,
            producedByRunId: latestImpl.id,
            path: { in: [path.join(implDir, "handoff-manifest.json"), manifestPathRel] },
          },
          orderBy: [{ createdAt: "desc" }, { id: "desc" }],
          select: { sha256: true },
        })
        if (manifestRegs.length !== 1) return null
        const check = await verifyCanonicalHandoffOnDisk({
          manifestDir: implDir,
          expectedManifestSha256: manifestRegs[0].sha256,
          expected: {
            projectId,
            taskId,
            taskRunId: opts.taskRunId,
            agentRunId: latestImpl.id,
            fromStage: "implementation",
            ...(currentTree ? { outputTreeHash: currentTree } : {}),
            ...(currentHead ? { baseCommit: currentHead } : {}),
            ...(runContext.memoryDigest ? { memoryDigest: runContext.memoryDigest } : {}),
          },
        })
        if (!check.ok) return null
      }
      return { implDir, diff: diffArt.content, filesRaw: filesArt.content }
    } catch {
      return null
    }
  }

  async function reworkContextLines(stage: ExecutionStage, contextDir?: string): Promise<string[]> {
    if (selectiveRerunMode !== "on" || !REWORK_CONTEXT_STAGES.has(stage)) return []
    const latest = await readLatestReworkArtifacts()
    if (!latest) return []
    let diffPath = assertSafeArtifactPath(latest.implDir, "rework.diff")
    if (contextDir) {
      diffPath = (await writeArtifactAtomic(contextDir, "rework.diff", latest.diff)).path
      await writeArtifactAtomic(contextDir, "rework-files.json", latest.filesRaw)
    }
    return [`Rework diff: ${diffPath} — these are the files changed by the latest fix; focus on them.`]
  }

  async function prepareFinalReviewDelta(
    currentAgentRunId: string,
    runDir: string,
    contextDir?: string
  ): Promise<{ prevReviewPath: string; callSitesPath: string } | null> {
    if (selectiveRerunMode !== "on") return null
    const prevReviews = await db.aiOfficeAgentRun.findMany({
      where: { taskRunId: opts.taskRunId, stage: "final-review", status: "succeeded", id: { notIn: [currentAgentRunId] } },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      select: { id: true },
    })
    const prevReview = prevReviews[0]
    if (!prevReview) return null
    const previousReviewText = await readReport(prevReview.id, "final-review.md", 65_536)
    const latestRework = await readLatestReworkArtifacts()
    const changedFiles = latestRework ? parseReworkFilesJson(latestRework.filesRaw) : null
    const decision = decideFinalReviewMode({
      selectiveRerunMode,
      previousReviewText,
      reworkDiff: latestRework?.diff,
      changedFiles,
    })
    if (decision.mode !== "delta") return null

    const prevReviewOutDir = assertSafeArtifactPath(opts.artifactsRoot, `${taskId}/${prevReview.id}/out`)
    const prevReviewPath = contextDir
      ? (await writeArtifactAtomic(contextDir, "previous-final-review.md", previousReviewText)).path
      : assertSafeArtifactPath(prevReviewOutDir, "final-review.md")

    const callSiteGroups: CallSiteGroup[] = []
    if (wt.path) {
      for (const name of decision.functionNames) {
        try {
          const grepRes = await run("git", ["grep", "-n", "-w", name], { cwd: wt.path, timeoutMs: 15_000 })
          const matches =
            grepRes.exitCode === 0
              ? grepRes.stdout.split(/\r?\n/).map((l) => l.trimEnd()).filter(Boolean)
              : []
          callSiteGroups.push({ name, matches })
        } catch {
          callSiteGroups.push({ name, matches: [] })
        }
      }
    }
    const callSitesContent = formatCallSitesMarkdown(callSiteGroups)
    const callSitesPath = (await writeArtifactAtomic(contextDir ?? runDir, "call-sites.md", callSitesContent)).path
    return { prevReviewPath, callSitesPath }
  }

  /**
   * Hash of HEAD + status + diff + untracked file contents, so "agent changed nothing" can be told apart
   * from "agent changed something". `git diff HEAD` skips untracked files, so edits to new files only show
   * in their blob hashes. null = unknown, treated as changed.
   */
  async function worktreeFingerprint(cwd: string): Promise<string | null> {
    try {
      const hash = createHash("sha256")
      for (const args of [["rev-parse", "HEAD"], ["status", "--porcelain", "-uall"], ["diff", "HEAD"]]) {
        const r = await run("git", args, { cwd, timeoutMs: 60_000 })
        if (r.exitCode !== 0) return null
        hash.update(r.stdout).update("\0")
      }
      const untracked = await run("git", ["ls-files", "--others", "--exclude-standard"], { cwd, timeoutMs: 60_000 })
      if (untracked.exitCode !== 0) return null
      if (untracked.stdout.trim()) {
        const blobs = await run("git", ["hash-object", "--stdin-paths"], { cwd, timeoutMs: 60_000, input: untracked.stdout })
        if (blobs.exitCode !== 0) return null
        hash.update(blobs.stdout).update("\0")
      }
      return hash.digest("hex")
    } catch {
      return null
    }
  }

  async function stageEvidence(stage: ExecutionStage, contextDir?: string): Promise<string[]> {
    const wanted: ExecutionStage[] = stage === "final-review"
      ? ["verification", "security", "browser-qa"]
      : stage === "security" ? ["verification"] : []
    if (wanted.length === 0) return []
    const files: string[] = []
    const currentTree = wt.path ? await snapshotWorktreeTree(wt.path) : null
    const currentHead = wt.path ? await readHeadCommit(wt.path) : null
    let runId: string | undefined = opts.taskRunId
    let checkpoint = policySnapshot?.retryCheckpoint as { sourceRunId?: string } | undefined
    const visited = new Set<string>()
    while (runId && !visited.has(runId) && wanted.length) {
      visited.add(runId)
      const runs = await db.aiOfficeAgentRun.findMany({
        where: { taskRunId: runId, status: "succeeded", stage: { in: ["implementation", ...wanted] } },
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        select: { id: true, stage: true },
      })
      for (const upstreamRun of runs) {
        if (upstreamRun.stage === "implementation") return files
        const upstream = upstreamRun.stage as ExecutionStage
        const index = wanted.indexOf(upstream)
        if (index < 0) continue
        wanted.splice(index, 1)
        const upstreamDir = assertSafeArtifactPath(opts.artifactsRoot, `${taskId}/${upstreamRun.id}`)
        const manifestRegs = await db.aiOfficeArtifact.findMany({
          where: {
            taskId,
            producedByRunId: upstreamRun.id,
            path: { in: [path.join(upstreamDir, "handoff-manifest.json"), `${taskId}/${upstreamRun.id}/handoff-manifest.json`] },
          },
          orderBy: [{ createdAt: "desc" }, { id: "desc" }],
          select: { sha256: true },
        })
        let hasCanonicalV2Manifest = false
        if (manifestRegs.length > 0) {
          if (manifestRegs.length !== 1) {
            files.push(`Stale ${upstream} evidence (ambiguous canonical manifest): re-run ${upstream} for current revision.`)
            continue
          }
          const manifestCheck = await verifyCanonicalHandoffOnDisk({
            manifestDir: upstreamDir,
            expectedManifestSha256: manifestRegs[0].sha256,
            expected: {
              projectId,
              taskId,
              taskRunId: runId,
              agentRunId: upstreamRun.id,
              fromStage: upstream,
              ...(currentHead ? { baseCommit: currentHead } : {}),
              ...(currentTree ? { outputTreeHash: currentTree } : {}),
              ...(runId === opts.taskRunId && runContext.memoryDigest ? { memoryDigest: runContext.memoryDigest } : {}),
            },
          })
          if (!manifestCheck.ok) {
            files.push(`Stale ${upstream} evidence (${manifestCheck.reason}): re-run ${upstream} for current revision.`)
            continue
          }
          hasCanonicalV2Manifest = true
        } else if (runContext.mode === "on") {
          files.push(`Stale ${upstream} evidence (missing canonical V2 manifest; legacy V1 not reused): re-run ${upstream} for current revision.`)
          continue
        }
        const artifacts = await db.aiOfficeArtifact.findMany({
          where: { taskId, producedByRunId: upstreamRun.id,
            OR: REQUIRED_ARTIFACTS[upstream].map((file) => ({ path: `${taskId}/${upstreamRun.id}/out/${file}` })),
          },
          select: { path: true, sha256: true },
        })
        let evidenceTrust = hasCanonicalV2Manifest ? "canonical-manifest; checks unverified" : "agent-reported/unverified; legacy-v1"
        if (upstream === "verification" && execution?.verificationScripts) {
          try {
            const runnerDir = assertSafeArtifactPath(opts.artifactsRoot, `${taskId}/${upstreamRun.id}/runner`)
            const registrations = await db.aiOfficeArtifact.findMany({
              where: { taskId, producedByRunId: upstreamRun.id, path: path.join(runnerDir, "verification-receipts.json") },
              orderBy: [{ createdAt: "desc" }, { id: "desc" }],
              select: { sha256: true },
            })
            if (registrations.length !== 1) throw new Error("Missing or ambiguous runner receipt registration")
            const registration = registrations[0]
            const receiptFile = await readArtifact(runnerDir, "verification-receipts.json", registration.sha256)
            const previous: VerificationReceipt[] = JSON.parse(receiptFile.content)
            const bindings = await db.aiOfficeArtifact.findMany({
              where: { taskId, producedByRunId: upstreamRun.id, path: path.join(runnerDir, "verification-binding.json") },
              orderBy: [{ createdAt: "desc" }, { id: "desc" }],
              select: { sha256: true },
            })
            if (bindings.length !== 1) throw new Error("Missing or ambiguous runner baseline registration")
            const baseline: ReceiptBinding = JSON.parse((await readArtifact(runnerDir, "verification-binding.json", bindings[0].sha256)).content)
            const revision = await readContextRevision(wt.path, run)
            const fresh = requiredReceiptsPassed(previous, {
              identity: { projectId, taskId, taskRunId: runId, agentRunId: upstreamRun.id, stage: "verification" },
              baseCommit: revision.baseCommit, inputTreeHash: baseline.inputTreeHash, treeHash: await snapshotWorktreeTree(wt.path),
              scripts: execution.verificationScripts.scripts,
              cwd: await resolveTaskDirectory(projectPath, projectRelativeAppDir(projectDir, execution.verificationScripts.appDir)),
              allowedFiles: execution.allowedFiles ?? [],
            })
            if (!fresh || !await verifyRegisteredReceipts(runnerDir, registration, previous)) throw new Error("Stale or changed receipts")
            evidenceTrust = "runner-receipts; agent extra checks unverified"
          } catch {
            if (runContext.mode !== "off") {
              files.push("Verification evidence unavailable: missing, stale or changed runner receipts; re-run required checks for acceptance.")
              continue
            }
            evidenceTrust = "agent-reported/unverified; runner receipts missing or for an earlier tree"
          }
        }
        for (const artifact of artifacts) {
          try {
            const report = await readArtifact(opts.artifactsRoot, artifact.path, artifact.sha256)
            const local = contextDir
              ? (await writeArtifactAtomic(contextDir, `evidence/${path.basename(artifact.path)}`, report.content)).path
              : assertSafeArtifactPath(opts.artifactsRoot, artifact.path)
            files.push(`Accepted ${upstream} evidence: ${local} (${evidenceTrust})`)
          } catch (error) {
            if (!(error instanceof Error)) throw error
            // Missing or changed evidence cannot be used to approve a check.
          }
        }
      }
      runId = checkpoint?.sourceRunId
      if (runId && wanted.length) {
        const source = await db.aiOfficeTaskRun.findUnique({
          where: { id: runId, taskId },
          select: { policySnapshot: true },
        })
        checkpoint = (source?.policySnapshot as { retryCheckpoint?: typeof checkpoint } | undefined)?.retryCheckpoint
        if (!source) break
      }
    }
    return files
  }

  let wt: { path: string; branch: string } = { path: "", branch: "" }
  let projectDir = ""
  let projectPath = ""
  let dependencyBranches: string[] = []
  // The project's shared branch (deployConfig.integrationBranch): tasks are cut from it and merged back into it.
  const sharedBranch = integrationBranchOf(project)

  async function scopeOptions(): Promise<FileScopeOptions> {
    let generated: string[] = []
    try {
      const artifact = await readArtifact(assertSafeArtifactPath(opts.artifactsRoot, `${taskId}/setup`), "generated.json")
      const parsed: unknown = JSON.parse(artifact.content)
      if (Array.isArray(parsed)) generated = parsed.filter((item): item is string => typeof item === "string")
    } catch { /* Legacy runs may have no setup manifest. */ }
    return { worktreePath: wt.path, projectDir, generated, dependencyBranches, allowedFiles: effectiveAllowedFiles,
      baseBranch: sharedBranch ?? project.defaultBranch, baseCommit: fileScopePolicy?.baseCommit,
      scopeMode: fileScopePolicy?.mode ?? "off", legacyScope: fileScopePolicy?.legacy ?? true, run }
  }
  const strictScope = () => fileScopePolicy?.mode === "on" && !fileScopePolicy.legacy
  async function scopeWarning(stage: string, error: unknown) {
    const reason = redactSecrets(error instanceof Error ? error.message : String(error)).slice(0, 500)
    console.warn(`File scope (${stage}): ${reason}`)
    // Reporting itself is best effort in report-only modes.
    try {
      await db.$transaction((tx) => ev(tx, "scope.warning", {
        stage, mode: fileScopePolicy?.mode ?? "off", reason,
      }))
    } catch (loggingError) {
      console.warn("Cannot record scope warning:", redactSecrets(String(loggingError)).slice(0, 500))
    }
  }
  async function checkScope(stage: string) {
    try {
      const options = await scopeOptions()
      const report = await (deps.checkFileScope ?? checkTaskFileScope)(options)
      if (report.error) await scopeWarning(stage, report.error)
      await db.$transaction((tx) => ev(tx, "scope.checked", {
        stage, mode: report.mode, enforcement: report.enforcement, baseCommit: report.baseCommit,
        outsideProject: report.outsideProject, outsidePlan: report.outsidePlan, digest: fileScopePolicy?.digest ?? null,
      }))
    } catch (error) {
      if (error instanceof ProtectedPathsError || strictScope()) throw error
      await scopeWarning(stage, error)
    }
  }

  async function initializeScope() {
    if (fileScopePolicy) return
    const legacy = taskRun.status !== "pending"
    const mode = legacy ? "off" : resolveScopeMode()
    const digest = scopeDigest(projectId, taskId, execution?.allowedFiles ?? [])
    fileScopePolicy = { schemaVersion: 1, projectId, taskId, mode, legacy,
      allowedFiles: execution?.allowedFiles ?? [], digest,
      ...(!legacy && mode !== "off" ? { baseCommitPending: true } : {}),
    }
    try {
      const grants = await approvedScopeGrants(db, taskId, !legacy && mode !== "off" ? { projectId, digest } : undefined)
      effectiveAllowedFiles = [...new Set([...(execution?.allowedFiles ?? []), ...grants])]
      fileScopePolicy.allowedFiles = effectiveAllowedFiles
    } catch (error) {
      if (strictScope()) throw error
      await scopeWarning("setup", error)
    }
  }

  async function executeStage(stage: ExecutionStage): Promise<StageStep> {
    platformStage = "setup"
    const before = await readTask()
    if (isControl(before.state)) return { done: true, state: await handleControl(before.state, null) }
    if (before.state !== STAGE_STATE[stage]) await db.$transaction((tx) => moveTo(tx, STAGE_STATE[stage]))

    const stageDef = workflowSnapshot?.stages?.find((s) => s.id === stage)
    const profile = profiles.find((p: ProfileSnapshotItem) => p.stage === stage && p.enabled !== false)
    const model = runContext.mode !== "off" && execution?.risk === "low" ? (profile?.model_low_risk ?? profile?.model) : profile?.model
    const role = profile?.role ?? stageDef?.role ?? DEFAULT_ROLE[stage]
    const cli = (["claude", "agy", "codex"].includes(profile?.cli ?? "") ? profile!.cli : "claude") as "claude" | "agy" | "codex"
    const ctx = { stage, role: role ?? "", cli }

    if (stageDef?.gate === "human") {
      return { done: true, state: await failTask(null, "blocked", `stage '${stage}' is a human gate and cannot be auto-passed`, ctx) }
    }
    if (!role) {
      return { done: true, state: await failTask(null, "blocked", `missing role for required stage '${stage}'`, ctx) }
    }

    activeAgentStage = stage
    if (permissionSnapshots && permissionSnapshots[stage]?.identity.role !== role) {
      return { done: true, state: await failTask(null, "blocked", "permission role snapshot mismatch", ctx) }
    }
    const rolePolicy = rolePolicies?.[role]
    let selectedContext: RuleSelectionResult | undefined
    if (runContext?.mode === "on") {
      try {
        if (runContext.projectId !== projectId || runContext.taskId !== taskId || runContext.schemaVersion !== 2) throw new Error("Frozen rules identity/schema mismatch")
        const changed = await run("git", ["diff", "--name-only", "-z", runContext.baseCommit ?? "HEAD"], { cwd: wt.path })
        const untracked = await run("git", ["ls-files", "--others", "--exclude-standard", "-z"], { cwd: wt.path })
        if (changed.exitCode !== 0 || untracked.exitCode !== 0) throw new Error("Cannot determine changed paths for rule applicability")
        selectedContext = selectStageContext(runContext, stage, role, [...changed.stdout.split("\0"), ...untracked.stdout.split("\0")].filter(Boolean))
      } catch (error) {
        return { done: true, state: await failTask(null, "blocked", `rules: ${error instanceof Error ? error.message : String(error)}`, ctx) }
      }
    }
    if (rolePolicies && !rolePolicy) {
      return { done: true, state: await failTask(null, "blocked", `no frozen rules for role '${role}' in this run`, ctx) }
    }

    const rawSkills = profile?.skills ?? []
    const registry = rawSkills.length > 0 ? await getSkillRegistry() : []
    const skillCheck = await validateSkills({ stage, cli, skills: filterSkillsByScope(rawSkills, registry, scope) })
    if (!skillCheck.ok) {
      const reason = "skills: " + skillCheck.issues.map((i) => i.skill + ":" + i.code).join(", ")
      return { done: true, state: await failTask(null, "blocked", reason, ctx) }
    }

    if (opts.signal.aborted) {
      return { done: true, state: (await readTask()).state as TaskState }
    }
    const priorStageAttempts = await db.aiOfficeAgentRun.count({
      where: { taskRunId: opts.taskRunId, stage },
    })
    const beforeStageRes = await runBeforeStageHook(hookCtx(), {
      identity: { projectId, taskId, taskRunId: opts.taskRunId, stage },
      role,
      cli,
      rulesMode: runContext.mode,
      hasSelectedContext: Boolean(selectedContext),
      hasLegacyRolePolicy: Boolean(rolePolicy),
      expectsRolePolicy: Boolean(rolePolicies),
      policyDigest: selectedContext?.policyDigest ?? rolePolicy?.sha256 ?? null,
      permissionSnapshot: permissionSnapshots?.[stage] ?? null,
      memoryManifestDigest: runContext.memoryDigest ?? (policySnapshot?.memoryManifest as { memoryDigest?: string } | undefined)?.memoryDigest ?? null,
      stageAttempt: priorStageAttempts + 1,
    })
    if (opts.signal.aborted || beforeStageRes.reasonCode === "aborted") {
      const curState = await readTask()
      if (isControl(curState.state)) return { done: true, state: await handleControl(curState.state, null) }
      return { done: true, state: curState.state as TaskState }
    }
    if (beforeStageRes.status !== "pass") {
      return {
        done: true,
        state: await failTask(null, "blocked", beforeStageRes.reason ?? beforeStageRes.reasonCode, ctx),
      }
    }

    const agentRun = await db.$transaction(async (tx) => {
      const row = await tx.aiOfficeAgentRun.create({
        data: { taskRunId: opts.taskRunId, stage, cli, role, status: "running", startedAt: new Date(), heartbeatAt: new Date() },
      })
      await ev(tx, "run.started", {
        ...ctx,
        agentRunId: row.id,
        skills: skillCheck.resolved.map((sk) => sk.id),
        model: model ?? null,
        effort: profile?.effort ?? null,
      })
      // skill.loaded only when the CLI verifiably reports skill loading (T0 fixture); otherwise unverified.
      if (cliReportsSkillLoad(cli))
        for (const sk of skillCheck.resolved)
          await ev(tx, "skill.loaded", { ...ctx, agentRunId: row.id, skill: sk.id, version: sk.version, sha256: sk.sha256 })
      return row
    })
    const agentRunId = agentRun.id
    activeAgentRunId = agentRunId
    const dir = assertSafeArtifactPath(opts.artifactsRoot, `${taskId}/${agentRunId}`)
    const outputDir = assertSafeArtifactPath(opts.artifactsRoot, `${taskId}/${agentRunId}/out`)
    const promptFile = path.join(dir, "prompt.md")

    const loopCtx = stage === "implementation" ? await loopContextFor() : { bug: "", fullReport: "", failedStage: null }
    const bug = loopCtx.bug
    const contextDir = cli === "agy" ? path.join(dir, "context") : undefined
    const checkStageArtifacts = (checkpoint: string) => checkAction(stage, { capability: "artifacts", action: "stage.artifacts", target: dir,
      command: "write-artifacts", args: [outputDir, contextDir ?? ""], cwd: projectPath }, `stage.artifacts:${checkpoint}`)
    try {
      await checkStageArtifacts("init")
    } catch (error) {
      return { done: true, state: await failTask(agentRunId, "blocked", error instanceof Error ? error.message : String(error), ctx) }
    }
    if (contextDir) await fsp.mkdir(contextDir, { recursive: true })
    const verification = stage === "verification" ? execution?.verificationScripts : undefined
    const configuredBrowser = stage === "browser-qa" ? execution?.browserQa : undefined
    let planContext: string[]
    let evidence: string[]
    let reworkLines: string[]
    let deltaReview: { prevReviewPath: string; callSitesPath: string } | null = null
    let verificationDir: string | undefined
    let browserContext = ""
    const skillContext: (string | null)[] = []
    try {
      for (let index = 0; index < skillCheck.resolved.length; index++) {
        const skill = skillCheck.resolved[index]
        const source = runContext?.mode === "on"
          ? await copySkillResources(skill, path.join(contextDir ?? dir, `skill-${index + 1}`))
          : contextDir ? await scopedArtifact(skill.path, contextDir, `skill-${index + 1}/SKILL.md`) : skill.path
        const description = registry.find((e) => e.id === skill.id)?.description?.replace(/\s+/g, " ").trim()
        skillContext.push(source ? `- ${skill.id} v${skill.version}${description ? ` (${description})` : ""}: ${source}` : null)
      }
      planContext = await planContextLines(stage, contextDir)
      evidence = execution ? await stageEvidence(stage, contextDir) : []
      reworkLines = await reworkContextLines(stage, contextDir)
      if (stage === "final-review") deltaReview = await prepareFinalReviewDelta(agentRunId, dir, contextDir)
      if (verification) verificationDir = await resolveTaskDirectory(projectPath, projectRelativeAppDir(projectDir, verification.appDir))
      if (configuredBrowser) {
        const appDir = await resolveTaskDirectory(projectPath, projectRelativeAppDir(projectDir, configuredBrowser.appDir))
        browserContext = `Browser QA app directory: ${appDir}. Routes: ${configuredBrowser.routes.join(", ")}.`
      }
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error)
      return { done: true, state: await failTask(agentRunId, "blocked", `stage context: ${reason}`, ctx) }
    }
    const graphLines = isGraphStage(stage) ? graphPromptLines(graphInfo) : []
    // plan.md keeps the "awaiting approval" wording from import; the real approval lives in the DB, so the reviewer must see it.
    const approval = stage === "final-review"
      ? await db.aiOfficeApproval.findFirst({ where: { scope: "plan", targetId: task0.planId, action: "approve" }, orderBy: [{ createdAt: "desc" }, { id: "desc" }] })
      : null
    const approvalLines = approval
      ? [`Platform approval record: plan approved via ${approval.channel} at ${approval.createdAt.toISOString()}, digest ${approval.digest}. The platform only starts tasks of an approved plan, so "awaiting approval" wording left in plan.md is out of date and is not a change request.`]
      : []

    // A fix re-run that leaves the worktree untouched cannot help; stop instead of re-running the whole chain.
    // shortcut: untracked file edits that keep the same path list are not seen; fine because fixes edit tracked files.
    const inRunFixCycle = stage === "implementation" && (await fixCyclesUsed(db, opts.taskRunId)) > 0
    const isFixRerun = inRunFixCycle || (stage === "implementation" && !!policySnapshot?.retryCheckpoint)
    // A manual Retry may find the fix already in the worktree (an earlier run died after writing it), so only an in-run fix cycle can be rejected for changing nothing.
    const fingerprintBefore = inRunFixCycle ? await worktreeFingerprint(wt.path) : null
    const snapshotBefore = isFixRerun && selectiveRerunMode !== "off" ? await snapshotWorktreeTree(wt.path) : null
    // Watch for pause/cancel while scripted verification or the stage runs.
    const ac = new AbortController()
    const onExternalAbort = () => ac.abort()
    opts.signal.addEventListener("abort", onExternalAbort, { once: true })
    let control: Control | null = null
    let killed: string | undefined
    let wake!: () => void
    const controlSeen = new Promise<"control">((res) => (wake = () => res("control")))
    let polling = false
    const timer = setInterval(async () => {
      if (polling || control) return
      polling = true
      try {
        await db.aiOfficeAgentRun.update({ where: { id: agentRunId }, data: { heartbeatAt: new Date() } })
        const t = await readTask()
        if (isControl(t.state)) {
          control = t.state
          ac.abort()
          wake()
        }
      } catch {
        // transient DB error: next tick retries; the reaper covers a dead worker
      } finally {
        polling = false
      }
    }, heartbeatMs)

    type Settled = { outcome: Awaited<ReturnType<StageRunner>> } | { error: unknown }
    let pidWrite: Promise<unknown> = Promise.resolve()
    let settled: Settled | "control"
    const receipts: VerificationReceipt[] = []
    const receiptDir = path.join(dir, "runner")
    let receiptRegistration: { sha256: string } | undefined
    let receiptBinding: ReceiptBinding | undefined
    let stageBaseCommit: string | null = null
    let stageInputTreeHash: string | null = null
    let scripted = false
    try {
      let verificationOutputPath = ""
      let verificationSummary = ""
      const npmCliForCheck =
        verification && verificationDir
          ? findNpmCli() ?? (deps.runNodeScript ? "npm-cli.js" : null)
          : null
      if (stage === "verification") {
        if (control) return { done: true, state: await handleControl(control, agentRunId) }
        if (opts.signal.aborted || ac.signal.aborted) {
          const curState = await readTask()
          if (isControl(curState.state)) return { done: true, state: await handleControl(curState.state, agentRunId) }
          return { done: true, state: curState.state as TaskState }
        }
        const beforeVer = await runBeforeVerificationHook(hookCtx(ac.signal), {
          identity: { projectId, taskId, taskRunId: opts.taskRunId, agentRunId, stage },
          mode: verification ? "scripted" : "agent",
          scripts: verification?.scripts ?? [],
          commands: execution?.verification ?? [],
          verificationDir: verificationDir ?? null,
          npmCli: npmCliForCheck,
        })
        if (control) return { done: true, state: await handleControl(control, agentRunId) }
        if (beforeVer.reasonCode === "aborted" || opts.signal.aborted || ac.signal.aborted) {
          const curState = await readTask()
          if (isControl(curState.state)) return { done: true, state: await handleControl(curState.state, agentRunId) }
          return { done: true, state: curState.state as TaskState }
        }
        if (beforeVer.status !== "pass") {
          return {
            done: true,
            state: await failTask(agentRunId, "blocked", beforeVer.reason ?? beforeVer.reasonCode, ctx),
          }
        }
      }
      if (verification && verificationDir) {
        const npmCli = npmCliForCheck
        if (!npmCli) {
          return { done: true, state: await failTask(agentRunId, "blocked", "npm not found next to the Node binary running the worker", ctx) }
        }
        const baseCommit = await run("git", ["rev-parse", "HEAD"], { cwd: wt.path })
          .then((r) => r.exitCode === 0 && TREE_HASH_RE.test(r.stdout.trim()) ? r.stdout.trim() : null).catch(() => null)
        const stageInputTreeHash = await snapshotWorktreeTree(wt.path)
        receiptBinding = {
          identity: { projectId, taskId, taskRunId: opts.taskRunId, agentRunId, stage },
          baseCommit, inputTreeHash: stageInputTreeHash, treeHash: stageInputTreeHash, scripts: [...verification.scripts],
          cwd: verificationDir, allowedFiles: [...(execution?.allowedFiles ?? [])],
        }
        const baseline = await writeArtifactAtomic(receiptDir, "verification-binding.json", JSON.stringify(receiptBinding))
        await db.$transaction((tx) => recordArtifactInDb(tx, {
          taskId, producedByRunId: agentRunId, path: baseline.path, type: "application/json", sha256: baseline.sha256,
        }))
        const scriptResults: ScriptCheckResult[] = []
        for (const [index, script] of verification.scripts.entries()) {
          if (control || opts.signal.aborted) break
          const inputTreeHash = await snapshotWorktreeTree(wt.path)
          const startedAt = new Date().toISOString()
          let result: ScriptCheckResult
          let durationMs = 0
          try {
            const res = await runScript(npmCli, ["run", script], {
              cwd: verificationDir, timeoutMs: VERIFICATION_SCRIPT_TIMEOUT_MS, signal: ac.signal,
            })
            durationMs = res.durationMs
            result = {
              script, exitCode: res.exitCode, stdout: redactSecrets(res.stdout), stderr: redactSecrets(res.stderr),
              timedOut: res.timedOut, error: res.error ? redactSecrets(res.error) : undefined,
            }
          } catch (error) {
            result = { script, exitCode: -1, stdout: "", stderr: "", error: redactSecrets(error instanceof Error ? error.message : String(error)) }
          }
          await checkStageArtifacts(`script-${index}`)
          const receipt = await createVerificationReceipt({
            binding: { ...receiptBinding, treeHash: inputTreeHash }, index, npmCli, result, startedAt,
            endedAt: new Date().toISOString(), durationMs, outputTreeHash: await snapshotWorktreeTree(wt.path), receiptDir,
          })
          receipts.push(receipt)
          await db.$transaction((tx) => recordArtifactInDb(tx, {
            taskId, producedByRunId: agentRunId, path: path.join(receiptDir, receipt.evidencePath),
            type: "application/json", sha256: receipt.evidenceHash,
          }))
          scriptResults.push(result)
        }
        const registration = await writeArtifactAtomic(receiptDir, "verification-receipts.json", JSON.stringify(receipts))
        receiptRegistration = { sha256: registration.sha256 }
        await db.$transaction((tx) => recordArtifactInDb(tx, {
          taskId, producedByRunId: agentRunId, path: registration.path, type: "application/json", sha256: registration.sha256,
        }))
        scripted = role === "qa-engineer" && classifyRequiredReceipts(receipts, verification.scripts) !== "inconclusive"
        if (control) return { done: true, state: await handleControl(control, agentRunId) }
        if (opts.signal.aborted) return { done: true, state: (await readTask()).state as TaskState }
        const outputText = formatVerificationOutput(scriptResults)
        verificationOutputPath = (await writeArtifactAtomic(contextDir ?? dir, "verification-output.md", outputText)).path
        verificationSummary = scriptResults
          .map((r) => `${r.script}=${r.exitCode}${r.timedOut ? " (timed out)" : ""}`)
          .join(", ")
      }

      const prompt = [
        `Task ${task0.key}: ${task0.title}`,
        task0.description ? `Task description:
${task0.description}` : "",
        `Thư mục project: ${projectPath}. Chỉ đọc và sửa trong thư mục này; thư mục khác của repo chỉ được đọc khi AGENTS.md của project chỉ định.`,
        // Plan paths (approved file scope, verification commands such as `npm --prefix mekong-contractors/app ...`) are written from the repository root.
        projectDir ? `Gốc repo: ${wt.path}. Đường dẫn trong plan (phạm vi file, lệnh kiểm tra) tính từ gốc repo, không phải từ thư mục project: chạy các lệnh đó từ gốc repo.` : "",
        ...graphLines,
        ...planContext,
        ...approvalLines,
        ...evidence,
        ...reworkLines,
        deltaReview ? `Previous final review: ${deltaReview.prevReviewPath}` : "",
        deltaReview ? `Changed function call sites: ${deltaReview.callSitesPath}` : "",
        browserContext,
        stage === "implementation" && effectiveAllowedFiles.length ? `Approved file scope: ${effectiveAllowedFiles.join(", ")}.` : "",
        verification ? `Verification directory: ${verificationDir}. The scripts (${verification.scripts.map((script) => `npm run ${script}`).join(", ")}) have already been run. Exit codes: ${verificationSummary}. Trimmed output file: ${verificationOutputPath}.` : "",
        !verification && stage === "verification" && execution?.verification?.length ? `Approved verification commands (run once each, from the repository root; paths are relative to it):
${execution.verification.join("\n")}` : "",
        stage === "security" ? "Review the task's changes and directly affected trust boundaries. Read adjacent code only when needed to substantiate a finding. Write report artifacts only. In security-report.md, give every finding a `File:`, `Problem:`, `Fix:`, `Type: docs|code|ui|security` (one value), and `Owner:` line." : "",
        stage === "final-review" && effectiveAllowedFiles.length ? `Approved file scope: ${effectiveAllowedFiles.join(", ")}.` : "",
        stage === "final-review" ? (deltaReview ? "Delta review: for every finding in the previous review, answer `Fixed` or `Not fixed` with evidence from the rework diff; then check only the diff and the listed call sites for new problems. Keep the same Verdict/finding format. Write report artifacts only." : "Review the task's acceptance criteria, diff and supplied evidence. Reuse accepted check results when they cover the criterion. Re-run only a missing, stale or inconclusive check, and record why. Write report artifacts only.") : "",
        stage === "final-review" && !deltaReview ? `The task changes are not committed yet. Inspect the diff in ${wt.path} with \`git diff $(git merge-base HEAD ${sharedBranch ?? project.defaultBranch})\`, and run \`git status --porcelain -uall\` to find new untracked files and read those directly.` : "",
        `Stage: ${stage}; role: ${role}`,
        `Write your outputs under ${outputDir}.`,
        `Required artifacts: ${REQUIRED_ARTIFACTS[stage].join(", ")}; list every artifact with its sha256 in handoff.json.`,
        'handoff.json schema: {"fromRole":"<your role>","toRole":"<next role>","artifacts":[{"path":"<filename relative to output directory>","type":"application/json or text/markdown","sha256":"<actual 64-character SHA-256 of that file>"}],"claimedChecks":{}}. Every artifact reference must use its relative filename and include type. Do not use absolute artifact paths.',
        runContext.mode === "on" ? "Handoff V2 contract is enforced: canonical fields (schemaVersion, identity, baseCommit, inputTreeHash, outputTreeHash, rules, permissions, checks, memory) are platform-owned and rejected if placed in handoff.json. You may include optional narrative fields (changes, remainingRisks, blockers, nextStep)." : "",
        stage === "verification" ? "Canonical receipts are owned by the runner. Agent-supplied receipt fields and extra checks are unverified and cannot override required results. Legacy reports are agent-reported/unverified." : "",
        stage === "verification" ? (verification ? 'test-report.json must include numeric top-level counters {"passed":<number>,"failed":<number>}. Each failure entry must include a "type" field set to one of "docs", "code", "ui", or "security". Put command names, exit codes, and actual outputs in additional fields. Build test-report.json from the trimmed output file and exit codes above; run extra commands only if the output is inconclusive, and say why. Write report artifacts only.' : 'test-report.json must include numeric top-level counters {"passed":<number>,"failed":<number>}. Each failure entry must include a "type" field set to one of "docs", "code", "ui", or "security". Put command names, exit codes, and actual outputs in additional fields. Run every required verification command before reporting its outcome. Write report artifacts only.') : "",

        stage === "implementation" && isFixRerun ? "For each review or test finding, find the root cause and fix every place with the same flaw inside the approved file scope (other endpoints, content types, call sites), not only the cited line, and add a test per finding. Do not write a test that can run unbounded (endless streams, loops) without a size or time limit." : "",
        stage === "implementation" ? "Start with the named files and task brief. Expand the search only to resolve a concrete dependency or missing detail. Optional: write `commit-message.md` with a one-line summary." : "",
        stage === "final-review" ? "final-review.md must contain a line `Verdict: approve` or `Verdict: changes`. Split findings into `## Must fix` (blocks acceptance: breaks an acceptance criterion, or an exploitable flaw reachable from the approved file scope) and `## Follow-up` (hardening, edge cases, anything a later task owns). Write `Verdict: changes` only when Must fix has at least one finding; if only Follow-up items remain, write `Verdict: approve` and list them under Follow-up with no `Owner:` line. Do not reverse a design choice made by an earlier fix when the task documents allow it. Under `Verdict: changes`, write every Must fix finding as a block the developer can act on without guessing: `File:` (one path inside the approved file scope), `Problem:` (what is wrong, with the line or evidence), `Fix:` (the exact change to make), `Type: docs|code|ui|security` (one value) and `Owner: developer`. Never criticise without a `Fix:`. If no change inside the approved file scope can fix it (plan wording, approvals, missing prerequisites, decisions), write `Owner: human`, say what the person must do, and add a `Scope: <path>` line for each extra file the fix needs. If every finding is `Owner: human`, the task stops instead of re-running the developer." : "",
        selectedContext ? selectedContext.snapshotText : rolePolicy
          ? ["Rules (follow every layer; later layers add to earlier ones):", ...rolePolicy.layers.map((l) => `### ${l.source}\n${l.text.trim()}`)].join("\n")
          : "",
        memoryMode === "on" ? formatProjectMemoryPromptBlock(runContext.memoryPromptBlock) : "",
        skillContext.length
          ? ["Skills: read each SKILL.md before you start and follow it:", ...skillContext.filter(Boolean)].join("\n")
          : "",
        bug ? `Bug report from the previous attempt. Apply each finding's Fix: line to its File:; do not guess other changes, and do not re-explain what is already done:\n${bug}` : "",
      ]
        .filter(Boolean)
        .join("\n")
      await checkStageArtifacts("prompt")
      await fsp.mkdir(outputDir, { recursive: true })
      await fsp.writeFile(promptFile, prompt)
      try {
        if (runContext) {
          const revision = runContext.mode === "on" ? await readContextRevision(wt.path, run) : {}
          const inputTreeHash = runContext.mode === "on" ? await snapshotWorktreeTree(wt.path) : null
          if (runContext.mode === "on" && !inputTreeHash) throw new Error("Cannot bind stage input tree")
          if (runContext.mode === "on") {
            stageBaseCommit = (revision as { baseCommit?: string | null }).baseCommit ?? null
            stageInputTreeHash = inputTreeHash
          }
          const manifest = await writeArtifactAtomic(dir, "rules-manifest.json", JSON.stringify(buildRulesManifest(runContext, {
            ...revision, ...(inputTreeHash ? { inputTreeHash } : {}), taskRunId: opts.taskRunId, agentRunId, stage, role,
            selection: selectedContext, legacyPolicyDigest: rolePolicy?.sha256,
          }), null, 2))
          await db.$transaction((tx) => recordArtifactInDb(tx, { taskId, producedByRunId: agentRunId, path: manifest.path, type: "application/json", sha256: manifest.sha256 }))
        }
      } catch (error) {
        return { done: true, state: await failTask(agentRunId, "blocked", `rules manifest: ${error instanceof Error ? error.message : String(error)}`, ctx) }
      }
      const stageRequest = {
        taskId, taskRunId: opts.taskRunId, agentRunId, stage, role, cli,
        model: model ?? undefined, effort: profile?.effort ?? undefined,
        cwd: projectPath, promptFile, outputDir, contextDir, timeoutMs: stageTimeoutMs, signal: ac.signal,
        onSpawn: (pid: number) => {
          pidWrite = db.aiOfficeAgentRun.update({ where: { id: agentRunId }, data: { pid } }).catch(() => undefined)
        },
      }
      const argv = { claude: buildClaudeArgv, agy: buildAgyArgv, codex: buildCodexArgv }[cli](stageRequest)
      const permissionSnapshot = await checkAction(stage, {
        capability: "start", action: "stage.start", target: projectPath,
        command: argv[0], args: argv.slice(1), cwd: projectPath,
      }, "stage.start")
      const runnerDone: Promise<Settled> = scripted
        ? (async (): Promise<Settled> => {
            await checkStageArtifacts("scripted")
            await writeScriptedVerificationArtifacts(outputDir, receipts, DEFAULT_ROLE[nextStageInChain(stage) ?? "git"] ?? "git-manager")
            const outcome: Awaited<ReturnType<StageRunner>> = {
              exitCode: 0, timedOut: false, stdoutTail: "scripted verification: runner receipts",
              usage: { inputTokens: 0, outputTokens: 0, cachedTokens: 0, costUsd: 0 },
            }
            await recordUsage(db, agentRunId, outcome.usage)
            return { outcome }
          })().catch((error): Settled => ({ error }))
        : withStageProcessPermission(permissionGuard("start", "stage.start", projectPath, stage), cli,
            () => opts.runner({ ...stageRequest, permissionSnapshot }))
            .then(
              async (outcome): Promise<Settled> => {
                await recordUsage(db, agentRunId, outcome.usage)
                return { outcome }
              },
              (error): Settled => ({ error })
            )
      settled = await Promise.race([runnerDone, controlSeen])
      if (settled === "control") {
        // The runner must actually exit after abort; otherwise the process may still be alive.
        let grace: ReturnType<typeof setTimeout> | undefined
        const exited = await Promise.race([
          runnerDone.then(() => true),
          new Promise<boolean>((r) => (grace = setTimeout(() => r(false), abortGraceMs))),
        ])
        clearTimeout(grace)
        await pidWrite
        killed = exited ? undefined : ((await killOwnedProcessTree(db, agentRunId).catch(() => undefined)), "kill_failed")
      }
    } catch (error) {
      settled = { error }
    } finally {
      clearInterval(timer)
      opts.signal.removeEventListener("abort", onExternalAbort)
    }

    const stdoutFallback =
      settled !== "control" && "outcome" in settled
        ? settled.outcome.stdoutTail
        : undefined
    const stderrFallback =
      settled !== "control" && "outcome" in settled
        ? settled.outcome.failureDetail
        : settled !== "control" && "error" in settled
          ? settled.error instanceof Error
            ? settled.error.message
            : String(settled.error)
          : undefined
    try {
      await checkStageArtifacts("post")
    } catch (error) {
      return { done: true, state: await failTask(agentRunId, "blocked", error instanceof Error ? error.message : String(error), ctx) }
    }
    await writeStageRunLogs({
      runDir: dir,
      outputDir,
      stdoutFallback,
      stderrFallback,
    }).catch(() => undefined)

    if (settled === "control") return { done: true, state: await handleControl(control!, agentRunId, killed) }
    if (opts.signal.aborted) return { done: true, state: (await readTask()).state as TaskState }
    const afterRun = await readTask()
    if (isControl(afterRun.state)) return { done: true, state: await handleControl(afterRun.state, agentRunId) }

    if ("error" in settled || ("outcome" in settled && settled.outcome.exitCode !== 0)) {
      // Preserve a useful policy failure even if the worker crashed after touching protected files.
      try { await checkScope(stage) }
      catch (error) {
        if (error instanceof ProtectedPathsError) return { done: true, state: await failTask(agentRunId, "blocked", error.message, ctx) }
      }
    }
    if ("error" in settled) {
      const e = settled.error
      if (runContext.mode !== "off" || Boolean(deps.hooks?.onError) || isUnknownSideEffectError(e)) {
        const onErrorRes = await runOnErrorHook(hookCtx(), {
          identity: { projectId, taskId, taskRunId: opts.taskRunId, agentRunId, stage },
          error: e,
          skipProcessCleanup: runContext.mode === "off",
          checkpoint: { stage },
        }).catch(() => undefined)
        if (isUnknownSideEffectError(e) && onErrorRes?.requiresReconcile) {
          return {
            done: true,
            state: await failTask(agentRunId, "blocked", `reconcile required: ${onErrorRes.reason ?? "unknown side effect"}`, ctx),
          }
        }
      }
      const kind: ErrorKind = e instanceof SandboxUnverifiedError || e instanceof PermissionDeniedError ? "blocked" : "crash"
      return { done: true, state: await failTask(agentRunId, kind, e instanceof Error ? e.message : "runner error", ctx) }
    }
    const { outcome } = settled
    const contractMode = runContext.mode === "on" ? "v2" : "v1"
    const resolveRoleForStage = (targetStage: string): string => {
      if (targetStage === "done") return "done"
      if (targetStage === "git") return "git-manager"
      const sDef = workflowSnapshot?.stages?.find((s) => s.id === targetStage)
      const prof = profiles.find((p: ProfileSnapshotItem) => p.stage === targetStage && p.enabled !== false)
      return prof?.role ?? sDef?.role ?? DEFAULT_ROLE[targetStage] ?? "unknown"
    }
    let verdict = await verifyHandoff({
      stage,
      outcome,
      outputDir,
      contractMode,
      expectedFromRole: contractMode === "v2" ? role : undefined,
    })
    let reviewVerdict: string | null = null
    let reviewText: string | null = null
    if (verdict.ok && stage === "final-review") {
      try {
        const text = (await readArtifact(outputDir, "final-review.md")).content
        reviewText = text
        const found = new Set([...text.matchAll(/^\s*Verdict:\s*(\S+)\s*$/gim)].map((m) => m[1].toLowerCase()))
        const only = found.size === 1 ? [...found][0] : null
        if (only === "approve" || only === "changes") reviewVerdict = only
        else verdict = { ok: false, schemaVersion: contractMode === "v2" ? 2 : 1, reason: "check_failed", detail: found.size ? "final-review.md has conflicting or invalid Verdict lines" : "final-review.md has no Verdict line" }
      } catch {
        verdict = { ok: false, schemaVersion: contractMode === "v2" ? 2 : 1, reason: "check_failed", detail: "final-review.md unreadable" }
      }
    }

    if (!verdict.ok) {
      if (verdict.reason === "timed_out" && (runContext.mode !== "off" || Boolean(deps.hooks?.onError))) {
        await runOnErrorHook(hookCtx(), {
          identity: { projectId, taskId, taskRunId: opts.taskRunId, agentRunId, stage },
          error: new Error(verdict.detail),
          skipProcessCleanup: runContext.mode === "off",
          checkpoint: { stage },
        }).catch(() => undefined)
      }
      const blockedReasons = new Set(["canonical_override", "identity_mismatch", "revision_mismatch", "receipt_invalid", "path_traversal"])
      const kind: ErrorKind = outcome.errorKind ?? (verdict.reason === "timed_out" ? "timeout" : blockedReasons.has(verdict.reason) ? "blocked" : "crash")
      await db.$transaction(async (tx) => {
        await persistHandoffVerdict(tx, {
          taskId,
          fromRunId: opts.taskRunId,
          verdict,
          fromStage: stage,
          toStage: stage,
          fromRole: role,
          toRole: resolveRoleForStage(stage),
          schemaVersion: contractMode === "v2" ? 2 : 1,
        })
      })
      return { done: true, state: await failTask(agentRunId, kind, `${verdict.reason}: ${verdict.detail}`, ctx) }
    }

    if (opts.signal.aborted) {
      return { done: true, state: (await readTask()).state as TaskState }
    }
    const beforeHandoffRes = await runBeforeHandoffHook(hookCtx(), {
      identity: { projectId, taskId, taskRunId: opts.taskRunId, agentRunId, stage },
      verdictOk: verdict.ok,
      artifacts: verdict.artifacts,
      expectedIdentity: { projectId, taskId, taskRunId: opts.taskRunId, agentRunId, stage },
      receiptRegistration: verification ? receiptRegistration : undefined,
      receiptDir: verification ? receiptDir : undefined,
      receipts: verification ? receipts : undefined,
      revision: contractMode === "v2" ? { baseCommit: stageBaseCommit, inputTreeHash: stageInputTreeHash } : undefined,
    })
    if (beforeHandoffRes.reasonCode === "aborted" || opts.signal.aborted) {
      const curState = await readTask()
      if (isControl(curState.state)) return { done: true, state: await handleControl(curState.state, agentRunId) }
      return { done: true, state: curState.state as TaskState }
    }
    if (beforeHandoffRes.status !== "pass") {
      const rejectedVerdict = {
        ok: false as const,
        schemaVersion: (contractMode === "v2" ? 2 : 1) as 1 | 2,
        reason: "check_failed" as const,
        detail: beforeHandoffRes.reason ?? beforeHandoffRes.reasonCode,
      }
      await db.$transaction(async (tx) => {
        await persistHandoffVerdict(tx, {
          taskId,
          fromRunId: opts.taskRunId,
          verdict: rejectedVerdict,
          fromStage: stage,
          toStage: stage,
          fromRole: role,
          toRole: resolveRoleForStage(stage),
          schemaVersion: contractMode === "v2" ? 2 : 1,
        })
      })
      return {
        done: true,
        state: await failTask(agentRunId, "blocked", beforeHandoffRes.reason ?? beforeHandoffRes.reasonCode, ctx),
      }
    }

    const accepted = verdict
    const baseNext = nextStageInChain(stage)
    let decision: Decision = { kind: "next" }
    let browserQaSkipped: { stage: "browser-qa"; reason: string } | null = null

    if (stage === "verification") {
      let passed = false
      let detail = "test-report.json missing or invalid"
      try {
        const report = await readTestReport(outputDir)
        if (verification && receiptBinding) {
          const currentTree = await snapshotWorktreeTree(wt.path)
          const currentCommit = await run("git", ["rev-parse", "HEAD"], { cwd: wt.path })
          const registered = receiptRegistration && await verifyRegisteredReceipts(receiptDir, receiptRegistration, receipts)
          const fresh = requiredReceiptsPassed(receipts, { ...receiptBinding, treeHash: currentTree })
          // Flags off: the agent's report decides, as before receipts existed; a script that really failed still fails the stage.
          // Tree drift (snapshots, coverage files) and blocked/skipped scripts are informational there.
          passed = runContext.mode === "off"
            ? verificationPassed(report, outcome) && !receipts.some((r) => r.status === "failed")
            : !!registered && verificationPassed(report, outcome, {
              receipts, binding: { ...receiptBinding, baseCommit: currentCommit.exitCode === 0 ? currentCommit.stdout.trim() : null, treeHash: currentTree },
            })
          detail = `required receipts: ${receipts.map((r) => `${r.script}=${r.status}`).join(", ")}; registered=${!!registered}; fresh=${fresh}`
        } else {
          passed = verificationPassed(report, outcome)
          detail = `agent-reported/unverified: passed=${report.passed} failed=${report.failed}`
        }
      } catch {
        // a malformed report counts as a failed verification
      }
      if (!passed) decision = await loopOrFail(detail)
    } else if (stage === "browser-qa") {
      let passed = false
      let detail = "browser-report.json missing or invalid"
      try {
        const report = await readBrowserReport(outputDir)
        passed = browserQaPassed(report, outcome)
        detail = `passed=${report.passed} failed=${report.failed}`
        if (report.skipped === true && passed) {
          browserQaSkipped = {
            stage: "browser-qa",
            reason: redactSecrets(report.reason ?? "").slice(0, 500),
          }
        }
      } catch {
        // a malformed report counts as a failed verification
      }
      if (!passed) decision = await loopOrFail(detail)
    } else if (stage === "implementation" && fingerprintBefore && fingerprintBefore === (await worktreeFingerprint(wt.path))) {
      decision = { kind: "fail", errorKind: "test_fail", reason: "the fix run changed nothing in the worktree; needs human input", retryStage: baseNext }
    } else if (stage === "final-review" && reviewVerdict === "changes") {
      const earlierReviews = await db.aiOfficeAgentRun.count({
        where: { taskRunId: opts.taskRunId, stage: "final-review", status: "succeeded", id: { notIn: [agentRunId] } },
      })
      const owners = [...(reviewText ?? "").matchAll(/^\s*Owner:\s*(developer|human)\s*$/gim)].map((m) => m[1].toLowerCase())
      // Untagged findings count as developer work, so a reviewer that ignores the tags keeps the old behaviour.
      const humanOnly = owners.length > 0 && owners.every((o) => o === "human")
      decision = humanOnly
        ? { kind: "fail", errorKind: "test_fail", reason: "final review: every remaining finding needs a human (Owner: human); the developer agent cannot fix them" }
        : earlierReviews >= MAX_REVIEW_FIX_CYCLES
        ? { kind: "fail", errorKind: "test_fail", reason: `final review still requests changes after ${MAX_REVIEW_FIX_CYCLES} fix cycle; needs human input` }
        : await loopOrFail("final review requested changes")
    }

    let reworkPlannedPayload: Record<string, unknown> | null = null
    if (stage === "implementation" && isFixRerun && decision.kind === "next" && selectiveRerunMode !== "off") {
      const snapshotAfter = await snapshotWorktreeTree(wt.path)
      reworkPlannedPayload = await planReworkAfterImplementation({
        agentRunId,
        implRunDir: dir,
        failedStage: loopCtx.failedStage,
        reportText: loopCtx.fullReport,
        snapshotBefore,
        snapshotAfter,
      })
    }
    const next = resolveNextStage(stage, decision)
    const handoffToStage = (decision.kind === "next" ? next : baseNext) ?? "done"
    // Check before acceptance or the commit boundary, including workflows without git.
    if (decision.kind === "next" && (stage === "final-review" || next === "git" || !next)) {
      try { await checkScope(stage) }
      catch (error) {
        return { done: true, state: await failTask(agentRunId, "blocked", `scope: ${error instanceof Error ? error.message : String(error)}`, ctx) }
      }
    }

    const reason = decision.kind === "next" ? "" : redactSecrets(decision.reason).slice(0, 500)
    let canonicalManifest: HandoffManifestV2 | undefined
    let manifestWriteRef: { path: string; sha256: string } | undefined
    if (contractMode === "v2") {
      const rejectCanonical = async (rejectReason: "revision_mismatch" | "receipt_invalid" | "schema_invalid" | "identity_mismatch" | "hash_mismatch" | "artifact_missing", detail: string) => {
        await db.$transaction(async (tx) => {
          await persistHandoffVerdict(tx, {
            taskId,
            fromRunId: opts.taskRunId,
            verdict: { ok: false, schemaVersion: 2, reason: rejectReason, detail },
            fromStage: stage,
            toStage: handoffToStage,
            fromRole: role,
            toRole: resolveRoleForStage(handoffToStage),
            schemaVersion: 2,
          })
        })
        return { done: true as const, state: await failTask(agentRunId, "blocked", `${rejectReason}: ${detail}`, ctx) }
      }

      const outputTreeHash = await snapshotWorktreeTree(wt.path)
      const currentHead = await readHeadCommit(wt.path)
      if (!stageBaseCommit || !stageInputTreeHash || !outputTreeHash || !currentHead || currentHead.toLowerCase() !== stageBaseCommit.toLowerCase()) {
        return await rejectCanonical("revision_mismatch", "stage baseCommit, inputTreeHash, or outputTreeHash is missing or changed unexpectedly")
      }

      let receiptsVerified = false
      if (verification && receiptBinding) {
        if (!receiptRegistration || !(await verifyRegisteredReceipts(receiptDir, receiptRegistration, receipts))) {
          return await rejectCanonical("receipt_invalid", "registered verification receipts failed integrity check")
        }
        receiptsVerified = true
      }

      const rawMem = frozenMemoryEnvelope ?? policySnapshot?.memoryManifest
      const parsedMem = rawMem
        ? HandoffMemoryEnvelopeSchema.safeParse(rawMem)
        : null
      const memoryEnvelope = parsedMem?.success ? parsedMem.data : undefined
      const toRole = resolveRoleForStage(handoffToStage)
      const manifestResult = await writeCanonicalHandoffManifest(
        dir,
        {
          identity: {
            projectId,
            taskId,
            taskRunId: opts.taskRunId,
            agentRunId,
            fromStage: stage,
            toStage: handoffToStage,
            fromRole: role,
            toRole,
          },
          objective: `${task0.key}: ${task0.title}`,
          acceptanceCriteria: execution?.verification ?? [],
          references: {
            planId: task0.planId ?? null,
            requestId: taskPlan?.requestId ?? null,
          },
          baseCommit: stageBaseCommit,
          inputTreeHash: stageInputTreeHash,
          outputTreeHash,
          branch: wt.branch,
          allowedFiles: effectiveAllowedFiles,
          dependencies: taskDependencies,
          rules: (selectedContext?.selected ?? []).map((r) => ({ id: r.id, version: r.version, sha256: r.sha256 })),
          resolverVersion: selectedContext?.resolverVersion ?? runContext.resolverVersion ?? "1",
          indexDigest: runContext.indexDigest ?? "",
          policyDigest: selectedContext?.policyDigest ?? "",
          ...(memoryEnvelope ? { memory: memoryEnvelope } : {}),
          permissionSnapshot: permissionSnapshots?.[stage] ?? null,
          runContextPermissionFallback: runContext.permissionSnapshot,
          receipts: verification ? receipts : [],
          receiptsVerified,
          artifacts: accepted.artifacts,
          agentSupply: {
            claimedChecks: accepted.handoff.claimedChecks,
            changes: accepted.handoff.changes,
            remainingRisks: accepted.handoff.remainingRisks,
            blockers: accepted.handoff.blockers,
            nextStep: accepted.handoff.nextStep,
            extraChecks: accepted.handoff.extraChecks,
          },
        },
        {
          receipts: verification ? receipts : undefined,
          receiptBinding: verification && receiptBinding ? { ...receiptBinding, baseCommit: stageBaseCommit } : undefined,
          ...(memoryEnvelope ? { memoryDigest: memoryEnvelope.memoryDigest } : {}),
        }
      )
      if (!manifestResult.ok) {
        const mappedReason =
          manifestResult.reason === "identity_mismatch" ||
          manifestResult.reason === "revision_mismatch" ||
          manifestResult.reason === "hash_mismatch" ||
          manifestResult.reason === "receipt_invalid" ||
          manifestResult.reason === "artifact_missing"
            ? manifestResult.reason
            : "schema_invalid"
        return await rejectCanonical(mappedReason, manifestResult.detail)
      }
      canonicalManifest = manifestResult.manifest
      manifestWriteRef = { path: `${taskId}/${agentRunId}/handoff-manifest.json`, sha256: manifestResult.sha256 }
    }
    let inputMeta: { inputKind: InputRequest["kind"]; itemLabels: string[]; htmlPath: string } | null = null
    if (decision.kind === "fail" && decision.input) {
      const { htmlPath } = await writeInputRequestArtifact({
        artifactsRoot: opts.artifactsRoot,
        taskId,
        taskKey: task0.key,
        taskTitle: task0.title,
        stage: decision.retryStage ?? stage,
        request: decision.input,
      })
      const itemLabels =
        decision.input.kind === "missing_env"
          ? decision.input.items.map((item) => item.key)
          : decision.input.items.map((item) => item.label)
      inputMeta = { inputKind: decision.input.kind, itemLabels, htmlPath }
    }
    let state: TaskState
    try {
      await checkStageArtifacts("complete")
      state = await completeStage()
    } catch (e) {
      if (e instanceof ControlInterrupt) e.agentRunId = agentRunId
      throw e
    } finally {
      activeAgentRunId = undefined
    }

    if (state === "FAILED" || state === "NEEDS_INPUT" || state === "COMPLETED") return { done: true, state }
    return { done: false, next }

    function completeStage() {
     return db.$transaction(async (tx): Promise<TaskState> => {
      if (manifestWriteRef) {
        await tx.aiOfficeArtifact.create({
          data: {
            taskId,
            planId: task0.planId,
            path: manifestWriteRef.path,
            type: "application/json",
            sha256: manifestWriteRef.sha256,
            producedByRunId: agentRunId,
            version: 1,
          },
        })
      }
      await persistHandoffVerdict(tx, {
        taskId,
        fromRunId: opts.taskRunId,
        verdict: accepted,
        fromStage: stage,
        toStage: handoffToStage,
        fromRole: role,
        toRole: resolveRoleForStage(handoffToStage),
        schemaVersion: contractMode === "v2" ? 2 : 1,
        ...(canonicalManifest ? { manifest: canonicalManifest, manifestRef: manifestWriteRef } : {}),
      })
      const rel = (p: string) => `${taskId}/${agentRunId}/out/${p}`
      for (const a of accepted.artifacts)
        await tx.aiOfficeArtifact.create({
          data: { taskId, planId: task0.planId, path: rel(a.path), type: a.type, sha256: a.sha256, producedByRunId: agentRunId, version: 1 },
        })
      await tx.aiOfficeAgentRun.update({
        where: { id: agentRunId },
        data: {
          status: "succeeded",
          exitCode: outcome.exitCode,
          pid: outcome.pid ?? null,
          sessionId: outcome.sessionId ?? null,
          endedAt: new Date(),
          errorKind: decision.kind === "fail" ? decision.errorKind : null,
        },
      })
      await ev(tx, "run.completed", {
        ...ctx, agentRunId, usage: outcome.usage ?? null,
        ...(stage === "verification" ? {
          executionMode: scripted ? "scripted" : "agent",
          verification: verification && decision.kind === "next" ? "runner-receipts" : "unverified",
          agentExtraChecks: "unverified", receiptHash: receiptRegistration?.sha256 ?? null,
        } : {}),
      })
      if (reworkPlannedPayload) {
        await ev(tx, "rework.planned", reworkPlannedPayload)
        await recordAuditLog(tx, {
          actor: ACTOR,
          action: "rework.planned",
          target: taskId,
          after: { runId: opts.taskRunId, ...reworkPlannedPayload },
        })
      }

      if (decision.kind === "fail") {
        await tx.aiOfficeTaskRun.update({ where: { id: opts.taskRunId }, data: { status: "failed", endedAt: new Date() } })
        const to = inputMeta ? "NEEDS_INPUT" : "FAILED"
        await hop(tx, to)
        // Retrying the stage that changed nothing would only repeat it, so a retry resumes at retryStage with the code as it is.
        await ev(
          tx,
          inputMeta ? "task.needs_input" : "task.failed",
          inputMeta
            ? { ...ctx, stage: decision.retryStage ?? ctx.stage, agentRunId, errorKind: decision.errorKind, reason, ...inputMeta }
            : { ...ctx, stage: decision.retryStage ?? ctx.stage, agentRunId, errorKind: decision.errorKind, reason }
        )
        return to
      }
      if (decision.kind === "loop") {
        if (stage === "verification" || stage === "browser-qa") await ev(tx, "test.failed", { ...ctx, agentRunId, detail: reason })
        await hop(tx, "RUNNING", { reason })
        return "RUNNING"
      }
      if (browserQaSkipped) {
        await ev(tx, "browser_qa.skipped", browserQaSkipped)
      }
      if (next) {
        await moveTo(tx, STAGE_STATE[next])
        return STAGE_STATE[next]
      }
      await moveTo(tx, "COMPLETED")
      await tx.aiOfficeTaskRun.update({ where: { id: opts.taskRunId }, data: { status: "succeeded", endedAt: new Date() } })
      await ev(tx, "task.completed", { attempt: taskRun.attempt, adapter: "pipeline" })
      await recordAuditLog(tx, { actor: ACTOR, action: "task.completed", target: taskId, after: { runId: opts.taskRunId } })
      return "COMPLETED"
     })
    }
  }

  async function executeGitStage(): Promise<StageStep> {
    platformStage = "git"
    activeAgentStage = undefined
    activeAgentRunId = undefined
    const before = await readTask()
    if (isControl(before.state)) return { done: true, state: await handleControl(before.state, null) }
    if (before.state !== STAGE_STATE["git"]) await db.$transaction((tx) => moveTo(tx, STAGE_STATE["git"]))

    await db.$transaction(async (tx) => {
      await ev(tx, "run.started", { stage: "git" })
    })

    const lastImplRun = await db.aiOfficeAgentRun.findFirst({
      where: { taskRunId: opts.taskRunId, stage: "implementation", status: "succeeded" },
      orderBy: { createdAt: "desc" },
    })
    let rawMessage = ""
    if (lastImplRun) {
      try {
        const artPath = path.join(opts.artifactsRoot, taskId, lastImplRun.id, "out", "commit-message.md")
        rawMessage = await fsp.readFile(artPath, "utf8")
      } catch {
        // ignore if not present in artifacts
      }
    }
    if (!rawMessage.trim() && wt.path) {
      try {
        const wtPath = path.join(wt.path, "commit-message.md")
        rawMessage = await fsp.readFile(wtPath, "utf8")
      } catch {
        // ignore if not present in worktree
      }
    }

    let commitMessage = ""
    if (rawMessage.trim()) {
      const firstLine = rawMessage.split(/\r?\n/)[0].trim()
      if (firstLine) {
        commitMessage = firstLine.slice(0, 200)
      }
    }
    if (!commitMessage) {
      commitMessage = `${task0.key}: ${task0.title}`
    }

    let receipt: { path: string; sha256: string } | null = null
    let reportArtifact: { path: string; sha256: string } | null = null
    let decision: Decision = { kind: "next" }

    let generated: string[] = []
    try {
      const setupDir = assertSafeArtifactPath(opts.artifactsRoot, `${taskId}/setup`)
      const genRaw = await readArtifact(setupDir, "generated.json")
      const parsed = JSON.parse(genRaw.content)
      if (Array.isArray(parsed)) {
        generated = parsed.filter((item): item is string => typeof item === "string")
      }
    } catch {
      // No generated.json yet; treat as empty.
    }

    try {
      await checkAction("platform:git", { capability: "git", action: "platform.commit", target: wt.branch,
        command: "commit-task", args: [wt.branch, sharedBranch ?? project.defaultBranch, commitMessage], cwd: wt.path }, "platform.commit")
      await checkScope("git")
      const { sha, report } = await commit({
        ...(await scopeOptions()),
        generated,
        branch: wt.branch,
        message: commitMessage,
        protectedBranches: Array.isArray(project.protectedBranches) ? (project.protectedBranches as string[]) : ["main"],
        run,
      })
      const gitDir = assertSafeArtifactPath(opts.artifactsRoot, `${taskId}/git`)
      await fsp.mkdir(gitDir, { recursive: true })
      const safeReport: CommitTaskReport = { ...(report ?? { ignored: [], held: [], outsidePlan: [], deleted: [] }), scope: { mode: fileScopePolicy?.mode ?? "off", enforcement: fileScopePolicy?.legacy ? "legacy-report-only" : fileScopePolicy?.mode === "on" ? "strict" : "report-only" } }
      const reportWrite = await writeArtifactAtomic(gitDir, "git-report.md", redactSecrets(formatGitReport(safeReport)))
      reportArtifact = { path: `${taskId}/git/git-report.md`, sha256: reportWrite.sha256 }
      const w = await writeArtifactAtomic(
        gitDir,
        "git-receipt.json",
        JSON.stringify({ branch: wt.branch, sha, reportPath: reportArtifact.path })
      )
      receipt = { path: `${taskId}/git/git-receipt.json`, sha256: w.sha256 }
    } catch (e) {
      if (e instanceof OutsideProjectError) {
        decision = await loopOrFail(`git: ${e.message}`)
      } else {
        const kind: ErrorKind = e instanceof ProtectedBranchError || e instanceof ProtectedPathsError || e instanceof OutsidePlanError || e instanceof PermissionDeniedError ? "blocked" : "crash"
        decision = { kind: "fail", errorKind: kind, reason: `git: ${(e as Error).message}` }
      }
    }

    const next = resolveNextStage("git", decision)
    const reason = decision.kind === "next" ? "" : redactSecrets(decision.reason).slice(0, 500)

    let state: TaskState
    try {
      state = await completeGitStage()
    } catch (e) {
      if (e instanceof ControlInterrupt) e.agentRunId = null
      throw e
    }

    if (state === "FAILED" || state === "NEEDS_INPUT" || state === "COMPLETED") return { done: true, state }
    return { done: false, next }

    function completeGitStage() {
      return db.$transaction(async (tx): Promise<TaskState> => {
        if (reportArtifact) {
          await tx.aiOfficeArtifact.create({
            data: {
              taskId,
              planId: task0.planId,
              path: reportArtifact.path,
              type: "markdown",
              sha256: reportArtifact.sha256,
              producedByRunId: null,
              version: 1,
            },
          })
        }
        if (receipt) {
          await tx.aiOfficeArtifact.create({
            data: {
              taskId,
              planId: task0.planId,
              path: receipt.path,
              type: "json",
              sha256: receipt.sha256,
              producedByRunId: null,
              version: 1,
            },
          })
        }

        if (decision.kind === "fail") {
          await tx.aiOfficeTaskRun.update({ where: { id: opts.taskRunId }, data: { status: "failed", endedAt: new Date() } })
          const to = decision.input ? "NEEDS_INPUT" : "FAILED"
          await hop(tx, to)
          await ev(tx, "run.failed", { stage: "git" })
          await ev(tx, decision.input ? "task.needs_input" : "task.failed", { stage: "git", errorKind: decision.errorKind, reason })
          return to
        }

        if (decision.kind === "loop") {
          await ev(tx, "run.failed", { stage: "git" })
          await hop(tx, "RUNNING", { reason })
          return "RUNNING"
        }

        await ev(tx, "run.completed", { stage: "git" })

        if (next) {
          await moveTo(tx, STAGE_STATE[next])
          return STAGE_STATE[next]
        }
        // With a shared branch the task stays REVIEWING until push (and deployment) succeed: finishTask completes it.
        if (!sharedBranch) await completeTask(tx)
        return "COMPLETED"
      })
    }
  }

  async function completeTask(tx: PrismaTransactionClient) {
    await moveTo(tx, "COMPLETED")
    await tx.aiOfficeTaskRun.update({ where: { id: opts.taskRunId }, data: { status: "succeeded", endedAt: new Date() } })
    await ev(tx, "task.completed", { attempt: taskRun.attempt, adapter: "pipeline" })
    await recordAuditLog(tx, { actor: ACTOR, action: "task.completed", target: taskId, after: { runId: opts.taskRunId } })
  }

  let taskDependencies: Array<{
    taskId: string
    taskKey?: string
    acceptedCommit: string | null
    reportHash: string | null
  }> = []

  try {
    let cur = await readTask()
    if (["COMPLETED", "CANCELLED", "FAILED", "NEEDS_INPUT"].includes(cur.state)) return { finalState: cur.state as TaskState }
    if (isControl(cur.state)) return { finalState: await handleControl(cur.state, null) }

    if (taskRun.status === "cancelled") {
      return {
        finalState: await finalizeTerminal(
          await failTask(null, "blocked", `resume: task run '${opts.taskRunId}' is already '${taskRun.status}'`)
        ),
      }
    }
    if (typeof db.aiOfficeTaskRun?.findFirst === "function") {
      const competingRun = await db.aiOfficeTaskRun.findFirst({
        where: { taskId, id: { notIn: [opts.taskRunId] }, status: { in: ["pending", "running"] } },
      })
      if (competingRun) {
        return { finalState: cur.state as TaskState }
      }
    }
    const existingRunningAgent = await db.aiOfficeAgentRun.findFirst({
      where: { taskRunId: opts.taskRunId, status: "running" },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    })
    if (existingRunningAgent) {
      const lease = evaluateAgentLease(existingRunningAgent, { heartbeatTimeoutMs: 60_000 })
      if (lease.state === "active") {
        return { finalState: cur.state as TaskState }
      }
      return {
        finalState: await finalizeTerminal(
          await failTask(
            null,
            "blocked",
            `resume: un-reaped agent run '${existingRunningAgent.id}' has expired lease; reconcile required`
          ),
          "stale lease"
        ),
      }
    }

    // Freeze the rollout decision and grants in the same write that starts the run.
    // A persisted policy, including a pending base binding, survives redelivery regardless of status.
    await initializeScope()
    const scopeSnapshot = () => JSON.parse(JSON.stringify({ ...policySnapshot, fileScopePolicy }))
    if (cur.state === "QUEUED") {
      await db.$transaction(async (tx) => {
        await hop(tx, "RUNNING")
        await tx.aiOfficeTaskRun.update({ where: { id: opts.taskRunId }, data: { status: "running", startedAt: new Date(), policySnapshot: scopeSnapshot() } })
        await ev(tx, "task.started", { attempt: taskRun.attempt, adapter: "pipeline" })
      })
      cur = await readTask()
    } else if (!policySnapshot?.fileScopePolicy) {
      await db.aiOfficeTaskRun.update({ where: { id: opts.taskRunId }, data: { policySnapshot: scopeSnapshot() } })
    }
    if (!["RUNNING", "VERIFYING", "REVIEWING"].includes(cur.state)) return { finalState: cur.state as TaskState }

    try {
      await checkAction("platform:setup", {
        capability: "start", action: "pipeline.start", target: taskId,
        command: "pipeline", args: [opts.taskRunId], cwd: project.repoRoot,
      }, "pipeline.start")
      await checkAction("platform:setup", {
        capability: "artifacts", action: "platform.artifacts", target: path.join(opts.artifactsRoot, taskId),
        command: "write-artifacts", args: [], cwd: opts.artifactsRoot,
      }, "platform.artifacts")
      const dependencyRows = await db.aiOfficeTaskDependency.findMany({
        where: { taskId },
        include: { dependsOnTask: true },
        orderBy: { createdAt: "asc" },
      })
      taskDependencies = dependencyRows.map((row) => ({
        taskId: row.dependsOnTaskId,
        taskKey: row.dependsOnTask.key,
        acceptedCommit: null,
        reportHash: null,
      }))
      const planApproval = await db.aiOfficeApproval.findFirst({
        where: { scope: "plan", targetId: task0.planId },
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      })
      const taskApproval = await db.aiOfficeApproval.findFirst({
        where: { scope: "task", targetId: taskId },
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      })
      let approvalStatus: "approved" | "missing" | "not_required" = "not_required"
      if (planApproval) {
        if (planApproval.action === "revoke") approvalStatus = "missing"
        else if (runContext.mode === "on" && taskPlan?.digest && planApproval.digest !== taskPlan.digest) approvalStatus = "missing"
        else if (planApproval.action === "approve") approvalStatus = "approved"
      }
      if (taskApproval?.action === "revoke") approvalStatus = "missing"
      if (opts.signal.aborted) {
        return { finalState: (await readTask()).state as TaskState }
      }
      const beforeTaskRes = await runBeforeTaskHook(hookCtx(), {
        identity: { projectId, taskId, taskRunId: opts.taskRunId },
        approvalStatus,
        dependencies: dependencyRows.map((row) => ({
          key: row.dependsOnTask.key,
          state: row.dependsOnTask.state,
        })),
        allowedFiles: effectiveAllowedFiles,
        scopeMode: fileScopePolicy?.mode ?? "off",
        legacyScope: fileScopePolicy?.legacy ?? true,
        baseCommit: fileScopePolicy?.baseCommit ?? null,
        baseCommitPending: fileScopePolicy?.baseCommitPending,
        rulesMode: runContext.mode,
        runDir: safeHookDir(opts.artifactsRoot, `${taskId}/runs/${opts.taskRunId}`),
      })
      if (beforeTaskRes.reasonCode === "aborted" || opts.signal.aborted) {
        const curState = await readTask()
        if (isControl(curState.state)) return { finalState: await handleControl(curState.state, null) }
        return { finalState: curState.state as TaskState }
      }
      if (beforeTaskRes.status !== "pass") {
        const msg = beforeTaskRes.requiresReconcile
          ? `reconcile required: ${beforeTaskRes.reason ?? beforeTaskRes.reasonCode}`
          : beforeTaskRes.reason ?? beforeTaskRes.reasonCode
        return { finalState: await finalizeTerminal(await failTask(null, "blocked", msg), msg) }
      }
      const checkpoint = policySnapshot?.retryCheckpoint as { stage?: string } | undefined
      if (checkpoint?.stage && checkpoint.stage !== "implementation") {
        if (!cur.worktreePath || !cur.branch) throw new Error("Missing worktree for the failed stage")
        await fsp.access(path.join(cur.worktreePath, ".git"))
      }
      if (sharedBranch && !(await integrationBranchExists(project.repoRoot, sharedBranch, run))) {
        throw new Error(`Nhánh chung '${sharedBranch}' chưa tồn tại trong repo`)
      }
      wt = await ensureWorktree({
        repoRoot: project.repoRoot,
        worktreesRoot: opts.worktreesRoot,
        projectKey: project.key,
        taskKey: task0.key,
        baseBranch: sharedBranch ?? project.defaultBranch,
        run,
      })
      if (cur.branch && cur.branch !== wt.branch) {
        throw new Error(`resume branch mismatch: expected '${cur.branch}', got '${wt.branch}'`)
      }
      if (cur.worktreePath && path.resolve(cur.worktreePath) !== path.resolve(wt.path)) {
        throw new Error(`resume worktree path mismatch: expected '${cur.worktreePath}', got '${wt.path}'`)
      }
      if (runContext.mode === "on" && runContext.baseCommit) {
        const head = await readHeadCommit(wt.path)
        if (!head || head.toLowerCase() !== runContext.baseCommit.toLowerCase()) {
          throw new Error(`resume baseCommit mismatch: expected '${runContext.baseCommit}', got '${head ?? "unknown"}'`)
        }
      }
      const prerequisites = dependencyRows.map((row) => ({
        key: row.dependsOnTask.key,
        branch: row.dependsOnTask.branch,
        state: row.dependsOnTask.state,
      }))
      if (sharedBranch) {
        // With a shared branch, finished tasks are already merged into it: the worktree only has to be up to date with it.
        await syncTaskWithIntegration({ worktreePath: wt.path, branch: sharedBranch, prerequisites, run })
      } else {
        dependencyBranches = dependencyRows.flatMap((row) => (row.dependsOnTask.branch ? [row.dependsOnTask.branch] : []))
        await mergeDependencyBranches({ worktreePath: wt.path, dependencies: prerequisites, run })
      }
      projectDir = await resolveProjectDir(project.repoRoot, run)
      projectPath = await projectPathIn(wt.path, projectDir)
      try {
        if (!fileScopePolicy) throw new Error("Missing file scope snapshot")
        if (fileScopePolicy.projectId !== projectId || fileScopePolicy.taskId !== taskId || fileScopePolicy.schemaVersion !== 1) throw new Error("File scope snapshot identity/schema mismatch")
        if (!["off", "shadow", "on"].includes(fileScopePolicy.mode) || !Array.isArray(fileScopePolicy.allowedFiles)) throw new Error("Invalid file scope snapshot")
        if (fileScopePolicy.baseCommitPending) {
          const base = await run("git", ["merge-base", "HEAD", sharedBranch ?? project.defaultBranch], { cwd: wt.path })
          if (base.exitCode !== 0 || !/^[a-f0-9]{40,64}$/.test(base.stdout.trim())) throw new Error("Cannot bind file scope base commit")
          fileScopePolicy.baseCommit = base.stdout.trim()
          delete fileScopePolicy.baseCommitPending
          await db.aiOfficeTaskRun.update({ where: { id: opts.taskRunId }, data: { policySnapshot: scopeSnapshot() } })
        }
        if (strictScope() && !/^[a-f0-9]{40,64}$/.test(fileScopePolicy.baseCommit ?? "")) throw new Error("Missing frozen file scope base commit")
        if (strictScope() && !effectiveAllowedFiles.some((file) => normalizeScopePath(file))) throw new OutsidePlanError([], true)
      } catch (error) {
        if (error instanceof ProtectedPathsError || strictScope()) throw error
        await scopeWarning("setup", error)
      }
      if (memoryMode === "on" && !runContext.memoryManifest) {
        const headCommit = await readHeadCommit(wt.path)
        const sourceCommit = headCommit ?? runContext.baseCommit ?? "HEAD"
        const memoryRoot = deps.memoryFs
          ? projectPath
          : await fsp.access(projectPath).then(() => projectPath, () => project.repoRoot)
        const frozen = await freezeMemorySnapshot({
          project: { id: projectId, repoRoot: memoryRoot },
          sourceCommit,
          query: {
            taskId,
            stage: stages[0] ?? "implementation",
            tags: execution?.tags ?? [],
            allowedFiles: effectiveAllowedFiles,
            stackVersions: {},
          },
          fs: memoryFs,
        })
        const envelope = toHandoffMemoryEnvelope({
          manifest: frozen.manifest,
          memoryDigest: frozen.digest,
        })
        const sourceRunId =
          (policySnapshot?.retryCheckpoint as { sourceRunId?: string } | undefined)?.sourceRunId ??
          runContext.delta?.sourceRunId
        let prevMemoryManifest: MemoryManifest | undefined
        if (sourceRunId) {
          const prevRun =
            typeof db.aiOfficeTaskRun?.findUnique === "function"
              ? await db.aiOfficeTaskRun.findUnique({ where: { id: sourceRunId }, select: { policySnapshot: true } }).catch(() => null)
              : await db.aiOfficeTaskRun.findFirst({ where: { id: sourceRunId } }).catch(() => null)
          const prevSnap = prevRun?.policySnapshot as Record<string, unknown> | null | undefined
          prevMemoryManifest =
            (prevSnap?.runContext as RunContext | undefined)?.memoryManifest ??
            (prevSnap?.memoryManifest as MemoryManifest | undefined)
        }
        const delta = sourceRunId ? memoryDelta(prevMemoryManifest, frozen.manifest) : undefined
        runContext = {
          ...runContext,
          memoryMode: "on",
          memoryManifest: frozen.manifest,
          memoryDigest: frozen.digest,
          memoryPromptBlock: frozen.promptBlock,
          ...(delta ? { memoryDelta: { sourceRunId, ...delta } } : {}),
        }
        frozenMemoryEnvelope = envelope
        await db.$transaction(async (tx) => {
          await tx.aiOfficeTaskRun.update({
            where: { id: opts.taskRunId },
            data: {
              policySnapshot: JSON.parse(
                JSON.stringify({
                  ...policySnapshot,
                  fileScopePolicy,
                  runContext,
                  memoryManifest: envelope,
                })
              ),
            },
          })
          await ev(tx, "memory.snapshot_frozen", {
            memoryDigest: frozen.digest,
            indexDigest: frozen.manifest.indexDigest,
            entryCount: frozen.manifest.entries.length,
            ...(sourceRunId ? { sourceRunId } : {}),
            ...(delta ? { memoryDelta: delta } : {}),
          })
        })
      }
      const { generated } = await prepare(projectPath, opts.signal)
      const setupDir = assertSafeArtifactPath(opts.artifactsRoot, `${taskId}/setup`)
      let previousGenerated: string[] = []
      try {
        const existing = await readArtifact(setupDir, "generated.json")
        const parsed = JSON.parse(existing.content)
        if (Array.isArray(parsed)) {
          previousGenerated = parsed.filter((item): item is string => typeof item === "string")
        }
      } catch {
        // No previous generated.json or unreadable; start fresh.
      }
      const mergedGenerated = Array.from(new Set([...previousGenerated, ...generated])).sort()
      await writeArtifactAtomic(setupDir, "generated.json", JSON.stringify(mergedGenerated))
    } catch (err) {
      const onErr =
        runContext.mode !== "off" || Boolean(deps.hooks?.onError) || isUnknownSideEffectError(err)
          ? await runOnErrorHook(hookCtx(), {
              identity: { projectId, taskId, taskRunId: opts.taskRunId, stage: platformStage },
              error: err,
              skipProcessCleanup: true,
            }).catch(() => undefined)
          : undefined
      const baseMsg = `worktree: ${(err as Error).message}`
      const msg =
        isUnknownSideEffectError(err) && onErr?.requiresReconcile
          ? `reconcile required: ${baseMsg}`
          : baseMsg
      return { finalState: await finalizeTerminal(await failTask(null, "blocked", msg), msg) }
    }
    if (cur.branch !== wt.branch || cur.worktreePath !== wt.path)
      await db.aiOfficeTask.update({ where: { id: taskId }, data: { branch: wt.branch, worktreePath: wt.path } })

    /**
     * Stage Push then stage Deployment, both after the task is COMPLETED.
     * Push: merge the task into the project's shared branch and push that branch.
     * Deployment: bring the dev database up to date and rebuild the app container from the shared branch.
     * A conflict, a failed push or a failed build is reported as events (and the stage turns red) and returned,
     * so finishTask fails the task instead of completing it.
     */
    async function integrateCompletedTask(): Promise<{ stage: "push" | "deployment"; reason: string } | null> {
      if (!sharedBranch) return null
      platformStage = "push"
      activeAgentStage = undefined
      activeAgentRunId = undefined
      const record = (type: string, payload: Record<string, unknown>) =>
        db.$transaction((tx) => ev(tx, type, payload)).catch(() => undefined)
      const stageEvent = (type: "run.started" | "run.completed" | "run.failed", stage: "push" | "deployment", extra: Record<string, unknown> = {}) =>
        record(type, { stage, ...extra })

      let integrationWt = ""
      await stageEvent("run.started", "push")
      let result: Awaited<ReturnType<typeof integrateTask>>
      // The advisory lock lives in a Prisma transaction whose timeout does not stop work(): size it to the worst case
      // (merge + prepare + every post-merge script) and abort the checks before it expires, so the merge reset still
      // runs under the lock and a second task cannot merge into the same worktree meanwhile.
      const postMergeScripts = (execution?.verificationScripts?.scripts ?? []).filter((script) => ["lint", "typecheck", "test"].includes(script))
      const lockTimeoutMs = 20 * 60_000 + postMergeScripts.length * VERIFICATION_SCRIPT_TIMEOUT_MS
      const checksAc = new AbortController()
      const checksSignal = AbortSignal.any([opts.signal, checksAc.signal])
      const checksDeadline = setTimeout(() => checksAc.abort(), lockTimeoutMs - 2 * 60_000)
      checksDeadline.unref?.()
      try {
        const work = async () => {
          await checkAction("platform:push", { capability: "git", action: "platform.integrate", target: sharedBranch,
            command: "integrate-task", args: [wt.branch, sharedBranch, "origin"], cwd: project.repoRoot }, "platform.integrate")
          integrationWt = await (deps.ensureIntegrationWorktree ?? ensureIntegrationWorktree)({
            repoRoot: project.repoRoot,
            worktreesRoot: opts.worktreesRoot,
            projectKey: project.key,
            branch: sharedBranch,
            run,
          })
          return (deps.integrateTask ?? integrateTask)({
            integrationWorktree: integrationWt,
            branch: sharedBranch,
            taskKey: task0.key,
            taskBranch: wt.branch,
            remote: "origin",
            protectedBranches: Array.isArray(project.protectedBranches) ? (project.protectedBranches as string[]) : ["main"],
            run,
            ...(execution?.verificationScripts ? {
              verify: async (cwd: string) => {
                const summary: string[] = []
                try {
                  const integrationProject = await projectPathIn(cwd, projectDir)
                  await prepare(integrationProject, checksSignal)
                  const verification = execution.verificationScripts!
                  const scripts = postMergeScripts
                  if (!scripts.length) return { ok: true, summary: "" }
                  const verificationDir = await resolveTaskDirectory(integrationProject, projectRelativeAppDir(projectDir, verification.appDir))
                  const npmCli = findNpmCli() ?? (deps.runNodeScript ? "npm-cli.js" : null)
                  if (!npmCli) return { ok: false, summary: "npm not found next to the Node binary running the worker" }
                  for (const script of scripts) {
                    const res = await runScript(npmCli, ["run", script], {
                      cwd: verificationDir, timeoutMs: VERIFICATION_SCRIPT_TIMEOUT_MS, signal: checksSignal,
                    })
                    summary.push(`${script}=${res.exitCode}`)
                    if (checksAc.signal.aborted) return { ok: false, summary: `${summary.join(", ")}: integration lock budget exhausted` }
                    if (res.exitCode !== 0 || res.timedOut || res.error) {
                      const tail = redactSecrets([res.stdout, res.stderr, res.error, res.timedOut ? "timed out" : ""].filter(Boolean).join("\n")).trim().slice(-300)
                      return { ok: false, summary: `${summary.join(", ")}${tail ? `: ${tail}` : ""}` }
                    }
                  }
                  return { ok: true, summary: summary.join(", ") }
                } catch (err) {
                  const tail = redactSecrets(err instanceof Error ? err.message : String(err)).trim().slice(-300)
                  return { ok: false, summary: `${summary.length ? `${summary.join(", ")}: ` : ""}${tail}` }
                }
              },
            } : {}),
          })
        }
        // One merge at a time per project: two tasks finishing together must not use the same worktree.
        result =
          typeof db.$transaction === "function" && typeof db.$executeRaw === "function"
            ? await db.$transaction(
                async (tx) => {
                  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`integration-${project.id}`}))`
                  return work()
                },
                // Dependency setup and post-merge checks run while holding the integration lock.
                { timeout: lockTimeoutMs, maxWait: 60_000 }
              )
            : await work()
      } catch (err) {
        integrationStatus = "failed"
        if (runContext.mode !== "off" || Boolean(deps.hooks?.onError) || isUnknownSideEffectError(err)) {
          await runOnErrorHook(hookCtx(), {
            identity: { projectId, taskId, taskRunId: opts.taskRunId, stage: "push" },
            error: err,
            skipProcessCleanup: true,
          }).catch(() => undefined)
        }
        const reason = redactSecrets(err instanceof IntegrationChecksFailedError ? `checks failed after merge: ${err.summary}` : err instanceof Error ? err.message : String(err)).slice(0, 500)
        await record("task.integration_failed", {
          branch: sharedBranch,
          reason,
          ...(err instanceof IntegrationConflictError ? { files: err.files.slice(0, 20) } : {}),
        })
        await stageEvent("run.failed", "push", { reason })
        return { stage: "push", reason }
      } finally {
        clearTimeout(checksDeadline)
      }
      await record("task.integrated", {
        branch: sharedBranch,
        sha: result.sha,
        merged: result.merged,
        pushed: result.pushed,
        ...(result.pushError ? { pushError: redactSecrets(result.pushError) } : {}),
      })
      if (result.pushed) {
        integrationStatus = "integrated"
        await stageEvent("run.completed", "push")
      } else {
        integrationStatus = "failed"
        const reason = `đã gộp vào nhánh chung nhưng push lỗi: ${redactSecrets(result.pushError ?? "")}`.slice(0, 500)
        await stageEvent("run.failed", "push", { reason })
        return { stage: "push", reason }
      }

      // Stage Deployment (only for projects with a deploy configuration)
      let deployCfg: ReturnType<typeof deployConfigOf>
      try {
        deployCfg = deployConfigOf(project)
      } catch (err) {
        deploymentStatus = "failed"
        const reason = (err as Error).message
        await record("task.deployment_failed", { reason })
        await stageEvent("run.failed", "deployment", { reason })
        return { stage: "deployment", reason }
      }
      if (!deployCfg) return null
      const deployInput = { integrationWorktree: integrationWt, projectDir, config: deployCfg }
      const skip = (deps.deploymentSkipReason ?? deploymentSkipReason)(deployInput)
      if (skip) {
        deploymentStatus = "skipped"
        // Nothing to build yet: the Deployment stage stays idle instead of showing "running".
        await record("stage.skipped", { stage: "deployment", reason: skip })
        return null
      }
      await stageEvent("run.started", "deployment")
      platformStage = "deployment"
      try {
        await checkAction("platform:deployment", { capability: "deploy", action: "platform.deploy", target: deployCfg.projectName,
          command: "deploy-project", args: [JSON.stringify(deployCfg), result.sha], cwd: integrationWt }, "platform.deploy")
      } catch (error) {
        deploymentStatus = "failed"
        const reason = error instanceof Error ? error.message : String(error)
        await record("task.deployment_failed", { reason })
        await stageEvent("run.failed", "deployment", { reason })
        return { stage: "deployment", reason }
      }
      const outcome = await (deps.deployProject ?? deployProject)({
        project: { id: project.id, key: project.key, repoRoot: project.repoRoot },
        ...deployInput,
        storageRoot,
        sha: result.sha,
        run,
      })
      if (outcome.status === "deployed") {
        deploymentStatus = "deployed"
        await record("task.deployed", { sha: outcome.sha, projectName: outcome.projectName, ...(outcome.port ? { port: outcome.port } : {}) })
        await stageEvent("run.completed", "deployment")
      } else if (outcome.status === "skipped") {
        deploymentStatus = "skipped"
        await record("stage.skipped", { stage: "deployment", reason: outcome.reason })
        await stageEvent("run.completed", "deployment", { skipped: true })
      } else {
        deploymentStatus = "failed"
        const reason = redactSecrets(outcome.reason).slice(0, 500)
        await record("task.deployment_failed", { reason })
        await stageEvent("run.failed", "deployment", { reason })
        return { stage: "deployment", reason }
      }
      return null
    }

    /** The task is COMPLETED only once every stage, push and deployment included, has succeeded. */
    async function finishTask(): Promise<TaskState> {
      if (!sharedBranch) return "COMPLETED"
      const failure = await integrateCompletedTask()
      if (failure) return failTask(null, "crash", `${failure.stage}: ${failure.reason}`, { stage: failure.stage })
      await db.$transaction((tx) => completeTask(tx))
      await writePlanProgress(db, task0.planId, opts.artifactsRoot)
      return "COMPLETED"
    }

    async function preflight(): Promise<TaskState | null> {
      if ((SELF_HOSTED_PROJECT_KEYS as readonly string[]).includes(project.key)) {
        return null
      }
      try {
        platformStage = "preflight"
        await checkAction("platform:preflight", { capability: "database", action: "platform.database", target: project.key,
          command: "provision-database", args: [project.key], cwd: project.repoRoot }, "platform.database")
        const safeSubdir = (base: string, rel: string) =>
          rel === "." || rel === "" ? base : assertSafeArtifactPath(base, rel.replace(/\/+$/, ""))
        // project.repoRoot is already the project folder in the main checkout (projectDir is its prefix inside the repo).
        const mainProjectPath = project.repoRoot
        const projectDb = await provisionDb({
          key: project.key,
          projectPath: mainProjectPath,
          run,
        })
        const appDirSetting =
          (project as { appDir?: string | null }).appDir ??
          (project.deployConfig as { appDir?: string } | null)?.appDir ??
          "app"
        const appDirInMain = safeSubdir(mainProjectPath, appDirSetting)
        const appDirInWorktree = safeSubdir(projectPath, appDirSetting)

        const legacyCandidates = LEGACY_DBS[project.key]
        if (legacyCandidates?.length) {
          for (const candidate of legacyCandidates) {
            if (!/^[a-z0-9_]+$/.test(candidate)) {
              throw new Error(`Invalid legacy DB name: ${candidate}`)
            }
          }
          const querySql = `SELECT d.datname, pg_get_userbyid(d.datdba) FROM pg_database d WHERE d.datname IN (${legacyCandidates
            .map((name) => `'${name}'`)
            .join(", ")});`
          const checkRes = await run(
            "docker",
            ["exec", "-i", "app-db-1", "psql", "-U", "personal_workspace", "-d", "postgres", "-At", "-F", "|"],
            { cwd: mainProjectPath, input: querySql }
          )
          if (checkRes.exitCode !== 0) {
            throw new Error(`legacy DB check failed: ${checkRes.stderr.trim() || checkRes.exitCode}`)
          }
          const rows = checkRes.stdout
            .split(/\r?\n/)
            .map((line) => line.trim())
            .filter(Boolean)
            .map((line) => {
              const [name, owner] = line.split("|")
              return { name: name ?? "", owner: owner ?? "" }
            })
            .filter((row) => row.name.length > 0)

          if (rows.length > 0) {
            const existingDbs = rows.map((row) => row.name)
            const roles = [
              ...new Set(
                rows
                  .map((row) => row.owner)
                  .filter((owner) => owner && owner !== "postgres" && owner !== "personal_workspace")
              ),
            ]
            const dropStatements = [
              ...existingDbs.map((dbName) => `DROP DATABASE IF EXISTS "${dbName}";`),
              ...roles.map((roleName) => `DROP ROLE IF EXISTS "${roleName}";`),
            ]
            const items = [{ label: "Xóa DB cũ trên app-db-1 (cổng 5433)", detail: dropStatements }]
            const digest = computeInputDigest(items)
            const approval = await db.aiOfficeApproval.findFirst({
              where: { targetId: taskId, scope: "db_delete", digest },
              orderBy: [{ createdAt: "desc" }, { id: "desc" }],
            })
            if (!approval) {
              return await failTask(null, "blocked", "Cần duyệt xóa DB cũ trên app-db-1 (cổng 5433)", {
                stage: "preflight",
                input: {
                  kind: "approve_db_delete",
                  items,
                  dropLegacy: { host: "5433", databases: existingDbs, roles },
                },
              })
            }
            if (approval.action === "approve") {
              const dropRes = await run(
                "docker",
                ["exec", "-i", "app-db-1", "psql", "-U", "personal_workspace", "-d", "postgres", "-v", "ON_ERROR_STOP=1"],
                { cwd: mainProjectPath, input: dropStatements.join("\n") + "\n" }
              )
              if (dropRes.exitCode !== 0) {
                throw new Error(`legacy DB drop failed: ${dropRes.stderr.trim() || dropRes.exitCode}`)
              }
            }
          }
        }

        // With a shared branch the dev DB is brought up to date by the Deployment stage, from that branch's own worktree.
        // Syncing from the main checkout here would run Prisma in a folder with no node_modules once the app is merged to main.
        let syncResult: Awaited<ReturnType<typeof syncDb>> = sharedBranch
          ? { kind: "up-to-date" }
          : await syncDb({
              db: projectDb,
              appDirInMain,
              storageRoot,
              approvedMigrations: [],
              run,
            })
        if (syncResult.kind === "needs-approval") {
          const items = syncResult.migrations.map((m) => ({
            label: m.name,
            detail: m.statements,
          }))
          const digest = computeInputDigest(items)
          const approval = await db.aiOfficeApproval.findFirst({
            where: { targetId: taskId, scope: "db_delete", digest },
            orderBy: [{ createdAt: "desc" }, { id: "desc" }],
          })
          if (approval?.action === "revoke") {
            return await failTask(
              null,
              "blocked",
              "preflight: bạn đã từ chối migration phá dữ liệu trên DB dev, DB dev chưa được cập nhật. Sửa migration trên main rồi chạy lại task.",
              { stage: "preflight" }
            )
          }
          if (approval) {
            syncResult = await syncDb({
              db: projectDb,
              appDirInMain,
              storageRoot,
              approvedMigrations: syncResult.migrations.map((m) => m.name),
              run,
            })
          } else {
            return await failTask(null, "blocked", "Migration trên main có câu lệnh phá dữ liệu trên DB dev", {
              stage: "preflight",
              input: {
                kind: "approve_db_delete",
                items,
                migrations: syncResult.migrations.map((m) => m.name),
                dumpPath: path.join(storageRoot, "db-dumps", projectDb.key, "<timestamp>.sql"),
              },
            })
          }
        }
        if (syncResult.kind === "restored") {
          return await failTask(
            null,
            "blocked",
            `preflight: dev DB migration failed and restored from ${syncResult.dump}: ${syncResult.error}`,
            { stage: "preflight" }
          )
        }

        await checkAction("platform:preflight", { capability: "database", action: "platform.database-env", target: projectDb.key,
          command: "write-database-env", args: [appDirInMain], cwd: appDirInWorktree }, "platform.database-env")
        const envResult = await writeEnv({
          db: projectDb,
          appDirInWorktree,
          appDirInMain,
          key: project.key,
          storageRoot,
          run,
        })
        if (envResult.missing.length > 0) {
          return await failTask(null, "blocked", "Thiếu biến môi trường trong .env.example", {
            stage: "preflight",
            input: { kind: "missing_env", items: envResult.missing },
          })
        }

        return null
      } catch (err) {
        const onErr =
          runContext.mode !== "off" || Boolean(deps.hooks?.onError) || isUnknownSideEffectError(err)
            ? await runOnErrorHook(hookCtx(), {
                identity: { projectId, taskId, taskRunId: opts.taskRunId, stage: "preflight" },
                error: err,
                skipProcessCleanup: true,
              }).catch(() => undefined)
            : undefined
        const baseMsg = `preflight: ${(err as Error).message}`
        const msg =
          isUnknownSideEffectError(err) && onErr?.requiresReconcile
            ? `reconcile required: ${baseMsg}`
            : baseMsg
        return await failTask(null, "blocked", msg, {
          stage: "preflight",
        })
      }
    }

    const preflightStop = await preflight()
    if (preflightStop) return { finalState: await finalizeTerminal(preflightStop) }

    // The graph lives in the main checkout, which preflight has just brought up to date: refresh it once per run.
    // A failed update only warns; the agents keep the old graph.
    if (graphInfo.available) {
      graphInfo = await (deps.updateGraph ?? updateGraphBeforePlanning)({
        mainRepoDir: project.repoRoot,
        info: graphInfo,
        db,
        run,
        signal: opts.signal,
        emitWarning: async (reason) => {
          await db
            .$transaction((tx) => ev(tx, "graph.warning", { reason: redactSecrets(reason).slice(0, 500) }))
            .catch(() => undefined)
        },
      })
    }

    // Code was already committed on the task branch: a retry after a failed push/deployment only re-integrates.
    const retryStage = (policySnapshot?.retryCheckpoint as { stage?: string } | undefined)?.stage
    if (retryStage === "push" || retryStage === "deployment") return { finalState: await finalizeTerminal(await finishTask()) }

    let stage = await startStage(cur.state)
    while (stage) {
      if (opts.signal.aborted) break
      const step = stage === "git" ? await executeGitStage() : await executeStage(stage)
      await writePlanProgress(db, task0.planId, opts.artifactsRoot)
      if (step.done) {
        return { finalState: await finalizeTerminal(step.state === "COMPLETED" ? await finishTask() : step.state) }
      }
      stage = step.next
    }
    return { finalState: await finalizeTerminal((await readTask()).state as TaskState) }
  } catch (err) {
    if (err instanceof ControlInterrupt) return { finalState: await finalizeTerminal(await handleControl(err.control, err.agentRunId)) }
    if (err instanceof PermissionDeniedError) return { finalState: await finalizeTerminal(await failTask(null, "blocked", err.message)) }
    if (err instanceof ConcurrencyVersionError) {
      const t = await readTask()
      if (isControl(t.state)) return { finalState: await finalizeTerminal(await handleControl(t.state, null)) }
      throw err
    }
    if (runContext.mode !== "off" || Boolean(deps.hooks?.onError) || isUnknownSideEffectError(err)) {
      await runOnErrorHook(hookCtx(), {
        identity: { projectId, taskId, taskRunId: opts.taskRunId, agentRunId: activeAgentRunId ?? null, stage: activeAgentStage ?? platformStage },
        error: err,
        skipProcessCleanup: true,
      }).catch(() => undefined)
    }
    throw err
  }
}
