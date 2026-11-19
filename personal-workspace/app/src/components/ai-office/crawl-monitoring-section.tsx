import React from "react"
import Link from "next/link"
import {
  Activity,
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  ArrowUpRight,
  CheckCircle2,
  CircleDashed,
  Clock,
  Loader2,
  ShieldAlert,
  StopCircle,
  User,
} from "lucide-react"
import { cn } from "@/lib/utils"
import type { CrawlBatchSummaryItem } from "@/modules/prompts/jobs/queries"
import type { CrawlMonitoringState } from "./crawl-monitoring-types"

function formatShortDate(isoString: string | null | undefined, vi: boolean): string {
  if (!isoString) return "—"
  try {
    const date = new Date(isoString)
    if (Number.isNaN(date.getTime())) return "—"
    return date.toLocaleString(vi ? "vi-VN" : "en-US", {
      month: "numeric",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    })
  } catch {
    return "—"
  }
}

function StatusBadgeItem({
  status,
  vi,
}: {
  status: string
  vi: boolean
}) {
  const map: Record<
    string,
    {
      vi: string
      en: string
      className: string
      icon: React.ComponentType<{ className?: string }>
    }
  > = {
    completed: {
      vi: "Hoàn thành",
      en: "Completed",
      className: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/20",
      icon: CheckCircle2,
    },
    succeeded: {
      vi: "Thành công",
      en: "Succeeded",
      className: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/20",
      icon: CheckCircle2,
    },
    running: {
      vi: "Đang chạy",
      en: "Running",
      className: "bg-blue-500/10 text-blue-700 dark:text-blue-300 border-blue-500/20 animate-pulse",
      icon: Loader2,
    },
    queued: {
      vi: "Hàng đợi",
      en: "Queued",
      className: "bg-muted text-muted-foreground border-border",
      icon: Clock,
    },
    failed: {
      vi: "Thất bại",
      en: "Failed",
      className: "bg-destructive/10 text-destructive border-destructive/20",
      icon: AlertCircle,
    },
    partial: {
      vi: "Một phần",
      en: "Partial",
      className: "bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/20",
      icon: AlertTriangle,
    },
    cancelled: {
      vi: "Đã hủy",
      en: "Cancelled",
      className: "bg-muted text-muted-foreground border-border",
      icon: StopCircle,
    },
    waiting_for_user: {
      vi: "Chờ duyệt",
      en: "Awaiting action",
      className: "bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/20",
      icon: Clock,
    },
  }

  const def = map[status] ?? {
    vi: status.replace(/_/g, " "),
    en: status.replace(/_/g, " "),
    className: "bg-muted text-muted-foreground border-border",
    icon: CircleDashed,
  }

  const Icon = def.icon

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-[11px] font-medium capitalize",
        def.className
      )}
    >
      <Icon className="size-3 shrink-0" />
      <span>{vi ? def.vi : def.en}</span>
    </span>
  )
}

function ModeBadge({ mode, vi }: { mode: string; vi: boolean }) {
  const modeLabels: Record<string, { vi: string; en: string }> = {
    legacy_import: { vi: "Nhập dữ liệu", en: "Legacy import" },
    check_new: { vi: "Kiểm tra mới", en: "Check new" },
    incremental_sync: { vi: "Đồng bộ tăng dần", en: "Incremental" },
    reconcile_scan: { vi: "Quét đối soát", en: "Reconcile" },
    retry_media: { vi: "Thử lại media", en: "Retry media" },
  }
  const label = modeLabels[mode]
    ? vi
      ? modeLabels[mode].vi
      : modeLabels[mode].en
    : mode.replace(/_/g, " ")
  return (
    <span className="inline-block rounded bg-primary/10 px-1.5 py-0.5 text-[10px] font-medium text-primary border border-primary/20 capitalize">
      {label}
    </span>
  )
}

