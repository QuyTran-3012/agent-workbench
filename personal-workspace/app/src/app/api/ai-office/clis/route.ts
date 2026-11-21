import "server-only"

import { NextResponse } from "next/server"
import { requireAiOfficeApiUser } from "@/modules/ai-office/access"
import { getLatestCliChecks } from "@/modules/ai-office/cli-health"

export async function GET() {
  const auth = await requireAiOfficeApiUser()
  if (auth.error) return auth.error

  try {
    const checks = await getLatestCliChecks()
    return NextResponse.json({
      ok: true,
      data: checks,
    })
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err)
    return NextResponse.json(
      { ok: false, error: "Failed to retrieve CLI health checks", details: message },
      { status: 500 }
    )
  }
}
