import { randomUUID } from "node:crypto"
import { capturePermissionSnapshots, PermissionPolicySchema, PermissionGrantSchema, PermissionDeniedError, loadPermissionState, assertPlatformAction, type PermissionSnapshot } from "./execution-permissions"
import { captureRunContext, resolveRulesMode, readContextRevision, type RunContext } from "./run-context"
import { runHostCommand } from "./process"
import { loadTaskExecution } from "./task-execution"
import { approvedScopeGrants } from "./human-decision"
import { resolveTaskScope, filterSkillsByScope } from "./skill-scope"
import path from "node:path"
import { loadSeedProfilesFromYaml } from "./roles-seed"
import { createHash } from "node:crypto"
import { prisma } from "@/server/db"
import type { PrismaClient } from "@/generated/prisma/client"
import { recordAuditLog } from "./audit"
import { recordEvent, type PrismaTransactionClient } from "./events"

import { EXECUTION_STAGES, type ExecutionStage } from "./adapters/types"

type DbClient = PrismaClient | PrismaTransactionClient
import { type ProjectUpdateInput } from "./projects"
import {
  addTaskDependency,
  createAgentProfile,
  createPlan,
  createProject,
  createRequest,
  createTaskRun,
  deleteAgentProfile,
  deleteProject,
  getAgentProfileById,
  getLatestApprovalDecision,
  getLatestCliCheck,
  getPlanWithDetails,
  getProjectById,
  getProjectByKey,
  getRequestWithDetails,
  getTaskDependencies,
  getTaskWithDetails,
  listAgentProfiles,
  listPlans,
  listProjects,
  listRequests,
  listTasks,
  recordApproval,
  seedAgentProfiles,
  supersedeOldPlans,
  updateAgentProfileWithVersion,
  updateProjectWithVersion,
  updateTaskStateWithVersion,
} from "./repository"
import { isCliReadyForExecution } from "./cli-health"
import {
  captureProfileSnapshot,
  checkDeveloperQaCliConflict,
  resolveEffectiveProfiles,
  type AgentProfileCreateInput,
  type AgentProfileUpdateInput,
  type BaseProfileRecord,
} from "./roles"
import { resolvePolicy } from "./policy"
import { DEFAULT_ROLE } from "./pipeline"
import {
  loadDefaultSkillRegistry,
  resolveConfigPath,
  validateStageSkills,
  type SkillIssue,
  type ValidCli,
} from "./skills"
import { assertValidTaskTransition, isRetryableTaskState } from "./state-machine"
import { type TaskState } from "./types"
import {
  type ApprovalInput,
  ApprovalInputSchema,
  DependencyMapSchema,
  type DesignApprovalInput,
  DesignApprovalInputSchema,
  type PlanCreateInput,
  type ProjectCreateInput,
  type RequestCreateInput,
  type StartTaskInput,
} from "./validation"
import {
  DESIGN_STAGE_IDS,
  loadWorkflows,
  resolveWorkflowStages,
  workflowSnapshot,
} from "./workflows"

export class DesignApprovalMissingError extends Error {
  constructor(public readonly taskId: string, public readonly reason?: string) {
    super(
      `Task '${taskId}' requires design approval before starting: ${reason ?? "active design approval missing or digest mismatch"}.`
    )
    this.name = "DesignApprovalMissingError"
  }
}

export class DesignArtifactsMissingError extends Error {
  constructor(public readonly planId: string) {
    super(`Cannot approve design for plan '${planId}': design artifacts are missing.`)
    this.name = "DesignArtifactsMissingError"
  }
}

export class DesignDigestMismatchError extends Error {
  constructor(public readonly expectedDigest: string, public readonly receivedDigest: string) {
    super(
      `Design approval rejected: digest mismatch. Expected '${expectedDigest}', received '${receivedDigest}'.`
    )
    this.name = "DesignDigestMismatchError"
  }
}

export class PlanDigestMismatchError extends Error {
  constructor(public readonly expectedDigest: string, public readonly receivedDigest: string) {
    super(
      `Approval rejected: digest mismatch. Active plan digest is '${expectedDigest}', received '${receivedDigest}'.`
    )
    this.name = "PlanDigestMismatchError"
  }
}

export class PlanVersionOutdatedError extends Error {
  constructor(public readonly activeVersion: number, public readonly receivedVersion: number) {
    super(
      `Approval rejected: plan version ${receivedVersion} is outdated. Active plan version is ${activeVersion}.`
    )
    this.name = "PlanVersionOutdatedError"
  }
}

export class PlanVersionSequenceError extends Error {
  constructor(public readonly expectedVersion: number, public readonly receivedVersion: number) {
    super(
      `Plan version must be ${expectedVersion}; received ${receivedVersion}.`
    )
    this.name = "PlanVersionSequenceError"
  }
}

export class TaskDependencyBlockedError extends Error {
  constructor(public readonly taskId: string, public readonly blockingTaskIds: string[]) {
    super(
      `Cannot start task '${taskId}': unfulfilled dependencies [${blockingTaskIds.join(", ")}].`
    )
    this.name = "TaskDependencyBlockedError"
  }
}

export class TaskDependencyLockedError extends Error {
  constructor(public readonly taskId: string, public readonly state: string) {
    super(`Cannot remove dependency from task '${taskId}' in state '${state}'.`)
    this.name = "TaskDependencyLockedError"
  }
}

export class TaskDependencyNotFoundError extends Error {
  constructor(public readonly taskId: string, public readonly dependsOnTaskId: string) {
    super(`Dependency '${dependsOnTaskId}' not found for task '${taskId}'.`)
    this.name = "TaskDependencyNotFoundError"
  }
}

export class TaskSkillBlockedError extends Error {
  constructor(public readonly taskId: string, public readonly issues: SkillIssue[]) {
    super(
      `Cannot start task '${taskId}': skill validation failed [${issues.map((i) => `${i.skill}:${i.code}`).join(", ")}].`
    )
    this.name = "TaskSkillBlockedError"
  }
}

export class TaskMissingApprovalError extends Error {
  constructor(public readonly taskId: string) {
    super(`Cannot start task '${taskId}': valid plan approval is required before starting.`)
    this.name = "TaskMissingApprovalError"
  }
}

export class ConcurrencyLimitExceededError extends Error {
  constructor(
    public readonly projectId: string,
    public readonly limit: number,
    public readonly activeCount: number
  ) {
    super(
      `Project '${projectId}' concurrency limit reached (${activeCount}/${limit} active task runs).`
    )
    this.name = "ConcurrencyLimitExceededError"
  }
}

// -------------------------------------------------------------
// Project & Request Service
// -------------------------------------------------------------

export async function createProjectService(
  input: ProjectCreateInput,
  actorId: string
) {
  return prisma.$transaction(async (tx) => {
    const project = await createProject(tx, input)

    await recordAuditLog(tx, {
      actor: actorId,
      action: "project.create",
      target: project.id,
      after: { key: project.key, name: project.name },
    })

    await recordEvent(tx, {
      projectId: project.id,
      type: "project.created",
      payload: { key: project.key, name: project.name },
    })

    return project
  })
}

