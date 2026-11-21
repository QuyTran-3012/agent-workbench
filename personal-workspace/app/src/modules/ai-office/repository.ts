import { Prisma } from "@/generated/prisma/client"
import { type PrismaTransactionClient } from "./events"
import { isValidGitBranch, validateProtectedBranches, validateRepoRoot } from "./projects"
import {
  assertNonApproverCli,
  type AgentProfileCreateInput,
} from "./roles"
import {
  PlanCreateSchema,
  ProjectCreateSchema,
  RequestCreateSchema,
  TaskCreateSchema,
  type ApprovalInput,
  type HandoffContractInput,
  type PlanCreateInput,
  type ProjectCreateInput,
  type RequestCreateInput,
  type StartTaskInput,
  type TaskCreateInput,
} from "./validation"

export class ConcurrencyVersionError extends Error {
  constructor(
    public readonly taskId: string,
    public readonly expectedVersion: number,
    public readonly resourceType: string = "resource"
  ) {
    super(
      `Optimistic concurrency violation: ${resourceType} '${taskId}' is no longer at expected version ${expectedVersion}.`
    )
    this.name = "ConcurrencyVersionError"
  }
}

export class DuplicateProfileError extends Error {
  constructor(
    public readonly stage: string,
    public readonly role: string,
    public readonly projectId?: string | null
  ) {
    super(
      `Profile already exists for stage '${stage}', role '${role}' in ${
        projectId ? `project '${projectId}'` : "global configuration"
      }.`
    )
    this.name = "DuplicateProfileError"
  }
}

export class DependencyCycleError extends Error {
  constructor(public readonly taskId: string, public readonly dependsOnTaskId: string) {
    super(
      `Cyclic dependency detected: task '${taskId}' cannot depend on '${dependsOnTaskId}'.`
    )
    this.name = "DependencyCycleError"
  }
}

export class CrossProjectDependencyError extends Error {
  constructor(
    public readonly taskId: string,
    public readonly taskProjectId: string,
    public readonly dependsOnTaskId: string,
    public readonly dependsOnProjectId: string
  ) {
    super(
      `Cross-project dependency forbidden: task '${taskId}' in project '${taskProjectId}' cannot depend on task '${dependsOnTaskId}' in project '${dependsOnProjectId}'.`
    )
    this.name = "CrossProjectDependencyError"
  }
}

export class IdempotencyConflictError extends Error {
  constructor(public readonly idempotencyKey: string) {
    super(`Task run with idempotency key '${idempotencyKey}' already exists.`)
    this.name = "IdempotencyConflictError"
  }
}

export class TaskPlanProjectMismatchError extends Error {
  constructor(
    public readonly taskProjectId: string,
    public readonly planProjectId: string
  ) {
    super(
      `Task project '${taskProjectId}' does not match plan project '${planProjectId}'.`
    )
    this.name = "TaskPlanProjectMismatchError"
  }
}

// -------------------------------------------------------------
// Projects & Requests
// -------------------------------------------------------------

export async function createProject(
  tx: PrismaTransactionClient,
  input: ProjectCreateInput
) {
  const data = ProjectCreateSchema.parse(input)
  validateRepoRoot(data.repoRoot)
  const normalizedBranches = validateProtectedBranches(
    data.protectedBranches,
    data.defaultBranch
  )

  const protectedBranchesJson = normalizedBranches as Prisma.InputJsonValue
  const deployConfigJson = (data.deployConfig ?? Prisma.DbNull) as Prisma.InputJsonValue

  return tx.aiOfficeProject.create({
    data: {
      key: data.key,
      name: data.name,
      repoRoot: data.repoRoot,
      defaultBranch: data.defaultBranch,
      protectedBranches: protectedBranchesJson,
      concurrencyLimit: data.concurrencyLimit,
      deployConfig: deployConfigJson,
      ownerId: data.ownerId,
      version: 1,
    },
  })
}

