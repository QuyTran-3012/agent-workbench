import "server-only"

import { NextRequest, NextResponse } from "next/server"
import { isAdmin } from "@/modules/access/is-admin"
import { requireAiOfficeApiUser } from "@/modules/ai-office/access"
import { getCommand } from "@/modules/runtime-ops/repository"

export const dynamic = "force-dynamic"

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireAiOfficeApiUser()
  if (auth.error) return auth.error

  if (!isAdmin(auth.user)) {
    return NextResponse.json({ ok: false, error: "Forbidden" }, { status: 403 })
  }

  const { id } = await params
  if (!id) {
    return NextResponse.json(
      { ok: false, error: "Missing command id" },
      { status: 400 }
    )
  }

  try {
    const cmd = await getCommand(id)
    if (!cmd) {
      return NextResponse.json(
        { ok: false, error: "Command not found" },
        { status: 404 }
      )
    }

    return NextResponse.json({
      ok: true,
      data: cmd,
    })
  } catch (err) {
    console.error("[runtime-api] get command failed", err)
    return NextResponse.json(
      { ok: false, error: "Internal Server Error" },
      { status: 500 }
    )
  }
}
