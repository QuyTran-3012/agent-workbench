import "server-only"

import { NextResponse } from "next/server"
import { requireAiOfficeCloneApiUser } from "@/modules/ai-office-clone/access"
import { getTelegramServiceStatus } from "@/modules/ai-office-clone/telegram/status"

export async function GET() {
  const auth = await requireAiOfficeCloneApiUser()
  if (auth.error) return auth.error

  try {
    const status = getTelegramServiceStatus()
    return NextResponse.json({
      ok: true,
      data: status,
    })
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err)
    return NextResponse.json(
      { ok: false, error: "Failed to retrieve Telegram integration status", details: message },
      { status: 500 }
    )
  }
}
