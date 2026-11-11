import React from "react"
import Link from "next/link"
import { AlertCircle, ArrowUpRight, CheckCircle2, Clock, Globe, Sparkles } from "lucide-react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { SourceBadge } from "@/components/prompts/shared/prompt-badges"
import { formatPromptShortDateTime } from "@/components/prompts/shared/format-date"
import type { PromptSourceDTO } from "@/modules/prompts/data/sources"
import { cn } from "@/lib/utils"

function formatDate(isoStr: string | null | undefined, locale: string): string {
  return formatPromptShortDateTime(isoStr, locale === "vi")
}

export function SourceOverviewCards({
  sources,
  isVi,
  sourceRunStats,
}: {
  sources: PromptSourceDTO[]
  isVi: boolean
  sourceRunStats?: Record<
    string,
    {
      lastDurationMs?: number | null
      recentDiscovered?: number
    }
  >
}) {
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
      {sources.map((src) => {
        const stats = sourceRunStats?.[src.key]
        const durationSec = stats?.lastDurationMs
          ? (stats.lastDurationMs / 1000).toFixed(1)
          : null

        return (
          <Card
            key={src.id}
            className={cn(
              "flex flex-col justify-between transition-all hover:border-primary/50 shadow-sm",
              !src.enabled && "opacity-80 bg-muted/20"
            )}
          >
            <CardHeader className="pb-3 space-y-2">
              <div className="flex items-center justify-between">
                <SourceBadge source={src.key} />
                <span
                  className={cn(
                    "text-xs px-2 py-0.5 rounded-full font-medium border",
                    src.enabled
                      ? "bg-green-500/10 text-green-700 dark:text-green-300 border-green-500/30"
                      : "bg-muted text-muted-foreground border-border"
                  )}
                >
                  {src.enabled
                    ? isVi
                      ? "Đang bật"
                      : "Active"
                    : isVi
                      ? "Đã tắt"
                      : "Disabled"}
                </span>
              </div>
              <CardTitle className="text-base font-semibold truncate flex items-center justify-between">
                <span>{src.name}</span>
                <a
                  href={src.baseUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="text-muted-foreground hover:text-foreground transition-colors p-1"
                  title={src.baseUrl}
                >
                  <Globe className="h-3.5 w-3.5" />
                </a>
              </CardTitle>
            </CardHeader>

            <CardContent className="space-y-3 pt-0 text-xs">
              {/* Schedule */}
              <div className="flex items-center justify-between text-muted-foreground border-t pt-2">
                <span className="flex items-center gap-1">
                  <Clock className="h-3.5 w-3.5" />
                  {isVi ? "Lịch chạy:" : "Schedule:"}
                </span>
                <span className="font-medium text-foreground">
                  {src.scheduleEnabled
                    ? src.scheduleHour !== null && src.scheduleMinute !== null
                      ? `${String(src.scheduleHour).padStart(2, "0")}:${String(
                          src.scheduleMinute
                        ).padStart(2, "0")} (${src.scheduleTimezone.split("/")[1] ?? src.scheduleTimezone})`
                      : "Tự động"
                    : isVi
                      ? "Tắt"
                      : "Disabled"}
                </span>
              </div>

              {/* Last Checked */}
              <div className="flex items-center justify-between text-muted-foreground">
                <span>{isVi ? "Kiểm tra gần nhất:" : "Last checked:"}</span>
                <span className="font-medium text-foreground">
                  {formatDate(src.lastCheckedAt, isVi ? "vi" : "en")}
                </span>
              </div>

              {/* Last Successful Sync */}
              <div className="flex items-center justify-between text-muted-foreground">
                <span>{isVi ? "Thành công gần nhất:" : "Last sync:"}</span>
                <span className="font-medium text-foreground flex items-center gap-1">
                  {src.lastSuccessfulSyncAt ? (
                    <CheckCircle2 className="h-3 w-3 text-green-500" />
                  ) : null}
                  {formatDate(src.lastSuccessfulSyncAt, isVi ? "vi" : "en")}
                </span>
              </div>

              {/* New Prompts in recent run / discovery */}
              <div className="flex items-center justify-between text-muted-foreground">
                <span>{isVi ? "Mới ở lượt gần nhất:" : "New in last run:"}</span>
                <span className="font-semibold text-foreground flex items-center gap-1">
                  <Sparkles className="h-3 w-3 text-amber-500" />
                  {stats?.recentDiscovered !== undefined
                    ? stats.recentDiscovered
                    : src.lastNewFoundAt
                      ? isVi
                        ? "Có mục mới"
                        : "Found new"
                      : "0"}
                </span>
              </div>

              {/* Latency */}
              {durationSec && (
                <div className="flex items-center justify-between text-muted-foreground">
                  <span>{isVi ? "Thời gian chạy:" : "Latency:"}</span>
                  <span className="font-medium text-foreground">
                    {durationSec}s
                  </span>
                </div>
              )}

              {/* Error if present */}
              {src.lastErrorSummary && (
                <div className="rounded p-2 bg-destructive/10 text-destructive text-[11px] flex items-start gap-1.5 leading-snug">
                  <AlertCircle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                  <span className="line-clamp-2">{src.lastErrorSummary}</span>
                </div>
              )}

              {/* Quick Link to Source config */}
              <div className="pt-1">
                <Link
                  href="/resources/crawling-data/sources"
                  className="inline-flex items-center text-[11px] font-medium text-primary hover:underline gap-0.5"
                >
                  {isVi ? "Cấu hình nguồn" : "Configure source"}
                  <ArrowUpRight className="h-3 w-3" />
                </Link>
              </div>
            </CardContent>
          </Card>
        )
      })}
    </div>
  )
}