export async function getProjectById(
  tx: PrismaTransactionClient,
  projectId: string
) {
  return tx.aiOfficeProject.findUnique({
    where: { id: projectId },
  })
}

export async function getProjectByKey(
  tx: PrismaTransactionClient,
  key: string
) {
  return tx.aiOfficeProject.findUnique({
    where: { key },
  })
}

export async function listProjects(tx: PrismaTransactionClient) {
  return tx.aiOfficeProject.findMany({
    orderBy: { createdAt: "asc" },
  })
}

export async function updateProjectWithVersion(
  tx: PrismaTransactionClient,
  params: {
    projectId: string
    expectedVersion: number
    updates: {
      name?: string
      repoRoot?: string
      defaultBranch?: string
      protectedBranches?: string[]
      concurrencyLimit?: number
      deployConfig?: unknown
    }
  }
) {
  if (params.updates.repoRoot !== undefined) {
    validateRepoRoot(params.updates.repoRoot)
  }

  const existing = await tx.aiOfficeProject.findUnique({
    where: { id: params.projectId },
    select: {
      id: true,
      version: true,
      defaultBranch: true,
      protectedBranches: true,
    },
  })

  if (!existing) {
    throw new Error(`Project '${params.projectId}' not found.`)
  }

  if (existing.version !== params.expectedVersion) {
    throw new ConcurrencyVersionError(params.projectId, params.expectedVersion, "project")
  }

  const data: Prisma.AiOfficeProjectUpdateInput = {
    version: { increment: 1 },
  }

  if (params.updates.name !== undefined) data.name = params.updates.name
  if (params.updates.repoRoot !== undefined) data.repoRoot = params.updates.repoRoot

  const effectiveDefaultBranch =
    params.updates.defaultBranch !== undefined
      ? params.updates.defaultBranch
      : existing.defaultBranch

  if (params.updates.defaultBranch !== undefined) {
    if (!isValidGitBranch(params.updates.defaultBranch)) {
      throw new Error(`Default branch name '${params.updates.defaultBranch}' is invalid.`)
    }
    data.defaultBranch = params.updates.defaultBranch
  }

  if (params.updates.protectedBranches !== undefined) {
    const normalized = validateProtectedBranches(
      params.updates.protectedBranches,
      effectiveDefaultBranch
    )
    data.protectedBranches = normalized as Prisma.InputJsonValue
  } else if (params.updates.defaultBranch !== undefined) {
    const currentBranches = Array.isArray(existing.protectedBranches)
      ? (existing.protectedBranches as string[])
      : [existing.defaultBranch]
    const normalized = validateProtectedBranches(
      currentBranches,
      effectiveDefaultBranch
    )
    data.protectedBranches = normalized as Prisma.InputJsonValue
  }

  if (params.updates.concurrencyLimit !== undefined) {
    data.concurrencyLimit = params.updates.concurrencyLimit
  }
  if (params.updates.deployConfig !== undefined) {
    data.deployConfig = (params.updates.deployConfig ?? Prisma.DbNull) as Prisma.InputJsonValue
  }

  const result = await tx.aiOfficeProject.updateMany({
    where: {
      id: params.projectId,
      version: params.expectedVersion,
    },
    data,
  })

  if (result.count === 0) {
    throw new ConcurrencyVersionError(params.projectId, params.expectedVersion, "project")
  }

  return tx.aiOfficeProject.findUniqueOrThrow({
    where: { id: params.projectId },
  })
}

export async function deleteProject(
  tx: PrismaTransactionClient,
  projectId: string
) {
  return tx.aiOfficeProject.delete({
    where: { id: projectId },
  })
}

export async function createRequest(
  tx: PrismaTransactionClient,
  input: RequestCreateInput
) {
  const data = RequestCreateSchema.parse(input)
  return tx.aiOfficeRequest.create({
    data: {
      projectId: data.projectId,
      source: data.source,
      title: data.title,
      body: data.body,
      workflowId: data.workflowId ?? null,
      requiresUi: data.requiresUi,
      state: data.state,
      createdBy: data.createdBy,
    },
  })
}

