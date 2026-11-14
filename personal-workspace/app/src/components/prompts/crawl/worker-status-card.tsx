"use client"

import React, { useEffect } from "react"
import { useRouter } from "next/navigation"
import { Activity, CheckCircle2, Clock, PlayCircle, XCircle } from "lucide-react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { formatPromptTime } from "@/components/prompts/shared/format-date"
import { cn } from "@/lib/utils"

export type WorkerStatusType = "idle" | "running" | "offline"

export function WorkerStatusCard({
  status,
  activeRunsCount,
  heartbeatAt,
  workerId,
  isVi,
  isAdmin = true,
  staleRunsCount: _staleRunsCount = 0,
  aliveWorkersCount = 1,
  autoRefreshIntervalMs = 15_000,
  onRefresh,
}: {
  status: WorkerStatusType
  activeRunsCount: number
  heartbeatAt?: string | null
  workerId?: string | null
  isVi: boolean
  isAdmin?: boolean
  staleRunsCount?: number
  aliveWorkersCount?: number
  autoRefreshIntervalMs?: number
  onRefresh?: () => void
}) {
  void _staleRunsCount
  const router = useRouter()

  useEffect(() => {
    if (!autoRefreshIntervalMs || autoRefreshIntervalMs <= 0) return

    const timer = setInterval(() => {
      // Pause automatic refresh when the browser tab is not visible
      if (typeof document !== "undefined" && document.visibilityState === "hidden") {
        return
      }
      if (onRefresh) {
        onRefresh()
      } else {
        router.refresh()
      }
    }, autoRefreshIntervalMs)

    return () => {
      clearInterval(timer)
    }
  }, [router, autoRefreshIntervalMs, onRefresh])

  const statusConfig = {
    running: {
      label: isVi ? "Đang xử lý" : "Running",
      color: "text-blue-600 dark:text-blue-400 bg-blue-500/10 border-blue-500/30",
      dot: "bg-blue-500 animate-pulse",
      icon: PlayCircle,
      description: isVi
        ? `Đang có ${activeRunsCount} tác vụ crawl đang chạy`
        : `${activeRunsCount} crawl task(s) actively running`,
    },
    idle: {
      label: isVi ? "Sẵn sàng" : "Idle / Ready",
      color: "text-green-600 dark:text-green-400 bg-green-500/10 border-green-500/30",
      dot: "bg-green-500",
      icon: CheckCircle2,
      description: isVi
        ? "Worker crawler đang chờ tác vụ mới"
        : "Crawler worker is online and standby",
    },
    offline: {
      label: isVi ? "Ngoại tuyến" : "Offline",
      color: "text-amber-600 dark:text-amber-400 bg-amber-500/10 border-amber-500/30",
      dot: "bg-amber-500",
      icon: XCircle,
      description: isVi
        ? "Chưa phát hiện tín hiệu heartbeat từ background worker gần đây"
        : "No recent worker heartbeat detected",
    },
  }[status]

  const Icon = statusConfig.icon

  return (
    <Card className="shadow-sm border">
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between">
          <CardTitle className="text-sm font-semibold tracking-wide uppercase text-muted-foreground flex items-center gap-2">
            <Activity className="h-4 w-4 text-primary" />
            {isVi ? "Trạng thái Worker Crawl" : "Crawler Worker Status"}
          </CardTitle>
          <span
            className={cn(
              "inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold border",
              statusConfig.color
            )}
          >
            <span className={cn("h-2 w-2 rounded-full", statusConfig.dot)} />
            {statusConfig.label}
          </span>
        </div>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="flex items-start gap-3">
          <div className="p-2 rounded-lg bg-muted text-muted-foreground mt-0.5">
            <Icon className="h-5 w-5" />
          </div>
          <div className="space-y-1">
            <p className="text-sm font-medium text-foreground">
              {statusConfig.description}
            </p>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
              {heartbeatAt ? (
                <span className="flex items-center gap-1">
                  <Clock className="h-3.5 w-3.5" />
                  {isVi ? "Tín hiệu gần nhất:" : "Last heartbeat:"}{" "}
                  <strong className="text-foreground">
                    {formatPromptTime(heartbeatAt)}
                  </strong>
                </span>
              ) : (
                <span>{isVi ? "Chưa có tín hiệu heartbeat" : "No heartbeat recorded"}</span>
              )}
              {aliveWorkersCount > 1 ? (
                <span>
                  {isVi
                    ? `${aliveWorkersCount} workers trực tuyến`
                    : `${aliveWorkersCount} online workers`}
                </span>
              ) : null}
              {isAdmin && workerId ? (
                <span>
                  Worker ID: <code className="text-foreground">{workerId}</code>
                </span>
              ) : null}
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
  )
}
