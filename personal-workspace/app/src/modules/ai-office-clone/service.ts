import { prisma } from "@/server/db"
import { recordAuditLog } from "./audit"
import { recordEvent } from "./events"
import {
  addTaskDependency,
  createPlan,
  createProject,
  createRequest,
  createTaskRun,
  getLatestApprovalDecision,
  getTaskDependencies,
  recordApproval,
  supersedeOldPlans,
  updateTaskStateWithVersion,
} from "./repository"
import { assertValidTaskTransition } from "./state-machine"
import { type TaskState } from "./types"
import {
  type ApprovalInput,
  ApprovalInputSchema,
  type PlanCreateInput,
  type ProjectCreateInput,
  type RequestCreateInput,
  type StartTaskInput,
} from "./validation"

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

export class TaskMissingApprovalError extends Error {
  constructor(public readonly taskId: string) {
    super(`Cannot start task '${taskId}': valid plan approval is required before starting.`)
    this.name = "TaskMissingApprovalError"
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
  actorId: string
) {
  return prisma.$transaction(async (tx) => {
    const request = await tx.aiOfficeCloneRequest.findUniqueOrThrow({
      where: { id: input.requestId },
    })

    // Serialize plan-version allocation for this request.
    await tx.$queryRaw`SELECT id FROM ai_office_clone_requests WHERE id = ${input.requestId} FOR UPDATE`
    const latestPlan = await tx.aiOfficeClonePlan.findFirst({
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
    const affectedTasks = await tx.aiOfficeCloneTask.findMany({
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

export async function approvePlanService(input: ApprovalInput) {
  const data = ApprovalInputSchema.parse(input)
  if (data.scope !== "plan") {
    throw new Error("approvePlanService only accepts plan-scope approvals.")
  }

  return prisma.$transaction(async (tx) => {
    // Find active plan by targetId (could be planId or requestId)
    const plan = await tx.aiOfficeClonePlan.findFirst({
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
    const selectedTasks = await tx.aiOfficeCloneTask.findMany({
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
    for (const task of selectedTasks) {
      await updateTaskStateWithVersion(tx, {
        taskId: task.id,
        expectedVersion: task.version,
        nextState,
      })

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
      approvedTasks: data.action === "approve" ? selectedTasks : [],
      affectedTasks: selectedTasks,
    }
  })
}

// -------------------------------------------------------------
// Dependency Management Service
// -------------------------------------------------------------

export async function addDependenciesService(
  taskId: string,
  dependsOnTaskIds: string[],
  actorId: string
) {
  return prisma.$transaction(async (tx) => {
    const task = await tx.aiOfficeCloneTask.findUniqueOrThrow({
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

// -------------------------------------------------------------
// Start Task Service (Atomic, Idempotent, Concurrency-Safe)
// -------------------------------------------------------------

export async function startTaskService(input: StartTaskInput) {
  const outcome = await prisma.$transaction(async (tx) => {
    const task = await tx.aiOfficeCloneTask.findUniqueOrThrow({
      where: { id: input.taskId },
      include: {
        plan: true,
      },
    })

    // Task must be in APPROVED state
    if (task.state !== "APPROVED") {
      throw new Error(
        `Cannot start task '${task.id}': state must be 'APPROVED' (current: '${task.state}').`
      )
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

    // Verify dependencies: all dependsOnTask must be in COMPLETED state
    const dependencies = await getTaskDependencies(tx, task.id)
    const incompleteDependencies = dependencies.filter(
      (d) => d.dependsOnTask.state !== "COMPLETED"
    )

    if (incompleteDependencies.length > 0) {
      // Transition task to BLOCKED state
      await updateTaskStateWithVersion(tx, {
        taskId: task.id,
        expectedVersion: input.expectedVersion,
        nextState: "BLOCKED",
      })

      await recordEvent(tx, {
        projectId: task.projectId,
        taskId: task.id,
        type: "task.blocked",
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

    // Atomic optimistic update from APPROVED -> QUEUED
    // If called twice concurrently, only ONE call succeeds because expectedVersion increments!
    assertValidTaskTransition("APPROVED", "QUEUED")
    const updatedTask = await updateTaskStateWithVersion(tx, {
      taskId: task.id,
      expectedVersion: input.expectedVersion,
      nextState: "QUEUED",
    })

    // Create Task Run with idempotency key
    const taskRun = await createTaskRun(tx, input)

    await recordAuditLog(tx, {
      actor: input.actorId,
      action: "task.start",
      target: task.id,
      after: {
        runId: taskRun.id,
        attempt: taskRun.attempt,
        idempotencyKey: input.idempotencyKey,
      },
    })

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
    const task = await tx.aiOfficeCloneTask.findUniqueOrThrow({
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
    const task = await tx.aiOfficeCloneTask.findUniqueOrThrow({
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

export async function cancelTaskService(
  taskId: string,
  expectedVersion: number,
  actorId: string,
  reason?: string
) {
  return prisma.$transaction(async (tx) => {
    const task = await tx.aiOfficeCloneTask.findUniqueOrThrow({
      where: { id: taskId },
    })

    assertValidTaskTransition(task.state as TaskState, "CANCEL_REQUESTED")

    const updated = await updateTaskStateWithVersion(tx, {
      taskId,
      expectedVersion,
      nextState: "CANCEL_REQUESTED",
    })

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
  return prisma.$transaction(async (tx) => {
    const task = await tx.aiOfficeCloneTask.findUniqueOrThrow({
      where: { id: taskId },
    })

    assertValidTaskTransition(task.state as TaskState, "QUEUED")

    const updated = await updateTaskStateWithVersion(tx, {
      taskId,
      expectedVersion,
      nextState: "QUEUED",
    })

    const run = await createTaskRun(tx, {
      taskId,
      expectedVersion,
      actorId,
      idempotencyKey,
    })

    await recordAuditLog(tx, {
      actor: actorId,
      action: "task.retry",
      target: taskId,
      after: { runId: run.id, attempt: run.attempt },
    })

    await recordEvent(tx, {
      projectId: task.projectId,
      taskId,
      runId: run.id,
      type: "task.started",
      payload: { attempt: run.attempt, retry: true },
    })

    return { task: updated, run }
  })
}