export async function createRequestService(
  input: RequestCreateInput,
  actorId: string
) {
  return prisma.$transaction(async (tx) => {
    const request = await createRequest(tx, input)

    await recordAuditLog(tx, {
      actor: actorId,
      action: "request.create",
      target: request.id,
      after: { title: request.title, projectId: request.projectId },
    })

    await recordEvent(tx, {
      projectId: request.projectId,
      requestId: request.id,
      type: "request.created",
      payload: { title: request.title },
    })

    return request
  })
}

// -------------------------------------------------------------
// Plan Submission & Invalidation Service
// -------------------------------------------------------------

export async function submitPlanService(
  input: PlanCreateInput,
  actorId: string,
  client?: DbClient
) {
  const db = (client ?? prisma) as PrismaClient
  return db.$transaction(async (tx) => {
    const request = await tx.aiOfficeRequest.findUniqueOrThrow({
      where: { id: input.requestId },
    })

    // Serialize plan-version allocation for this request.
    await tx.$queryRaw`SELECT id FROM ai_office_requests WHERE id = ${input.requestId} FOR UPDATE`
    const latestPlan = await tx.aiOfficePlan.findFirst({
      where: { requestId: input.requestId },
      orderBy: { planVersion: "desc" },
      select: { planVersion: true },
    })
    const expectedVersion = (latestPlan?.planVersion ?? 0) + 1
    if (input.planVersion !== expectedVersion) {
      throw new PlanVersionSequenceError(expectedVersion, input.planVersion)
    }

    // Supersede older active plans for this request
    await supersedeOldPlans(tx, input.requestId, input.planVersion)

    // Invalidate previously APPROVED tasks back to WAITING_APPROVAL
    // (§5.2: APPROVED --> WAITING_APPROVAL: plan version mới)
    const affectedTasks = await tx.aiOfficeTask.findMany({
      where: {
        plan: { requestId: input.requestId },
        state: "APPROVED",
      },
    })

    for (const task of affectedTasks) {
      await updateTaskStateWithVersion(tx, {
        taskId: task.id,
        expectedVersion: task.version,
        nextState: "WAITING_APPROVAL",
      })

      await recordEvent(tx, {
        projectId: request.projectId,
        requestId: request.id,
        taskId: task.id,
        type: "task.state_changed",
        payload: {
          from: "APPROVED",
          to: "WAITING_APPROVAL",
          reason: `Invalidated by new plan version ${input.planVersion}`,
        },
      })
    }

    const plan = await createPlan(tx, {
      ...input,
      status: "active",
    })

    await recordAuditLog(tx, {
      actor: actorId,
      action: "plan.submit",
      target: plan.id,
      after: {
        planVersion: plan.planVersion,
        digest: plan.digest,
        requestId: plan.requestId,
      },
    })

    await recordEvent(tx, {
      projectId: request.projectId,
      requestId: request.id,
      type: "plan.created",
      payload: {
        planId: plan.id,
        planVersion: plan.planVersion,
        digest: plan.digest,
      },
    })

    return plan
  })
}

// -------------------------------------------------------------
// Plan & Task Approval Service
// -------------------------------------------------------------

export async function approvePlanService(input: ApprovalInput, client?: DbClient) {
  const data = ApprovalInputSchema.parse(input)
  if (data.scope !== "plan") {
    throw new Error("approvePlanService only accepts plan-scope approvals.")
  }

  const db = (client ?? prisma) as PrismaClient
  return db.$transaction(async (tx) => {
    // Find active plan by targetId (could be planId or requestId)
    const plan = await tx.aiOfficePlan.findFirst({
      where: {
        OR: [{ id: data.targetId }, { requestId: data.targetId }],
        status: "active",
      },
      include: {
        request: true,
      },
      orderBy: { planVersion: "desc" },
    })

    if (!plan) {
      throw new Error(`Active plan not found for target '${data.targetId}'.`)
    }

    // Verify digest matches active plan (Acceptance Criteria: "duyệt digest cũ bị từ chối")
    if (plan.digest.toLowerCase() !== data.digest.toLowerCase()) {
      throw new PlanDigestMismatchError(plan.digest, data.digest)
    }

    // Verify plan version matches active plan
    if (data.planVersion !== plan.planVersion) {
      throw new PlanVersionOutdatedError(plan.planVersion, data.planVersion!)
    }

    const taskIds = data.taskIds ?? []
    const selectedTasks = await tx.aiOfficeTask.findMany({
      where: { planId: plan.id, id: { in: taskIds } },
    })
    if (selectedTasks.length !== taskIds.length) {
      throw new Error("Every approved task must belong to the active plan.")
    }
    const expectedState = data.action === "approve" ? "WAITING_APPROVAL" : "APPROVED"
    if (selectedTasks.some((task) => task.state !== expectedState)) {
      throw new Error(
        `Cannot ${data.action} plan tasks unless all selected tasks are ${expectedState}.`
      )
    }

    // Record approval
    const approval = await recordApproval(tx, {
      ...data,
      targetId: plan.id,
      planVersion: plan.planVersion,
      digest: plan.digest,
    })

    const nextState = data.action === "approve" ? "APPROVED" : "WAITING_APPROVAL"
    const updatedTasks = []
    for (const task of selectedTasks) {
      const updated = await updateTaskStateWithVersion(tx, {
        taskId: task.id,
        expectedVersion: task.version,
        nextState,
      })
      updatedTasks.push(updated)

      await recordEvent(tx, {
        projectId: plan.request.projectId,
        requestId: plan.request.id,
        taskId: task.id,
        type: "task.state_changed",
        payload: {
          from: expectedState,
          to: nextState,
          approvalId: approval.id,
        },
      })
    }

    await recordAuditLog(tx, {
      actor: data.actorId,
      action: data.action === "approve" ? "plan.approve" : "plan.revoke",
      target: plan.id,
      after: {
        planVersion: plan.planVersion,
        digest: plan.digest,
        taskIds,
      },
    })

    await recordEvent(tx, {
      projectId: plan.request.projectId,
      requestId: plan.request.id,
      type: data.action === "approve" ? "approval.recorded" : "approval.revoked",
      payload: {
        approvalId: approval.id,
        scope: approval.scope,
        planVersion: plan.planVersion,
        digest: plan.digest,
        taskIds,
      },
    })

    return {
      approval,
      approvedTasks: data.action === "approve" ? updatedTasks : [],
      affectedTasks: updatedTasks,
    }
  })
}

// -------------------------------------------------------------
// Design Approval Service & Digest Calculation
// -------------------------------------------------------------

export async function computePlanDesignDigest(
  tx: PrismaTransactionClient | PrismaClient,
  planId: string
): Promise<string | null> {
  const artifacts =
    (await (tx as PrismaClient).aiOfficeArtifact?.findMany?.({
      where: { planId },
    })) ?? []
  const designArtifacts = artifacts.filter((a) => {
    const base = path.basename(a.path).toLowerCase()
    return (
      base === "ux-spec.md" ||
      base === "design-spec.md" ||
      base === "tokens.json" ||
      base === "design-tokens.json" ||
      base === "component-spec.md" ||
      base === "design-validation.md" ||
      base === "design-report.json"
    )
  })
  if (designArtifacts.length === 0) return null

  designArtifacts.sort((a, b) =>
    path.basename(a.path).localeCompare(path.basename(b.path))
  )
  const compositeInput = designArtifacts
    .map((a) => `${path.basename(a.path)}:${a.sha256}`)
    .join("\n")
  return createHash("sha256").update(compositeInput).digest("hex")
}