export async function getRequestById(
  tx: PrismaTransactionClient,
  requestId: string
) {
  return tx.aiOfficeRequest.findUnique({
    where: { id: requestId },
  })
}

// -------------------------------------------------------------
// Plans
// -------------------------------------------------------------

export async function createPlan(
  tx: PrismaTransactionClient,
  input: PlanCreateInput
) {
  const data = PlanCreateSchema.parse(input)
  return tx.aiOfficePlan.create({
    data: {
      requestId: data.requestId,
      planVersion: data.planVersion,
      digest: data.digest,
      status: data.status,
      artifactDir: data.artifactDir ?? null,
      createdByRunId: data.createdByRunId ?? null,
    },
  })
}

export async function getActivePlanForRequest(
  tx: PrismaTransactionClient,
  requestId: string
) {
  return tx.aiOfficePlan.findFirst({
    where: { requestId, status: "active" },
    orderBy: { planVersion: "desc" },
  })
}

export async function supersedeOldPlans(
  tx: PrismaTransactionClient,
  requestId: string,
  newPlanVersion: number
) {
  return tx.aiOfficePlan.updateMany({
    where: {
      requestId,
      planVersion: { lt: newPlanVersion },
      status: "active",
    },
    data: {
      status: "superseded",
    },
  })
}

export async function listPlans(
  tx: PrismaTransactionClient,
  filter?: { requestId?: string; projectId?: string }
) {
  return tx.aiOfficePlan.findMany({
    where: {
      ...(filter?.requestId ? { requestId: filter.requestId } : {}),
      ...(filter?.projectId ? { request: { projectId: filter.projectId } } : {}),
    },
    include: {
      request: {
        select: { id: true, title: true, projectId: true },
      },
      _count: {
        select: { tasks: true, artifacts: true },
      },
    },
    orderBy: { planVersion: "desc" },
  })
}

export async function getLatestCliCheck(
  tx: PrismaTransactionClient,
  cli: string
) {
  return tx.aiOfficeCliCheck.findFirst({
    where: { cli },
    orderBy: { checkedAt: "desc" },
  })
}

export async function getPlanWithDetails(
  tx: PrismaTransactionClient,
  planId: string
) {
  return tx.aiOfficePlan.findUnique({
    where: { id: planId },
    include: {
      request: {
        include: { project: true },
      },
      tasks: {
        orderBy: { key: "asc" },
        include: {
          dependencies: {
            include: {
              dependsOnTask: { select: { id: true, key: true, title: true, state: true } },
            },
          },
        },
      },
      artifacts: {
        orderBy: { createdAt: "desc" },
      },
    },
  })
}

export async function listRequests(
  tx: PrismaTransactionClient,
  filter?: { projectId?: string }
) {
  return tx.aiOfficeRequest.findMany({
    where: {
      ...(filter?.projectId ? { projectId: filter.projectId } : {}),
    },
    include: {
      project: {
        select: { id: true, key: true, name: true },
      },
      plans: {
        where: { status: "active" },
        orderBy: { planVersion: "desc" },
        take: 1,
      },
      _count: {
        select: { plans: true },
      },
    },
    orderBy: { createdAt: "desc" },
  })
}

export async function getRequestWithDetails(
  tx: PrismaTransactionClient,
  requestId: string
) {
  return tx.aiOfficeRequest.findUnique({
    where: { id: requestId },
    include: {
      project: true,
      plans: {
        orderBy: { planVersion: "desc" },
        include: {
          _count: { select: { tasks: true, artifacts: true } },
        },
      },
    },
  })
}

export async function countActiveTasksForProject(
  tx: PrismaTransactionClient,
  projectId: string
): Promise<number> {
  return tx.aiOfficeTask.count({
    where: {
      projectId,
      state: { in: ["QUEUED", "RUNNING", "VERIFYING"] },
    },
  })
}

