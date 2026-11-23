"use client"

import * as React from "react"
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Loader2,
  Play,
  RefreshCw,
  Square,
  Terminal,
} from "lucide-react"

import { formatDateTime } from "@/components/ai-office/jobs-format"
import { RuntimeLogDialog } from "@/components/ai-office/runtime-log-dialog"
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
import type { Dictionary, Locale } from "@/lib/i18n"
import { cn } from "@/lib/utils"
import type { WorkerRow } from "@/modules/jobs-monitor/types"
import { ALL_WORKERS_ID } from "@/modules/runtime-ops/registry"
import type {
  OpsAction,
  RuntimeSnapshot,
  ServiceDef,
  ServiceState,
} from "@/modules/runtime-ops/types"

export interface RuntimePanelProps {
  initial: RuntimeSnapshot
  locale: Locale
  labels: Dictionary["aiOffice"]["runtime"]
  initialJobStats?: WorkerRow[]
}

function subscribeToClock(onChange: () => void): () => void {
  const timer = setInterval(onChange, 1000)
  return () => clearInterval(timer)
}

export function formatUptime(
  startedAt: string | null | undefined,
  nowMs: number = Date.now()
): string {
  if (!startedAt) return "—"
  const startMs = Date.parse(startedAt)
  if (isNaN(startMs)) return "—"
  const diffSec = Math.floor((nowMs - startMs) / 1000)
  if (diffSec < 0) return "—"
  if (diffSec < 60) return `${diffSec}s`
  const diffMin = Math.floor(diffSec / 60)
  if (diffMin < 60) return `${diffMin}m`
  const diffHours = Math.floor(diffMin / 60)
  const remainingMin = diffMin % 60
  if (diffHours < 24) {
    return remainingMin > 0 ? `${diffHours}h ${remainingMin}m` : `${diffHours}h`
  }
  const diffDays = Math.floor(diffHours / 24)
  const remainingHours = diffHours % 24
  return remainingHours > 0 ? `${diffDays}d ${remainingHours}h` : `${diffDays}d`
}

function getStateConfig(state: ServiceState | undefined) {
  switch (state) {
    case "running":
      return {
        dot: "bg-emerald-500",
        badge:
          "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/25",
      }
    case "starting":
    case "unhealthy":
      return {
        dot: "bg-amber-500",
        badge:
          "bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/25",
      }
    case "failed":
      return {
        dot: "bg-rose-500",
        badge:
          "bg-rose-500/10 text-rose-700 dark:text-rose-400 border-rose-500/25",
      }
    case "completed":
      return {
        dot: "bg-sky-500",
        badge:
          "bg-sky-500/10 text-sky-700 dark:text-sky-400 border-sky-500/25",
      }
    case "stopped":
    case "unknown":
    default:
      return {
        dot: "bg-zinc-400 dark:bg-zinc-500",
        badge:
          "bg-zinc-500/10 text-zinc-700 dark:text-zinc-400 border-zinc-500/25",
      }
  }
}

interface ConfirmTarget {
  serviceId: string
  action: OpsAction
  isAllWorkers?: boolean
  warningType?: "web-disconnect" | "muse-profile" | "ai-office-jobs"
  isStop?: boolean
}

