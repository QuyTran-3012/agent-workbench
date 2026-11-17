import "server-only"

import { NextRequest } from "next/server"
import {
  requireAiOfficeCloneApiUser,
  verifyProjectOwnership,
  verifyRequestAccess,
} from "@/modules/ai-office-clone/access"
import { listPlansService } from "@/modules/ai-office-clone/service"

export async function GET(req: NextRequest) {
  const auth = await requireAiOfficeCloneApiUser()
  if (auth.error) return auth.error

  const { searchParams } = new URL(req.url)
  const projectId = searchParams.get("projectId") || undefined
  const requestId = searchParams.get("requestId") || undefined

  if (!projectId && !requestId) {
    return Response.json(
      {
        ok: false,
        error: "Query param 'projectId' or 'requestId' is required",
        code: "MISSING_FILTER",
      },
      { status: 400 }
    )
  }

  if (projectId) {
    const access = await verifyProjectOwnership(projectId, auth.user)
    if (access.error) return access.error
  }

  if (requestId) {
    const access = await verifyRequestAccess(requestId, auth.user)
    if (access.error) return access.error
  }

  try {
    const plans = await listPlansService({ projectId, requestId })
    return Response.json({ ok: true, data: plans })
  } catch (err) {
    const message = err instanceof Error ? err.message : "Error listing plans"
    return Response.json(
      { ok: false, error: message, code: "LIST_PLANS_ERROR" },
      { status: 500 }
    )
  }
}
