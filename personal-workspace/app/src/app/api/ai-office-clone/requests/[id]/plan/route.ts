import "server-only"

import { NextRequest } from "next/server"
import {
  requireAiOfficeCloneApiUser,
  verifyRequestAccess,
} from "@/modules/ai-office-clone/access"
import {
  runPlanningPipeline,
  PlanningSkillMissingError,
  PlanningCliNotReadyError,
  SandboxIsolationUnverifiedError,
} from "@/modules/ai-office-clone/planning"

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAiOfficeCloneApiUser()
  if (auth.error) return auth.error

  const { id } = await context.params
  const access = await verifyRequestAccess(id, auth.user)
  if (access.error) return access.error

  let body: Record<string, unknown> = {}
  try {
    const text = await req.text()
    if (text) {
      body = JSON.parse(text)
    }
  } catch {
    return Response.json(
      { ok: false, error: "Invalid JSON body", code: "INVALID_JSON" },
      { status: 400 }
    )
  }

  const useRealCli = Boolean(body.useRealCli)

  try {
    const result = await runPlanningPipeline(id, {
      actorId: auth.user.id,
      useRealCli,
    })

    return Response.json({ ok: true, data: result }, { status: 201 })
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
