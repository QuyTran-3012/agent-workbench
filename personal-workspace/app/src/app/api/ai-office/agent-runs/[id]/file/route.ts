import "server-only"

import { NextRequest } from "next/server"
import * as path from "node:path"
import {
  requireAiOfficeApiUser,
  verifyRequestAccess,
  verifyTaskAccess,
} from "@/modules/ai-office/access"
import {
  InvalidAgentRunFileError,
  readAgentRunFile,
} from "@/modules/ai-office/agent-run-files"
import { prisma } from "@/server/db"

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const name = req.nextUrl.searchParams.get("name")
  if (!name || name.startsWith("/") || path.isAbsolute(name)) {
    return Response.json(
      { ok: false, error: "Missing or invalid name parameter", code: "BAD_REQUEST" },
      { status: 400 }
    )
  }

  const auth = await requireAiOfficeApiUser()
  if (auth.error) return auth.error

  const { id } = await context.params
  const agentRun = await prisma.aiOfficeAgentRun.findUnique({
    where: { id },
    include: {
      taskRun: {
        select: {
          taskId: true,
        },
      },
    },
  })

  if (!agentRun) {
    return Response.json(
      { ok: false, error: "Agent run not found", code: "NOT_FOUND" },
      { status: 404 }
    )
  }

  const taskId = agentRun.taskRun?.taskId
  const requestId = agentRun.requestId

  if (taskId) {
    const access = await verifyTaskAccess(taskId, auth.user)
    if (access.error) return access.error
  } else if (requestId) {
    const access = await verifyRequestAccess(requestId, auth.user)
    if (access.error) return access.error
  } else {
    return Response.json(
      { ok: false, error: "Forbidden", code: "FORBIDDEN" },
      { status: 403 }
    )
  }

  try {
    const file = await readAgentRunFile(
      { id: agentRun.id, taskId, requestId },
      name
    )
    if (!file) {
      return Response.json(
        { ok: false, error: "File not found", code: "NOT_FOUND" },
        { status: 404 }
      )
    }

    return Response.json({ ok: true, data: file })
  } catch (err) {
    if (err instanceof InvalidAgentRunFileError) {
      return Response.json(
        { ok: false, error: err.message, code: "BAD_REQUEST" },
        { status: 400 }
      )
    }
    throw err
  }
}