export async function approveDesignService(
  input: DesignApprovalInput,
  client?: DbClient
) {
  const data = DesignApprovalInputSchema.parse(input)
  const db = (client ?? prisma) as PrismaClient
  return db.$transaction(async (tx) => {
    const plan = await tx.aiOfficePlan.findUniqueOrThrow({
      where: { id: data.planId },
      include: { request: true },
    })

    const currentDesignDigest = await computePlanDesignDigest(tx, plan.id)
    if (!currentDesignDigest) {
      throw new DesignArtifactsMissingError(plan.id)
    }
    if (currentDesignDigest.toLowerCase() !== data.digest.toLowerCase()) {
      throw new DesignDigestMismatchError(currentDesignDigest, data.digest)
    }

    const projectId = plan.request?.projectId
    if (!projectId) {
      throw new Error(`Plan '${plan.id}' has no associated request projectId`)
    }

    const approval = await recordApproval(tx, {
      scope: "design",
      targetId: plan.id,
      planVersion: plan.planVersion,
      digest: data.digest,
      taskIds: [],
      actorId: data.actorId,
      channel: data.channel ?? "web",
      action: data.action ?? "approve",
    })

    await recordAuditLog(tx, {
      actor: data.actorId,
      action: data.action === "approve" ? "design.approve" : "design.revoke",
      target: plan.id,
      after: {
        digest: data.digest,
        planId: plan.id,
        planVersion: plan.planVersion,
      },
    })

    await recordEvent(tx, {
      projectId,
      requestId: plan.requestId,
      type: data.action === "revoke" ? "approval.revoked" : "approval.recorded",
      payload: {
        scope: "design",
        approvalId: approval.id,
        planId: plan.id,
        digest: data.digest,
        action: data.action ?? "approve",
      },
    })

    return approval
  })
}

// -------------------------------------------------------------
// Dependency Management Service
// -------------------------------------------------------------

export interface DependencyMapEntry {
  task: string
  dependsOn: string[]
}

export interface DependencyMapApplyResult {
  added: DependencyMapEntry[]
  skipped: DependencyMapEntry[]
}

/**
 * Pure graph validation for dependency maps: checks that all referenced task
 * keys exist in `knownKeys`, partitions new vs existing edges, and detects cycles
 * across the combined graph (`existingEdges` + `newEntries`).
 */
export function validateDependencyGraph(params: {
  knownKeys: Iterable<string>
  existingEdges: Array<{ task: string; dependsOn: string }>
  newEntries: DependencyMapEntry[]
}): DependencyMapApplyResult {
  const canonicalKey = new Map<string, string>()
  for (const k of params.knownKeys) {
    canonicalKey.set(k.toUpperCase(), k)
  }

  const unknown = new Set<string>()
  for (const entry of params.newEntries) {
    if (!canonicalKey.has(entry.task.toUpperCase())) unknown.add(entry.task)
    for (const dep of entry.dependsOn) {
      if (!canonicalKey.has(dep.toUpperCase())) unknown.add(dep)
    }
  }
  if (unknown.size > 0) {
    throw new Error(`Unknown task key(s): ${[...unknown].join(", ")}.`)
  }

  const adj = new Map<string, Set<string>>()
  const addToAdj = (taskUpper: string, depUpper: string) => {
    let set = adj.get(taskUpper)
    if (!set) {
      set = new Set<string>()
      adj.set(taskUpper, set)
    }
    set.add(depUpper)
  }

  const existingSet = new Set<string>()
  for (const edge of params.existingEdges) {
    const tUpper = edge.task.toUpperCase()
    const dUpper = edge.dependsOn.toUpperCase()
    existingSet.add(`${tUpper}::${dUpper}`)
    addToAdj(tUpper, dUpper)
  }

  const addedByTask = new Map<string, string[]>()
  const skippedByTask = new Map<string, string[]>()

  for (const entry of params.newEntries) {
    const tUpper = entry.task.toUpperCase()
    const tKey = canonicalKey.get(tUpper)!
    for (const dep of entry.dependsOn) {
      const dUpper = dep.toUpperCase()
      const dKey = canonicalKey.get(dUpper)!
      const edgeKey = `${tUpper}::${dUpper}`
      if (existingSet.has(edgeKey)) {
        const list = skippedByTask.get(tKey) ?? []
        list.push(dKey)
        skippedByTask.set(tKey, list)
      } else {
        existingSet.add(edgeKey)
        addToAdj(tUpper, dUpper)
        const list = addedByTask.get(tKey) ?? []
        list.push(dKey)
        addedByTask.set(tKey, list)
      }
    }
  }

  const state = new Map<string, 0 | 1 | 2>()
  const stack: string[] = []
  const dfs = (node: string): string[] | null => {
    state.set(node, 1)
    stack.push(node)
    for (const neighbor of adj.get(node) ?? []) {
      const s = state.get(neighbor) ?? 0
      if (s === 1) {
        return [...stack, neighbor]
      }
      if (s === 0) {
        const cycle = dfs(neighbor)
        if (cycle) return cycle
      }
    }
    stack.pop()
    state.set(node, 2)
    return null
  }

  for (const node of adj.keys()) {
    if ((state.get(node) ?? 0) === 0) {
      const cycle = dfs(node)
      if (cycle) {
        const readable = cycle.map((u) => canonicalKey.get(u) ?? u).join(" -> ")
        throw new Error(`Cyclic dependency detected: ${readable}`)
      }
    }
  }

  return {
    added: [...addedByTask.entries()].map(([task, dependsOn]) => ({ task, dependsOn })),
    skipped: [...skippedByTask.entries()].map(([task, dependsOn]) => ({ task, dependsOn })),
  }
}

