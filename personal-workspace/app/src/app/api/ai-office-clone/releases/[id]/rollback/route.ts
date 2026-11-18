import "server-only"

import { requireAiOfficeCloneApiUser } from "@/modules/ai-office-clone/access"
import { releaseErrorResponse, rollbackReleaseService } from "@/modules/ai-office-clone/deploy"
import { runDeployCommand } from "@/modules/ai-office-clone/process"

export async function POST(_req: Request, context: { params: Promise<{ id: string }> }) {
  const auth = await requireAiOfficeCloneApiUser()
  if (auth.error) return auth.error
  if (auth.user.role !== "admin") {
    return Response.json({ ok: false, error: "Forbidden", code: "FORBIDDEN" }, { status: 403 })
  }
  const { id } = await context.params
  try {
    const data = await rollbackReleaseService({ releaseId: id, actorId: auth.user.id, runner: runDeployCommand })
    return Response.json({ ok: true, data })
  } catch (err) {
    return releaseErrorResponse(err)
  }
}