export async function listTasks(
  tx: PrismaTransactionClient,
  filter?: { projectId?: string; planId?: string; state?: string }
) {
  return tx.aiOfficeTask.findMany({
    where: {
      ...(filter?.projectId ? { projectId: filter.projectId } : {}),
      ...(filter?.planId ? { planId: filter.planId } : {}),
      ...(filter?.state ? { state: filter.state } : {}),
    },
    include: {
      project: { select: { id: true, key: true, name: true } },
      plan: { select: { id: true, planVersion: true, digest: true } },
      dependencies: {
        include: {
          dependsOnTask: { select: { id: true, key: true, title: true, state: true } },
        },
      },
    },
    orderBy: { key: "asc" },
  })
}

export async function getTaskWithDetails(
  tx: PrismaTransactionClient,
  taskId: string
) {
  return tx.aiOfficeTask.findUnique({
    where: { id: taskId },
    include: {
      project: true,
      plan: {
        include: { request: true },
      },
      dependencies: {
        include: {
          dependsOnTask: true,
        },
      },
      runs: {
        orderBy: { attempt: "desc" },
        take: 5,
      },
      artifacts: {
        orderBy: { createdAt: "desc" },
      },
    },
  })
}

// -------------------------------------------------------------
// Tasks & Concurrency
// -------------------------------------------------------------

export async function createTask(
  tx: PrismaTransactionClient,
  input: TaskCreateInput & {
    workflowId?: string | null
    requiresUi?: boolean | null
    workflowReason?: string | null
  }
) {
  const data = TaskCreateSchema.parse(input)
  const plan = await tx.aiOfficePlan.findUnique({
    where: { id: data.planId },
    select: { request: { select: { projectId: true } } },
  })
  if (!plan) {
    throw new Error(`Plan '${data.planId}' not found.`)
  }
  if (plan.request.projectId !== data.projectId) {
    throw new TaskPlanProjectMismatchError(data.projectId, plan.request.projectId)
  }

  return tx.aiOfficeTask.create({
    data: {
      projectId: data.projectId,
      planId: data.planId,
      key: data.key,
      title: data.title,
      description: data.description ?? null,
      workflowId: input.workflowId ?? null,
      requiresUi: input.requiresUi ?? null,
      workflowReason: input.workflowReason ?? null,
      phase: data.phase,
      assignedRole: data.assignedRole,
      priority: data.priority,
      state: data.state,
      branch: data.branch ?? null,
      worktreePath: data.worktreePath ?? null,
      linkedTaskId: data.linkedTaskId ?? null,
    },
  })
}

export async function getTaskById(
  tx: PrismaTransactionClient,
  taskId: string
) {
  return tx.aiOfficeTask.findUnique({
    where: { id: taskId },
  })
}

export async function getTaskByKey(
  tx: PrismaTransactionClient,
  projectId: string,
  key: string
) {
  return tx.aiOfficeTask.findUnique({
    where: {
      projectId_key: {
        projectId,
        key,
      },
    },
  })
}

export async function updateTaskStateWithVersion(
  tx: PrismaTransactionClient,
  params: {
    taskId: string
    expectedVersion: number
    nextState: string
    updates?: Partial<
      Omit<
        Prisma.AiOfficeTaskUpdateInput,
        "id" | "state" | "version" | "updatedAt"
      >
    >
  }
) {
  const result = await tx.aiOfficeTask.updateMany({
    where: {
      id: params.taskId,
      version: params.expectedVersion,
    },
    data: {
      state: params.nextState,
      version: { increment: 1 },
      ...params.updates,
    },
  })

  if (result.count === 0) {
    throw new ConcurrencyVersionError(params.taskId, params.expectedVersion)
  }

  return tx.aiOfficeTask.findUniqueOrThrow({
    where: { id: params.taskId },
  })
}

// -------------------------------------------------------------
// Dependencies & Cycle Detection
// -------------------------------------------------------------