export async function applyDependencyMapService(
  projectKey: string,
  map: DependencyMapEntry[],
  actorId: string,
  client?: DbClient
): Promise<DependencyMapApplyResult> {
  const entries = DependencyMapSchema.parse(map)
  const db = (client ?? prisma) as PrismaClient

  return db.$transaction(async (tx) => {
    const project = await getProjectByKey(tx, projectKey)
    if (!project) {
      throw new Error(`Project '${projectKey}' not found.`)
    }

    if (entries.length === 0) {
      return { added: [], skipped: [] }
    }

    const allKeys = [...new Set(entries.flatMap((e) => [e.task, ...e.dependsOn]))]
    const queryKeys = [...new Set(allKeys.flatMap((k) => [k, k.toUpperCase()]))]
    const tasks = await tx.aiOfficeTask.findMany({
      where: {
        projectId: project.id,
        key: { in: queryKeys },
      },
      select: { id: true, key: true, projectId: true },
    })

    const taskByUpperKey = new Map<string, { id: string; key: string }>()
    for (const t of tasks) {
      taskByUpperKey.set(t.key.toUpperCase(), { id: t.id, key: t.key })
    }

    const missingKeys = allKeys.filter((k) => !taskByUpperKey.has(k.toUpperCase()))
    if (missingKeys.length > 0) {
      throw new Error(
        `Unknown task key(s) in project '${projectKey}': ${missingKeys.join(", ")}.`
      )
    }

    const targetTaskIds = [
      ...new Set(entries.map((e) => taskByUpperKey.get(e.task.toUpperCase())!.id)),
    ]
    const existingDeps = await tx.aiOfficeTaskDependency.findMany({
      where: { taskId: { in: targetTaskIds } },
      select: { taskId: true, dependsOnTaskId: true },
    })
    const existingSet = new Set(
      existingDeps.map((d) => `${d.taskId}::${d.dependsOnTaskId}`)
    )

    const addedByTask = new Map<
      string,
      { taskId: string; taskKey: string; deps: Array<{ id: string; key: string }> }
    >()
    const skippedByTask = new Map<string, { taskKey: string; depKeys: string[] }>()

    for (const entry of entries) {
      const taskInfo = taskByUpperKey.get(entry.task.toUpperCase())!
      for (const depKey of entry.dependsOn) {
        const depInfo = taskByUpperKey.get(depKey.toUpperCase())!
        const edgeKey = `${taskInfo.id}::${depInfo.id}`
        if (existingSet.has(edgeKey)) {
          const bucket = skippedByTask.get(taskInfo.id) ?? {
            taskKey: taskInfo.key,
            depKeys: [],
          }
          bucket.depKeys.push(depInfo.key)
          skippedByTask.set(taskInfo.id, bucket)
          continue
        }

        await addTaskDependency(tx, taskInfo.id, depInfo.id)
        existingSet.add(edgeKey)

        const bucket = addedByTask.get(taskInfo.id) ?? {
          taskId: taskInfo.id,
          taskKey: taskInfo.key,
          deps: [],
        }
        bucket.deps.push(depInfo)
        addedByTask.set(taskInfo.id, bucket)
      }
    }

    for (const { taskId, deps } of addedByTask.values()) {
      const depIds = deps.map((d) => d.id)
      const depKeys = deps.map((d) => d.key)
      await recordAuditLog(tx, {
        actor: actorId,
        action: "task.add_dependencies",
        target: taskId,
        after: { dependencies: depIds, dependencyKeys: depKeys },
      })
      await recordEvent(tx, {
        projectId: project.id,
        taskId,
        type: "task.updated",
        payload: { addedDependencies: depIds },
      })
    }

    return {
      added: [...addedByTask.values()].map((b) => ({
        task: b.taskKey,
        dependsOn: b.deps.map((d) => d.key),
      })),
      skipped: [...skippedByTask.values()].map((b) => ({
        task: b.taskKey,
        dependsOn: b.depKeys,
      })),
    }
  })
}

export async function addDependenciesService(
  taskId: string,
  dependsOnTaskIds: string[],
  actorId: string,
  client?: DbClient
) {
  const db = (client ?? prisma) as PrismaClient
  return db.$transaction(async (tx) => {
    const task = await tx.aiOfficeTask.findUniqueOrThrow({
      where: { id: taskId },
    })

    const results = []
    for (const depId of dependsOnTaskIds) {
      const dep = await addTaskDependency(tx, taskId, depId)
      results.push(dep)
    }

    await recordAuditLog(tx, {
      actor: actorId,
      action: "task.add_dependencies",
      target: taskId,
      after: { dependencies: dependsOnTaskIds },
    })

    await recordEvent(tx, {
      projectId: task.projectId,
      taskId: task.id,
      type: "task.updated",
      payload: { addedDependencies: dependsOnTaskIds },
    })

    return results
  })
}

export async function removeDependencyService(
  taskId: string,
  dependsOnTaskId: string,
  actorId: string,
  client?: DbClient
) {
  const db = (client ?? prisma) as PrismaClient
  return db.$transaction(async (tx) => {
    const task = await tx.aiOfficeTask.findUniqueOrThrow({
      where: { id: taskId },
    })

    if (task.state === "RUNNING" || task.state === "COMPLETED") {
      throw new TaskDependencyLockedError(task.id, task.state)
    }

    const existing = await tx.aiOfficeTaskDependency.findUnique({
      where: {
        taskId_dependsOnTaskId: {
          taskId,
          dependsOnTaskId,
        },
      },
    })
    if (!existing) {
      throw new TaskDependencyNotFoundError(taskId, dependsOnTaskId)
    }

    await tx.aiOfficeTaskDependency.delete({
      where: {
        taskId_dependsOnTaskId: {
          taskId,
          dependsOnTaskId,
        },
      },
    })

    await recordAuditLog(tx, {
      actor: actorId,
      action: "task.remove_dependency",
      target: taskId,
      before: { dependsOnTaskId },
    })

    await recordEvent(tx, {
      projectId: task.projectId,
      taskId: task.id,
      type: "task.updated",
      payload: { removedDependency: dependsOnTaskId },
    })

    return { taskId, dependsOnTaskId }
  })
}

// -------------------------------------------------------------
// Start Task Service (Atomic, Idempotent, Concurrency-Safe)
// -------------------------------------------------------------

async function collectSkillIssues(profiles: unknown[]): Promise<SkillIssue[]> {
  const items = (profiles as { cli?: string; enabled?: boolean; skills?: string[] }[]).filter(
    (p) => p && p.enabled !== false && p.skills?.length
  )
  if (items.length === 0) return []
  const { registry, repoRoot, pluginRoot } = await loadDefaultSkillRegistry()
  const issues: SkillIssue[] = []
  for (const p of items) {
    const r = await validateStageSkills({ skills: p.skills!, cli: (["claude", "agy", "codex"].includes(p.cli ?? "") ? p.cli : "claude") as ValidCli, registry, repoRoot, pluginRoot })
    if (!r.ok) for (const i of r.issues) if (!issues.some((x) => x.skill === i.skill && x.code === i.code)) issues.push(i)
  }
  return issues
}

