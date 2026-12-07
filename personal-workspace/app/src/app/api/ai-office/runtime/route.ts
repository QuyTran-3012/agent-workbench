import "server-only"

import { NextResponse } from "next/server"
import { isAdmin } from "@/modules/access/is-admin"
import { requireAiOfficeApiUser } from "@/modules/ai-office/access"
import { getRuntimeSnapshot } from "@/modules/runtime-ops/repository"

export const dynamic = "force-dynamic"

export async function GET() {
  const auth = await requireAiOfficeApiUser()
  if (auth.error) return auth.error

  if (!isAdmin(auth.user)) {
    return NextResponse.json({ ok: false, error: "Forbidden" }, { status: 403 })
  }

  try {
    const snapshot = await getRuntimeSnapshot(new Date())
    return NextResponse.json({
      ok: true,
      data: snapshot,
    })
  } catch (err) {
    console.error("[runtime-api] snapshot failed", err)
    return NextResponse.json(
      { ok: false, error: "Internal Server Error" },
      { status: 500 }
    )
  }
}