export function CrawlMonitoringSection({
  monitoring,
  vi,
}: {
  monitoring?: CrawlMonitoringState
  vi: boolean
}) {
  const state: CrawlMonitoringState = monitoring ?? { status: "forbidden" }

  return (
    <section className="rounded-xl border bg-card p-5 text-card-foreground space-y-4">
      {/* Section Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-4">
        <div>
          <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
            <Activity className="size-4 text-primary" aria-hidden="true" />
            <span>
              {vi
                ? "Theo dõi tiến độ crawl (Batch gần đây)"
                : "Crawl batch monitoring (Recent batches)"}
            </span>
            <span className="rounded-full border border-primary/20 bg-primary/10 px-2.5 py-0.5 text-[11px] font-medium text-primary">
              {vi ? "Snapshot khi tải trang · Chỉ đọc" : "Page load snapshot · Read-only"}
            </span>
          </div>
          <p className="mt-1 text-xs text-muted-foreground">
            {vi
              ? "Dữ liệu đợt crawl tại thời điểm tải trang; tải lại trang để cập nhật danh sách hoặc mở trang chi tiết để theo dõi tiến độ qua SSE."
              : "Crawl batch snapshot captured at page load; refresh the page to update or open batch details to monitor live progress via SSE."}
          </p>
        </div>
        <Link
          href="/resources/crawling-data/jobs"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-primary hover:text-primary/80 transition-colors hover:underline"
        >
          <span>{vi ? "Xem tất cả đợt crawl" : "View all crawl batches"}</span>
          <ArrowRight className="size-3.5" aria-hidden="true" />
        </Link>
      </div>

      {/* State Renderers */}
      {state.status === "forbidden" && (
        <div
          role="status"
          aria-live="polite"
          className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-4 text-sm text-amber-900 dark:text-amber-200 flex items-start gap-3"
        >
          <ShieldAlert className="size-5 shrink-0 text-amber-600 dark:text-amber-400 mt-0.5" aria-hidden="true" />
          <div className="space-y-1">
            <h3 className="font-semibold text-amber-800 dark:text-amber-300">
              {vi ? "Theo dõi crawl không khả dụng" : "Crawl monitoring unavailable"}
            </h3>
            <p className="text-xs text-amber-700 dark:text-amber-300/80 leading-5">
              {vi
                ? "Tài khoản của bạn không có quyền đọc danh mục crawl (cần quyền truy cập module Tài nguyên). Theo dõi đợt crawl bị khóa độc lập với quyền quản trị AI Office."
                : "Your account does not have prompts catalog read access (Resources module required). Crawl monitoring is locked separately from AI Office admin access."}
            </p>
          </div>
        </div>
      )}

      {state.status === "error" && (
        <div
          role="alert"
          className="rounded-lg border border-destructive/30 bg-destructive/10 p-4 text-sm text-destructive flex items-start gap-3"
        >
          <AlertCircle className="size-5 shrink-0 text-destructive mt-0.5" aria-hidden="true" />
          <div className="space-y-1">
            <h3 className="font-semibold text-destructive">
              {vi ? "Không thể tải danh sách batch crawl" : "Failed to load crawl batches"}
            </h3>
            <p className="text-xs text-destructive/80 leading-5">
              {vi
                ? "Đã xảy ra lỗi khi truy vấn dữ liệu đợt crawl. Vui lòng kiểm tra lại kết nối hoặc thử lại sau."
                : "An error occurred while fetching crawl batches. Please check system connection or try again later."}
            </p>
          </div>
        </div>
      )}

      {state.status === "ready" && state.batches.length === 0 && (
        <div
          role="status"
          className="rounded-lg border border-dashed py-8 px-4 text-center space-y-2 bg-muted/20"
        >
          <Clock className="size-7 mx-auto text-muted-foreground" aria-hidden="true" />
          <h3 className="text-sm font-semibold text-foreground">
            {vi ? "Chưa có đợt crawl nào" : "No crawl batches found"}
          </h3>
          <p className="text-xs text-muted-foreground max-w-md mx-auto leading-5">
            {vi
              ? "Hệ thống chưa ghi nhận đợt crawl nào. Các đợt crawl tạo từ module Tài nguyên sẽ xuất hiện tại đây."
              : "No crawler runs recorded yet in the system. Batches created in the Resources module will appear here."}
          </p>
          <div className="pt-2">
            <Link
              href="/resources/crawling-data/jobs"
              className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-background px-3 py-1.5 text-xs font-medium text-foreground hover:bg-muted transition-colors"
            >
              <span>{vi ? "Đến trang quản lý Crawl" : "Go to Crawl management"}</span>
              <ArrowRight className="size-3" aria-hidden="true" />
            </Link>
          </div>
        </div>
      )}

      {state.status === "ready" && state.batches.length > 0 && (
        <div className="overflow-x-auto rounded-lg border bg-card">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b bg-muted/40 text-muted-foreground font-semibold">
                <th className="p-3">{vi ? "Mã Batch" : "Batch ID"}</th>
                <th className="p-3">{vi ? "Chế độ & Nguồn" : "Mode & Sources"}</th>
                <th className="p-3">{vi ? "Trạng thái" : "Status"}</th>
                <th className="p-3">{vi ? "Tiến độ & Bộ đếm" : "Progress & Counters"}</th>
                <th className="p-3">{vi ? "Thời gian tạo" : "Created at"}</th>
                <th className="p-3 text-right">{vi ? "Thao tác" : "Action"}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border text-foreground">
              {state.batches.map((batch: CrawlBatchSummaryItem) => {
                const percent =
                  batch.discoveredCount > 0
                    ? Math.min(
                        100,
                        Math.round((batch.processedCount / batch.discoveredCount) * 100)
                      )
                    : batch.status === "succeeded"
                    ? 100
                    : 0

                return (
                  <tr
                    key={batch.id}
                    className="hover:bg-muted/40 transition-colors group"
                  >
                    {/* Batch ID & Trigger */}
                    <td className="p-3 font-mono">
                      <Link
                        href={`/resources/crawling-data/jobs/${batch.id}`}
                        className="font-semibold text-foreground hover:text-primary transition-colors hover:underline"
                        title={batch.id}
                      >
                        {batch.id.length > 14 ? `${batch.id.slice(0, 13)}…` : batch.id}
                      </Link>
                      <span className="flex items-center gap-1 text-[10px] text-muted-foreground mt-0.5">
                        <User className="size-2.5" aria-hidden="true" />
                        {batch.triggerType}
                      </span>
                    </td>

                    {/* Mode & Sources */}
                    <td className="p-3 space-y-1">
                      <ModeBadge mode={batch.mode} vi={vi} />
                      {batch.sourceRuns && batch.sourceRuns.length > 0 && (
                        <div className="flex flex-wrap gap-1 mt-1">
                          {batch.sourceRuns.map((r) => (
                            <span
                              key={r.id}
                              className="inline-block rounded bg-muted border px-1.5 py-0.5 text-[10px] text-muted-foreground"
                            >
                              {r.sourceDisplayName || r.sourceKey}
                            </span>
                          ))}
                        </div>
                      )}
                    </td>

                    {/* Status */}
                    <td className="p-3">
                      <StatusBadgeItem status={batch.status} vi={vi} />
                    </td>

                    {/* Progress & Counters */}
                    <td className="p-3 space-y-1">
                      <div className="flex items-center justify-between gap-2 font-mono text-[11px]">
                        <span className="text-foreground">
                          {`${batch.processedCount} / ${batch.discoveredCount}`}
                        </span>
                        <span className="text-muted-foreground text-[10px]">{`${percent}%`}</span>
                      </div>
                      <div className="h-1.5 w-28 rounded-full bg-muted overflow-hidden">
                        <div
                          className="h-full bg-primary rounded-full transition-all duration-300"
                          style={{ width: `${percent}%` }}
                        />
                      </div>
                      <div className="flex items-center gap-2 text-[10px] text-muted-foreground">
                        <span>
                          {`+${batch.createdCount} ${vi ? "mới" : "new"}`}
                        </span>
                        {batch.errorCount > 0 && (
                          <span className="text-destructive font-semibold">
                            {`${batch.errorCount} ${vi ? "lỗi" : "err"}`}
                          </span>
                        )}
                      </div>
                    </td>

                    {/* Created at */}
                    <td className="p-3 text-[11px] text-muted-foreground whitespace-nowrap">
                      {formatShortDate(batch.createdAt, vi)}
                    </td>

                    {/* Link to detail */}
                    <td className="p-3 text-right whitespace-nowrap">
                      <Link
                        href={`/resources/crawling-data/jobs/${batch.id}`}
                        className={cn(
                          "inline-flex items-center gap-1 text-xs font-medium transition-colors hover:underline",
                          batch.status === "waiting_for_user"
                            ? "text-amber-600 dark:text-amber-400 font-semibold"
                            : "text-primary hover:text-primary/80"
                        )}
                      >
                        <span>
                          {batch.status === "waiting_for_user"
                            ? vi
                              ? "Xử lý thử thách"
                              : "Handle challenge"
                            : vi
                            ? "Chi tiết"
                            : "Details"}
                        </span>
                        <ArrowUpRight className="size-3.5" aria-hidden="true" />
                      </Link>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Honest preview footnote */}
      <p className="text-[11px] leading-5 text-muted-foreground">
        {vi
          ? "Lưu ý: Bảng trên là snapshot dữ liệu tại thời điểm tải trang (chế độ chỉ đọc, không tự động cập nhật). Để xem tiến độ thời gian thực qua SSE, vui lòng truy cập trang chi tiết của từng đợt crawl."
          : "Note: This section displays a snapshot captured at page load (read-only, no auto-polling). To view real-time progress via SSE, please visit each crawl batch's detail page."}
      </p>
    </section>
  )
}
