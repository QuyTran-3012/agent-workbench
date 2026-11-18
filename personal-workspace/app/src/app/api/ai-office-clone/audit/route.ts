import "server-only"

import { NextRequest, NextResponse } from "next/server"
import { requireAiOfficeCloneApiUser } from "@/modules/ai-office-clone/access"
import { listAuditLogs } from "@/modules/ai-office-clone/audit"

export async function GET(req: NextRequest) {
  const auth = await requireAiOfficeCloneApiUser()
  if (auth.error) return auth.error

  if (auth.user.role !== "admin") {
    return NextResponse.json(
      { ok: false, error: "Forbidden: Admin access required", code: "FORBIDDEN" },
      { status: 403 }
    )
  }

  try {
    const { searchParams } = new URL(req.url)
    const projectId = searchParams.get("projectId") ?? undefined
    const actor = searchParams.get("actor") ?? undefined
    const action = searchParams.get("action") ?? undefined
    const from = searchParams.get("from") ?? undefined
    const to = searchParams.get("to") ?? undefined
    const cursor = searchParams.get("cursor") ?? undefined
    const limitRaw = searchParams.get("limit")

    let limit = 50
    if (limitRaw) {
      const parsed = parseInt(limitRaw, 10)
      if (!Number.isNaN(parsed)) {
        limit = Math.min(Math.max(parsed, 1), 200)
      }
    }

    const items = await listAuditLogs({
      projectId,
      actor,
      action,
      from,
      to,
      cursor,
      limit,
    })

    const nextCursor = items.length === limit ? items[items.length - 1].id : null

    return NextResponse.json({
      ok: true,
      data: {
        items,
        nextCursor,
      },
    })
  } catch (err) {
    console.error("[api/ai-office-clone/audit] Failed to list audit logs:", err)
    return NextResponse.json(
      { ok: false, error: "Failed to list audit logs" },
      { status: 500 }
    )
  }
}