export async function startTaskService(input: StartTaskInput & { retry?: boolean }, client?: DbClient) {
  const db = (client ?? prisma) as PrismaClient
  const outcome = await db.$transaction(async (tx) => {
    const task = await tx.aiOfficeTask.findUniqueOrThrow({
      where: { id: input.taskId },
      include: {
        plan: {
          include: {
            request: true,
          },
        },
      },
    })

    const taskState = task.state as TaskState
    if (input.retry ? !isRetryableTaskState(taskState) : taskState !== "APPROVED") {
      throw new Error(`Cannot ${input.retry ? "retry" : "start"} task '${task.id}' in state '${task.state}'.`)
    }
    assertValidTaskTransition(taskState, "QUEUED")

    let previousContext: RunContext | undefined
    let previousRunId: string | undefined
    let retryCheckpoint: { stage: ExecutionStage | "push" | "deployment"; sourceRunId: string } | undefined
    if (input.retry) {
      // A manual retry is a human decision and starts a fresh fix-cycle budget (the pipeline counts per task run);
      // final-review, no-change and Owner: human stops bound the waste.
      const latest = await tx.aiOfficeTaskRun.findFirst({ where: { taskId: task.id }, orderBy: { attempt: "desc" } })
      if (latest) {
        previousRunId = latest.id
        previousContext = (latest.policySnapshot as { runContext?: RunContext } | null)?.runContext
        const failure = await tx.aiOfficeEvent.findFirst({
          where: { taskId: task.id, runId: latest.id, type: { in: ["task.failed", "task.needs_input"] } },
          orderBy: { id: "desc" },
        })
        const payload = failure?.payload as { stage?: string } | undefined
        const previousPolicy = latest.policySnapshot as { retryCheckpoint?: { stage?: string } } | null
        const stage = payload?.stage ?? previousPolicy?.retryCheckpoint?.stage
        if (stage && (stage === "push" || stage === "deployment" || EXECUTION_STAGES.some((id) => id === stage))) {
          retryCheckpoint = { stage: stage as ExecutionStage | "push" | "deployment", sourceRunId: latest.id }
        }

      }
      if (task.plan.status !== "active") throw new Error("Kế hoạch của task đã hết hiệu lực.")
    }

    // Check active approval for this plan
    const activeApproval = await getLatestApprovalDecision(tx, {
      targetId: task.planId,
      scope: "plan",
      planVersion: task.plan.planVersion,
      digest: task.plan.digest,
      taskId: task.id,
    })

    if (!activeApproval || activeApproval.action !== "approve") {
      throw new TaskMissingApprovalError(task.id)
    }

    // Check workflow and design approval requirement
    const workflowId = task.workflowId ?? task.plan.request?.workflowId ?? "full-sdlc"
    const requiresUi = task.requiresUi ?? task.plan.request?.requiresUi ?? false

    const planned = await loadTaskExecution(tx, task.plan, task)
    // Files a person approved for this task after the plan was approved.
    const grants = planned ? await approvedScopeGrants(tx, task.id) : []
    const execution = planned && grants.length ? { ...planned, allowedFiles: [...new Set([...planned.allowedFiles, ...grants])] } : planned
    const scope = resolveTaskScope({ requiresUi, execution })

    const workflows = await loadWorkflows()
    const workflowDef = workflows.get(workflowId)
    if (!workflowDef) {
      throw new Error(`Unknown workflow '${workflowId}' for task '${task.id}'`)
    }

    const wfSnapshot = workflowSnapshot(workflowDef)

    const resolvedStages = resolveWorkflowStages(workflowDef, {
      requiresUi: scope.requiresUi,
      touchesBackend: scope.touchesBackend,
      releaseRequested: false,
      browserQaRequested: Boolean(task.browserQaRequested),
    })

    const hasActiveDesignStage = resolvedStages.some(
      (s) => DESIGN_STAGE_IDS.has(s.id) && !s.skipped
    )

    if (hasActiveDesignStage) {
      const designApprovals = await tx.aiOfficeApproval.findMany({
        where: {
          targetId: task.planId,
          scope: "design",
        },
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      })
      const activeDesignApproval = designApprovals[0] ?? null

      if (!activeDesignApproval || activeDesignApproval.action !== "approve") {
        throw new DesignApprovalMissingError(task.id, "Active design approval is missing")
      }

      const currentDesignDigest = await computePlanDesignDigest(tx, task.planId)
      if (!currentDesignDigest) {
        throw new DesignApprovalMissingError(
          task.id,
          "Design artifacts are missing for plan with active design stages"
        )
      }
      if (
        activeDesignApproval.digest.toLowerCase() !== currentDesignDigest.toLowerCase()
      ) {
        throw new DesignApprovalMissingError(
          task.id,
          `Design approval digest '${activeDesignApproval.digest}' is invalidated by new design digest '${currentDesignDigest}'`
        )
      }
    }

    // Verify dependencies: all dependsOnTask must be in COMPLETED state
    const dependencies = await getTaskDependencies(tx, task.id)
    const incompleteDependencies = dependencies.filter(
      (d) => d.dependsOnTask.state !== "COMPLETED"
    )

    if (incompleteDependencies.length > 0) {
      // Transition task to BLOCKED state
      if (!input.retry) {
        await updateTaskStateWithVersion(tx, {
          taskId: task.id,
          expectedVersion: input.expectedVersion,
          nextState: "BLOCKED",
        })
      }

      await recordEvent(tx, {
        projectId: task.projectId,
        taskId: task.id,
        type: input.retry ? "task.retry_rejected" : "task.blocked",
        payload: {
          blockingTasks: incompleteDependencies.map((d) => d.dependsOnTaskId),
        },
      })

      return {
        kind: "blocked" as const,
        taskId: task.id,
        blockingTaskIds: incompleteDependencies.map((d) => d.dependsOnTaskId),
      }
    }

    // Check project concurrency limit: serialize on the project row to eliminate TOCTOU race conditions
    await tx.$queryRaw`SELECT id FROM ai_office_projects WHERE id = ${task.projectId} FOR UPDATE`

    const project = await tx.aiOfficeProject.findUnique({
      where: { id: task.projectId },
      select: { concurrencyLimit: true, key: true, repoRoot: true },
    })

    const limit = project?.concurrencyLimit ?? 1

    if (!tx.aiOfficeTask || typeof tx.aiOfficeTask.count !== "function") {
      throw new Error(
        "Transaction client must support aiOfficeTask.count for atomic concurrency verification."
      )
    }

    const activeTaskCount = await tx.aiOfficeTask.count({
      where: {
        projectId: task.projectId,
        state: { in: ["QUEUED", "RUNNING", "VERIFYING"] },
      },
    })

    if (activeTaskCount >= limit) {
      throw new ConcurrencyLimitExceededError(
        task.projectId,
        limit,
        activeTaskCount
      )
    }

    // Capture immutable snapshot of agent profiles for this run if not already supplied
    const profileSnapshot =
      input.profileSnapshot ??
      (await captureProfileSnapshot(tx, task.projectId))

    const snapshotProfiles = (profileSnapshot as { profiles?: unknown }).profiles
    const stageProfiles = Array.isArray(snapshotProfiles)
      ? snapshotProfiles as { stage: string; role: string; enabled?: boolean; cli?: string; skills?: string[] }[]
      : []
    const checkpointIndex = resolvedStages.findIndex(({ id }) => id === retryCheckpoint?.stage)
    const executableStages = resolvedStages.slice(Math.max(0, checkpointIndex)).filter(({ id, skipped }) =>
      !skipped && id !== "git" && EXECUTION_STAGES.some((stage) => stage === id)
    )
    const hasAnySkills = stageProfiles.some((p) => p && p.enabled !== false && p.skills?.length)
    const registry = hasAnySkills ? (await loadDefaultSkillRegistry()).registry : []
    const skillIssues = await collectSkillIssues(executableStages.map(({ id }) => {
      const profile = stageProfiles.find((profile) => profile?.stage === id && profile.enabled !== false)
      return { ...profile, skills: filterSkillsByScope(profile?.skills ?? [], registry, scope) }
    }))
    if (skillIssues.length > 0) {
      if (!input.retry) {
        await updateTaskStateWithVersion(tx, {
          taskId: task.id,
          expectedVersion: input.expectedVersion,
          nextState: "BLOCKED",
        })
      }
      const detail = { reason: "skill_validation", issues: skillIssues }
      await recordEvent(tx, { projectId: task.projectId, taskId: task.id, type: input.retry ? "task.retry_rejected" : "task.blocked", payload: detail })
      await recordAuditLog(tx, { actor: input.actorId, action: input.retry ? "task.retry_rejected" : "task.blocked", target: task.id, after: detail })
      return { kind: "skills_blocked" as const, taskId: task.id, issues: skillIssues }
    }

    // Check developer CLI readiness in snapshot if developer profile exists
    const profiles = profileSnapshot as Record<string, unknown>
    const devProfile =
      profiles["implementation.developer"] ??
      profiles["implementation::developer"] ??
      profiles["developer"]
    if (devProfile && typeof devProfile === "object" && "cli" in devProfile) {
      const cliName = (devProfile as { cli: string }).cli as "claude" | "agy" | "codex"
      const latestCheck = await getLatestCliCheck(tx, cliName)
      if (latestCheck && !isCliReadyForExecution(latestCheck)) {
        throw new Error(`CLI '${cliName}' assigned to developer is not ready for execution`)
      }
    }

    // Create Task Run with idempotency key
    // Policy is frozen into the run; later edits to rule files never change a running task.
    const policy = await resolvePolicy({
      rulesDir: path.dirname(resolveConfigPath("rules/global.md")),
      projectKey: project?.key,
      role: task.assignedRole ?? "developer",
    })
    // Each stage runs under its own role, so freeze the rules of every role this run can reach.
    const stageRoles = new Set<string>(Object.values(DEFAULT_ROLE).filter((r): r is string => !!r))
    for (const p of stageProfiles)
      if (typeof p?.role === "string") stageRoles.add(p.role)
    for (const st of wfSnapshot?.stages ?? []) if (st.role) stageRoles.add(st.role)
    const rolePolicies: Record<string, unknown> = {}
    for (const r of stageRoles)
      rolePolicies[r] = await resolvePolicy({
        rulesDir: path.dirname(resolveConfigPath("rules/global.md")),
        projectKey: project?.key,
        role: r,
      })
    const rulesMode = resolveRulesMode()
    if (rulesMode === "on" && !project?.repoRoot) throw new Error("Missing project revision for enforce rules run")
    const revision: Partial<Awaited<ReturnType<typeof readContextRevision>>> = rulesMode === "on"
      ? await readContextRevision(project!.repoRoot, runHostCommand) : {}
    const runContext = await captureRunContext({
      mode: rulesMode,
      rulesDir: path.dirname(resolveConfigPath("rules/global.md")),
      projectId: task.projectId, taskId: task.id,
      ...revision,
      metadata: {
        projectKey: project?.key,
        projectPrefix: revision.projectPrefix,
        allowedFiles: execution?.allowedFiles,
        tags: execution?.tags, productCases: execution?.productCases,
        requiresUi, touchesBackend: execution?.touchesBackend,
        browserQaRequested: Boolean(task.browserQaRequested),
      },
      stages: wfSnapshot.stages.filter((s) => s.id !== "git" && s.gate !== "human").map((s) => ({
        stage: s.id,
        role: stageProfiles.find((p) => p.stage === s.id && p.enabled !== false)?.role ?? s.role ?? DEFAULT_ROLE[s.id as ExecutionStage] ?? task.assignedRole ?? "developer",
      })),
      previous: previousContext, sourceRunId: previousRunId,
    })
    // Atomic optimistic transition to QUEUED
    // If called twice concurrently, only ONE call succeeds because expectedVersion increments!
    const permissionState = await loadPermissionState(tx, task.projectId, task.id)
    let permissionSnapshots: Record<string, PermissionSnapshot> | null = null
    if (permissionState) {
      if (!project?.repoRoot) throw new PermissionDeniedError("missing project cwd")
      const trustedProfiles = await captureProfileSnapshot(tx, task.projectId)
      permissionSnapshots = capturePermissionSnapshots(permissionState, trustedProfiles.profiles)
      permissionSnapshots["platform:setup"] = assertPlatformAction(permissionSnapshots["platform:setup"], permissionState, {
        capability: "start", action: input.retry ? "task.retry" : "task.start", target: task.id,
        command: "pipeline", args: [input.retry ? "retry" : "start"], cwd: project.repoRoot,
      })
    }
    const updatedTask = await updateTaskStateWithVersion(tx, {
      taskId: task.id,
      expectedVersion: input.expectedVersion,
      nextState: "QUEUED",
    })

    const taskRun = await createTaskRun(tx, {
      ...input,
      profileSnapshot: profileSnapshot as unknown as Record<string, unknown>,
      policySnapshot: {
        ...(wfSnapshot ? { workflow: wfSnapshot } : {}),
        ...(input.policySnapshot ?? {}),
        policy,
        rolePolicies,
        runContext,
        schemaVersion: runContext.schemaVersion,
        // Override client-supplied JSON even when no permissions policy exists.
        permissionSnapshots,
        permissionsVerification: permissionSnapshots ? "platform-actions" : "legacy-unverified",
        ...(execution ? { execution } : {}),
        ...(retryCheckpoint ? { retryCheckpoint } : {}),
      },
    })

    await recordAuditLog(tx, {
      actor: input.actorId,
      action: input.retry ? "task.retry" : "task.start",
      target: task.id,
      after: {
        runId: taskRun.id,
        attempt: taskRun.attempt,
        idempotencyKey: input.idempotencyKey,
      },
    })

    if (input.retry) {
      await recordEvent(tx, {
        projectId: task.projectId,
        taskId: task.id,
        runId: taskRun.id,
        type: "task.state_changed",
        payload: { from: taskState, to: "QUEUED", retry: true },
      })
    }

    await recordEvent(tx, {
      projectId: task.projectId,
      taskId: task.id,
      runId: taskRun.id,
      type: "task.started",
      payload: {
        attempt: taskRun.attempt,
        idempotencyKey: input.idempotencyKey,
      },
    })

    return { kind: "started" as const, task: updatedTask, run: taskRun }
  })

  if (outcome.kind === "skills_blocked") throw new TaskSkillBlockedError(outcome.taskId, outcome.issues)
  if (outcome.kind === "blocked") {
    throw new TaskDependencyBlockedError(outcome.taskId, outcome.blockingTaskIds)
  }
  return { task: outcome.task, run: outcome.run }
}

