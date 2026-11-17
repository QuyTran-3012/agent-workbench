import "server-only"

import { requireAiOfficeCloneApiUser, verifyTaskAccess } from "@/modules/ai-office-clone/access"
import { approvePushService } from "@/modules/ai-office-clone/git-policy"

export async function POST(req: Request, context: { params: Promise<{ id: string }> }) {
  const auth = await requireAiOfficeCloneApiUser()
  if (auth.error) return auth.error
  if (auth.user.role !== "admin") {
    return Response.json({ ok: false, error: "Forbidden", code: "FORBIDDEN" }, { status: 403 })
  }
  const { id } = await context.params
  const access = await verifyTaskAccess(id, auth.user)
  if (access.error) return access.error

  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>
  if (typeof body.sha !== "string" || !/^[a-f0-9]{40}$/i.test(body.sha)) {
    return Response.json({ ok: false, error: "sha must be a 40-character git sha", code: "INVALID_BODY" }, { status: 400 })
  }
  try {
    const data = await approvePushService({ taskId: id, sha: body.sha, actorId: auth.user.id, channel: "web" })
    return Response.json({ ok: true, data }, { status: 201 })
  } catch (err) {
    const message = err instanceof Error ? err.message : "Push approval failed"
    return Response.json({ ok: false, error: message, code: "PUSH_APPROVE_ERROR" }, { status: 409 })
  }
}
