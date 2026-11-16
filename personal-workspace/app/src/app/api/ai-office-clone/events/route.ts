import "server-only"

import { NextRequest } from "next/server"
import {
  requireAiOfficeCloneApiUser,
  verifyProjectOwnership,
} from "@/modules/ai-office-clone/access"
import { createAiOfficeCloneSSEStream } from "@/modules/ai-office-clone/sse-stream"

export async function GET(req: NextRequest) {
  const auth = await requireAiOfficeCloneApiUser()
  if (auth.error) return auth.error

  const { searchParams } = new URL(req.url)
  const projectId = searchParams.get("projectId") || searchParams.get("project")
  const taskId = searchParams.get("taskId") || searchParams.get("task")

  if (!projectId) {
    return Response.json(
      { ok: false, error: "Query param 'projectId' is required", code: "MISSING_PROJECT_ID" },
      { status: 400 }
    )
  }

  const access = await verifyProjectOwnership(projectId, auth.user)
  if (access.error) return access.error

  // Priority: Last-Event-ID header, then fallback to lastEventId query param
  const headerLastEventId = req.headers.get("last-event-id")
  const queryLastEventId = searchParams.get("lastEventId")
  const lastEventId = headerLastEventId || queryLastEventId || null

  return createAiOfficeCloneSSEStream({
    req,
    projectId,
    taskId,
    lastEventId,
  })
}
