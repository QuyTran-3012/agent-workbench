import "server-only"

import React from "react"
import { ShieldAlert } from "lucide-react"

import { PromptsPageShell } from "@/components/prompts/shared/page-shell"
import { getLocale } from "@/lib/get-locale"
import { dictionaries, type Locale } from "@/lib/i18n"
import { requirePromptsReaderPage } from "@/modules/prompts/access"
import { loadAiOfficeCrawlMonitoring } from "@/components/ai-office/crawl-monitoring-loader"
import { CrawlMonitoringSection } from "@/components/ai-office/crawl-monitoring-section"
import { SummaryMetrics } from "@/components/ai-office/summary-metrics"
import { BatchFlow } from "@/components/ai-office/batch-flow"
import { computeBatchSummaryCounts } from "@/components/ai-office/batch-summary"

export default async function CrawlingDataBatchesPage() {
  const viewer = await requirePromptsReaderPage()

  const locale = await getLocale()
  const isVi = locale === "vi"
  const dict = dictionaries[locale as Locale]

  const monitoring = await loadAiOfficeCrawlMonitoring({
    role: viewer.role,
    banned: viewer.banned,
    modules: viewer.modules,
  })

  const isForbidden = monitoring.status === "forbidden"
  const batches = monitoring.status === "ready" ? monitoring.batches : []
  const metrics = computeBatchSummaryCounts(batches)

  const breadcrumbs = [
    { label: dict.nav.resources, href: "/resources" },
    { label: dict.crawling.title, href: "/resources/crawling-data" },
    { label: dict.crawling.batches },
  ]

  return (
    <PromptsPageShell
      breadcrumbs={breadcrumbs}
      title={dict.crawling.batches}
      description={
        isVi
          ? "Theo dõi các đợt crawl dữ liệu và tiến độ bóc tách thông tin gần đây."
          : "Monitor recent crawl batches and data extraction progress."
      }
    >
      <div className="space-y-6">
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
      </div>
    </PromptsPageShell>
  )
}
