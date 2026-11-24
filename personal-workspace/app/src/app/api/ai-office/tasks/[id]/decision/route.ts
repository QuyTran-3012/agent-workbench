import "server-only"

import { NextRequest } from "next/server"
import { requireAiOfficeApiUser, verifyTaskAccess } from "@/modules/ai-office/access"
import { approveTaskScope, getTaskDecision } from "@/modules/ai-office/human-decision"
import { prisma } from "@/server/db"

export async function GET(_req: NextRequest, context: { params: Promise<{ id: string }> }) {
  const auth = await requireAiOfficeApiUser()
  if (auth.error) return auth.error
  const { id } = await context.params
  const access = await verifyTaskAccess(id, auth.user)
  if (access.error) return access.error
  return Response.json({ ok: true, data: await getTaskDecision(prisma, id) })
}

/** "Duyệt": approve the extra files the review asked for. The client then retries the task. */
export async function POST(_req: NextRequest, context: { params: Promise<{ id: string }> }) {
  const auth = await requireAiOfficeApiUser()
  if (auth.error) return auth.error
  const { id } = await context.params
  const access = await verifyTaskAccess(id, auth.user)
  if (access.error) return access.error
  // Files come from the stored review, never from the request body.
  const decision = await getTaskDecision(prisma, id)
  if (!decision?.scopeFiles.length) {
    return Response.json({ ok: false, error: "Không có quyết định nào đang chờ.", code: "NO_DECISION" }, { status: 409 })
  }
  const files = await prisma.$transaction((tx) =>
    approveTaskScope(tx, { taskId: id, projectId: access.project.id, files: decision.scopeFiles, actorId: auth.user.id })
  )
  return Response.json({ ok: true, data: { files } })
}
