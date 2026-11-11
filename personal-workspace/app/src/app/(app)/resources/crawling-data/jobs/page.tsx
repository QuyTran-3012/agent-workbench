import React from "react"
import Link from "next/link"
import { HardDrive, Sliders } from "lucide-react"
import { PromptsPageShell } from "@/components/prompts/shared/page-shell"
import { PaginationControl } from "@/components/prompts/shared/pagination"
import { buttonVariants } from "@/components/ui/button"
import { requirePromptsReaderPage } from "@/modules/prompts/access"
import { listCrawlBatches } from "@/modules/prompts/jobs/queries"
import type { CrawlMode, CrawlRunStatus } from "@/modules/prompts/data/types"
import { prisma } from "@/server/db"
import { getLocale } from "@/lib/get-locale"
import { dictionaries } from "@/lib/i18n"
import { JobsFilterBar } from "@/components/prompts/crawl/jobs-filter-bar"
import { JobsTable } from "@/components/prompts/crawl/jobs-table"
import { cn } from "@/lib/utils"

export default async function CrawlJobsPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>
}) {
  const viewer = await requirePromptsReaderPage()
  const locale = await getLocale()
  const dict = dictionaries[locale]
  const isVi = locale === "vi"

  const resolvedParams = await searchParams
  const page = Math.max(1, Number(resolvedParams.page) || 1)
  const limit = Math.max(1, Number(resolvedParams.limit) || 25)

  const mode =
    typeof resolvedParams.mode === "string" && resolvedParams.mode
      ? (resolvedParams.mode as CrawlMode)
      : undefined
  const status =
    typeof resolvedParams.status === "string" && resolvedParams.status
      ? (resolvedParams.status as CrawlRunStatus)
      : undefined
  const sourceId =
    typeof resolvedParams.sourceId === "string" && resolvedParams.sourceId
      ? resolvedParams.sourceId
      : undefined

  const batchesResult = await listCrawlBatches(prisma, {
    page,
    pageSize: limit,
    mode,
    status,
    sourceId,
  })

  const breadcrumbs = [
    { label: dict.nav.resources, href: "/resources" },
    { label: dict.crawling.title, href: "/resources/crawling-data" },
    { label: dict.crawling.jobsTitle },
  ]

  // Build string record for pagination
  const searchParamsRecord: Record<string, string | undefined> = {
    mode: mode ?? undefined,
    status: status ?? undefined,
    sourceId: sourceId ?? undefined,
  }

  return (
    <PromptsPageShell
      breadcrumbs={breadcrumbs}
      title={dict.crawling.jobsTitle}
      description={dict.crawling.jobsDescription}
      actions={
        <div className="flex items-center gap-2">
          <Link
            href="/resources/crawling-data/sources"
            className={cn(buttonVariants({ variant: "outline", size: "sm" }))}
          >
            <Sliders className="h-4 w-4 mr-1.5" />
            {isVi ? "Cấu hình nguồn" : "Sources"}
          </Link>
          <Link
            href="/resources/crawling-data/import"
            className={cn(buttonVariants({ variant: "outline", size: "sm" }))}
          >
            <HardDrive className="h-4 w-4 mr-1.5" />
            {isVi ? "Nhập Legacy" : "Legacy Import"}
          </Link>
        </div>
      }
    >
      <div className="space-y-6">
        <JobsFilterBar isVi={isVi} />

        <JobsTable
          batches={batchesResult.items}
          isAdmin={viewer.isAdmin}
          isVi={isVi}
        />

        <PaginationControl
          currentPage={batchesResult.page}
          pageSize={batchesResult.pageSize}
          totalItems={batchesResult.total}
          baseUrl="/resources/crawling-data/jobs"
          searchParamsRecord={searchParamsRecord}
          isVi={isVi}
        />
      </div>
    </PromptsPageShell>
  )
}
