import "server-only"

import { NextRequest } from "next/server"
import {
  requireAiOfficeApiUser,
  verifyTaskAccess,
} from "@/modules/ai-office/access"
import { cancelTaskService } from "@/modules/ai-office/service"
import { ConcurrencyVersionError } from "@/modules/ai-office/repository"

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAiOfficeApiUser()
  if (auth.error) return auth.error

  const { id } = await context.params
  const access = await verifyTaskAccess(id, auth.user)
  if (access.error) return access.error

  let body: Record<string, unknown> = {}
  try {
    body = await req.json()
  } catch {
    // optional body
  }

  const expectedVersion =
    typeof body.expectedVersion === "number" ? body.expectedVersion : access.task.version
  const reason = typeof body.reason === "string" ? body.reason : undefined

  try {
    const updated = await cancelTaskService(
      id,
      expectedVersion,
      auth.user.id,
      reason
    )

    return Response.json({ ok: true, data: updated }, { status: 200 })
  } catch (err) {
    if (err instanceof ConcurrencyVersionError) {
      return Response.json(
        { ok: false, error: err.message, code: err.name },
        { status: 409 }
      )
    }

    const message = err instanceof Error ? err.message : "Error cancelling task"
    return Response.json(
      { ok: false, error: message, code: "CANCEL_TASK_ERROR" },
      { status: 409 }
    )
  }
}