/**
 * Depth-first search to verify that dependsOnTaskId cannot already reach taskId.
 * If taskId is reachable from dependsOnTaskId, adding taskId -> dependsOnTaskId
 * would create a directed cycle.
 */
export async function assertNoDependencyCycle(
  tx: PrismaTransactionClient,
  taskId: string,
  dependsOnTaskId: string
): Promise<void> {
  if (taskId === dependsOnTaskId) {
    throw new DependencyCycleError(taskId, dependsOnTaskId)
  }

  const visited = new Set<string>()
  const queue: string[] = [dependsOnTaskId]

  while (queue.length > 0) {
    const current = queue.shift()!
    if (current === taskId) {
      throw new DependencyCycleError(taskId, dependsOnTaskId)
    }

    if (!visited.has(current)) {
      visited.add(current)
      const outgoing = await tx.aiOfficeTaskDependency.findMany({
        where: { taskId: current },
        select: { dependsOnTaskId: true },
      })
      for (const edge of outgoing) {
        if (!visited.has(edge.dependsOnTaskId)) {
          queue.push(edge.dependsOnTaskId)
        }
      }
    }
  }
}

export async function addTaskDependency(
  tx: PrismaTransactionClient,
  taskId: string,
  dependsOnTaskId: string
) {
  const [task, dependsOn] = await Promise.all([
    tx.aiOfficeTask.findUnique({ where: { id: taskId } }),
    tx.aiOfficeTask.findUnique({ where: { id: dependsOnTaskId } }),
  ])

  if (!task) {
    throw new Error(`Task '${taskId}' not found.`)
  }
  if (!dependsOn) {
    throw new Error(`Dependency task '${dependsOnTaskId}' not found.`)
  }

  // Check project scope: cross-project dependencies are forbidden
  if (task.projectId !== dependsOn.projectId) {
    throw new CrossProjectDependencyError(
      taskId,
      task.projectId,
      dependsOnTaskId,
      dependsOn.projectId
    )
  }

  // Check directed graph cycle
  await assertNoDependencyCycle(tx, taskId, dependsOnTaskId)

  return tx.aiOfficeTaskDependency.upsert({
    where: {
      taskId_dependsOnTaskId: {
        taskId,
        dependsOnTaskId,
      },
    },
    create: {
      taskId,
      dependsOnTaskId,
    },
    update: {},
  })
}

export async function getTaskDependencies(
  tx: PrismaTransactionClient,
  taskId: string
) {
  return tx.aiOfficeTaskDependency.findMany({
    where: { taskId },
    include: {
      dependsOnTask: true,
    },
  })
}

// -------------------------------------------------------------
// Task Runs & Idempotency
// -------------------------------------------------------------

export async function createTaskRun(
  tx: PrismaTransactionClient,
  input: StartTaskInput
) {
  const existingRun = await tx.aiOfficeTaskRun.findUnique({
    where: { idempotencyKey: input.idempotencyKey },
  })

  if (existingRun) {
    throw new IdempotencyConflictError(input.idempotencyKey)
  }

  const latestRun = await tx.aiOfficeTaskRun.findFirst({
    where: { taskId: input.taskId },
    orderBy: { attempt: "desc" },
  })

  const attempt = latestRun ? latestRun.attempt + 1 : 1
  const profileSnapshotJson = (input.profileSnapshot ?? Prisma.DbNull) as Prisma.InputJsonValue
  const policySnapshotJson = (input.policySnapshot ?? Prisma.DbNull) as Prisma.InputJsonValue

  return tx.aiOfficeTaskRun.create({
    data: {
      taskId: input.taskId,
      attempt,
      idempotencyKey: input.idempotencyKey,
      status: "pending",
      profileSnapshot: profileSnapshotJson,
      policySnapshot: policySnapshotJson,
      startedAt: new Date(),
    },
  })
}

// -------------------------------------------------------------
// Approvals
// -------------------------------------------------------------