export function RuntimePanel({
  initial,
  locale,
  labels,
  initialJobStats,
}: RuntimePanelProps) {
  const [snapshot, setSnapshot] = React.useState<RuntimeSnapshot>(initial)
  const [workerRows, setWorkerRows] = React.useState<WorkerRow[] | null>(
    initialJobStats ?? null
  )
  const [pollError, setPollError] = React.useState<string | null>(null)
  const [feedbackMessage, setFeedbackMessage] = React.useState<{
    text: string
    type: "info" | "error"
  } | null>(null)
  const [actionLoadingId, setActionLoadingId] = React.useState<string | null>(null)
  const [confirmTarget, setConfirmTarget] = React.useState<ConfirmTarget | null>(null)
  const [logService, setLogService] = React.useState<ServiceDef | null>(null)
  // Current time is unknown during SSR (server snapshot is null) so server and client markup match.
  const nowMs = React.useSyncExternalStore(
    subscribeToClock,
    () => Math.floor(Date.now() / 1000) * 1000,
    () => null
  )

  // Clear transient feedback message after 5 seconds
  React.useEffect(() => {
    if (!feedbackMessage) return
    const timer = setTimeout(() => {
      setFeedbackMessage(null)
    }, 5000)
    return () => clearTimeout(timer)
  }, [feedbackMessage])

  // Polling logic
  const fetchSnapshot = React.useCallback(async () => {
    try {
      const res = await fetch("/api/ai-office/runtime")
      if (!res.ok) {
        setPollError(labels.messages.refetchError)
        return
      }
      const data = (await res.json()) as { ok: boolean; data: RuntimeSnapshot }
      if (data.ok && data.data) {
        setSnapshot(data.data)
        setPollError(null)
      }
    } catch {
      setPollError(labels.messages.refetchError)
    }
  }, [labels.messages.refetchError])

  const fetchWorkerStats = React.useCallback(async () => {
    try {
      const res = await fetch("/api/ai-office/jobs/workers")
      if (!res.ok) return
      const data = (await res.json()) as { ok: boolean; data: WorkerRow[] }
      if (data.ok && Array.isArray(data.data)) {
        setWorkerRows(data.data)
      }
    } catch {
      // If the jobs request fails, keep the table working and just show dashes (no error banner for this secondary data)
    }
  }, [])

  React.useEffect(() => {
    void Promise.resolve().then(() => {
      void fetchWorkerStats()
    })

    let intervalId: NodeJS.Timeout | null = null

    const poll = () => {
      fetchSnapshot()
      fetchWorkerStats()
    }

    const startPolling = () => {
      if (intervalId) clearInterval(intervalId)
      intervalId = setInterval(() => {
        if (!document.hidden) {
          poll()
        }
      }, 5000)
    }

    const onVisibilityChange = () => {
      if (!document.hidden) {
        poll()
        startPolling()
      } else if (intervalId) {
        clearInterval(intervalId)
        intervalId = null
      }
    }

    startPolling()
    document.addEventListener("visibilitychange", onVisibilityChange)

    return () => {
      if (intervalId) clearInterval(intervalId)
      document.removeEventListener("visibilitychange", onVisibilityChange)
    }
  }, [fetchSnapshot, fetchWorkerStats])

  // Command execution
  const handleExecuteCommand = async (serviceId: string, action: OpsAction) => {
    setActionLoadingId(serviceId)
    try {
      const res = await fetch("/api/ai-office/runtime/commands", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ serviceId, action }),
      })

      if (res.status === 201) {
        setFeedbackMessage({ text: labels.messages.commandSent, type: "info" })
        await Promise.all([fetchSnapshot(), fetchWorkerStats()])
      } else if (res.status === 409) {
        setFeedbackMessage({ text: labels.messages.busy, type: "error" })
      } else {
        const data = await res.json().catch(() => null)
        const errMsg = data?.error || labels.messages.errorGeneric
        setFeedbackMessage({ text: errMsg, type: "error" })
      }
    } catch {
      setFeedbackMessage({ text: labels.messages.errorGeneric, type: "error" })
    } finally {
      setActionLoadingId(null)
    }
  }

  const handleActionClick = (serviceDef: ServiceDef, action: OpsAction) => {
    if (action === "logs") {
      setLogService(serviceDef)
      return
    }

    if (action === "stop") {
      setConfirmTarget({
        serviceId: serviceDef.id,
        action: "stop",
        isStop: true,
      })
      return
    }

    if (action === "restart" && serviceDef.warning) {
      setConfirmTarget({
        serviceId: serviceDef.id,
        action: "restart",
        warningType: serviceDef.warning,
      })
      return
    }

    // Plain start or plain restart without warning
    handleExecuteCommand(serviceDef.id, action)
  }

  const isAgentStale = snapshot.agent.stale
  const isAnyMutatingPending = snapshot.services.some(
    (s) =>
      s.pending !== null &&
      (s.pending.status === "queued" || s.pending.status === "running") &&
      s.pending.action !== "logs"
  )

  const workerByServiceId = React.useMemo(() => {
    const map = new Map<string, WorkerRow>()
    if (workerRows) {
      for (const w of workerRows) {
        map.set(w.serviceId, w)
      }
    }
    return map
  }, [workerRows])

  return (
    <div className="flex flex-col gap-5">
      {/* Agent Offline Banner */}
      {isAgentStale && (
        <div
          role="alert"
          className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-4 text-xs text-rose-900 dark:text-rose-200 flex flex-col md:flex-row items-start md:items-center justify-between gap-3 shadow-xs"
        >
          <div className="flex items-start gap-3">
            <AlertTriangle className="size-5 shrink-0 text-rose-600 dark:text-rose-400 mt-0.5" />
            <div className="flex flex-col gap-1">
              <span className="font-semibold text-sm text-foreground">
                {labels.agentOfflineBanner.title}
              </span>
              <p className="text-muted-foreground">
                {labels.agentOfflineBanner.since}:{" "}
                <span className="font-mono font-medium text-foreground">
                  {snapshot.agent.lastSeenAt
                    ? new Date(snapshot.agent.lastSeenAt).toLocaleString(
                        locale === "vi" ? "vi-VN" : "en-US"
                      )
                    : labels.agentOfflineBanner.never}
                </span>
                . {labels.agentOfflineBanner.allDisabled}
              </p>
            </div>
          </div>
          <div className="flex flex-col sm:flex-row sm:items-center gap-1.5 self-stretch md:self-auto bg-background/80 dark:bg-background/50 border border-rose-500/30 rounded-lg p-2.5 font-mono text-[11px] text-foreground">
            <span className="text-muted-foreground sm:mr-1">
              {labels.agentOfflineBanner.hint}
            </span>
            <code className="select-all font-semibold">
              systemctl --user start personal-workspace-ops-agent
            </code>
          </div>
        </div>
      )}

      {/* Inline Feedback Messages */}
      {feedbackMessage && (
        <div
          className={cn(
            "rounded-lg border p-3 text-xs flex items-center justify-between gap-2 transition-all",
            feedbackMessage.type === "error"
              ? "border-rose-500/40 bg-rose-500/10 text-rose-800 dark:text-rose-200"
              : "border-emerald-500/40 bg-emerald-500/10 text-emerald-800 dark:text-emerald-200"
          )}
        >
          <div className="flex items-center gap-2">
            {feedbackMessage.type === "error" ? (
              <AlertCircle className="size-4 shrink-0 text-rose-600 dark:text-rose-400" />
            ) : (
              <CheckCircle2 className="size-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
            )}
            <span>{feedbackMessage.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedbackMessage(null)}
            className="text-muted-foreground hover:text-foreground text-xs p-1 cursor-pointer"
            aria-label="Dismiss"
          >
            ✕
          </button>
        </div>
      )}

      {pollError && !feedbackMessage && (
        <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-2.5 text-xs text-amber-800 dark:text-amber-300 flex items-center gap-2">
          <AlertTriangle className="size-4 shrink-0 text-amber-600 dark:text-amber-400" />
          <span>{pollError}</span>
        </div>
      )}

      {/* Top Controls: Service Count + Restart All Workers Button */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="text-sm font-semibold text-foreground">
          {labels.columns.service} ({snapshot.services.length})
        </div>

        <Button
          variant="outline"
          size="sm"
          onClick={() =>
            setConfirmTarget({
              serviceId: ALL_WORKERS_ID,
              action: "restart",
              isAllWorkers: true,
            })
          }
          disabled={
            isAgentStale ||
            actionLoadingId !== null ||
            isAnyMutatingPending
          }
          className="gap-1.5 cursor-pointer text-xs"
        >
          <RefreshCw
            className={cn(
              "size-3.5",
              actionLoadingId === ALL_WORKERS_ID && "animate-spin"
            )}
          />
          <span>{labels.restartAllWorkers.button}</span>
        </Button>
      </div>

      {/* Desktop Table View (>= md) */}
      <div className="hidden md:block overflow-x-auto rounded-xl border border-border bg-card">
        <table className="w-full text-left text-xs border-collapse">
          <thead>
            <tr className="border-b border-border bg-muted/40 font-semibold text-muted-foreground">
              <th scope="col" className="py-3 px-4">
                {labels.columns.service}
              </th>
              <th scope="col" className="py-3 px-4">
                {labels.columns.state}
              </th>
              <th scope="col" className="py-3 px-4">
                {labels.columns.runningJobs}
              </th>
              <th scope="col" className="py-3 px-4">
                {labels.columns.lastJobFinished}
              </th>
              <th scope="col" className="py-3 px-4">
                {labels.columns.uptime}
              </th>
              <th scope="col" className="py-3 px-4">
                {labels.columns.restarts}
              </th>
              <th scope="col" className="py-3 px-4">
                {labels.columns.port}
              </th>
              <th scope="col" className="py-3 px-4 text-right">
                {labels.columns.actions}
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border/60">
            {snapshot.services.map((item) => {
              const stateConf = getStateConfig(item.status?.state)
              const hasCommandPending =
                item.pending !== null &&
                (item.pending.status === "queued" ||
                  item.pending.status === "running")
              const isServiceLoading =
                actionLoadingId === item.def.id ||
                actionLoadingId === ALL_WORKERS_ID
              const isMutatingDisabled =
                isAgentStale ||
                hasCommandPending ||
                isServiceLoading ||
                actionLoadingId !== null
              const worker = workerByServiceId.get(item.def.id)

              return (
                <tr
                  key={item.def.id}
                  className="hover:bg-muted/20 transition-colors"
                >
                  <td className="py-3 px-4">
                    <div className="flex flex-col gap-1 min-w-[200px]">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-semibold text-foreground text-sm">
                          {item.def.id}
                        </span>
                        <span className="rounded px-1.5 py-0.2 border bg-muted/60 text-[11px] font-mono text-muted-foreground">
                          {item.def.kind}
                        </span>
                        {item.def.profile && (
                          <span className="rounded px-1.5 py-0.2 border bg-primary/10 text-[11px] font-mono text-primary">
                            profile:{item.def.profile}
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-muted-foreground line-clamp-2">
                        {item.def.description[locale] ?? item.def.description.vi}
                      </p>
                    </div>
                  </td>

                  <td className="py-3 px-4">
                    <div className="flex flex-col gap-1.5 min-w-[140px]">
                      <span
                        className={cn(
                          "inline-flex w-fit items-center gap-1.5 px-2 py-0.5 rounded-full text-xs font-medium border",
                          stateConf.badge
                        )}
                      >
                        <span
                          className={cn("size-2 rounded-full", stateConf.dot)}
                          aria-hidden="true"
                        />
                        <span>
                          {labels.states[item.status?.state ?? "unknown"]}
                        </span>
                      </span>

                      {hasCommandPending && (
                        <div className="flex items-center gap-1.5 text-xs text-amber-600 dark:text-amber-400 font-medium">
                          <Loader2 className="size-3 animate-spin shrink-0" />
                          <span>
                            {item.pending?.action}:{" "}
                            {item.pending?.status === "queued"
                              ? labels.pendingCommand.queued
                              : labels.pendingCommand.running}
                          </span>
                        </div>
                      )}
                    </div>
                  </td>

                  <td className="py-3 px-4 font-mono text-muted-foreground whitespace-nowrap">
                    {worker ? worker.runningJobs : "—"}
                  </td>

                  <td className="py-3 px-4 text-muted-foreground whitespace-nowrap">
                    {worker ? formatDateTime(worker.lastFinishedAt, locale) : "—"}
                  </td>

                  <td className="py-3 px-4 font-mono text-muted-foreground whitespace-nowrap">
                    {nowMs === null ? "—" : formatUptime(item.status?.startedAt, nowMs)}
                  </td>

                  <td className="py-3 px-4 font-mono text-muted-foreground whitespace-nowrap">
                    {item.status?.restartCount ?? "—"}
                  </td>

                  <td className="py-3 px-4 font-mono text-muted-foreground whitespace-nowrap">
                    {item.def.port ?? "—"}
                  </td>

                  <td className="py-3 px-4 text-right">
                    <div className="inline-flex items-center justify-end gap-1.5 flex-wrap">
                      {item.def.actions.includes("restart") && (
                        <Button
                          variant="outline"
                          size="xs"
                          onClick={() => handleActionClick(item.def, "restart")}
                          disabled={isMutatingDisabled}
                          aria-label={`${labels.actions.restart} ${item.def.id}`}
                          className="gap-1 cursor-pointer"
                        >
                          <RefreshCw
                            className={cn(
                              "size-3",
                              isServiceLoading && "animate-spin"
                            )}
                          />
                          <span>{labels.actions.restart}</span>
                        </Button>
                      )}

                      {item.def.actions.includes("stop") && (
                        <Button
                          variant="outline"
                          size="xs"
                          onClick={() => handleActionClick(item.def, "stop")}
                          disabled={
                            isMutatingDisabled ||
                            item.status?.state === "stopped"
                          }
                          aria-label={`${labels.actions.stop} ${item.def.id}`}
                          className="gap-1 cursor-pointer text-rose-600 dark:text-rose-400 hover:bg-rose-500/10"
                        >
                          <Square className="size-3" />
                          <span>{labels.actions.stop}</span>
                        </Button>
                      )}

                      {item.def.actions.includes("start") && (
                        <Button
                          variant="outline"
                          size="xs"
                          onClick={() => handleActionClick(item.def, "start")}
                          disabled={
                            isMutatingDisabled ||
                            item.status?.state === "running"
                          }
                          aria-label={`${labels.actions.start} ${item.def.id}`}
                          className="gap-1 cursor-pointer text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/10"
                        >
                          <Play className="size-3" />
                          <span>{labels.actions.start}</span>
                        </Button>
                      )}

                      {item.def.actions.includes("logs") && (
                        <Button
                          variant="outline"
                          size="xs"
                          onClick={() => handleActionClick(item.def, "logs")}
                          disabled={isAgentStale}
                          aria-label={`${labels.actions.logs} ${item.def.id}`}
                          className="gap-1 cursor-pointer"
                        >
                          <Terminal className="size-3" />
                          <span>{labels.actions.logs}</span>
                        </Button>
                      )}
                    </div>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>

      {/* Mobile Stacked Cards View (< md) */}
      <div className="flex flex-col gap-3 md:hidden">
        {snapshot.services.map((item) => {
          const stateConf = getStateConfig(item.status?.state)
          const hasCommandPending =
            item.pending !== null &&
            (item.pending.status === "queued" ||
              item.pending.status === "running")
          const isServiceLoading =
            actionLoadingId === item.def.id ||
            actionLoadingId === ALL_WORKERS_ID
          const isMutatingDisabled =
            isAgentStale ||
            hasCommandPending ||
            isServiceLoading ||
            actionLoadingId !== null
          const worker = workerByServiceId.get(item.def.id)

          return (
            <Card key={item.def.id} className="border border-border">
              <CardHeader className="pb-2">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex flex-col gap-1 min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <CardTitle className="text-sm font-bold text-foreground">
                        {item.def.id}
                      </CardTitle>
                      <span className="rounded px-1.5 py-0.2 border bg-muted/60 text-[10px] font-mono text-muted-foreground">
                        {item.def.kind}
                      </span>
                      {item.def.profile && (
                        <span className="rounded px-1.5 py-0.2 border bg-primary/10 text-[10px] font-mono text-primary">
                          {item.def.profile}
                        </span>
                      )}
                    </div>
                  </div>

                  <span
                    className={cn(
                      "inline-flex shrink-0 items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium border",
                      stateConf.badge
                    )}
                  >
                    <span
                      className={cn("size-1.5 rounded-full", stateConf.dot)}
                      aria-hidden="true"
                    />
                    <span>{labels.states[item.status?.state ?? "unknown"]}</span>
                  </span>
                </div>
              </CardHeader>

              <CardContent className="flex flex-col gap-3 pt-0 text-xs">
                <p className="text-xs text-muted-foreground">
                  {item.def.description[locale] ?? item.def.description.vi}
                </p>

                {hasCommandPending && (
                  <div className="flex items-center gap-1.5 text-xs text-amber-600 dark:text-amber-400 font-medium">
                    <Loader2 className="size-3 animate-spin shrink-0" />
                    <span>
                      {item.pending?.action}:{" "}
                      {item.pending?.status === "queued"
                        ? labels.pendingCommand.queued
                        : labels.pendingCommand.running}
                    </span>
                  </div>
                )}

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 rounded-lg border bg-muted/30 p-2 text-[11px]">
                  <div>
                    <span className="text-muted-foreground block">
                      {labels.columns.runningJobs}
                    </span>
                    <span className="font-mono text-foreground font-medium">
                      {worker ? worker.runningJobs : "—"}
                    </span>
                  </div>
                  <div>
                    <span className="text-muted-foreground block">
                      {labels.columns.lastJobFinished}
                    </span>
                    <span className="text-foreground font-medium truncate block">
                      {worker ? formatDateTime(worker.lastFinishedAt, locale) : "—"}
                    </span>
                  </div>
                  <div>
                    <span className="text-muted-foreground block">
                      {labels.columns.uptime}
                    </span>
                    <span className="font-mono text-foreground font-medium">
                      {nowMs === null ? "—" : formatUptime(item.status?.startedAt, nowMs)}
                    </span>
                  </div>
                  <div>
                    <span className="text-muted-foreground block">
                      {labels.columns.restarts}
                    </span>
                    <span className="font-mono text-foreground font-medium">
                      {item.status?.restartCount ?? "—"}
                    </span>
                  </div>
                  <div>
                    <span className="text-muted-foreground block">
                      {labels.columns.port}
                    </span>
                    <span className="font-mono text-foreground font-medium">
                      {item.def.port ?? "—"}
                    </span>
                  </div>
                </div>

                {/* Actions row */}
                <div className="flex items-center justify-end gap-1.5 flex-wrap pt-1 border-t border-border/40">
                  {item.def.actions.includes("restart") && (
                    <Button
                      variant="outline"
                      size="xs"
                      onClick={() => handleActionClick(item.def, "restart")}
                      disabled={isMutatingDisabled}
                      aria-label={`${labels.actions.restart} ${item.def.id}`}
                      className="gap-1 cursor-pointer"
                    >
                      <RefreshCw
                        className={cn(
                          "size-3",
                          isServiceLoading && "animate-spin"
                        )}
                      />
                      <span>{labels.actions.restart}</span>
                    </Button>
                  )}

                  {item.def.actions.includes("stop") && (
                    <Button
                      variant="outline"
                      size="xs"
                      onClick={() => handleActionClick(item.def, "stop")}
                      disabled={
                        isMutatingDisabled || item.status?.state === "stopped"
                      }
                      aria-label={`${labels.actions.stop} ${item.def.id}`}
                      className="gap-1 cursor-pointer text-rose-600 dark:text-rose-400 hover:bg-rose-500/10"
                    >
                      <Square className="size-3" />
                      <span>{labels.actions.stop}</span>
                    </Button>
                  )}

                  {item.def.actions.includes("start") && (
                    <Button
                      variant="outline"
                      size="xs"
                      onClick={() => handleActionClick(item.def, "start")}
                      disabled={
                        isMutatingDisabled || item.status?.state === "running"
                      }
                      aria-label={`${labels.actions.start} ${item.def.id}`}
                      className="gap-1 cursor-pointer text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/10"
                    >
                      <Play className="size-3" />
                      <span>{labels.actions.start}</span>
                    </Button>
                  )}

                  {item.def.actions.includes("logs") && (
                    <Button
                      variant="outline"
                      size="xs"
                      onClick={() => handleActionClick(item.def, "logs")}
                      disabled={isAgentStale}
                      aria-label={`${labels.actions.logs} ${item.def.id}`}
                      className="gap-1 cursor-pointer"
                    >
                      <Terminal className="size-3" />
                      <span>{labels.actions.logs}</span>
                    </Button>
                  )}
                </div>
              </CardContent>
            </Card>
          )
        })}
      </div>

      {/* Confirmation Dialog */}
      <Dialog
        open={confirmTarget !== null}
        onOpenChange={(open) => {
          if (!open) setConfirmTarget(null)
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-foreground font-semibold">
              {confirmTarget?.isAllWorkers ? (
                <>
                  <RefreshCw className="size-5 text-amber-500" />
                  <span>{labels.restartAllWorkers.dialogTitle}</span>
                </>
              ) : confirmTarget?.isStop ? (
                <>
                  <AlertCircle className="size-5 text-rose-500" />
                  <span>{labels.confirmDialog.stopTitle}</span>
                </>
              ) : (
                <>
                  <AlertTriangle className="size-5 text-amber-500" />
                  <span>{labels.confirmDialog.restartWarningTitle}</span>
                </>
              )}
            </DialogTitle>
            <DialogDescription className="text-xs pt-1.5 text-muted-foreground leading-relaxed">
              {confirmTarget?.isAllWorkers
                ? labels.restartAllWorkers.dialogDesc
                : confirmTarget?.isStop
                ? labels.confirmDialog.stopDesc.replace(
                    "{service}",
                    confirmTarget.serviceId
                  )
                : confirmTarget?.warningType
                ? labels.warnings[confirmTarget.warningType]
                : ""}
            </DialogDescription>
          </DialogHeader>

          <DialogFooter className="gap-2 sm:gap-0 pt-3">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setConfirmTarget(null)}
              disabled={actionLoadingId !== null}
              className="cursor-pointer"
            >
              {labels.confirmDialog.cancel}
            </Button>
            <Button
              variant={confirmTarget?.isStop ? "destructive" : "default"}
              size="sm"
              onClick={() => {
                if (confirmTarget) {
                  const target = confirmTarget
                  setConfirmTarget(null)
                  handleExecuteCommand(target.serviceId, target.action)
                }
              }}
              disabled={actionLoadingId !== null}
              className="cursor-pointer gap-1.5"
            >
              {confirmTarget?.isAllWorkers ? (
                labels.restartAllWorkers.confirmButton
              ) : confirmTarget?.isStop ? (
                labels.actions.stop
              ) : (
                labels.confirmDialog.confirm
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Log Viewer Dialog */}
      <RuntimeLogDialog
        service={logService}
        open={logService !== null}
        onOpenChange={(open) => {
          if (!open) setLogService(null)
        }}
        labels={labels.logsDialog}
      />
    </div>
  )
}
