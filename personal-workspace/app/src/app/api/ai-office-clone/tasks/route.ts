import "server-only"

import { NextRequest } from "next/server"
import {
  requireAiOfficeCloneApiUser,
  verifyProjectOwnership,
} from "@/modules/ai-office-clone/access"
import { prisma } from "@/server/db"

export async function GET(req: NextRequest) {
  const auth = await requireAiOfficeCloneApiUser()
  if (auth.error) return auth.error

  const { searchParams } = new URL(req.url)
  const projectId = searchParams.get("projectId")
  const planId = searchParams.get("planId")
  const state = searchParams.get("state")

  if (!projectId) {
    return Response.json(
      { ok: false, error: "Query param 'projectId' is required", code: "MISSING_PROJECT_ID" },
      { status: 400 }
    )
  }

  const access = await verifyProjectOwnership(projectId, auth.user)
  if (access.error) return access.error

  const where: { projectId: string; planId?: string; state?: string } = { projectId }
  if (planId) {
    where.planId = planId
  }
  if (state) {
    where.state = state
  }

  const tasks = await prisma.aiOfficeCloneTask.findMany({
    where,
    orderBy: { key: "asc" },
    include: {
      dependencies: {
        include: {
          dependsOnTask: {
            select: { id: true, key: true, title: true, state: true },
          },
        },
      },
      runs: {
        orderBy: { attempt: "desc" },
        take: 1,
      },
    },
  })

  return Response.json({ ok: true, data: tasks })
}
