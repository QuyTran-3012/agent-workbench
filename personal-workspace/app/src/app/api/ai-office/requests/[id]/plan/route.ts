import "server-only"

import { NextRequest } from "next/server"
import {
  requireAiOfficeApiUser,
  verifyRequestAccess,
} from "@/modules/ai-office/access"
import { prisma } from "@/server/db"
import { enqueuePlanningJob, getAiOfficeBoss } from "@/modules/ai-office/queue"
import {
  assertCanPlan,
  PlanningSkillMissingError,
  PlanningCliNotReadyError,
  SandboxIsolationUnverifiedError,
} from "@/modules/ai-office/planning"

export async function POST(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAiOfficeApiUser()
  if (auth.error) return auth.error

  const { id } = await context.params
  const access = await verifyRequestAccess(id, auth.user)
  if (access.error) return access.error

  try {
    await assertCanPlan(prisma, id)
    const queued = await enqueuePlanningJob(await getAiOfficeBoss(), { requestId: id, rewrite: false, actorId: auth.user.id })
    if (!queued.enqueued) {
      return Response.json({ ok: false, error: queued.error ?? "Không đưa được việc vào hàng đợi", code: "QUEUE_UNAVAILABLE" }, { status: 503 })
    }
    return Response.json({ ok: true, data: { requestId: id, jobId: queued.jobId, status: "planning" } }, { status: 202 })
  } catch (err) {
    if (err instanceof PlanningSkillMissingError) {
      return Response.json(
        { ok: false, error: err.message, code: "SKILL_MISSING" },
        { status: 400 }
      )
    }
    if (err instanceof PlanningCliNotReadyError) {
      return Response.json(
        { ok: false, error: err.message, code: "CLI_NOT_READY" },
        { status: 409 }
      )
    }
    if (err instanceof SandboxIsolationUnverifiedError) {
      return Response.json(
        { ok: false, error: err.message, code: "SANDBOX_UNVERIFIED" },
        { status: 409 }
      )
    }

    const message = err instanceof Error ? err.message : "Error generating plan"
    return Response.json(
      { ok: false, error: message, code: "PLANNING_ERROR" },
      { status: 400 }
    )
  }
}
