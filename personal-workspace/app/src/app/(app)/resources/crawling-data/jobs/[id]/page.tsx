import React from "react"
import Link from "next/link"
import { notFound } from "next/navigation"
import { ArrowLeft, Sliders } from "lucide-react"
import { PromptsPageShell } from "@/components/prompts/shared/page-shell"
import { buttonVariants } from "@/components/ui/button"
import { requirePromptsReaderPage } from "@/modules/prompts/access"
import {
  getCrawlBatchDetail,
  listCrawlEvents,
} from "@/modules/prompts/jobs/queries"
import type { CrawlEventLevel } from "@/modules/prompts/data/types"
import { prisma } from "@/server/db"
import { getLocale } from "@/lib/get-locale"
import { dictionaries } from "@/lib/i18n"
import { JobDetailRealtimeView } from "@/components/prompts/crawl/job-detail-realtime-view"
import type { FailedWorkItemDTO } from "@/components/prompts/crawl/job-failed-items-table"
import { cn } from "@/lib/utils"

export default async function CrawlJobDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>
}) {
  const { id } = await params
  const resolvedSearchParams = await searchParams
  const viewer = await requirePromptsReaderPage()
  const locale = await getLocale()
  const dict = dictionaries[locale]
  const isVi = locale === "vi"

  const batch = await getCrawlBatchDetail(prisma, id)
  if (!batch) {
    notFound()
  }

  const eventPage = Math.max(1, Number(resolvedSearchParams.eventPage) || 1)
  const eventLevel =
    typeof resolvedSearchParams.eventLevel === "string" &&
    ["info", "warn", "error"].includes(resolvedSearchParams.eventLevel)
      ? (resolvedSearchParams.eventLevel as CrawlEventLevel)
      : undefined

  const [eventsResult, failedItemsRows] = await Promise.all([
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

  const breadcrumbs = [
    { label: dict.nav.resources, href: "/resources" },
    { label: dict.crawling.title, href: "/resources/crawling-data" },
    { label: dict.crawling.jobsTitle, href: "/resources/crawling-data/jobs" },
    { label: `Batch ${batch.id.slice(0, 8)}…` },
  ]

  return (
    <PromptsPageShell
      breadcrumbs={breadcrumbs}
      title={`${isVi ? "Chi tiết Batch" : "Crawl Batch"} ${batch.id.slice(0, 13)}…`}
      description={
        isVi
          ? `Chi tiết tiến độ, bộ đếm, các nguồn chạy và nhật ký sự kiện của đợt crawl ${batch.mode}.`
          : `Progress, aggregated counters, source runs, and event logs for crawl batch ${batch.mode}.`
      }
      actions={
        <div className="flex items-center gap-2">
          <Link
            href="/resources/crawling-data/jobs"
            className={cn(buttonVariants({ variant: "outline", size: "sm" }))}
          >
            <ArrowLeft className="h-4 w-4 mr-1.5" />
            {isVi ? "Quay lại danh sách" : "Back to Jobs"}
          </Link>
          <Link
            href="/resources/crawling-data/sources"
            className={cn(buttonVariants({ variant: "outline", size: "sm" }))}
          >
            <Sliders className="h-4 w-4 mr-1.5" />
            {isVi ? "Nguồn crawl" : "Sources"}
          </Link>
        </div>
      }
    >
      <JobDetailRealtimeView
        key={JSON.stringify([id, eventPage, eventLevel ?? ""])}
        initialBatch={batch}
        initialFailedItems={failedItems}
        eventsResult={{
          items: eventsResult.items,
          total: eventsResult.total,
          page: eventsResult.page,
          pageSize: eventsResult.pageSize,
        }}
        isAdmin={viewer.isAdmin}
        isVi={isVi}
      />
    </PromptsPageShell>
  )
}
