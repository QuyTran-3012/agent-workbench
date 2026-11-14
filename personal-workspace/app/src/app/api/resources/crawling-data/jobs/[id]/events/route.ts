import { NextRequest } from "next/server"
import { authorizePromptsRead } from "@/modules/prompts/access"
import {
  getCrawlBatchDetail,
  listCrawlEvents,
} from "@/modules/prompts/jobs/queries"
import type { CrawlEventLevel } from "@/modules/prompts/data/types"
import { createPipelineSSEStream } from "@/modules/realtime/server"
import { prisma } from "@/server/db"
import type { FailedWorkItemDTO } from "@/components/prompts/crawl/job-failed-items-table"

export const dynamic = "force-dynamic"
export const runtime = "nodejs"

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  // 1. Enforce access control per connection
  const auth = await authorizePromptsRead()
  if (!auth.ok) {
    if (auth.code === "UNAUTHENTICATED") {
      return new Response(JSON.stringify({ error: "UNAUTHENTICATED" }), {
        status: 401,
        headers: { "Content-Type": "application/json" },
      })
    }
    return new Response(JSON.stringify({ error: "FORBIDDEN" }), {
      status: 403,
      headers: { "Content-Type": "application/json" },
    })
  }

  const { id } = await params
  if (!id) {
    return new Response(JSON.stringify({ error: "BAD_REQUEST" }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    })
  }

  // Parse filters and pagination query params to maintain log state on refresh
  const searchParams = req.nextUrl.searchParams
  const eventPage = Math.max(1, Number(searchParams.get("eventPage")) || 1)
  const eventLevelParam = searchParams.get("eventLevel")
  const eventLevel =
    typeof eventLevelParam === "string" && ["info", "warn", "error"].includes(eventLevelParam)
      ? (eventLevelParam as CrawlEventLevel)
      : undefined

  // 2. Fetcher for initial and incremental batch snapshots
  const fetchSnapshot = async () => {
    const [batch, eventsResult, failedItemsRows] = await Promise.all([
      getCrawlBatchDetail(prisma, id),
      listCrawlEvents(prisma, {
        batchId: id,
        page: eventPage,
        pageSize: 25,
        level: eventLevel,
      }),
      prisma.crawlWorkItem.findMany({
        where: {
          sourceRun: { batchId: id },
          status: "failed",
        },
        include: {
          sourceRun: {
            select: {
              id: true,
              source: { select: { id: true, name: true, key: true } },
            },
          },
        },
        orderBy: [{ updatedAt: "desc" }],
        take: 100,
      }),
    ])

    if (!batch) return null

    const failedItems: FailedWorkItemDTO[] = failedItemsRows.map((item) => ({
      id: item.id,
      sourceRunId: item.sourceRunId,
      sourceName: item.sourceRun.source.name,
      sourceKey: item.sourceRun.source.key,
      itemKey: item.itemKey,
      sourceIdentity: item.sourceIdentity,
      targetUrl: item.targetUrl,
      operation: item.operation,
      status: item.status,
      attempt: item.attempt,
      maxAttempts: item.maxAttempts,
      errorCode: item.errorCode,
      errorMessage: item.errorMessage,
      updatedAt: item.updatedAt.toISOString(),
    }))

    return {
      data: {
        batch,
        failedItems,
        eventsResult: {
          items: eventsResult.items,
          total: eventsResult.total,
          page: eventsResult.page,
          pageSize: eventsResult.pageSize,
        },
        timestamp: new Date().toISOString(),
      },
      isTerminal: batch.progress.isTerminal,
    }
  }

  // 3. Create throttled, event-driven SSE stream
  return createPipelineSSEStream({
    req,
    scope: "crawl_batch",
    channelId: id,
    fetchSnapshot,
    throttleMs: 1_000,
    heartbeatMs: 15_000,
    fallbackPollMs: 5_000,
  })
}
