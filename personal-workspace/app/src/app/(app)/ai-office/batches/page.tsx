import "server-only"

import Link from "next/link"
import { notFound } from "next/navigation"
import { ChevronRight, Layers, ShieldAlert, Workflow } from "lucide-react"

import { getLocale } from "@/lib/get-locale"
import { dictionaries, type Locale } from "@/lib/i18n"
import { isAdmin } from "@/modules/access/is-admin"
import { getEnabledModules } from "@/modules/access/user-modules"
import { requireUser } from "@/server/session"
import { loadAiOfficeCrawlMonitoring } from "@/components/ai-office/crawl-monitoring-loader"
import { CrawlMonitoringSection } from "@/components/ai-office/crawl-monitoring-section"
import { SummaryMetrics } from "@/components/ai-office/summary-metrics"
import { BatchFlow } from "@/components/ai-office/batch-flow"
import { computeBatchSummaryCounts } from "@/components/ai-office/batch-summary"

export default async function AiOfficeBatchesPage() {
  const user = await requireUser()
  if (!isAdmin(user)) notFound()

  const locale = await getLocale()
  const isVi = locale === "vi"
  const t = dictionaries[locale as Locale]

  const modules = await getEnabledModules(user.id)
  const monitoring = await loadAiOfficeCrawlMonitoring({
    role: user.role,
    banned: user.banned,
    modules,
  })

  const isForbidden = monitoring.status === "forbidden"
  const batches = monitoring.status === "ready" ? monitoring.batches : []
  const metrics = computeBatchSummaryCounts(batches)

  return (
    <section className="flex min-w-0 max-w-full flex-1 flex-col gap-6 p-4 md:p-6 overflow-auto">
      {/* Breadcrumb & Header */}
      <header className="flex flex-col gap-2">
        <nav className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <Link
            href="/ai-office"
            className="flex items-center gap-1 hover:text-foreground transition-colors"
          >
            <Workflow className="size-3.5" />
            {t.nav.aiOffice}
          </Link>
          <ChevronRight className="size-3.5" />
          <span className="font-medium text-foreground flex items-center gap-1">
            <Layers className="size-3.5" />
            {t.aiOffice.nav.batches}
          </span>
        </nav>

        <div className="flex flex-col gap-1">
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground">
            {t.aiOffice.nav.batches}
          </h1>
          <p className="text-sm text-muted-foreground max-w-3xl">
            {isVi
              ? "Theo dõi các đợt crawl dữ liệu và tiến độ bóc tách thông tin gần đây."
              : "Monitor recent crawl batches and data extraction progress."}
          </p>
        </div>
      </header>

      {/* Access Notice if user lacks prompt catalog permission */}
      {isForbidden && (
        <div
          role="status"
          className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-4 text-sm text-amber-900 dark:text-amber-200 flex items-start gap-3"
        >
          <ShieldAlert className="size-5 shrink-0 text-amber-600 dark:text-amber-400 mt-0.5" aria-hidden="true" />
          <div className="space-y-1">
            <h3 className="font-semibold text-amber-800 dark:text-amber-300">
              {isVi ? "Không có quyền truy cập dữ liệu crawl" : "No access to prompt data"}
            </h3>
            <p className="text-xs text-amber-700 dark:text-amber-300/80 leading-5">
              {isVi
                ? "Tài khoản của bạn không có quyền truy cập dữ liệu prompt (yêu cầu phân quyền module Tài nguyên). Theo dõi đợt crawl bị khóa độc lập với quyền quản trị AI Office."
                : "Your account does not have prompt catalog read access (Resources module required). Crawl monitoring is locked separately from AI Office admin access."}
            </p>
          </div>
        </div>
      )}

      {/* Summary Row */}
      <SummaryMetrics
        items={[
          { label: isVi ? "Tổng số đợt" : "Total batches", value: metrics.total },
          { label: isVi ? "Đang chạy" : "Running", value: metrics.running },
          { label: isVi ? "Thất bại" : "Failed", value: metrics.failed },
          { label: isVi ? "Hoàn tất" : "Completed", value: metrics.done },
        ]}
      />

      {/* Batch Flow */}
      {batches.length > 0 && <BatchFlow batches={batches} vi={isVi} />}

      {/* Crawl Monitoring Table Section */}
      <CrawlMonitoringSection monitoring={monitoring} vi={isVi} />
    </section>
  )
}
