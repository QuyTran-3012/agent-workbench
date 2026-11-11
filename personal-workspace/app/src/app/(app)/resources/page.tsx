import Link from "next/link"
import { Database, FileText, FolderOpen, RefreshCw, Sparkles } from "lucide-react"

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { buttonVariants } from "@/components/ui/button"
import { getLocale } from "@/lib/get-locale"
import { dictionaries } from "@/lib/i18n"
import { formatPromptDate, formatPromptNumber } from "@/components/prompts/shared/format-date"
import { cn } from "@/lib/utils"
import { requirePromptsReaderPage } from "@/modules/prompts/access"
import { prisma } from "@/server/db"

export default async function ResourcesLandingPage() {
  const viewer = await requirePromptsReaderPage()
  const locale = await getLocale()
  const dict = dictionaries[locale]
  const isVi = locale === "vi"

  const [totalPrompts, totalSources, lastRun] = await Promise.all([
    prisma.promptEntry.count({ where: { archivedAt: null } }).catch(() => 0),
    prisma.promptSource.count({ where: { enabled: true } }).catch(() => 0),
    prisma.crawlSourceRun
      .findFirst({
        orderBy: { startedAt: "desc" },
        select: { finishedAt: true, startedAt: true, status: true },
      })
      .catch(() => null),
  ])

  return (
    <div className="flex flex-col min-h-full p-4 md:p-6 lg:p-8 space-y-8 max-w-6xl mx-auto w-full">
      <div className="space-y-2 border-b pb-6">
        <div className="flex items-center space-x-2 text-primary">
          <FolderOpen className="h-6 w-6" />
          <span className="text-sm font-semibold uppercase tracking-wider">
            {dict.nav.resources}
          </span>
        </div>
        <h1 className="text-3xl font-extrabold tracking-tight text-foreground">
          {isVi ? "Kho Tài nguyên & Dữ liệu" : "Resources & Crawl Hub"}
        </h1>
        <p className="text-muted-foreground max-w-2xl text-base">
          {isVi
            ? "Trung tâm quản lý kho prompt thu thập đa nguồn, dữ liệu crawler tự động và lịch sử các đợt đồng bộ."
            : "Central hub for browsing multi-source prompt catalog, automated crawler pipelines, and sync history."}
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Card 1: Kho Prompt */}
        <Card className="flex flex-col justify-between hover:border-primary/50 transition-all shadow-sm">
          <CardHeader>
            <div className="flex items-center justify-between pb-2">
              <div className="p-3 bg-primary/10 text-primary rounded-xl w-fit">
                <Sparkles className="h-6 w-6" />
              </div>
              <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-secondary text-secondary-foreground border">
                {formatPromptNumber(totalPrompts, isVi)}{" "}
                {isVi ? "mục" : "items"}
              </span>
            </div>
            <CardTitle className="text-xl font-bold">{dict.prompts.catalogTitle}</CardTitle>
            <CardDescription className="text-sm leading-relaxed">
              {dict.prompts.catalogDescription}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4 pt-2">
            <div className="text-xs text-muted-foreground flex items-center space-x-4">
              <span className="flex items-center gap-1.5">
                <FileText className="h-3.5 w-3.5" />
                {isVi ? "Hỗ trợ ảnh, video, văn bản" : "Images, videos & text"}
              </span>
              <span className="flex items-center gap-1.5">
                <Database className="h-3.5 w-3.5" />
                {isVi ? "4 nguồn dữ liệu" : "4 active sources"}
              </span>
            </div>
            <Link
              href="/resources/prompts"
              className={cn(buttonVariants({ variant: "default" }), "w-full min-h-[40px]")}
            >
              {isVi ? "Vào kho prompt" : "Open Catalog"}
            </Link>
          </CardContent>
        </Card>

        {/* Card 2: Crawling Data */}
        <Card className="flex flex-col justify-between hover:border-primary/50 transition-all shadow-sm">
          <CardHeader>
            <div className="flex items-center justify-between pb-2">
              <div className="p-3 bg-primary/10 text-primary rounded-xl w-fit">
                <RefreshCw className="h-6 w-6" />
              </div>
              <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-secondary text-secondary-foreground border">
                {viewer.isAdmin ? (isVi ? "Quản trị" : "Admin") : (isVi ? "Xem" : "Viewer")}
              </span>
            </div>
            <CardTitle className="text-xl font-bold">{dict.crawling.title}</CardTitle>
            <CardDescription className="text-sm leading-relaxed">
              {dict.crawling.description}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4 pt-2">
            <div className="text-xs text-muted-foreground flex items-center space-x-4">
              <span>
                {isVi ? "Nguồn hoạt động:" : "Active sources:"}{" "}
                <strong className="text-foreground">{totalSources}</strong>
              </span>
              {lastRun?.startedAt && (
                <span>
                  {isVi ? "Lần chạy gần nhất:" : "Last run:"}{" "}
                  <strong className="text-foreground">
                    {formatPromptDate(lastRun.startedAt.toISOString(), isVi)}
                  </strong>
                </span>
              )}
            </div>
            <Link
              href="/resources/crawling-data"
              className={cn(buttonVariants({ variant: "outline" }), "w-full min-h-[40px]")}
            >
              {isVi ? "Quản lý crawling" : "Manage Crawling"}
            </Link>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
