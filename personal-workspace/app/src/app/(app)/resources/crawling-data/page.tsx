import React from "react"
import Link from "next/link"
import {
  ArrowRight,
  Database,
  HardDrive,
  Layers,
  Sliders,
  Sparkles,
} from "lucide-react"
import { PromptsPageShell } from "@/components/prompts/shared/page-shell"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { buttonVariants } from "@/components/ui/button"
import { requirePromptsReaderPage } from "@/modules/prompts/access"
import { listPromptSourcesForViewer } from "@/modules/prompts/data/service"
import { prisma } from "@/server/db"
import { getLocale } from "@/lib/get-locale"
import { dictionaries } from "@/lib/i18n"
import { WorkerStatusCard, type WorkerStatusType } from "@/components/prompts/crawl/worker-status-card"
import { SourceOverviewCards } from "@/components/prompts/crawl/source-overview-cards"
import { cn } from "@/lib/utils"

function resolveWorkerStatus(
  activeRunsCount: number,
  heartbeatDate: Date | null | undefined
): WorkerStatusType {
  if (activeRunsCount > 0) return "running"
  if (!heartbeatDate) return "offline"
  const ageMs = Date.now() - new Date(heartbeatDate).getTime()
  return ageMs < 15 * 60 * 1000 ? "idle" : "offline"
}

