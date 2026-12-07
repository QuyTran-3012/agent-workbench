import "server-only"

import { NextRequest, NextResponse } from "next/server"
import { isAdmin } from "@/modules/access/is-admin"
import { requireAiOfficeApiUser } from "@/modules/ai-office/access"
import {
  createCommand,
  OpsBusyError,
  OpsValidationError,
} from "@/modules/runtime-ops/repository"

export const dynamic = "force-dynamic"

export async function POST(req: NextRequest) {
  const auth = await requireAiOfficeApiUser()
  if (auth.error) return auth.error

  if (!isAdmin(auth.user)) {
    return NextResponse.json({ ok: false, error: "Forbidden" }, { status: 403 })
  }

  let body: unknown
  try {
    body = await req.json()
  } catch {
    return NextResponse.json(
      { ok: false, error: "Invalid JSON body" },
      { status: 400 }
    )
  }

  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return NextResponse.json(
      { ok: false, error: "Invalid request body" },
      { status: 400 }
    )
  }

  const { serviceId, action, lines } = body as Record<string, unknown>
  if (typeof serviceId !== "string" || typeof action !== "string") {
    return NextResponse.json(
      { ok: false, error: "Invalid request payload: serviceId and action are required strings" },
      { status: 400 }
    )
  }

  if (lines !== undefined && (typeof lines !== "number" || !Number.isFinite(lines))) {
    return NextResponse.json(
      { ok: false, error: "Invalid lines parameter: expected number" },
      { status: 400 }
    )
  }

  try {
    const cmd = await createCommand({
      serviceId,
      action,
      ...(lines !== undefined ? { lines } : {}),
      requestedBy: auth.user.id,
    })

    return NextResponse.json(
      {
        ok: true,
        data: { id: cmd.id },
      },
      { status: 201 }
    )
  } catch (err) {
    if (err instanceof OpsValidationError) {
      return NextResponse.json(
        { ok: false, error: err.message },
        { status: 400 }
      )
    }

    if (err instanceof OpsBusyError) {
      return NextResponse.json(
        { ok: false, error: "busy" },
        { status: 409 }
      )
    }

    console.error("[runtime-api] create command failed", err)
    return NextResponse.json(
      { ok: false, error: "Internal Server Error" },
      { status: 500 }
    )
  }
}
