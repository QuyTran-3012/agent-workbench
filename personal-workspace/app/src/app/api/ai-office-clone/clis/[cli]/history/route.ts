import "server-only"

import { NextRequest, NextResponse } from "next/server"
import { requireAiOfficeCloneApiUser } from "@/modules/ai-office-clone/access"
import {
  isCliName,
  getCliCheckHistory,
  SUPPORTED_CLIS,
} from "@/modules/ai-office-clone/cli-health"

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ cli: string }> }
) {
  const auth = await requireAiOfficeCloneApiUser()
  if (auth.error) return auth.error

  const { cli } = await params
  if (!isCliName(cli)) {
    return NextResponse.json(
      {
        ok: false,
        error: `Invalid CLI '${cli}'. Supported CLIs are: ${SUPPORTED_CLIS.join(", ")}`,
        code: "INVALID_CLI",
      },
      { status: 400 }
    )
  }

  const { searchParams } = new URL(req.url)
  const limitParam = searchParams.get("limit")
  const limit = limitParam ? parseInt(limitParam, 10) : 50

  try {
    const history = await getCliCheckHistory(cli, isNaN(limit) ? 50 : limit)
    return NextResponse.json({
      ok: true,
      data: history,
    })
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err)
    return NextResponse.json(
      { ok: false, error: `Failed to retrieve history for '${cli}'`, details: message },
      { status: 500 }
    )
  }
}