export default async function CrawlingDataOverviewPage() {
  const viewer = await requirePromptsReaderPage()
  const locale = await getLocale()
  const dict = dictionaries[locale]
  const isVi = locale === "vi"

  const sourcesResult = await listPromptSourcesForViewer(viewer, prisma)
  const sources = sourcesResult.ok ? sourcesResult.data : []

  // Check real worker status and statistics
  const [
    activeRunsCount,
    latestRun,
    totalBatches,
    activeBatches,
    totalWorkItems,
    failedItemsCount,
    recentSourceRuns,
  ] = await Promise.all([
    prisma.crawlSourceRun.count({ where: { status: "running" } }).catch(() => 0),
    prisma.crawlSourceRun
      .findFirst({
        where: { heartbeatAt: { not: null } },
        orderBy: { heartbeatAt: "desc" },
        select: { heartbeatAt: true, workerId: true, status: true },
      })
      .catch(() => null),
    prisma.crawlBatch.count().catch(() => 0),
    prisma.crawlBatch
      .count({ where: { status: { in: ["queued", "running", "waiting_for_user"] } } })
      .catch(() => 0),
    prisma.crawlWorkItem.count().catch(() => 0),
    prisma.crawlWorkItem.count({ where: { status: "failed" } }).catch(() => 0),
    prisma.crawlSourceRun
      .findMany({
        orderBy: { createdAt: "desc" },
        take: 20,
        select: {
          sourceId: true,
          source: { select: { key: true } },
          startedAt: true,
          finishedAt: true,
          discoveredCount: true,
        },
      })
      .catch(() => []),
  ])

  // Determine actual worker state
  const workerStatus = resolveWorkerStatus(activeRunsCount, latestRun?.heartbeatAt)

  // Calculate per-source recent stats (duration & new items)
  const sourceRunStats: Record<string, { lastDurationMs?: number | null; recentDiscovered?: number }> = {}
  for (const run of recentSourceRuns) {
    const key = run.source.key
    if (!sourceRunStats[key]) {
      const dur =
        run.startedAt && run.finishedAt
          ? new Date(run.finishedAt).getTime() - new Date(run.startedAt).getTime()
          : null
      sourceRunStats[key] = {
        lastDurationMs: dur,
        recentDiscovered: run.discoveredCount,
      }
    }
  }

  const breadcrumbs = [
    { label: dict.nav.resources, href: "/resources" },
    { label: dict.crawling.title },
  ]

  return (
    <PromptsPageShell
      breadcrumbs={breadcrumbs}
      title={dict.crawling.title}
      description={dict.crawling.description}
      actions={
        <div className="flex items-center gap-2">
          <Link
            href="/resources/prompts"
            className={cn(buttonVariants({ variant: "outline", size: "sm" }))}
          >
            <Sparkles className="h-4 w-4 mr-1.5 text-primary" />
            {isVi ? "Kho Prompt" : "Prompts Catalog"}
          </Link>
          <Link
            href="/resources/crawling-data/sources"
            className={cn(buttonVariants({ variant: "default", size: "sm" }))}
          >
            <Sliders className="h-4 w-4 mr-1.5" />
            {isVi ? "Quản lý nguồn" : "Manage Sources"}
          </Link>
        </div>
      }
    >
      <div className="space-y-8">
        {/* Worker Status & High-level Statistics Banner */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2">
            <WorkerStatusCard
              status={workerStatus}
              activeRunsCount={activeRunsCount}
              heartbeatAt={latestRun?.heartbeatAt?.toISOString()}
              workerId={latestRun?.workerId}
              isVi={isVi}
            />
          </div>

          {/* Quick Metrics */}
          <Card className="border shadow-sm flex flex-col justify-between">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-semibold tracking-wide uppercase text-muted-foreground flex items-center gap-2">
                <Database className="h-4 w-4 text-primary" />
                {isVi ? "Thống kê tổng quan" : "Overall Metrics"}
              </CardTitle>
            </CardHeader>
            <CardContent className="grid grid-cols-2 gap-3 text-xs pt-1">
              <div className="p-2.5 rounded bg-muted/40">
                <span className="text-muted-foreground">{isVi ? "Tổng số đợt chạy:" : "Total Batches:"}</span>
                <p className="text-lg font-bold text-foreground mt-0.5">{totalBatches}</p>
              </div>
              <div className="p-2.5 rounded bg-muted/40">
                <span className="text-muted-foreground">{isVi ? "Đang xử lý:" : "Active Batches:"}</span>
                <p className="text-lg font-bold text-blue-600 dark:text-blue-400 mt-0.5">
                  {activeBatches}
                </p>
              </div>
              <div className="p-2.5 rounded bg-muted/40">
                <span className="text-muted-foreground">{isVi ? "Tổng mục công việc:" : "Work Items:"}</span>
                <p className="text-lg font-bold text-foreground mt-0.5">{totalWorkItems}</p>
              </div>
              <div className="p-2.5 rounded bg-muted/40">
                <span className="text-muted-foreground">{isVi ? "Mục gặp lỗi:" : "Failed Items:"}</span>
                <p
                  className={cn(
                    "text-lg font-bold mt-0.5",
                    failedItemsCount > 0 ? "text-destructive" : "text-muted-foreground"
                  )}
                >
                  {failedItemsCount}
                </p>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* 4 Sources Overview Cards */}
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-lg font-bold tracking-tight text-foreground">
                {isVi ? "4 Nguồn Dữ Liệu Crawl" : "4 Prompt Crawl Sources"}
              </h2>
              <p className="text-xs text-muted-foreground">
                {isVi
                  ? "Theo dõi trạng thái enabled, lịch chạy, độ trễ và lần phát hiện mới của từng nguồn."
                  : "Monitor enabled status, schedules, latency, and latest discoveries for each source."}
              </p>
            </div>
            <Link
              href="/resources/crawling-data/sources"
              className="text-xs font-semibold text-primary hover:underline flex items-center gap-1"
            >
              <span>{isVi ? "Xem chi tiết 4 nguồn" : "View source details"}</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          <SourceOverviewCards
            sources={sources}
            isVi={isVi}
            sourceRunStats={sourceRunStats}
          />
        </div>

        {/* 3 Navigation Shortcut Cards */}
        <div className="space-y-4 pt-2">
          <h2 className="text-lg font-bold tracking-tight text-foreground">
            {isVi ? "Các Phân Hệ Quản Trị" : "Crawl Management Subsystems"}
          </h2>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {/* Card 1: Sources */}
            <Card className="hover:border-primary/50 transition-all flex flex-col justify-between shadow-sm">
              <CardHeader className="space-y-2">
                <div className="p-2.5 bg-blue-500/10 text-blue-600 dark:text-blue-400 rounded-lg w-fit">
                  <Sliders className="h-5 w-5" />
                </div>
                <CardTitle className="text-base font-bold">{dict.crawling.sourcesTitle}</CardTitle>
                <CardDescription className="text-xs leading-relaxed">
                  {dict.crawling.sourcesDescription}
                </CardDescription>
              </CardHeader>
              <CardContent className="pt-0">
                <Link
                  href="/resources/crawling-data/sources"
                  className={cn(buttonVariants({ variant: "outline", size: "sm" }), "w-full text-xs")}
                >
                  <span>{isVi ? "Quản lý nguồn" : "Manage Sources"}</span>
                  <ArrowRight className="h-3 w-3 ml-1.5" />
                </Link>
              </CardContent>
            </Card>

            {/* Card 2: Jobs */}
            <Card className="hover:border-primary/50 transition-all flex flex-col justify-between shadow-sm">
              <CardHeader className="space-y-2">
                <div className="p-2.5 bg-purple-500/10 text-purple-600 dark:text-purple-400 rounded-lg w-fit">
                  <Layers className="h-5 w-5" />
                </div>
                <CardTitle className="text-base font-bold">{dict.crawling.jobsTitle}</CardTitle>
                <CardDescription className="text-xs leading-relaxed">
                  {dict.crawling.jobsDescription}
                </CardDescription>
              </CardHeader>
              <CardContent className="pt-0">
                <Link
                  href="/resources/crawling-data/jobs"
                  className={cn(buttonVariants({ variant: "outline", size: "sm" }), "w-full text-xs")}
                >
                  <span>{isVi ? "Xem lịch sử jobs" : "View Jobs"}</span>
                  <ArrowRight className="h-3 w-3 ml-1.5" />
                </Link>
              </CardContent>
            </Card>

            {/* Card 3: Import */}
            <Card className="hover:border-primary/50 transition-all flex flex-col justify-between shadow-sm">
              <CardHeader className="space-y-2">
                <div className="p-2.5 bg-amber-500/10 text-amber-600 dark:text-amber-400 rounded-lg w-fit">
                  <HardDrive className="h-5 w-5" />
                </div>
                <CardTitle className="text-base font-bold">{dict.crawling.importTitle}</CardTitle>
                <CardDescription className="text-xs leading-relaxed">
                  {dict.crawling.importDescription}
                </CardDescription>
              </CardHeader>
              <CardContent className="pt-0">
                <Link
                  href="/resources/crawling-data/import"
                  className={cn(buttonVariants({ variant: "outline", size: "sm" }), "w-full text-xs")}
                >
                  <span>{isVi ? "Nhập dữ liệu Legacy" : "Legacy Import"}</span>
                  <ArrowRight className="h-3 w-3 ml-1.5" />
                </Link>
              </CardContent>
            </Card>
          </div>
        </div>
      </div>
    </PromptsPageShell>
  )
}
