import "server-only"

import { requireAiOfficeCloneApiUser } from "@/modules/ai-office-clone/access"
import { createReleaseService, releaseErrorResponse } from "@/modules/ai-office-clone/deploy"
import { prisma } from "@/server/db"

const forbidden = () => Response.json({ ok: false, error: "Forbidden", code: "FORBIDDEN" }, { status: 403 })

export async function GET() {
  const auth = await requireAiOfficeCloneApiUser()
  if (auth.error) return auth.error
  if (auth.user.role !== "admin") return forbidden()
  const data = await prisma.aiOfficeCloneRelease.findMany({
    orderBy: { createdAt: "desc" },
    take: 100,
    include: { deployments: { orderBy: { attempt: "desc" } } },
  })
  return Response.json({ ok: true, data })
}

export async function POST(req: Request) {
  const auth = await requireAiOfficeCloneApiUser()
  if (auth.error) return auth.error
  if (auth.user.role !== "admin") return forbidden()

  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>
  const { taskId, target, idempotencyKey } = body
  if (
    typeof taskId !== "string" ||
    typeof idempotencyKey !== "string" ||
    !idempotencyKey ||
    (target !== "staging" && target !== "production")
  ) {
    return Response.json({ ok: false, error: "taskId, target and idempotencyKey are required", code: "INVALID_BODY" }, { status: 400 })
  }
  try {
    const data = await createReleaseService({ taskId, target, idempotencyKey, actorId: auth.user.id })
    return Response.json({ ok: true, data }, { status: 201 })
  } catch (err) {
    return releaseErrorResponse(err)
  }
}
