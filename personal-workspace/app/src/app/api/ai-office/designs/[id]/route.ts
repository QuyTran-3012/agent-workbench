import "server-only"

import { NextRequest } from "next/server"
import { requireAiOfficeApiUser, verifyPlanAccess } from "@/modules/ai-office/access"
import { computePlanDesignDigest } from "@/modules/ai-office/service"
import { prisma } from "@/server/db"

/** The plan's current design digest and whether an active, matching design approval exists. Digest only, no content. */
export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAiOfficeApiUser()
  if (auth.error) return auth.error

  const { id } = await context.params
  const access = await verifyPlanAccess(id, auth.user)
  if (access.error) return access.error

  const digest = await computePlanDesignDigest(prisma, id)
  const latest = await prisma.aiOfficeApproval.findFirst({
    where: { targetId: id, scope: "design" },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
  })
  const approved = Boolean(
    digest && latest && latest.action === "approve" && latest.digest.toLowerCase() === digest.toLowerCase()
  )

  return Response.json({ ok: true, data: { digest, approved } }, { status: 200 })
}
