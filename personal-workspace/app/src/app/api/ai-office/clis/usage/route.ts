import "server-only"

import { NextResponse } from "next/server"
import { requireAiOfficeApiUser } from "@/modules/ai-office/access"
import { getCliUsage } from "@/modules/ai-office/cli-usage"
import { enqueueCliUsageJob, getAiOfficeBoss } from "@/modules/ai-office/queue"
import { prisma } from "@/server/db"

export async function GET() {
  const auth = await requireAiOfficeApiUser()
  if (auth.error) return auth.error
  try {
    return NextResponse.json({ ok: true, data: await getCliUsage(prisma) })
  } catch (err) {
    console.error("[ai-office] cli usage read failed", err)
    return NextResponse.json({ ok: false, error: "Failed to read CLI usage" }, { status: 500 })
  }
}

/** Queue a refresh; the worker reads the CLIs on the host and stores the result. */
export async function POST() {
  const auth = await requireAiOfficeApiUser()
  if (auth.error) return auth.error
  try {
    const boss = await getAiOfficeBoss()
    if (!boss) {
      return NextResponse.json(
        { ok: false, error: "Job queue manager is unavailable", code: "QUEUE_UNAVAILABLE" },
        { status: 503 }
      )
    }
    const res = await enqueueCliUsageJob(boss)
    if (!res.enqueued) {
      return NextResponse.json(
        { ok: false, error: res.error ?? "Could not enqueue", code: "REFRESH_IN_PROGRESS" },
        { status: 409 }
      )
    }
    return NextResponse.json({ ok: true, data: { status: "queued" } })
  } catch (err) {
    console.error("[ai-office] cli usage enqueue failed", err)
    return NextResponse.json({ ok: false, error: "Failed to enqueue usage refresh" }, { status: 500 })
  }
}
