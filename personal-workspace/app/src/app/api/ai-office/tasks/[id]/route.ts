import "server-only"

import { NextRequest } from "next/server"
import {
  requireAiOfficeApiUser,
  verifyTaskAccess,
} from "@/modules/ai-office/access"
import { loadLatestReceiptSummary } from "@/modules/ai-office/agent-run-files"
import { summarizePolicySnapshot } from "@/modules/ai-office/policy"
import {
  buildArtifactLinks,
  buildMemoryView,
  buildOutcomeView,
  buildPermissionView,
  buildRunContextView,
} from "@/modules/ai-office/run-context-view"
import { loadWorkflows } from "@/modules/ai-office/workflows"
import { prisma } from "@/server/db"

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAiOfficeApiUser()
  if (auth.error) return auth.error

  const { id } = await context.params
  const access = await verifyTaskAccess(id, auth.user)
  if (access.error) return access.error

  const task = await prisma.aiOfficeTask.findUnique({
    where: { id },
    include: {
      dependencies: {
        include: {
          dependsOnTask: true,
        },
      },
      dependedOnBy: {
        include: {
          task: true,
        },
      },
      runs: {
        orderBy: { attempt: "desc" },
        include: {
          agentRuns: {
            orderBy: { startedAt: "desc" },
          },
        },
      },
      handoffs: {
        orderBy: { createdAt: "desc" },
      },
      artifacts: {
        orderBy: { createdAt: "desc" },
      },
    },
  })

  if (!task) {
    return Response.json(
      { ok: false, error: "Task not found", code: "NOT_FOUND" },
      { status: 404 }
    )
  }

  const includePolicy = req.nextUrl.searchParams.get("include") === "policy"

  const runs = task.runs.map((run) => ({
    ...run,
    profileSnapshot: run.profileSnapshot,
    policySnapshot: includePolicy
      ? run.policySnapshot
      : summarizePolicySnapshot(run.policySnapshot),
  }))

  // Read models are scoped by the verified task id; failures degrade to unknown/unverified.
  const [events, releases] = await Promise.all([
    prisma.aiOfficeEvent
      .findMany({
        where: {
          taskId: id,
          type: {
            in: [
              "task.integrated",
              "task.integration_failed",
              "task.pushed",
              "task.deployed",
              "task.deployment_failed",
            ],
          },
        },
        orderBy: { id: "desc" },
        take: 50,
        select: { id: true, type: true, payload: true, createdAt: true },
      })
      .catch(() => []),
    prisma.aiOfficeRelease
      .findMany({
        where: { taskId: id },
        orderBy: { createdAt: "desc" },
        take: 5,
        select: { id: true, state: true, target: true, sha: true, createdAt: true },
      })
      .catch(() => []),
  ])

  const receipts = await loadLatestReceiptSummary(
    task.artifacts ?? [],
    (task.runs ?? []).flatMap((r) => (r.agentRuns ?? []).map((a) => a.id))
  )

  const latest = task.runs[0]
  const latestSnapshot = (latest?.policySnapshot ?? null) as Record<string, unknown> | null

  const memory = buildMemoryView(latestSnapshot?.runContext, access.task.projectId)

  return Response.json({
    ok: true,
    data: {
      ...task,
      runs,
      contextView: {
        run: buildRunContextView(latestSnapshot?.runContext),
        permissions: buildPermissionView(
          latestSnapshot?.permissionSnapshots,
          latestSnapshot?.permissionsVerification
        ),
        outcomes: buildOutcomeView({
          taskState: task.state,
          events: events ?? [],
          releases: releases ?? [],
          receipts,
        }),
        artifactLinks: buildArtifactLinks(task.artifacts ?? [], task.runs ?? []),
        ...(memory ? { memory } : {}),
      },
    },
  })
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAiOfficeApiUser()
  if (auth.error) return auth.error

  const { id } = await context.params
  const access = await verifyTaskAccess(id, auth.user)
  if (access.error) return access.error

  let body: Record<string, unknown>
  try {
    body = await req.json()
  } catch {
    return Response.json(
      { ok: false, error: "Invalid JSON body", code: "INVALID_JSON" },
      { status: 400 }
    )
  }

  if (!body || typeof body !== "object") {
    return Response.json(
      { ok: false, error: "Invalid JSON body", code: "INVALID_JSON" },
      { status: 400 }
    )
  }

  const hasWorkflowId = "workflowId" in body
  const hasBrowserQaRequested = "browserQaRequested" in body

  if (!hasWorkflowId && !hasBrowserQaRequested) {
    return Response.json(
      {
        ok: false,
        error: "At least one of workflowId or browserQaRequested must be provided",
        code: "VALIDATION_ERROR",
      },
      { status: 400 }
    )
  }

  if (hasWorkflowId && typeof body.workflowId !== "string") {
    return Response.json(
      { ok: false, error: "workflowId must be a string", code: "VALIDATION_ERROR" },
      { status: 400 }
    )
  }

  if (hasBrowserQaRequested && typeof body.browserQaRequested !== "boolean") {
    return Response.json(
      {
        ok: false,
        error: "browserQaRequested must be a boolean",
        code: "VALIDATION_ERROR",
      },
      { status: 400 }
    )
  }

  if (hasWorkflowId) {
    const workflows = await loadWorkflows()
    if (!workflows.has(body.workflowId as string)) {
      return Response.json(
        {
          ok: false,
          error: `Unknown workflow id '${body.workflowId}'`,
          code: "VALIDATION_ERROR",
        },
        { status: 400 }
      )
    }
  }

  if (hasBrowserQaRequested && body.browserQaRequested === true) {
    let effectiveRequiresUi = access.task.requiresUi
    if (effectiveRequiresUi === null || effectiveRequiresUi === undefined) {
      const taskPlan = await prisma.aiOfficePlan.findUnique({
        where: { id: access.task.planId },
        select: { request: { select: { requiresUi: true } } },
      })
      effectiveRequiresUi = taskPlan?.request?.requiresUi ?? false
    }
    if (!effectiveRequiresUi) {
      return Response.json(
        {
          ok: false,
          error: "browserQaRequested cannot be enabled for tasks that do not require UI",
          code: "VALIDATION_ERROR",
        },
        { status: 400 }
      )
    }
  }

  if (access.task.state !== "WAITING_APPROVAL") {
    return Response.json(
      {
        ok: false,
        error: "Task cannot be modified unless state is WAITING_APPROVAL",
        code: "TASK_NOT_EDITABLE",
      },
      { status: 409 }
    )
  }

  const dataToUpdate: {
    workflowId?: string
    workflowReason?: string
    browserQaRequested?: boolean
  } = {}

  if (hasWorkflowId) {
    dataToUpdate.workflowId = body.workflowId as string
    dataToUpdate.workflowReason = "Đổi bởi người duyệt"
  }

  if (hasBrowserQaRequested) {
    dataToUpdate.browserQaRequested = body.browserQaRequested as boolean
  }

  const updated = await prisma.aiOfficeTask.update({
    where: { id },
    data: dataToUpdate,
    select: {
      id: true,
      workflowId: true,
      workflowReason: true,
      browserQaRequested: true,
    },
  })

  return Response.json({
    ok: true,
    data: {
      id: updated.id,
      workflowId: updated.workflowId,
      workflowReason: updated.workflowReason,
      browserQaRequested: updated.browserQaRequested,
    },
  })
}
