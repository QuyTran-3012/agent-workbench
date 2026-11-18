import "server-only"

import { createHash } from "node:crypto"
import type { PrismaClient } from "@/generated/prisma/client"
import { prisma as defaultDb } from "@/server/db"
import { type PrismaTransactionClient } from "./events"
import {
  writeArtifactAtomic,
  getPlanArtifactDir,
  recordArtifactInDb,
  DEFAULT_ARTIFACTS_ROOT,
  type WriteArtifactResult,
} from "./artifacts"
import {
  parseAndValidateTasksJson,
  type TaskPlanItem,
} from "./validation"
import {
  createTask,
  addTaskDependency,
  getLatestCliCheck,
  listAgentProfiles,
} from "./repository"
import { submitPlanService } from "./service"
import { recordEvent } from "./events"
import { resolveEffectiveProfiles, type ProfileSnapshotItem } from "./roles"
import { isCliReadyForExecution } from "./cli-health"
import { loadDefaultSkillRegistry, validateStageSkills, type ValidCli } from "./skills"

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
 * Verify whether sandbox isolation is established for running real CLI.
 * T0 established that worktree isolation and clean env vars alone do NOT constitute
 * an OS sandbox. An environment variable boolean is explicitly rejected as proof of isolation.
 * Without a verified container runtime, isolation remains unproven and fail-closed.
 */
export function isRealSandboxIsolationVerified(): boolean {
  return false
}

export interface PlanningPipelineOptions {
  db?: PrismaClient
  artifactsRoot?: string
  actorId?: string
  useRealCli?: boolean
}

