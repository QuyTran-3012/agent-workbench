import "server-only"

import { NextRequest } from "next/server"
import {
  requireAiOfficeCloneApiUser,
  verifyPlanAccess,
} from "@/modules/ai-office-clone/access"
import {
  approvePlanService,
  PlanDigestMismatchError,
  PlanVersionOutdatedError,
  PlanVersionSequenceError,
} from "@/modules/ai-office-clone/service"

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAiOfficeCloneApiUser()
  if (auth.error) return auth.error

  const { id } = await context.params
  const access = await verifyPlanAccess(id, auth.user)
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

  const planVersion =
    typeof body.planVersion === "number" ? body.planVersion : undefined
  const digest = typeof body.digest === "string" ? body.digest : undefined
  const taskIds = Array.isArray(body.taskIds)
    ? (body.taskIds as string[])
    : undefined
  const action = body.action === "revoke" ? "revoke" : "approve"

  if (planVersion === undefined || !digest || !taskIds || taskIds.length === 0) {
    return Response.json(
      {
        ok: false,
        error: "Missing required fields: planVersion, digest, taskIds",
        code: "VALIDATION_ERROR",
      },
      { status: 400 }
    )
  }

  try {
    const result = await approvePlanService({
      scope: "plan",
      targetId: id,
      planVersion,
      digest,
      taskIds,
      actorId: auth.user.id,
      channel: "web",
      action,
    })

    return Response.json({ ok: true, data: result }, { status: 200 })
  } catch (err) {
    if (
      err instanceof PlanDigestMismatchError ||
      err instanceof PlanVersionOutdatedError ||
      err instanceof PlanVersionSequenceError
    ) {
      return Response.json(
        { ok: false, error: err.message, code: err.name },
        { status: 409 }
      )
    }

    const message = err instanceof Error ? err.message : "Error approving plan"
    return Response.json(
      { ok: false, error: message, code: "APPROVAL_ERROR" },
      { status: 409 }
    )
  }
}