// -------------------------------------------------------------
// Task Transitions Service (Pause, Resume, Cancel, Retry)
// -------------------------------------------------------------

export async function pauseTaskService(
  taskId: string,
  expectedVersion: number,
  actorId: string,
  reason?: string
) {
  return prisma.$transaction(async (tx) => {
    const task = await tx.aiOfficeTask.findUniqueOrThrow({
      where: { id: taskId },
    })

    assertValidTaskTransition(task.state as TaskState, "PAUSE_REQUESTED")

    const updated = await updateTaskStateWithVersion(tx, {
      taskId,
      expectedVersion,
      nextState: "PAUSE_REQUESTED",
    })

    await recordAuditLog(tx, {
      actor: actorId,
      action: "task.pause_requested",
      target: taskId,
      after: { reason },
    })

    await recordEvent(tx, {
      projectId: task.projectId,
      taskId,
      type: "task.paused",
      payload: { reason },
    })

    return updated
  })
}

export async function resumeTaskService(
  taskId: string,
  expectedVersion: number,
  actorId: string
) {
  return prisma.$transaction(async (tx) => {
    const task = await tx.aiOfficeTask.findUniqueOrThrow({
      where: { id: taskId },
    })

    assertValidTaskTransition(task.state as TaskState, "QUEUED")

    const updated = await updateTaskStateWithVersion(tx, {
      taskId,
      expectedVersion,
      nextState: "QUEUED",
    })

    await recordAuditLog(tx, {
      actor: actorId,
      action: "task.resumed",
      target: taskId,
    })

    await recordEvent(tx, {
      projectId: task.projectId,
      taskId,
      type: "task.resumed",
      payload: {},
    })

    return updated
  })
}

