import "server-only"

import { NextRequest } from "next/server"
import {
  requireAiOfficeCloneApiUser,
  verifyTaskAccess,
} from "@/modules/ai-office-clone/access"
import { prisma } from "@/server/db"

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAiOfficeCloneApiUser()
  if (auth.error) return auth.error

  const { id } = await context.params
  const access = await verifyTaskAccess(id, auth.user)
  if (access.error) return access.error

  const task = await prisma.aiOfficeCloneTask.findUnique({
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

  return Response.json({ ok: true, data: task })
}
