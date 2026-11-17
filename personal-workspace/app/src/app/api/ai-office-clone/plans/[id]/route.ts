import "server-only"

import { NextRequest } from "next/server"
import {
  requireAiOfficeCloneApiUser,
  verifyPlanAccess,
} from "@/modules/ai-office-clone/access"
import { prisma } from "@/server/db"

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAiOfficeCloneApiUser()
  if (auth.error) return auth.error

  const { id } = await context.params
  const access = await verifyPlanAccess(id, auth.user)
  if (access.error) return access.error

  const plan = await prisma.aiOfficeClonePlan.findUnique({
    where: { id },
    include: {
      request: true,
      tasks: {
        orderBy: { key: "asc" },
      },
      artifacts: true,
    },
  })

  if (!plan) {
    return Response.json(
      { ok: false, error: "Plan not found", code: "NOT_FOUND" },
      { status: 404 }
    )
  }

  return Response.json({ ok: true, data: plan })
}