export async function recordApproval(
  tx: PrismaTransactionClient,
  input: ApprovalInput
) {
  return tx.aiOfficeApproval.create({
    data: {
      scope: input.scope,
      targetId: input.targetId,
      planVersion: input.planVersion ?? null,
      digest: input.digest,
      taskIds: (input.taskIds ?? []) as Prisma.InputJsonValue,
      actorId: input.actorId,
      channel: input.channel,
      action: input.action,
    },
  })
}

export async function getLatestApprovalDecision(
  tx: PrismaTransactionClient,
  params: {
    targetId: string
    scope: string
    planVersion?: number | null
    digest?: string
    taskId: string
  }
) {
  const where: Prisma.AiOfficeApprovalWhereInput = {
    targetId: params.targetId,
    scope: params.scope,
  }
  if (params.planVersion !== undefined && params.planVersion !== null) {
    where.planVersion = params.planVersion
  }
  if (params.digest !== undefined) {
    where.digest = params.digest
  }

  const decisions = await tx.aiOfficeApproval.findMany({
    where,
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
  })
  return (
    decisions.find(
      (decision) =>
        Array.isArray(decision.taskIds) &&
        (decision.taskIds as string[]).includes(params.taskId)
    ) ?? null
  )
}

// -------------------------------------------------------------
// Handoffs & Artifacts
// -------------------------------------------------------------

export async function createHandoff(
  tx: PrismaTransactionClient,
  input: HandoffContractInput
) {
  const artifactsJson = input.artifacts as unknown as Prisma.InputJsonValue
  const claimedChecksJson = input.claimedChecks as unknown as Prisma.InputJsonValue

  return tx.aiOfficeHandoff.create({
    data: {
      taskId: input.taskId,
      fromRunId: input.fromRunId,
      fromRole: input.fromRole,
      toRole: input.toRole,
      artifacts: artifactsJson,
      claimedChecks: claimedChecksJson,
      status: input.status,
    },
  })
}

export async function recordArtifact(
  tx: PrismaTransactionClient,
  params: {
    taskId?: string | null
    planId?: string | null
    path: string
    type: string
    sha256: string
    producedByRunId?: string | null
    version?: number
  }
) {
  return tx.aiOfficeArtifact.create({
    data: {
      taskId: params.taskId ?? null,
      planId: params.planId ?? null,
      path: params.path,
      type: params.type,
      sha256: params.sha256,
      producedByRunId: params.producedByRunId ?? null,
      version: params.version ?? 1,
    },
  })
}

// -------------------------------------------------------------
// Agent Profiles (T5)
// -------------------------------------------------------------

export async function createAgentProfile(
  tx: PrismaTransactionClient,
  input: AgentProfileCreateInput
) {
  assertNonApproverCli(input.role, input.cli)

  // Defensive unique check supporting NULL project_id
  const existing = await tx.aiOfficeAgentProfile.findFirst({
    where: {
      projectId: input.projectId ?? null,
      stage: input.stage,
      role: input.role,
    },
  })

  if (existing) {
    throw new DuplicateProfileError(input.stage, input.role, input.projectId)
  }

  return tx.aiOfficeAgentProfile.create({
    data: {
      projectId: input.projectId ?? null,
      stage: input.stage,
      role: input.role,
      cli: input.cli,
      model: input.model ?? null,
      effort: input.effort ?? null,
      skills: (input.skills ?? []) as Prisma.InputJsonValue,
      permissions: (input.permissions ?? {}) as Prisma.InputJsonValue,
      enabled: input.enabled ?? true,
      version: 1,
    },
  })
}

export async function getAgentProfileById(
  tx: PrismaTransactionClient,
  id: string
) {
  return tx.aiOfficeAgentProfile.findUnique({
    where: { id },
  })
}

