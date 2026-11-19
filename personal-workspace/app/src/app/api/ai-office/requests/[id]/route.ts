import "server-only"

import { NextRequest } from "next/server"
import {
  requireAiOfficeApiUser,
  verifyRequestAccess,
} from "@/modules/ai-office/access"
import { prisma } from "@/server/db"

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAiOfficeApiUser()
  if (auth.error) return auth.error

  const { id } = await context.params
  const access = await verifyRequestAccess(id, auth.user)
  if (access.error) return access.error

  const request = await prisma.aiOfficeRequest.findUnique({
    where: { id },
    include: {
      plans: {
        orderBy: { planVersion: "desc" },
      },
    },
  })

  if (!request) {
    return Response.json(
      { ok: false, error: "Request not found", code: "NOT_FOUND" },
      { status: 404 }
    )
  }

  return Response.json({ ok: true, data: request })
}