const NOT_STARTED_STATES: TaskState[] = ["DRAFT", "PLANNED", "WAITING_APPROVAL", "APPROVED", "BLOCKED"]

export async function cancelTaskService(
  taskId: string,
  expectedVersion: number,
  actorId: string,
  reason?: string
) {
  return prisma.$transaction(async (tx) => {
    const task = await tx.aiOfficeTask.findUniqueOrThrow({
      where: { id: taskId },
    })

    assertValidTaskTransition(task.state as TaskState, "CANCEL_REQUESTED")

    let updated = await updateTaskStateWithVersion(tx, {
      taskId,
      expectedVersion,
      nextState: "CANCEL_REQUESTED",
    })
    // Before Start there is no run, so no worker would ever finish the cancel: do it here.
    if (NOT_STARTED_STATES.includes(task.state as TaskState)) {
      updated = await updateTaskStateWithVersion(tx, {
        taskId,
        expectedVersion: updated.version,
        nextState: "CANCELLED",
      })
    }

    await recordAuditLog(tx, {
      actor: actorId,
      action: "task.cancel_requested",
      target: taskId,
      after: { reason },
    })

    await recordEvent(tx, {
      projectId: task.projectId,
      taskId,
      type: "task.cancelled",
      payload: { reason },
    })

    return updated
  })
}

export async function retryTaskService(
  taskId: string,
  expectedVersion: number,
  actorId: string,
  idempotencyKey: string
) {
  return startTaskService({ taskId, expectedVersion, actorId, idempotencyKey, retry: true })
}

// -------------------------------------------------------------
// Project CRUD & Settings Service (T5)
// -------------------------------------------------------------

export async function listProjectsService() {
  return prisma.$transaction(async (tx) => {
    return listProjects(tx)
  })
}

export async function getProjectService(projectId: string) {
  return prisma.$transaction(async (tx) => {
    return getProjectById(tx, projectId)
  })
}

export async function updateProjectService(
  projectId: string,
  input: ProjectUpdateInput,
  actorId: string
) {
  return prisma.$transaction(async (tx) => {
    const existing = await getProjectById(tx, projectId)
    if (!existing) {
      throw new Error(`Project '${projectId}' not found.`)
    }

    const updated = await updateProjectWithVersion(tx, {
      projectId,
      expectedVersion: input.expectedVersion,
      updates: {
        name: input.name,
        repoRoot: input.repoRoot,
        defaultBranch: input.defaultBranch,
        protectedBranches: input.protectedBranches,
        concurrencyLimit: input.concurrencyLimit,
        deployConfig: input.deployConfig,
      },
    })

    await recordAuditLog(tx, {
      actor: actorId,
      action: "project.update",
      target: projectId,
      before: {
        name: existing.name,
        repoRoot: existing.repoRoot,
        defaultBranch: existing.defaultBranch,
        concurrencyLimit: existing.concurrencyLimit,
        version: existing.version,
      },
      after: {
        name: updated.name,
        repoRoot: updated.repoRoot,
        defaultBranch: updated.defaultBranch,
        concurrencyLimit: updated.concurrencyLimit,
        version: updated.version,
      },
    })

    await recordEvent(tx, {
      projectId: updated.id,
      type: "project.updated",
      payload: {
        name: updated.name,
        concurrencyLimit: updated.concurrencyLimit,
        version: updated.version,
      },
    })

    return updated
  })
}

export async function deleteProjectService(projectId: string, actorId: string) {
  return prisma.$transaction(async (tx) => {
    const existing = await getProjectById(tx, projectId)
    if (!existing) {
      throw new Error(`Project '${projectId}' not found.`)
    }

    await recordAuditLog(tx, {
      actor: actorId,
      action: "project.delete",
      target: projectId,
      before: {
        key: existing.key,
        name: existing.name,
        repoRoot: existing.repoRoot,
        defaultBranch: existing.defaultBranch,
        protectedBranches: existing.protectedBranches,
        concurrencyLimit: existing.concurrencyLimit,
        version: existing.version,
      },
    })

    const deleted = await deleteProject(tx, projectId)

    return deleted
  })
}

// -------------------------------------------------------------
// Agent Profile CRUD & Seed Service (T5)
// -------------------------------------------------------------

export async function listProfilesService(projectId?: string | null) {
  return prisma.$transaction(async (tx) => {
    return listAgentProfiles(tx, projectId)
  })
}

export async function getEffectiveProfilesService(projectId?: string | null) {
  return prisma.$transaction(async (tx) => {
    const globalProfiles = await listAgentProfiles(tx, null)
    let projectProfiles: Array<BaseProfileRecord & { id: string }> = []
    if (projectId) {
      projectProfiles = await listAgentProfiles(tx, projectId)
    }

    const effective = resolveEffectiveProfiles(globalProfiles, projectProfiles)
    const warning = checkDeveloperQaCliConflict(effective)

    // Rows the editor can update in place carry their profile id, so it PUTs instead of POSTing a
    // duplicate (409 DUPLICATE_PROFILE): project override rows, and global rows when the global
    // list itself is being edited (no projectId). Inherited global rows in a project view stay id-less
    // on purpose: saving them creates the project override.
    const toKey = (p: { stage: string; role: string }) => `${p.stage}::${p.role}`
    const projectIds = new Map(projectProfiles.map((p) => [toKey(p), p.id]))
    const globalIds = new Map(globalProfiles.map((p) => [toKey(p), p.id]))
    const profiles = effective.map((item) => {
      if (item.source === "project" && projectIds.has(toKey(item))) {
        return { ...item, id: projectIds.get(toKey(item)), projectId: projectId ?? null }
      }
      if (!projectId && item.source === "global" && globalIds.has(toKey(item))) {
        return { ...item, id: globalIds.get(toKey(item)), projectId: null }
      }
      return item
    })

    return {
      profiles,
      warning,
      projectId: projectId ?? null,
    }
  })
}

export async function createProfileService(
  input: AgentProfileCreateInput,
  actorId: string
) {
  return prisma.$transaction(async (tx) => {
    const profile = await createAgentProfile(tx, input)

    await recordAuditLog(tx, {
      actor: actorId,
      action: "agent_profile.create",
      target: profile.id,
      after: {
        stage: profile.stage,
        role: profile.role,
        cli: profile.cli,
        projectId: profile.projectId,
      },
    })

    if (profile.projectId) {
      await recordEvent(tx, {
        projectId: profile.projectId,
        type: "agent_profile.created",
        payload: {
          profileId: profile.id,
          stage: profile.stage,
          role: profile.role,
          cli: profile.cli,
        },
      })
    }

    return profile
  })
}