export async function getAgentProfile(
  tx: PrismaTransactionClient,
  params: {
    projectId?: string | null
    stage: string
    role: string
  }
) {
  return tx.aiOfficeAgentProfile.findFirst({
    where: {
      projectId: params.projectId ?? null,
      stage: params.stage,
      role: params.role,
    },
  })
}

export async function listAgentProfiles(
  tx: PrismaTransactionClient,
  projectId?: string | null
) {
  return tx.aiOfficeAgentProfile.findMany({
    where: {
      projectId: projectId === undefined ? undefined : projectId,
    },
    orderBy: [{ stage: "asc" }, { role: "asc" }],
  })
}

export async function updateAgentProfileWithVersion(
  tx: PrismaTransactionClient,
  params: {
    profileId: string
    expectedVersion: number
    updates: {
      cli?: string
      model?: string | null
      effort?: string | null
      skills?: string[]
      permissions?: Record<string, unknown>
      enabled?: boolean
    }
  }
) {
  const current = await tx.aiOfficeAgentProfile.findUnique({
    where: { id: params.profileId },
  })

  if (!current) {
    throw new ConcurrencyVersionError(params.profileId, params.expectedVersion, "agent profile")
  }

  if (params.updates.cli) {
    assertNonApproverCli(current.role, params.updates.cli)
  }

  const data: Prisma.AiOfficeAgentProfileUpdateInput = {
    version: { increment: 1 },
  }

  if (params.updates.cli !== undefined) data.cli = params.updates.cli
  if (params.updates.model !== undefined) data.model = params.updates.model
  if (params.updates.effort !== undefined) data.effort = params.updates.effort
  if (params.updates.skills !== undefined) {
    data.skills = params.updates.skills as Prisma.InputJsonValue
  }
  if (params.updates.permissions !== undefined) {
    data.permissions = params.updates.permissions as Prisma.InputJsonValue
  }
  if (params.updates.enabled !== undefined) data.enabled = params.updates.enabled

  const result = await tx.aiOfficeAgentProfile.updateMany({
    where: {
      id: params.profileId,
      version: params.expectedVersion,
    },
    data,
  })

  if (result.count === 0) {
    throw new ConcurrencyVersionError(params.profileId, params.expectedVersion, "agent profile")
  }

  return tx.aiOfficeAgentProfile.findUniqueOrThrow({
    where: { id: params.profileId },
  })
}

export async function deleteAgentProfile(
  tx: PrismaTransactionClient,
  id: string
) {
  return tx.aiOfficeAgentProfile.delete({
    where: { id },
  })
}

export async function seedAgentProfiles(
  tx: PrismaTransactionClient,
  profiles: AgentProfileCreateInput[],
  overwriteExisting = false
) {
  const results = []
  for (const p of profiles) {
    assertNonApproverCli(p.role, p.cli)
    const existing = await tx.aiOfficeAgentProfile.findFirst({
      where: {
        projectId: p.projectId ?? null,
        stage: p.stage,
        role: p.role,
      },
    })

    if (!existing) {
      const created = await tx.aiOfficeAgentProfile.create({
        data: {
          projectId: p.projectId ?? null,
          stage: p.stage,
          role: p.role,
          cli: p.cli,
          model: p.model ?? null,
          effort: p.effort ?? null,
          skills: (p.skills ?? []) as Prisma.InputJsonValue,
          permissions: (p.permissions ?? {}) as Prisma.InputJsonValue,
          enabled: p.enabled ?? true,
          version: 1,
        },
      })
      results.push(created)
    } else if (overwriteExisting) {
      const updated = await tx.aiOfficeAgentProfile.update({
        where: { id: existing.id },
        data: {
          cli: p.cli,
          model: p.model ?? null,
          effort: p.effort ?? null,
          skills: (p.skills ?? []) as Prisma.InputJsonValue,
          permissions: (p.permissions ?? {}) as Prisma.InputJsonValue,
          enabled: p.enabled ?? true,
          version: { increment: 1 },
        },
      })
      results.push(updated)
    } else {
      results.push(existing)
    }
  }
  return results
}
