import { Prisma } from "@/generated/prisma/client"
import { type PrismaTransactionClient } from "./events"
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
  constructor(public readonly taskId: string, public readonly expectedVersion: number) {
    super(
      `Optimistic concurrency violation: task '${taskId}' is no longer at expected version ${expectedVersion}.`
    )
    this.name = "ConcurrencyVersionError"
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
  const protectedBranchesJson = data.protectedBranches as Prisma.InputJsonValue
  const deployConfigJson = (data.deployConfig ?? Prisma.DbNull) as Prisma.InputJsonValue

  return tx.aiOfficeCloneProject.create({
    data: {
      key: data.key,
      name: data.name,
      repoRoot: data.repoRoot,
      defaultBranch: data.defaultBranch,
      protectedBranches: protectedBranchesJson,
      concurrencyLimit: data.concurrencyLimit,
      deployConfig: deployConfigJson,
      ownerId: data.ownerId,
    },
  })
}

export async function getProjectById(
  tx: PrismaTransactionClient,
  projectId: string
) {
  return tx.aiOfficeCloneProject.findUnique({
    where: { id: projectId },
  })
}

export async function getProjectByKey(
  tx: PrismaTransactionClient,
  key: string
) {
  return tx.aiOfficeCloneProject.findUnique({
    where: { key },
  })
}

export async function createRequest(
  tx: PrismaTransactionClient,
  input: RequestCreateInput
) {
  const data = RequestCreateSchema.parse(input)
  return tx.aiOfficeCloneRequest.create({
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
  return tx.aiOfficeCloneRequest.findUnique({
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
  return tx.aiOfficeClonePlan.create({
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
  return tx.aiOfficeClonePlan.findFirst({
    where: { requestId, status: "active" },
    orderBy: { planVersion: "desc" },
  })
}

export async function supersedeOldPlans(
  tx: PrismaTransactionClient,
  requestId: string,
  newPlanVersion: number
) {
  return tx.aiOfficeClonePlan.updateMany({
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

// -------------------------------------------------------------
// Tasks & Concurrency
// -------------------------------------------------------------

export async function createTask(
  tx: PrismaTransactionClient,
  input: TaskCreateInput
) {
  const data = TaskCreateSchema.parse(input)
  const plan = await tx.aiOfficeClonePlan.findUnique({
    where: { id: data.planId },
    select: { request: { select: { projectId: true } } },
  })
  if (!plan) {
    throw new Error(`Plan '${data.planId}' not found.`)
  }
  if (plan.request.projectId !== data.projectId) {
    throw new TaskPlanProjectMismatchError(data.projectId, plan.request.projectId)
  }

  return tx.aiOfficeCloneTask.create({
    data: {
      projectId: data.projectId,
      planId: data.planId,
      key: data.key,
      title: data.title,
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
  return tx.aiOfficeCloneTask.findUnique({
    where: { id: taskId },
  })
}

export async function getTaskByKey(
  tx: PrismaTransactionClient,
  projectId: string,
  key: string
) {
  return tx.aiOfficeCloneTask.findUnique({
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
        Prisma.AiOfficeCloneTaskUpdateInput,
        "id" | "state" | "version" | "updatedAt"
      >
    >
  }
) {
  const result = await tx.aiOfficeCloneTask.updateMany({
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

  return tx.aiOfficeCloneTask.findUniqueOrThrow({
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
      const outgoing = await tx.aiOfficeCloneTaskDependency.findMany({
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
    tx.aiOfficeCloneTask.findUnique({ where: { id: taskId } }),
    tx.aiOfficeCloneTask.findUnique({ where: { id: dependsOnTaskId } }),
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

  return tx.aiOfficeCloneTaskDependency.upsert({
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
  return tx.aiOfficeCloneTaskDependency.findMany({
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
  const existingRun = await tx.aiOfficeCloneTaskRun.findUnique({
    where: { idempotencyKey: input.idempotencyKey },
  })

  if (existingRun) {
    throw new IdempotencyConflictError(input.idempotencyKey)
  }

  const latestRun = await tx.aiOfficeCloneTaskRun.findFirst({
    where: { taskId: input.taskId },
    orderBy: { attempt: "desc" },
  })

  const attempt = latestRun ? latestRun.attempt + 1 : 1
  const profileSnapshotJson = (input.profileSnapshot ?? Prisma.DbNull) as Prisma.InputJsonValue
  const policySnapshotJson = (input.policySnapshot ?? Prisma.DbNull) as Prisma.InputJsonValue

  return tx.aiOfficeCloneTaskRun.create({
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
  return tx.aiOfficeCloneApproval.create({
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
  const where: Prisma.AiOfficeCloneApprovalWhereInput = {
    targetId: params.targetId,
    scope: params.scope,
  }
  if (params.planVersion !== undefined && params.planVersion !== null) {
    where.planVersion = params.planVersion
  }
  if (params.digest !== undefined) {
    where.digest = params.digest
  }

  const decisions = await tx.aiOfficeCloneApproval.findMany({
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

  return tx.aiOfficeCloneHandoff.create({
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
  return tx.aiOfficeCloneArtifact.create({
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
