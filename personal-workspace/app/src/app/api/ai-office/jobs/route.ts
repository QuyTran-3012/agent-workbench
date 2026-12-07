import "server-only"

import { NextResponse } from "next/server"
import { isAdmin } from "@/modules/access/is-admin"
import { requireAiOfficeApiUser } from "@/modules/ai-office/access"
import { decodeCursor } from "@/modules/jobs-monitor/registry"
import { listJobs } from "@/modules/jobs-monitor/list"
import { getJobsSummary } from "@/modules/jobs-monitor/summary"
import type {
  JobSource,
  JobStatus,
  JobView,
} from "@/modules/jobs-monitor/types"

export const dynamic = "force-dynamic"

const VALID_VIEWS: readonly JobView[] = ["running", "queue", "history"]

const VALID_SOURCES: readonly JobSource[] = [
  "studio",
  "muse",
  "tiktok",
  "crawl",
  "ai-office",
]

const VALID_STATUSES: readonly JobStatus[] = [
  "queued",
  "running",
  "succeeded",
  "partial",
  "failed",
  "cancelled",
  "unknown",
]

export async function GET(req: Request) {
  const auth = await requireAiOfficeApiUser()
  if (auth.error) return auth.error

  if (!isAdmin(auth.user)) {
    return NextResponse.json({ ok: false, error: "Forbidden" }, { status: 403 })
  }

  try {
    const { searchParams } = new URL(req.url)

    const rawView = searchParams.get("view")
    let view: JobView = "running"
    if (rawView !== null && rawView !== "") {
      if (!VALID_VIEWS.includes(rawView as JobView)) {
        return NextResponse.json(
          { ok: false, error: "Invalid 'view' parameter" },
          { status: 400 },
        )
      }
      view = rawView as JobView
    }

    const rawSource = searchParams.get("source")
    let source: JobSource | null = null
    if (rawSource !== null && rawSource !== "") {
      if (!VALID_SOURCES.includes(rawSource as JobSource)) {
        return NextResponse.json(
          { ok: false, error: "Invalid 'source' parameter" },
          { status: 400 },
        )
      }
      source = rawSource as JobSource
    }

    const rawStatus = searchParams.get("status")
    let status: JobStatus | null = null
    if (rawStatus !== null && rawStatus !== "") {
      if (!VALID_STATUSES.includes(rawStatus as JobStatus)) {
        return NextResponse.json(
          { ok: false, error: "Invalid 'status' parameter" },
          { status: 400 },
        )
      }
      status = rawStatus as JobStatus
    }

    const rawType = searchParams.get("type")
    const type: string | null =
      rawType !== null && rawType.trim() !== "" ? rawType.trim() : null

    const rawFrom = searchParams.get("from")
    let from: Date | null = null
    if (rawFrom !== null && rawFrom !== "") {
      const d = new Date(rawFrom)
      if (Number.isNaN(d.getTime())) {
        return NextResponse.json(
          { ok: false, error: "Invalid 'from' date" },
          { status: 400 },
        )
      }
      from = d
    }

    const rawTo = searchParams.get("to")
    let to: Date | null = null
    if (rawTo !== null && rawTo !== "") {
      const d = new Date(rawTo)
      if (Number.isNaN(d.getTime())) {
        return NextResponse.json(
          { ok: false, error: "Invalid 'to' date" },
          { status: 400 },
        )
      }
      to = d
    }

    const rawLimit = searchParams.get("limit")
    let limit = 50
    if (rawLimit !== null && rawLimit !== "") {
      const parsed = parseInt(rawLimit, 10)
      if (Number.isNaN(parsed)) {
        return NextResponse.json(
          { ok: false, error: "Invalid 'limit' parameter" },
          { status: 400 },
        )
      }
      limit = Math.min(100, Math.max(1, parsed))
    }

    const rawCursor = searchParams.get("cursor")
    const after = decodeCursor(rawCursor)

    const now = new Date()
    const page = await listJobs(
      {
        view,
        source,
        type,
        status,
        from,
        to,
        limit,
        after,
      },
      now,
    )

    const hasCursor = Boolean(rawCursor && rawCursor.trim() !== "")
    const includeSummary = view !== "history" || !hasCursor

    if (includeSummary) {
      const summary = await getJobsSummary(now)
      return NextResponse.json({
        ok: true,
        data: {
          page,
          summary,
        },
      })
    }

    return NextResponse.json({
      ok: true,
      data: {
        page,
      },
    })
  } catch (err) {
    console.error("[jobs-api] list failed", err)
    return NextResponse.json(
      { ok: false, error: "Internal Server Error" },
      { status: 500 },
    )
  }
}
