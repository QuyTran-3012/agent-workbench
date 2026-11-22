import "server-only"

import { NextResponse } from "next/server"
import { isAdmin } from "@/modules/access/is-admin"
import { requireAiOfficeApiUser } from "@/modules/ai-office/access"
import { listWorkers } from "@/modules/jobs-monitor/workers"

export const dynamic = "force-dynamic"

export async function GET() {
  const auth = await requireAiOfficeApiUser()
  if (auth.error) return auth.error

  if (!isAdmin(auth.user)) {
    return NextResponse.json({ ok: false, error: "Forbidden" }, { status: 403 })
  }

  try {
    const workers = await listWorkers(new Date())
    return NextResponse.json({
      ok: true,
      data: workers,
    })
  } catch (err) {
    console.error("[jobs-workers-api] list failed", err)
    return NextResponse.json(
      { ok: false, error: "Internal Server Error" },
      { status: 500 },
    )
  }
}
