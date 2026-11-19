import "server-only"

import { NextRequest, NextResponse } from "next/server"
import { requireAiOfficeApiUser } from "@/modules/ai-office/access"
import {
  isCliName,
  getLatestCliChecks,
  SUPPORTED_CLIS,
} from "@/modules/ai-office/cli-health"

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ cli: string }> }
) {
  const auth = await requireAiOfficeApiUser()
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

  try {
    const checks = await getLatestCliChecks()
    const check = checks[cli]
    return NextResponse.json({
      ok: true,
      data: check,
    })
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err)
    return NextResponse.json(
      { ok: false, error: `Failed to retrieve check for '${cli}'`, details: message },
      { status: 500 }
    )
  }
}
