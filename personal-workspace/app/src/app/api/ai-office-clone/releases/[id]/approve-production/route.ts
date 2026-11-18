import "server-only"

import { requireAiOfficeCloneApiUser } from "@/modules/ai-office-clone/access"
import { approveProductionService, releaseErrorResponse } from "@/modules/ai-office-clone/deploy"

export async function POST(req: Request, context: { params: Promise<{ id: string }> }) {
  const auth = await requireAiOfficeCloneApiUser()
  if (auth.error) return auth.error
  if (auth.user.role !== "admin") {
    return Response.json({ ok: false, error: "Forbidden", code: "FORBIDDEN" }, { status: 403 })
  }
  const { id } = await context.params
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>
  if (typeof body.digest !== "string" || !body.digest) {
    return Response.json({ ok: false, error: "digest is required", code: "INVALID_BODY" }, { status: 400 })
  }
  try {
    const data = await approveProductionService({ releaseId: id, digest: body.digest, actorId: auth.user.id, channel: "web" })
    return Response.json({ ok: true, data })
  } catch (err) {
    return releaseErrorResponse(err)
  }
}
