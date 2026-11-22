"use client"

import * as React from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Clock,
  ExternalLink,
  Layers,
  Loader2,
  Play,
  RefreshCw,
  RotateCw,
  Server,
  X,
} from "lucide-react"

import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import type { Dictionary, Locale } from "@/lib/i18n"
import { cn } from "@/lib/utils"
import type {
  JobRow,
  JobsPage,
  JobsSummary,
  JobSource,
  JobStatus,
  JobView,
  StaleReason,
  WorkerRow,
} from "@/modules/jobs-monitor/types"
import type { ServiceState } from "@/modules/runtime-ops/types"
import {
  formatAiCost,
  formatDateTime,
  formatDuration,
  formatFirstLine,
  formatProgress,
  formatTokens,
} from "./jobs-format"

export interface JobsPanelProps {
  initialPage: JobsPage
  initialSummary: JobsSummary
  initialWorkers: WorkerRow[]
  initialView?: "running" | "queue" | "history" | "workers"
  locale: Locale
  labels: Dictionary["aiOffice"]["jobs"]
}

export type ActiveTab = "running" | "queue" | "history" | "workers"

export function setupJobsPolling({
  intervalMs = 5000,
  onPoll,
  isHidden = () => typeof document !== "undefined" && document.hidden,
}: {
  intervalMs?: number
  onPoll: () => void
  isHidden?: () => boolean
}): () => void {
  let intervalId: NodeJS.Timeout | null = null

  const start = () => {
    if (intervalId) clearInterval(intervalId)
    intervalId = setInterval(() => {
      if (!isHidden()) {
        onPoll()
      }
    }, intervalMs)
  }

  const handleVisibility = () => {
    if (!isHidden()) {
      onPoll()
      start()
    } else if (intervalId) {
      clearInterval(intervalId)
      intervalId = null
    }
  }

  start()
  if (typeof document !== "undefined") {
    document.addEventListener("visibilitychange", handleVisibility)
  }

  return () => {
    if (intervalId) clearInterval(intervalId)
    if (typeof document !== "undefined") {
      document.removeEventListener("visibilitychange", handleVisibility)
    }
  }
}

function getStatusBadgeConfig(status: JobStatus) {
  switch (status) {
    case "running":
      return {
        badge:
          "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/30",
        dot: "bg-emerald-500",
        icon: Play,
      }
    case "queued":
      return {
        badge:
          "bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/30",
        dot: "bg-amber-500",
        icon: Clock,
      }
    case "succeeded":
      return {
        badge:
          "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/30",
        dot: "bg-emerald-500",
        icon: CheckCircle2,
      }
    case "partial":
      return {
        badge:
          "bg-sky-500/10 text-sky-700 dark:text-sky-400 border-sky-500/30",
        dot: "bg-sky-500",
        icon: AlertTriangle,
      }
    case "failed":
      return {
        badge:
          "bg-rose-500/10 text-rose-700 dark:text-rose-400 border-rose-500/30",
        dot: "bg-rose-500",
        icon: AlertCircle,
      }
    case "cancelled":
      return {
        badge:
          "bg-zinc-500/10 text-zinc-700 dark:text-zinc-400 border-zinc-500/30",
        dot: "bg-zinc-400",
        icon: X,
      }
    case "unknown":
    default:
      return {
        badge:
          "bg-zinc-500/10 text-zinc-700 dark:text-zinc-400 border-zinc-500/30",
        dot: "bg-zinc-400",
        icon: AlertCircle,
      }
  }
}

function getWorkerStateBadgeConfig(state: ServiceState) {
  switch (state) {
    case "running":
      return {
        badge:
          "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/30",
        dot: "bg-emerald-500",
      }
    case "starting":
    case "unhealthy":
      return {
        badge:
          "bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/30",
        dot: "bg-amber-500",
      }
    case "failed":
      return {
        badge:
          "bg-rose-500/10 text-rose-700 dark:text-rose-400 border-rose-500/30",
        dot: "bg-rose-500",
      }
    case "completed":
      return {
        badge:
          "bg-sky-500/10 text-sky-700 dark:text-sky-400 border-sky-500/30",
        dot: "bg-sky-500",
      }
    case "stopped":
    case "unknown":
    default:
      return {
        badge:
          "bg-zinc-500/10 text-zinc-700 dark:text-zinc-400 border-zinc-500/30",
        dot: "bg-zinc-400",
      }
  }
}

