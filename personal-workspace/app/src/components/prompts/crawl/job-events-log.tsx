"use client"

import React, { useState } from "react"
import { useRouter, usePathname, useSearchParams } from "next/navigation"
import {
  AlertTriangle,
  ChevronDown,
  ChevronRight,
  Info,
  ListFilter,
  ShieldCheck,
  XCircle,
} from "lucide-react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import type { CrawlEventItem } from "@/modules/prompts/jobs/queries"
import { formatPromptTime } from "@/components/prompts/shared/format-date"
import { cn } from "@/lib/utils"

export function JobEventsLog({
  events,
  totalEvents,
  currentPage,
  pageSize,
  isVi,
}: {
  events: CrawlEventItem[]
  totalEvents: number
  currentPage: number
  pageSize: number
  batchId?: string
  isVi: boolean
}) {
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()

  const currentLevel = searchParams.get("eventLevel") || ""
  const [expandedId, setExpandedId] = useState<string | null>(null)

  const handleLevelFilter = (lvl: string) => {
    const params = new URLSearchParams(searchParams.toString())
    if (lvl) {
      params.set("eventLevel", lvl)
    } else {
      params.delete("eventLevel")
    }
    params.set("eventPage", "1")
    router.push(`${pathname}?${params.toString()}`)
  }

  const handlePageChange = (newPage: number) => {
    const params = new URLSearchParams(searchParams.toString())
    params.set("eventPage", String(newPage))
    router.push(`${pathname}?${params.toString()}`)
  }

  const totalPages = Math.max(1, Math.ceil(totalEvents / pageSize))

  return (
    <Card className="border shadow-sm">
      <CardHeader className="pb-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b">
        <div className="space-y-1">
          <CardTitle className="text-sm font-semibold tracking-wide uppercase text-muted-foreground flex items-center gap-2">
            <ListFilter className="h-4 w-4 text-primary" />
            {isVi ? "Nhật ký sự kiện crawl" : "Crawl Event Log"}
            <span className="text-xs text-muted-foreground font-normal">
              ({totalEvents} {isVi ? "sự kiện" : "events"})
            </span>
          </CardTitle>
          <p className="text-xs text-muted-foreground flex items-center gap-1">
            <ShieldCheck className="h-3.5 w-3.5 text-green-600 dark:text-green-400" />
            {isVi
              ? "Mọi thông tin nhạy cảm, token, mật khẩu đã được tự động redact an toàn"
              : "All tokens, credentials, and secrets are safely redacted"}
          </p>
        </div>

        {/* Level Filters */}
        <div className="flex items-center gap-1.5 self-start sm:self-center">
          <Button
            size="sm"
            variant={currentLevel === "" ? "default" : "outline"}
            className="h-7 text-xs px-2.5"
            onClick={() => handleLevelFilter("")}
          >
            {isVi ? "Tất cả" : "All"}
          </Button>
          <Button
            size="sm"
            variant={currentLevel === "info" ? "default" : "outline"}
            className="h-7 text-xs px-2 text-blue-600 dark:text-blue-400"
            onClick={() => handleLevelFilter("info")}
          >
            INFO
          </Button>
          <Button
            size="sm"
            variant={currentLevel === "warn" ? "default" : "outline"}
            className="h-7 text-xs px-2 text-amber-600 dark:text-amber-400"
            onClick={() => handleLevelFilter("warn")}
          >
            WARN
          </Button>
          <Button
            size="sm"
            variant={currentLevel === "error" ? "default" : "outline"}
            className="h-7 text-xs px-2 text-destructive"
            onClick={() => handleLevelFilter("error")}
          >
            ERROR
          </Button>
        </div>
      </CardHeader>

      <CardContent className="p-0">
        {events.length === 0 ? (
          <div className="p-8 text-center text-xs text-muted-foreground">
            {isVi ? "Chưa có sự kiện nào cho bộ lọc này." : "No events recorded for this filter."}
          </div>
        ) : (
          <div className="divide-y font-mono text-xs">
            {events.map((evt) => {
              const isExpanded = expandedId === evt.id
              const hasDetails = evt.detailsJson && Object.keys(evt.detailsJson).length > 0

              const levelConfig: Record<
                string,
                { icon: React.ElementType; color: string }
              > = {
                debug: {
                  icon: Info,
                  color: "text-muted-foreground bg-muted border-border",
                },
                info: {
                  icon: Info,
                  color: "text-blue-600 dark:text-blue-400 bg-blue-500/10 border-blue-500/30",
                },
                warn: {
                  icon: AlertTriangle,
                  color: "text-amber-600 dark:text-amber-400 bg-amber-500/10 border-amber-500/30",
                },
                error: {
                  icon: XCircle,
                  color: "text-destructive bg-destructive/10 border-destructive/30 font-bold",
                },
              }

              const conf = levelConfig[evt.level] ?? levelConfig.info
              const LevelIcon = conf.icon

              return (
                <div
                  key={evt.id}
                  className="p-3 hover:bg-muted/30 transition-colors space-y-1.5"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-[11px] text-muted-foreground">
                        {formatPromptTime(evt.createdAt)}
                      </span>

                      <span
                        className={cn(
                          "inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] uppercase font-semibold border",
                          conf.color
                        )}
                      >
                        <LevelIcon className="h-3 w-3" />
                        {evt.level}
                      </span>

                      <span className="text-foreground font-semibold font-sans text-xs">
                        {evt.eventCode}
                      </span>
                    </div>

                    {hasDetails && (
                      <button
                        onClick={() => setExpandedId(isExpanded ? null : evt.id)}
                        className="text-[11px] text-primary hover:underline inline-flex items-center gap-1 self-start sm:self-auto font-sans"
                      >
                        {isExpanded ? (
                          <>
                            <ChevronDown className="h-3 w-3" />
                            {isVi ? "Thu gọn JSON" : "Hide JSON"}
                          </>
                        ) : (
                          <>
                            <ChevronRight className="h-3 w-3" />
                            {isVi ? "Xem chi tiết" : "View Details"}
                          </>
                        )}
                      </button>
                    )}
                  </div>

                  <p className="text-xs text-foreground/90 font-sans leading-relaxed break-words">
                    {evt.message}
                  </p>

                  {isExpanded && hasDetails && (
                    <div className="mt-2 p-2.5 rounded bg-muted/60 border text-[11px] overflow-x-auto max-h-60">
                      <pre className="text-muted-foreground whitespace-pre-wrap">
                        {JSON.stringify(evt.detailsJson, null, 2)}
                      </pre>
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        )}

        {/* Mini Pagination for Event Logs */}
        {totalPages > 1 && (
          <div className="p-3 border-t flex items-center justify-between text-xs text-muted-foreground">
            <span>
              {isVi
                ? `Trang ${currentPage} / ${totalPages}`
                : `Page ${currentPage} of ${totalPages}`}
            </span>
            <div className="flex items-center space-x-2">
              <Button
                variant="outline"
                size="sm"
                className="h-7 text-xs px-2"
                disabled={currentPage <= 1}
                onClick={() => handlePageChange(currentPage - 1)}
              >
                {isVi ? "Trước" : "Previous"}
              </Button>
              <Button
                variant="outline"
                size="sm"
                className="h-7 text-xs px-2"
                disabled={currentPage >= totalPages}
                onClick={() => handlePageChange(currentPage + 1)}
              >
                {isVi ? "Sau" : "Next"}
              </Button>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  )
}