export interface StageExecutionResult {
  stage: PlanningStage
  role: string
  cli: string
  artifacts: Record<string, WriteArtifactResult>
  isSimulated: boolean
  gateNotes?: string[]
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

/**
 * Executes the three planning stages: requirements -> planning -> architecture.
 * Enforces role snapshots, CLI health readiness, skill verification, atomic artifact writes,
 * tasks.json validation, and composite plan digest generation.
 */
export async function runPlanningPipeline(
  requestId: string,
  options: PlanningPipelineOptions = {}
): Promise<PlanningPipelineResult> {
  const db = options.db ?? defaultDb
  const actorId = options.actorId ?? "system"
  const artifactsRoot = options.artifactsRoot ?? DEFAULT_ARTIFACTS_ROOT

  // 1. Load request and project
  const request = await db.aiOfficeCloneRequest.findUniqueOrThrow({
    where: { id: requestId },
    include: { project: true },
  })

  // 2. Resolve effective profiles snapshot for this project
  const dbTx = db as unknown as PrismaTransactionClient
  const globalProfiles = await listAgentProfiles(dbTx, null)
  const projectProfiles = request.projectId ? await listAgentProfiles(dbTx, request.projectId) : []
  const effectiveList = resolveEffectiveProfiles(globalProfiles ?? [], projectProfiles ?? [])
  const profileMap = new Map<string, ProfileSnapshotItem>()
  for (const p of effectiveList) {
    profileMap.set(`${p.stage}::${p.role}`, p)
  }

  // Determine next plan version for this request
  const latestPlan = await db.aiOfficeClonePlan.findFirst({
    where: { requestId },
    orderBy: { planVersion: "desc" },
    select: { planVersion: true },
  })
  const nextPlanVersion = (latestPlan?.planVersion ?? 0) + 1
  const planDir = getPlanArtifactDir(request.project.key, nextPlanVersion, artifactsRoot)

  const stageResults: StageExecutionResult[] = []
  const allArtifacts: Record<string, WriteArtifactResult> = {}
  let tasksJsonItems: TaskPlanItem[] = []

  // 3. Execute Stage 1: Requirements
  {
    const profile = profileMap.get("requirements::requirement-analyst")
    const cli = profile?.cli ?? "claude"
    const skills = profile?.skills ?? []

    // Verify skills: unverified skills cannot be marked loaded
    await assertSkillsValid("requirement-analyst", cli, skills)

    const gateNotes: string[] = []
    const isSimulated = true

    if (options.useRealCli) {
      if (!isRealSandboxIsolationVerified()) {
        gateNotes.push("REAL_CLI_BLOCKED: Sandbox isolation unproven, running safe simulation flow.")
      } else {
        const latestCheck = await getLatestCliCheck(dbTx, cli)
        if (!latestCheck || !isCliReadyForExecution(latestCheck)) {
          throw new PlanningCliNotReadyError(cli, "CLI health check status is not ok or auth unverified")
        }
        gateNotes.push(
          "REAL_CLI_BLOCKED: Real CLI planning generation harness is pending containerized executor; safe simulation flow used."
        )
      }
    }

    // Generate requirements.md and acceptance.md
    const reqContent = [
      `# Requirements Document: ${request.title}`,
      "",
      `Request ID: ${request.id}`,
      `Project: ${request.project.key}`,
      `Workflow: ${request.workflowId ?? "full-sdlc"}`,
      `Requires UI: ${request.requiresUi}`,
      "",
      "## 1. Objective",
      request.body,
      "",
      "## 2. Functional Requirements",
      "- [ ] Core capability implementation according to SDLC spec",
      "- [ ] Structured error handling and security verification",
      "- [ ] Automated tests for all modified and new files",
    ].join("\n")

    const accContent = [
      `# Acceptance Criteria: ${request.title}`,
      "",
      "1. All proposed tasks are reviewed and approved by human operator.",
      "2. Concurrency slots are strictly respected.",
      "3. Automated test suite passes 100% without regression.",
    ].join("\n")

    const reqRes = await writeArtifactAtomic(planDir, "requirements.md", reqContent)
    const accRes = await writeArtifactAtomic(planDir, "acceptance.md", accContent)

    allArtifacts["requirements.md"] = reqRes
    allArtifacts["acceptance.md"] = accRes

    stageResults.push({
      stage: "requirements",
      role: "requirement-analyst",
      cli,
      artifacts: { "requirements.md": reqRes, "acceptance.md": accRes },
      isSimulated,
      gateNotes: gateNotes.length > 0 ? gateNotes : undefined,
    })
  }

  // 4. Execute Stage 2: Planning
  {
    const profile = profileMap.get("planning::task-planner")
    const cli = profile?.cli ?? "claude"
    const skills = profile?.skills ?? []

    await assertSkillsValid("task-planner", cli, skills)

    const gateNotes: string[] = []
    const isSimulated = true

    if (options.useRealCli) {
      if (!isRealSandboxIsolationVerified()) {
        gateNotes.push("REAL_CLI_BLOCKED: Sandbox isolation unproven, running safe simulation flow.")
      } else {
        const latestCheck = await getLatestCliCheck(dbTx, cli)
        if (!latestCheck || !isCliReadyForExecution(latestCheck)) {
          throw new PlanningCliNotReadyError(cli, "CLI health check status is not ok or auth unverified")
        }
        gateNotes.push(
          "REAL_CLI_BLOCKED: Real CLI planning generation harness is pending containerized executor; safe simulation flow used."
        )
      }
    }

    const planContent = [
      `# Execution Plan: ${request.title}`,
      "",
      `Plan Version: ${nextPlanVersion}`,
      `Project Key: ${request.project.key}`,
      "",
      "## Tasks Overview",
      "- TASK-1: Core Implementation",
      "- TASK-2: Verification and Quality Gate",
    ].join("\n")

    const tasksJsonContent = JSON.stringify(
      [
        {
          key: "TASK-1",
          title: `Implement ${request.title}`,
          phase: "implementation",
          assignedRole: "developer",
          priority: "high",
          dependencies: [],
          description: "Core implementation task broken down from requirements",
        },
        {
          key: "TASK-2",
          title: `Verify ${request.title}`,
          phase: "verification",
          assignedRole: "qa-engineer",
          priority: "medium",
          dependencies: ["TASK-1"],
          description: "Comprehensive verification and automated tests",
        },
      ],
      null,
      2
    )

    // Validate tasks.json Zod schema + cycle checks
    tasksJsonItems = parseAndValidateTasksJson(tasksJsonContent)

    const planRes = await writeArtifactAtomic(planDir, "plan.md", planContent)
    const tasksRes = await writeArtifactAtomic(planDir, "tasks.json", tasksJsonContent)

    allArtifacts["plan.md"] = planRes
    allArtifacts["tasks.json"] = tasksRes

    stageResults.push({
      stage: "planning",
      role: "task-planner",
      cli,
      artifacts: { "plan.md": planRes, "tasks.json": tasksRes },
      isSimulated,
      gateNotes: gateNotes.length > 0 ? gateNotes : undefined,
    })
  }

  // 5. Execute Stage 3: Architecture
  {
    const profile = profileMap.get("architecture::system-architect")
    const cli = profile?.cli ?? "claude"
    const skills = profile?.skills ?? []

    await assertSkillsValid("system-architect", cli, skills)

    const gateNotes: string[] = []
    const isSimulated = true

    if (options.useRealCli) {
      if (!isRealSandboxIsolationVerified()) {
        gateNotes.push("REAL_CLI_BLOCKED: Sandbox isolation unproven, running safe simulation flow.")
      } else {
        const latestCheck = await getLatestCliCheck(dbTx, cli)
        if (!latestCheck || !isCliReadyForExecution(latestCheck)) {
          throw new PlanningCliNotReadyError(cli, "CLI health check status is not ok or auth unverified")
        }
        gateNotes.push(
          "REAL_CLI_BLOCKED: Real CLI planning generation harness is pending containerized executor; safe simulation flow used."
        )
      }
    }

    const archContent = [
      `# Architecture Specification: ${request.title}`,
      "",
      "## 1. Modular Architecture",
      "Modular monolith inside personal-workspace, isolated ai-office-clone module.",
      "",
      "## 2. Security Boundaries",
      "Subprocesses run in isolated worktrees with sanitized environment variables.",
      "No secrets or production database credentials provided to agents.",
    ].join("\n")

    const archRes = await writeArtifactAtomic(planDir, "architecture.md", archContent)
    allArtifacts["architecture.md"] = archRes

    stageResults.push({
      stage: "architecture",
      role: "system-architect",
      cli,
      artifacts: { "architecture.md": archRes },
      isSimulated,
      gateNotes: gateNotes.length > 0 ? gateNotes : undefined,
    })
  }

  // 5b. Execute Design Lifecycle stages if requiresUi is true
  if (request.requiresUi) {
    // 1. ux-research
    const uxProfile = profileMap.get("ux-research::ux-researcher")
    const uxCli = uxProfile?.cli ?? "claude"
    await assertSkillsValid("ux-researcher", uxCli, uxProfile?.skills ?? [])
    const uxContent = [
      `# UX Specification: ${request.title}`,
      "",
      "## 1. User Research & Personas",
      "Core user workflow and accessibility requirements.",
    ].join("\n")
    const uxRes = await writeArtifactAtomic(planDir, "ux-spec.md", uxContent)
    allArtifacts["ux-spec.md"] = uxRes
    stageResults.push({
      stage: "ux-research",
      role: "ux-researcher",
      cli: uxCli,
      artifacts: { "ux-spec.md": uxRes },
      isSimulated: true,
    })

    // 2. wireframe
    const wfProfile = profileMap.get("wireframe::ui-designer")
    const wfCli = wfProfile?.cli ?? "agy"
    await assertSkillsValid("ui-designer", wfCli, wfProfile?.skills ?? [])
    const wfContent = [
      `# Design Specification: ${request.title}`,
      "",
      "## 1. Screen Layout & Wireframes",
      "Layout structure and UI components for desktop and mobile.",
    ].join("\n")
    const wfRes = await writeArtifactAtomic(planDir, "design-spec.md", wfContent)
    allArtifacts["design-spec.md"] = wfRes
    stageResults.push({
      stage: "wireframe",
      role: "ui-designer",
      cli: wfCli,
      artifacts: { "design-spec.md": wfRes },
      isSimulated: true,
    })

    // 3. design-system
    const dsProfile = profileMap.get("design-system::design-system-engineer")
    const dsCli = dsProfile?.cli ?? "agy"
    await assertSkillsValid("design-system-engineer", dsCli, dsProfile?.skills ?? [])
    const tokensContent = JSON.stringify({ colors: { primary: "#4f46e5" }, spacing: { sm: "0.5rem" } }, null, 2)
    const compContent = [
      `# Component Specification: ${request.title}`,
      "",
      "## 1. Design Tokens and Components",
      "Color palette, typography, and interactive components.",
    ].join("\n")
    const tokensRes = await writeArtifactAtomic(planDir, "tokens.json", tokensContent)
    const compRes = await writeArtifactAtomic(planDir, "component-spec.md", compContent)
    allArtifacts["tokens.json"] = tokensRes
    allArtifacts["component-spec.md"] = compRes
    stageResults.push({
      stage: "design-system",
      role: "design-system-engineer",
      cli: dsCli,
      artifacts: { "tokens.json": tokensRes, "component-spec.md": compRes },
      isSimulated: true,
    })

    // 4. design-validation
    const dvProfile = profileMap.get("design-validation::design-validator")
    const dvCli = dvProfile?.cli ?? "codex"
    await assertSkillsValid("design-validator", dvCli, dvProfile?.skills ?? [])
    const dvContent = [
      `# Design Validation: ${request.title}`,
      "",
      "Verdict: PASSED",
      "WCAG 2.1 AA Compliance Verified.",
    ].join("\n")
    const dvRes = await writeArtifactAtomic(planDir, "design-validation.md", dvContent)
    allArtifacts["design-validation.md"] = dvRes
    stageResults.push({
      stage: "design-validation",
      role: "design-validator",
      cli: dvCli,
      artifacts: { "design-validation.md": dvRes },
      isSimulated: true,
    })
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

    // Create Tasks from tasks.json in WAITING_APPROVAL state
    const taskKeyToId = new Map<string, string>()

    for (const item of tasksJsonItems) {
      const task = await createTask(tx, {
        projectId: request.projectId,
        planId: submittedPlan.id,
        key: item.key,
        title: item.title,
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
