import "server-only"

import { NextRequest } from "next/server"
import {
  requireAiOfficeApiUser,
  verifyTaskAccess,
} from "@/modules/ai-office/access"
import { summarizePolicySnapshot } from "@/modules/ai-office/policy"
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

  return Response.json({
    ok: true,
    data: {
      ...task,
      runs,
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

  if (!body || typeof body !== "object" || typeof body.workflowId !== "string") {
    return Response.json(
      { ok: false, error: "workflowId must be a string", code: "VALIDATION_ERROR" },
      { status: 400 }
    )
  }

  const workflows = await loadWorkflows()
  if (!workflows.has(body.workflowId)) {
    return Response.json(
      {
        ok: false,
        error: `Unknown workflow id '${body.workflowId}'`,
        code: "VALIDATION_ERROR",
      },
      { status: 400 }
    )
  }

  if (access.task.state !== "WAITING_APPROVAL") {
    return Response.json(
      {
        ok: false,
        error: "Task workflow cannot be changed unless state is WAITING_APPROVAL",
        code: "TASK_NOT_EDITABLE",
      },
      { status: 409 }
    )
  }

  const updated = await prisma.aiOfficeTask.update({
    where: { id },
    data: {
      workflowId: body.workflowId,
      workflowReason: "Đổi bởi người duyệt",
    },
    select: {
      id: true,
      workflowId: true,
      workflowReason: true,
    },
  })

  return Response.json({
    ok: true,
    data: {
      id: updated.id,
      workflowId: updated.workflowId,
      workflowReason: updated.workflowReason,
    },
  })
}
