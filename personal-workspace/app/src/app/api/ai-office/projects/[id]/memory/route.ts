import "server-only"

import { NextRequest } from "next/server"
import { requireAiOfficeApiUser, verifyProjectOwnership } from "@/modules/ai-office/access"
import { getMemoryOverview } from "@/modules/ai-office/project-memory-review"
import { createReviewDeps } from "@/modules/ai-office/project-memory-review-deps"

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireAiOfficeApiUser()
  if (auth.error) return auth.error

  const { id } = await params
  const access = await verifyProjectOwnership(id, auth.user)
  if (access.error) return access.error

  try {
    const overview = await getMemoryOverview(access.project.id, createReviewDeps())
    return Response.json({ ok: true, overview })
  } catch {
    return Response.json(
      { ok: false, error: "Internal error", code: "INTERNAL_ERROR" },
      { status: 500 }
    )
  }
}
