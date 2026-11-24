import "server-only"

import { NextRequest } from "next/server"
import {
  requireAiOfficeApiUser,
  verifyRequestAccess,
  verifyTaskAccess,
} from "@/modules/ai-office/access"
import { listStageAttempts } from "@/modules/ai-office/agent-run-files"
import { prisma } from "@/server/db"

export async function GET(req: NextRequest) {
  const { searchParams } = req.nextUrl
  const taskId = searchParams.get("taskId")
  const requestId = searchParams.get("requestId")
  const stage = searchParams.get("stage")

  if (!stage || Boolean(taskId) === Boolean(requestId)) {
    return Response.json(
      {
        ok: false,
        error: "stage is required and exactly one of taskId or requestId must be provided",
        code: "BAD_REQUEST",
      },
      { status: 400 }
    )
  }

  const auth = await requireAiOfficeApiUser()
  if (auth.error) return auth.error

  if (taskId) {
    const access = await verifyTaskAccess(taskId, auth.user)
    if (access.error) return access.error
  } else if (requestId) {
    const access = await verifyRequestAccess(requestId, auth.user)
    if (access.error) return access.error
  }

  const data = await listStageAttempts(prisma, {
    taskId: taskId ?? undefined,
    requestId: requestId ?? undefined,
    stage,
  })

  return Response.json({ ok: true, data })
}