function getSourceBadgeClass(source: JobSource): string {
  switch (source) {
    case "studio":
      return "border-purple-500/30 bg-purple-500/10 text-purple-700 dark:text-purple-400"
    case "muse":
      return "border-fuchsia-500/30 bg-fuchsia-500/10 text-fuchsia-700 dark:text-fuchsia-400"
    case "tiktok":
      return "border-cyan-500/30 bg-cyan-500/10 text-cyan-700 dark:text-cyan-400"
    case "crawl":
      return "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-400"
    case "ai-office":
      return "border-blue-500/30 bg-blue-500/10 text-blue-700 dark:text-blue-400"
    default:
      return "border-zinc-500/30 bg-zinc-500/10 text-zinc-700 dark:text-zinc-400"
  }
}

export function JobsPanel({
  initialPage,
  initialSummary,
  initialWorkers,
  initialView = "running",
  locale,
  labels,
}: JobsPanelProps) {
  const router = useRouter()

  const [activeTab, setActiveTab] = React.useState<ActiveTab>(initialView)
  const [summary, setSummary] = React.useState<JobsSummary>(initialSummary)
  const [rows, setRows] = React.useState<JobRow[]>(initialPage.rows)
  const [nextCursor, setNextCursor] = React.useState<string | null>(
    initialPage.nextCursor
  )
  const [workers, setWorkers] = React.useState<WorkerRow[]>(initialWorkers)

  // Filters for jobs views
  const [filterSource, setFilterSource] = React.useState<JobSource | "all">("all")
  const [filterStatus, setFilterStatus] = React.useState<JobStatus | "all">("all")
  const [filterType, setFilterType] = React.useState<string>("")
  const [filterFrom, setFilterFrom] = React.useState<string>("")
  const [filterTo, setFilterTo] = React.useState<string>("")

  const [loading, setLoading] = React.useState(false)
  const [loadingMore, setLoadingMore] = React.useState(false)
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null)
  const [selectedError, setSelectedError] = React.useState<string | null>(null)

  // Responses that arrive after a newer request (tab or filter change) must not overwrite the table.
  const requestSeqRef = React.useRef(0)

  // Fetch Jobs function
  const fetchJobs = React.useCallback(
    async (cursor: string | null = null, append = false, silent = false) => {
      if (activeTab === "workers") return
      const seq = ++requestSeqRef.current

      try {
        if (!silent) {
          if (append) setLoadingMore(true)
          else setLoading(true)
        }
        setErrorMessage(null)

        const params = new URLSearchParams()
        params.set("view", activeTab as JobView)
        if (filterSource !== "all") params.set("source", filterSource)
        if (filterStatus !== "all") params.set("status", filterStatus)
        if (filterType.trim()) params.set("type", filterType.trim())
        if (filterFrom) {
          const d = new Date(filterFrom)
          if (!Number.isNaN(d.getTime())) params.set("from", d.toISOString())
        }
        if (filterTo) {
          const d = new Date(filterTo)
          if (!Number.isNaN(d.getTime())) params.set("to", d.toISOString())
        }
        if (cursor) params.set("cursor", cursor)

        const res = await fetch(`/api/ai-office/jobs?${params.toString()}`)
        if (seq !== requestSeqRef.current) return
        if (!res.ok) {
          setErrorMessage(labels.error)
          return
        }

        const json = await res.json()
        if (seq !== requestSeqRef.current) return
        if (json.ok && json.data?.page) {
          if (append) {
            setRows((prev) => [...prev, ...json.data.page.rows])
          } else {
            setRows(json.data.page.rows)
          }
          setNextCursor(json.data.page.nextCursor ?? null)
          if (json.data.summary) {
            setSummary(json.data.summary)
          }
        } else {
          setErrorMessage(json.error || labels.error)
        }
      } catch {
        setErrorMessage(labels.error)
      } finally {
        if (!silent && seq === requestSeqRef.current) {
          setLoading(false)
          setLoadingMore(false)
        }
      }
    },
    [
      activeTab,
      filterSource,
      filterStatus,
      filterType,
      filterFrom,
      filterTo,
      labels.error,
    ]
  )

  // Fetch Workers function
  const fetchWorkers = React.useCallback(
    async (silent = false) => {
      try {
        if (!silent) setLoading(true)
        setErrorMessage(null)

        const res = await fetch("/api/ai-office/jobs/workers")
        if (!res.ok) {
          setErrorMessage(labels.error)
          return
        }

        const json = await res.json()
        if (json.ok && json.data) {
          setWorkers(json.data)
        } else {
          setErrorMessage(json.error || labels.error)
        }
      } catch {
        setErrorMessage(labels.error)
      } finally {
        if (!silent) setLoading(false)
      }
    },
    [labels.error]
  )

  // Polling setup for Running, Queue, and Workers every 5 seconds
  React.useEffect(() => {
    if (activeTab === "history") return

    const cleanup = setupJobsPolling({
      intervalMs: 5000,
      onPoll: () => {
        if (activeTab === "workers") {
          fetchWorkers(true)
        } else {
          fetchJobs(null, false, true)
        }
      },
    })

    return cleanup
  }, [activeTab, fetchJobs, fetchWorkers])

  // Track if this is initial mount so we don't refetch initial data
  const isMountedRef = React.useRef(false)

  // Re-fetch when tab or filters change
  React.useEffect(() => {
    if (!isMountedRef.current) {
      isMountedRef.current = true
      return
    }

    // Deferred so the loading state is not set synchronously inside the effect body.
    void Promise.resolve().then(() => {
      if (activeTab === "workers") {
        void fetchWorkers(false)
      } else {
        void fetchJobs(null, false, false)
      }
    })
  }, [activeTab, filterSource, filterStatus, filterType, filterFrom, filterTo, fetchJobs, fetchWorkers])

  const handleTabChange = (tab: ActiveTab) => {
    if (tab === activeTab) return
    setActiveTab(tab)
    router.replace(`/ai-office/jobs?view=${tab}`)
  }

  const handleResetFilters = () => {
    setFilterSource("all")
    setFilterStatus("all")
    setFilterType("")
    setFilterFrom("")
    setFilterTo("")
  }

  const showAiColumn =
    filterSource === "ai-office" || rows.some((r) => r.ai !== null)

  const isStale = (reason: StaleReason | null) => reason !== null

  return (
    <div className="flex flex-col gap-6">
      {/* Summary Cards */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        <Card className="shadow-xs">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              {labels.summary.running}
            </CardTitle>
            <Play className="size-4 text-emerald-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold tracking-tight text-foreground">
              {summary.running}
            </div>
          </CardContent>
        </Card>

        <Card className="shadow-xs">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              {labels.summary.queued}
            </CardTitle>
            <Clock className="size-4 text-amber-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold tracking-tight text-foreground">
              {summary.queued}
            </div>
          </CardContent>
        </Card>

        <Card
          className={cn(
            "shadow-xs transition-colors",
            summary.stale > 0 && "border-amber-500/40 bg-amber-500/5"
          )}
        >
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              {labels.summary.stale}
            </CardTitle>
            <AlertTriangle
              className={cn(
                "size-4",
                summary.stale > 0 ? "text-amber-500" : "text-muted-foreground"
              )}
            />
          </CardHeader>
          <CardContent>
            <div
              className={cn(
                "text-2xl font-bold tracking-tight",
                summary.stale > 0 ? "text-amber-600 dark:text-amber-400" : "text-foreground"
              )}
            >
              {summary.stale}
            </div>
          </CardContent>
        </Card>

        <Card
          className={cn(
            "shadow-xs transition-colors",
            summary.failedLast24h > 0 && "border-rose-500/40 bg-rose-500/5"
          )}
        >
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              {labels.summary.failedLast24h}
            </CardTitle>
            <AlertCircle
              className={cn(
                "size-4",
                summary.failedLast24h > 0 ? "text-rose-500" : "text-muted-foreground"
              )}
            />
          </CardHeader>
          <CardContent>
            <div
              className={cn(
                "text-2xl font-bold tracking-tight",
                summary.failedLast24h > 0 ? "text-rose-600 dark:text-rose-400" : "text-foreground"
              )}
            >
              {summary.failedLast24h}
            </div>
          </CardContent>
        </Card>

        <Card
          className={cn(
            "shadow-xs transition-colors col-span-2 sm:col-span-1",
            summary.workersDown > 0 && "border-rose-500/40 bg-rose-500/5"
          )}
        >
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              {labels.summary.workersDown}
            </CardTitle>
            <Server
              className={cn(
                "size-4",
                summary.workersDown > 0 ? "text-rose-500" : "text-muted-foreground"
              )}
            />
          </CardHeader>
          <CardContent>
            <div
              className={cn(
                "text-2xl font-bold tracking-tight",
                summary.workersDown > 0 ? "text-rose-600 dark:text-rose-400" : "text-foreground"
              )}
            >
              {summary.workersDown}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Sub-tabs Navigation */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-3">
        <nav aria-label="Jobs sub-tabs" className="inline-flex gap-1 rounded-lg border border-border bg-muted/40 p-1">
          <button
            type="button"
            onClick={() => handleTabChange("running")}
            aria-current={activeTab === "running" ? "page" : undefined}
            className={cn(
              "inline-flex h-8 items-center whitespace-nowrap rounded-md px-3.5 text-sm font-medium transition-all cursor-pointer",
              activeTab === "running"
                ? "bg-background text-foreground shadow-xs ring-1 ring-border/60"
                : "text-muted-foreground hover:bg-background/50 hover:text-foreground"
            )}
          >
            {labels.tabs.running} ({summary.running})
          </button>
          <button
            type="button"
            onClick={() => handleTabChange("queue")}
            aria-current={activeTab === "queue" ? "page" : undefined}
            className={cn(
              "inline-flex h-8 items-center whitespace-nowrap rounded-md px-3.5 text-sm font-medium transition-all cursor-pointer",
              activeTab === "queue"
                ? "bg-background text-foreground shadow-xs ring-1 ring-border/60"
                : "text-muted-foreground hover:bg-background/50 hover:text-foreground"
            )}
          >
            {labels.tabs.queue} ({summary.queued})
          </button>
          <button
            type="button"
            onClick={() => handleTabChange("history")}
            aria-current={activeTab === "history" ? "page" : undefined}
            className={cn(
              "inline-flex h-8 items-center whitespace-nowrap rounded-md px-3.5 text-sm font-medium transition-all cursor-pointer",
              activeTab === "history"
                ? "bg-background text-foreground shadow-xs ring-1 ring-border/60"
                : "text-muted-foreground hover:bg-background/50 hover:text-foreground"
            )}
          >
            {labels.tabs.history}
          </button>
          <button
            type="button"
            onClick={() => handleTabChange("workers")}
            aria-current={activeTab === "workers" ? "page" : undefined}
            className={cn(
              "inline-flex h-8 items-center whitespace-nowrap rounded-md px-3.5 text-sm font-medium transition-all cursor-pointer",
              activeTab === "workers"
                ? "bg-background text-foreground shadow-xs ring-1 ring-border/60"
                : "text-muted-foreground hover:bg-background/50 hover:text-foreground"
            )}
          >
            {labels.tabs.workers} ({workers.length})
          </button>
        </nav>

        {/* Refresh button */}
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => {
            if (activeTab === "workers") fetchWorkers(false)
            else fetchJobs(null, false, false)
          }}
          disabled={loading}
          className="gap-1.5 cursor-pointer text-xs"
          aria-label="Refresh data"
        >
          <RefreshCw className={cn("size-3.5", loading && "animate-spin")} />
          <span>{loading ? labels.loading : labels.refresh}</span>
        </Button>
      </div>

      {/* Filter Controls (for running, queue, history) */}
      {activeTab !== "workers" && (
        <div className="flex flex-wrap items-center gap-2.5 rounded-xl border border-border bg-card p-3 shadow-xs">
          {/* Source Filter */}
          <div className="flex items-center gap-1.5">
            <label htmlFor="filter-source" className="text-xs font-medium text-muted-foreground whitespace-nowrap">
              {labels.filters.source}:
            </label>
            <select
              id="filter-source"
              value={filterSource}
              onChange={(e) => setFilterSource(e.target.value as JobSource | "all")}
              aria-label={labels.filters.source}
              className="h-8 rounded-md border border-input bg-background px-2 text-xs font-medium text-foreground dark:[color-scheme:dark] [color-scheme:light]"
            >
              <option value="all">{labels.filters.allSources}</option>
              <option value="studio">{labels.sources.studio}</option>
              <option value="muse">{labels.sources.muse}</option>
              <option value="tiktok">{labels.sources.tiktok}</option>
              <option value="crawl">{labels.sources.crawl}</option>
              <option value="ai-office">{labels.sources["ai-office"]}</option>
            </select>
          </div>

          {/* Status Filter */}
          <div className="flex items-center gap-1.5">
            <label htmlFor="filter-status" className="text-xs font-medium text-muted-foreground whitespace-nowrap">
              {labels.filters.status}:
            </label>
            <select
              id="filter-status"
              value={filterStatus}
              onChange={(e) => setFilterStatus(e.target.value as JobStatus | "all")}
              aria-label={labels.filters.status}
              className="h-8 rounded-md border border-input bg-background px-2 text-xs font-medium text-foreground dark:[color-scheme:dark] [color-scheme:light]"
            >
              <option value="all">{labels.filters.allStatuses}</option>
              <option value="queued">{labels.states.queued}</option>
              <option value="running">{labels.states.running}</option>
              <option value="succeeded">{labels.states.succeeded}</option>
              <option value="partial">{labels.states.partial}</option>
              <option value="failed">{labels.states.failed}</option>
              <option value="cancelled">{labels.states.cancelled}</option>
              <option value="unknown">{labels.states.unknown}</option>
            </select>
          </div>

          {/* Type Filter */}
          <div className="flex items-center gap-1.5 min-w-[160px] flex-1 sm:flex-initial">
            <Input
              placeholder={labels.filters.typePlaceholder}
              value={filterType}
              onChange={(e) => setFilterType(e.target.value)}
              aria-label={labels.filters.type}
              className="h-8 text-xs"
            />
          </div>

          {/* Date range From / To */}
          <div className="flex items-center gap-1.5">
            <label htmlFor="filter-from" className="text-xs font-medium text-muted-foreground whitespace-nowrap">
              {labels.filters.from}:
            </label>
            <Input
              id="filter-from"
              type="date"
              value={filterFrom}
              onChange={(e) => setFilterFrom(e.target.value)}
              aria-label={labels.filters.from}
              className="h-8 w-[130px] text-xs"
            />
          </div>

          <div className="flex items-center gap-1.5">
            <label htmlFor="filter-to" className="text-xs font-medium text-muted-foreground whitespace-nowrap">
              {labels.filters.to}:
            </label>
            <Input
              id="filter-to"
              type="date"
              value={filterTo}
              onChange={(e) => setFilterTo(e.target.value)}
              aria-label={labels.filters.to}
              className="h-8 w-[130px] text-xs"
            />
          </div>

          {/* Reset Filters */}
          {(filterSource !== "all" ||
            filterStatus !== "all" ||
            filterType.trim() !== "" ||
            filterFrom !== "" ||
            filterTo !== "") && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={handleResetFilters}
              className="h-8 px-2 text-xs text-muted-foreground hover:text-foreground cursor-pointer"
            >
              <RotateCw className="size-3 mr-1" />
              {labels.filters.reset}
            </Button>
          )}
        </div>
      )}

      {/* Error state alert */}
      {errorMessage && (
        <div
          role="alert"
          className="rounded-lg border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-800 dark:text-rose-200 flex items-center justify-between gap-2"
        >
          <div className="flex items-center gap-2">
            <AlertCircle className="size-4 shrink-0 text-rose-600 dark:text-rose-400" />
            <span>{errorMessage}</span>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              if (activeTab === "workers") fetchWorkers(false)
              else fetchJobs(null, false, false)
            }}
            className="h-7 text-xs border-rose-500/30 text-rose-800 dark:text-rose-200 hover:bg-rose-500/20 cursor-pointer"
          >
            {labels.retry}
          </Button>
        </div>
      )}

      {/* Main Content Area */}
      {activeTab === "workers" ? (
        /* Workers Table View */
        workers.length === 0 && !loading ? (
          <div className="rounded-xl border border-border bg-card p-8 text-center text-xs text-muted-foreground">
            <Server className="size-8 mx-auto mb-2 text-muted-foreground/60" />
            <p>{labels.emptyWorkers}</p>
          </div>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-border bg-card shadow-xs">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-border bg-muted/40 font-semibold text-muted-foreground">
                  <th scope="col" className="py-3 px-4">
                    {labels.workerColumns.service}
                  </th>
                  <th scope="col" className="py-3 px-4">
                    {labels.workerColumns.kind}
                  </th>
                  <th scope="col" className="py-3 px-4">
                    {labels.workerColumns.state}
                  </th>
                  <th scope="col" className="py-3 px-4">
                    {labels.workerColumns.runningJobs}
                  </th>
                  <th scope="col" className="py-3 px-4">
                    {labels.workerColumns.lastHeartbeat}
                  </th>
                  <th scope="col" className="py-3 px-4">
                    {labels.workerColumns.lastFinished}
                  </th>
                  <th scope="col" className="py-3 px-4">
                    {labels.workerColumns.started}
                  </th>
                  <th scope="col" className="py-3 px-4 text-right">
                    {labels.workerColumns.actions}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60">
                {workers.map((worker) => {
                  const stateConf = getWorkerStateBadgeConfig(worker.state)
                  return (
                    <tr
                      key={worker.serviceId}
                      className="hover:bg-muted/20 transition-colors"
                    >
                      <td className="py-3 px-4 font-mono font-semibold text-foreground">
                        {worker.serviceId}
                      </td>
                      <td className="py-3 px-4">
                        <span className="rounded px-1.5 py-0.5 border bg-muted/60 text-[11px] font-mono text-muted-foreground">
                          {worker.kind}
                        </span>
                      </td>
                      <td className="py-3 px-4">
                        <span
                          className={cn(
                            "inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-xs font-medium border",
                            stateConf.badge
                          )}
                        >
                          <span
                            className={cn("size-2 rounded-full", stateConf.dot)}
                            aria-hidden="true"
                          />
                          <span>
                            {labels.workerStates[worker.state] ?? worker.state}
                          </span>
                        </span>
                      </td>
                      <td className="py-3 px-4 font-mono text-foreground">
                        {worker.runningJobs}
                      </td>
                      <td className="py-3 px-4 text-muted-foreground">
                        {formatDateTime(worker.lastHeartbeatAt, locale)}
                      </td>
                      <td className="py-3 px-4 text-muted-foreground">
                        {formatDateTime(worker.lastFinishedAt, locale)}
                      </td>
                      <td className="py-3 px-4 text-muted-foreground">
                        {formatDateTime(worker.startedAt, locale)}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <Link
                          href="/ai-office/runtime"
                          className="inline-flex items-center gap-1 font-medium text-primary hover:underline"
                        >
                          <span>{labels.workerColumns.runtimeLink}</span>
                          <ExternalLink className="size-3" />
                        </Link>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )
      ) : (
        /* Jobs Table View (Running, Queue, History) */
        <div className="flex flex-col gap-4">
          {rows.length === 0 && !loading ? (
            <div className="rounded-xl border border-border bg-card p-8 text-center text-xs text-muted-foreground">
              <Layers className="size-8 mx-auto mb-2 text-muted-foreground/60" />
              <p>{labels.empty}</p>
            </div>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-border bg-card shadow-xs">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-border bg-muted/40 font-semibold text-muted-foreground">
                    <th scope="col" className="py-3 px-3">
                      {labels.columns.source}
                    </th>
                    <th scope="col" className="py-3 px-3">
                      {labels.columns.type}
                    </th>
                    <th scope="col" className="py-3 px-3">
                      {labels.columns.status}
                    </th>
                    <th scope="col" className="py-3 px-3">
                      {labels.columns.target}
                    </th>
                    <th scope="col" className="py-3 px-3">
                      {labels.columns.queue}
                    </th>
                    <th scope="col" className="py-3 px-3">
                      {labels.columns.worker}
                    </th>
                    <th scope="col" className="py-3 px-3">
                      {labels.columns.progress}
                    </th>
                    <th scope="col" className="py-3 px-3">
                      {labels.columns.wait}
                    </th>
                    <th scope="col" className="py-3 px-3">
                      {labels.columns.duration}
                    </th>
                    <th scope="col" className="py-3 px-3">
                      {labels.columns.started}
                    </th>
                    <th scope="col" className="py-3 px-3">
                      {labels.columns.finished}
                    </th>
                    <th scope="col" className="py-3 px-3">
                      {labels.columns.attempts}
                    </th>
                    <th scope="col" className="py-3 px-3">
                      {labels.columns.error}
                    </th>
                    {showAiColumn && (
                      <th scope="col" className="py-3 px-3">
                        {labels.columns.ai}
                      </th>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/60">
                  {rows.map((row) => {
                    const statusConf = getStatusBadgeConfig(row.status)
                    const StatusIcon = statusConf.icon

                    return (
                      <tr
                        key={row.key}
                        className="hover:bg-muted/20 transition-colors"
                      >
                        {/* 1. Source */}
                        <td className="py-3 px-3">
                          <span
                            className={cn(
                              "inline-flex items-center rounded px-1.5 py-0.5 text-[11px] font-medium border uppercase tracking-wider",
                              getSourceBadgeClass(row.source)
                            )}
                          >
                            {labels.sources[row.source] ?? row.source}
                          </span>
                        </td>

                        {/* 2. Type */}
                        <td className="py-3 px-3">
                          <div className="flex flex-col">
                            <span
                              title={row.type}
                              className="font-medium text-foreground cursor-help"
                            >
                              {row.title || row.type}
                            </span>
                          </div>
                        </td>

                        {/* 3. Status */}
                        <td className="py-3 px-3">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span
                              title={row.rawStatus}
                              className={cn(
                                "inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium border cursor-help",
                                statusConf.badge
                              )}
                            >
                              <StatusIcon className="size-3" aria-hidden="true" />
                              <span>{labels.states[row.status] ?? row.status}</span>
                            </span>

                            {isStale(row.stale) && (
                              <span
                                title={
                                  row.stale
                                    ? labels.stuckReasons[row.stale] ?? row.stale
                                    : ""
                                }
                                className="inline-flex items-center rounded px-1.5 py-0.5 text-[11px] font-bold bg-amber-500/15 text-amber-700 dark:text-amber-400 border border-amber-500/30 cursor-help"
                              >
                                {labels.stuck}
                              </span>
                            )}
                          </div>
                        </td>

                        {/* 4. Target */}
                        <td className="py-3 px-3">
                          {row.target ? (
                            row.target.href ? (
                              <Link
                                href={row.target.href}
                                className="font-medium text-primary hover:underline inline-flex items-center gap-1"
                              >
                                <span>{row.target.label}</span>
                                <ExternalLink className="size-2.5" />
                              </Link>
                            ) : (
                              <span className="text-foreground">
                                {row.target.label}
                              </span>
                            )
                          ) : (
                            <span className="text-muted-foreground">—</span>
                          )}
                        </td>

                        {/* 5. Queue / Lane */}
                        <td className="py-3 px-3 font-mono text-xs text-muted-foreground">
                          {row.queue ?? "—"}
                        </td>

                        {/* 6. Worker */}
                        <td className="py-3 px-3 font-mono text-xs text-muted-foreground">
                          {row.worker ?? "—"}
                        </td>

                        {/* 7. Progress */}
                        <td className="py-3 px-3 text-muted-foreground whitespace-nowrap">
                          {formatProgress(row.progress, labels.failedCount)}
                        </td>

                        {/* 8. Wait */}
                        <td className="py-3 px-3 text-muted-foreground whitespace-nowrap font-mono">
                          {formatDuration(row.waitMs)}
                        </td>

                        {/* 9. Duration */}
                        <td className="py-3 px-3 text-muted-foreground whitespace-nowrap font-mono">
                          {formatDuration(row.durationMs)}
                        </td>

                        {/* 10. Started */}
                        <td className="py-3 px-3 text-muted-foreground whitespace-nowrap">
                          {formatDateTime(row.startedAt, locale)}
                        </td>

                        {/* 11. Finished */}
                        <td className="py-3 px-3 text-muted-foreground whitespace-nowrap">
                          {formatDateTime(row.finishedAt, locale)}
                        </td>

                        {/* 12. Attempts */}
                        <td className="py-3 px-3 font-mono text-muted-foreground">
                          {row.attempts !== null ? row.attempts : "—"}
                        </td>

                        {/* 13. Error */}
                        <td className="py-3 px-3">
                          {row.error ? (
                            <button
                              type="button"
                              onClick={() => setSelectedError(row.error)}
                              title={row.error}
                              className="text-left text-xs text-rose-600 dark:text-rose-400 hover:underline max-w-[180px] truncate block font-mono cursor-pointer"
                            >
                              {formatFirstLine(row.error)}
                            </button>
                          ) : (
                            <span className="text-muted-foreground">—</span>
                          )}
                        </td>

                        {/* 14. AI (if enabled) */}
                        {showAiColumn && (
                          <td className="py-3 px-3">
                            {row.ai ? (
                              <div className="flex flex-col gap-0.5 text-[11px] min-w-[130px]">
                                <span className="font-semibold text-foreground">
                                  {`${row.ai.cli} (${row.ai.role})`}
                                </span>
                                <span className="text-muted-foreground">
                                  {formatTokens(
                                    row.ai.inputTokens,
                                    row.ai.outputTokens
                                  )}
                                </span>
                                <span className="font-mono text-emerald-600 dark:text-emerald-400">
                                  {formatAiCost(row.ai.costUsd)}
                                </span>
                              </div>
                            ) : (
                              <span className="text-muted-foreground">—</span>
                            )}
                          </td>
                        )}
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}

          {/* History Load More Button */}
          {activeTab === "history" && nextCursor && (
            <div className="flex justify-center pt-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => fetchJobs(nextCursor, true, false)}
                disabled={loadingMore}
                className="gap-2 cursor-pointer"
              >
                {loadingMore && <Loader2 className="size-3.5 animate-spin" />}
                <span>
                  {loadingMore ? labels.loadingMore : labels.loadMore}
                </span>
              </Button>
            </div>
          )}
        </div>
      )}

      {/* Error Details Dialog */}
      <Dialog
        open={selectedError !== null}
        onOpenChange={(open) => {
          if (!open) setSelectedError(null)
        }}
      >
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>{labels.errorDialog.title}</DialogTitle>
            <DialogDescription className="sr-only">
              Full error trace
            </DialogDescription>
          </DialogHeader>
          <pre className="p-4 rounded-lg bg-muted/60 border border-border font-mono text-xs overflow-auto max-h-[60vh] whitespace-pre-wrap break-all text-foreground">
            {selectedError}
          </pre>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setSelectedError(null)}
            >
              {labels.errorDialog.close}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