export async function updateProfileService(
  profileId: string,
  input: AgentProfileUpdateInput,
  actorId: string
) {
  return prisma.$transaction(async (tx) => {
    const existing = await getAgentProfileById(tx, profileId)
    if (!existing) {
      throw new Error(`Agent profile '${profileId}' not found.`)
    }

    const updated = await updateAgentProfileWithVersion(tx, {
      profileId,
      expectedVersion: input.expectedVersion,
      updates: {
        cli: input.cli,
        model: input.model,
        effort: input.effort,
        skills: input.skills,
        permissions: input.permissions as unknown as Record<string, unknown>,
        enabled: input.enabled,
      },
    })

    await recordAuditLog(tx, {
      actor: actorId,
      action: "agent_profile.update",
      target: profileId,
      before: {
        cli: existing.cli,
        model: existing.model,
        effort: existing.effort,
        enabled: existing.enabled,
        version: existing.version,
      },
      after: {
        cli: updated.cli,
        model: updated.model,
        effort: updated.effort,
        enabled: updated.enabled,
        version: updated.version,
      },
    })

    if (updated.projectId) {
      await recordEvent(tx, {
        projectId: updated.projectId,
        type: "agent_profile.updated",
        payload: {
          profileId: updated.id,
          stage: updated.stage,
          role: updated.role,
          cli: updated.cli,
          version: updated.version,
        },
      })
    }

    return updated
  })
}

export async function deleteProfileService(profileId: string, actorId: string) {
  return prisma.$transaction(async (tx) => {
    const existing = await getAgentProfileById(tx, profileId)
    if (!existing) {
      throw new Error(`Agent profile '${profileId}' not found.`)
    }

    const deleted = await deleteAgentProfile(tx, profileId)

    await recordAuditLog(tx, {
      actor: actorId,
      action: "agent_profile.delete",
      target: profileId,
      before: {
        stage: existing.stage,
        role: existing.role,
        cli: existing.cli,
        projectId: existing.projectId,
      },
    })

    if (existing.projectId) {
      await recordEvent(tx, {
        projectId: existing.projectId,
        type: "agent_profile.deleted",
        payload: {
          profileId: existing.id,
          stage: existing.stage,
          role: existing.role,
        },
      })
    }

    return deleted
  })
}

export async function seedProfilesService(
  actorId: string,
  force = false,
  customYamlPath?: string
) {
  const seedInputs = loadSeedProfilesFromYaml(customYamlPath)
  return prisma.$transaction(async (tx) => {
    const seeded = await seedAgentProfiles(tx, seedInputs, force)

    await recordAuditLog(tx, {
      actor: actorId,
      action: "agent_profile.seed",
      target: "global",
      after: { count: seeded.length, force },
    })

    return seeded
  })
}

// -------------------------------------------------------------
// Read Services for Work, Requests, Plans, and Tasks (T6)
// -------------------------------------------------------------

export async function listRequestsService(projectId?: string, client?: DbClient) {
  const db = (client ?? prisma) as unknown as PrismaTransactionClient
  return listRequests(db, projectId ? { projectId } : undefined)
}

export async function getRequestService(requestId: string, client?: DbClient) {
  const db = (client ?? prisma) as unknown as PrismaTransactionClient
  return getRequestWithDetails(db, requestId)
}

export async function listPlansService(
  filter?: { requestId?: string; projectId?: string },
  client?: DbClient
) {
  const db = (client ?? prisma) as unknown as PrismaTransactionClient
  return listPlans(db, filter)
}

export async function getPlanService(planId: string, client?: DbClient) {
  const db = (client ?? prisma) as unknown as PrismaTransactionClient
  return getPlanWithDetails(db, planId)
}

export async function listTasksService(
  filter?: { projectId?: string; planId?: string; state?: string },
  client?: DbClient
) {
  const db = (client ?? prisma) as unknown as PrismaTransactionClient
  return listTasks(db, filter)
}

export async function getTaskService(taskId: string, client?: DbClient) {
  const db = (client ?? prisma) as unknown as PrismaTransactionClient
  return getTaskWithDetails(db, taskId)
}

export async function getTaskByKeyOrIdService(keyOrId: string, client?: DbClient) {
  const db = (client ?? prisma) as PrismaClient
  return db.aiOfficeTask.findFirst({
    where: {
      OR: [{ key: keyOrId.trim() }, { id: keyOrId.trim() }],
    },
    include: {
      plan: true,
      project: true,
      dependencies: {
        include: {
          dependsOnTask: true,
        },
      },
    },
  })
}

/** Session identity is resolved here; no actor, grant or policy from an agent body is trusted. */
async function permissionSessionTask(taskId: string) {
  const { requireAiOfficeUser, verifyTaskAccess } = await import("./access")
  const user = await requireAiOfficeUser()
  const access = await verifyTaskAccess(taskId, user)
  if (access.error) throw new PermissionDeniedError("task access denied")
  return { user, task: access.task }
}

/** Backend entry point for opt-in per-task policy. System and role ceilings cannot be configured here. */
export async function configureTaskPermissionsService(input: {
  taskId: string; project: import("./execution-permissions").Capability[]; task: import("./execution-permissions").Capability[]
}) {
  const { user, task } = await permissionSessionTask(input.taskId)
  const policy = PermissionPolicySchema.parse({
    schemaVersion: 1, projectId: task.projectId, taskId: task.id, actorId: user.id,
    project: input.project, task: input.task,
  })
  await prisma.$transaction(async (tx) => {
    await recordEvent(tx, { projectId: task.projectId, taskId: task.id, type: "permissions.policy", payload: { source: "authenticated-session", actorId: user.id, policy } })
    await recordAuditLog(tx, { actor: user.id, action: "permissions.policy", target: task.id, after: policy })
  })
  return policy
}

export async function grantTaskPermissionService(input: {
  taskId: string; stage: string; role: string; capability: import("./execution-permissions").Capability;
  action: string; target: string; actionDigest: string; expiresAt: string
}) {
  const { user, task } = await permissionSessionTask(input.taskId)
  return prisma.$transaction(async (tx) => {
    const state = await loadPermissionState(tx, task.projectId, task.id)
    if (!state) throw new PermissionDeniedError("configure task policy first")
    const grant = PermissionGrantSchema.parse({
      schemaVersion: 1, grantId: randomUUID(), projectId: task.projectId, taskId: task.id,
      actorId: state.policy.actorId, stage: input.stage, role: input.role, capability: input.capability,
      action: input.action, target: input.target, actionDigest: input.actionDigest, expiresAt: input.expiresAt,
    })
    if (Date.parse(grant.expiresAt) <= Date.now()) throw new PermissionDeniedError("grant already expired")
    await recordEvent(tx, { projectId: task.projectId, taskId: task.id, type: "permissions.granted", payload: { source: "authenticated-session", actorId: user.id, grant } })
    await recordAuditLog(tx, { actor: user.id, action: "permissions.granted", target: task.id, after: grant })
    return grant
  })
}

export async function revokeTaskPermissionService(input: { taskId: string; grantId: string }) {
  const { user, task } = await permissionSessionTask(input.taskId)
  if (!input.grantId) throw new PermissionDeniedError("missing grant ID")
  await prisma.$transaction(async (tx) => {
    await recordEvent(tx, { projectId: task.projectId, taskId: task.id, type: "permissions.revoked", payload: { source: "authenticated-session", actorId: user.id, grantId: input.grantId } })
    await recordAuditLog(tx, { actor: user.id, action: "permissions.revoked", target: task.id, after: { grantId: input.grantId } })
  })
}
