import "server-only"

import { NextRequest, NextResponse } from "next/server"
import { z } from "zod"
import { requireAiOfficeCloneApiUser } from "@/modules/ai-office-clone/access"
import {
  isCliName,
  SUPPORTED_CLIS,
} from "@/modules/ai-office-clone/cli-health"
import {
  getAiOfficeCloneBoss,
  enqueueCliCheckJob,
} from "@/modules/ai-office-clone/queue"

const CheckBodySchema = z.object({
  kind: z.enum(["quick", "smoke"]).default("quick"),
})

export async function POST(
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

  let bodyData: unknown = {}
  try {
    const text = await req.text()
    if (text.trim()) {
      bodyData = JSON.parse(text)
    }
  } catch {
    return NextResponse.json(
      { ok: false, error: "Invalid JSON in request body", code: "INVALID_JSON" },
      { status: 400 }
    )
  }

  const parseResult = CheckBodySchema.safeParse(bodyData)
  if (!parseResult.success) {
    return NextResponse.json(
      {
        ok: false,
        error: "Validation failed",
        details: parseResult.error.flatten(),
        code: "VALIDATION_ERROR",
      },
      { status: 400 }
    )
  }

  const { kind } = parseResult.data

  try {
    const boss = await getAiOfficeCloneBoss()
    if (!boss) {
      return NextResponse.json(
        {
          ok: false,
          error: "Job queue manager is unavailable. Cannot enqueue CLI check.",
          code: "QUEUE_UNAVAILABLE",
        },
        { status: 503 }
      )
    }

    const preEnqueueAt = new Date().toISOString()
    const enqueueResult = await enqueueCliCheckJob(boss, { cli, kind })
    if (!enqueueResult.enqueued) {
      const isConflict =
        enqueueResult.error?.includes("already") ||
        enqueueResult.error?.includes("singleton") ||
        enqueueResult.error?.includes("in progress")

      return NextResponse.json(
        {
          ok: false,
          error: enqueueResult.error || `A ${kind} check for CLI '${cli}' is already in progress`,
          code: isConflict ? "CHECK_IN_PROGRESS" : "ENQUEUE_FAILED",
        },
        { status: isConflict ? 409 : 500 }
      )
    }

    return NextResponse.json({
      ok: true,
      data: {
        cli,
        kind,
        jobId: enqueueResult.jobId,
        status: "queued",
        enqueuedAt: preEnqueueAt,
      },
    })
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err)
    return NextResponse.json(
      {
        ok: false,
        error: `Failed to enqueue ${kind} check for CLI '${cli}'`,
        details: message,
      },
      { status: 500 }
    )
  }
}

