"use client"

import * as React from "react"
import { Button } from "@/components/ui/button"
import { isRetryableTaskState } from "@/modules/ai-office/state-machine"
import { start as startRunAll, stop as stopRunAll, useRunAllState } from "@/modules/ai-office/run-all-store"

export interface OverviewActionsLabels {
  runTask?: string
  retryTask?: string
  restoreTask?: string
  runAll?: string
  runAllPlan?: string
  stop?: string
  queued?: string
  blockedWait?: string
  doneCount?: string
  loadTaskError?: string
  startTaskError?: string
}

export interface OverviewActionsProps {
  context: string
  kind: "task" | "request" | "project"
  taskState?: string
  planId?: string
  taskStates?: string[]
  blockedBy?: string[]
  labels?: OverviewActionsLabels
  initialMessage?: string
  fetchImpl?: typeof fetch
}

export async function executeOverviewTaskAction(
  taskId: string,
  retry: boolean,
  fetchImpl: typeof fetch = fetch,
  successMessage: string = "Đã đưa task vào hàng đợi.",
  errorMessages?: { loadTaskError?: string; startTaskError?: string }
): Promise<{ ok: boolean; message: string; expectedVersion?: number; idempotencyKey?: string }> {
  try {
    const getRes = await fetchImpl(`/api/ai-office/tasks/${encodeURIComponent(taskId)}`, {
      cache: "no-store",
    })
    const getJson = await getRes.json()
    if (!getRes.ok || !getJson.ok) {
      return {
        ok: false,
        message: getJson.error || (errorMessages?.loadTaskError ?? "Không thể tải thông tin task"),
      }
    }

    const task = getJson.data
    const expectedVersion = task.version
    const idempotencyKey = `overview-${retry ? "retry" : "start"}-${taskId}-v${expectedVersion}-${Date.now()}`

    const postRes = await fetchImpl(`/api/ai-office/tasks/${encodeURIComponent(taskId)}/start`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        expectedVersion,
        idempotencyKey,
        ...(retry ? { retry: true } : {}),
      }),
    })

    const postJson = await postRes.json()
    if (!postRes.ok || !postJson.ok) {
      return {
        ok: false,
        message: postJson.error || (errorMessages?.startTaskError ?? "Không thể khởi động task"),
        expectedVersion,
        idempotencyKey,
      }
    }
    return {
      ok: true,
      message: successMessage,
      expectedVersion,
      idempotencyKey,
    }
  } catch (err) {
    return { ok: false, message: err instanceof Error ? err.message : String(err) }
  }
}

export function OverviewActions({
  context,
  kind,
  taskState,
  planId,
  taskStates,
  blockedBy,
  labels,
  initialMessage,
  fetchImpl = fetch,
}: OverviewActionsProps) {
  const [isLoading, setIsLoading] = React.useState(false)
  const [taskMessage, setTaskMessage] = React.useState<string | null>(initialMessage ?? null)
  const runAllState = useRunAllState(kind === "request" ? planId : undefined)

  if (kind === "project") {
    return null
  }

  const isTask = kind === "task"
  const isApproved = isTask && taskState === "APPROVED"
  const isBlocked = isApproved && Boolean(blockedBy && blockedBy.length > 0)
  const blockedReason = isBlocked
    ? (labels?.blockedWait ?? "Chờ {keys} hoàn tất").replace("{keys}", blockedBy!.join(", "))
    : null
  const isRetryable = isTask && Boolean(taskState && isRetryableTaskState(taskState))
  const isRequest = kind === "request" && Boolean(planId)
  const isRunningAll = isRequest && runAllState.running
  const states = taskStates ?? []
  const hasApprovedTask = isRequest && states.some((s) => s === "APPROVED")
  const nonCancelledCount = states.filter((s) => s !== "CANCELLED").length
  const completedCount = states.filter((s) => s === "COMPLETED").length
  const isAllDone =
    isRequest &&
    states.length > 0 &&
    nonCancelledCount > 0 &&
    states.every((s) => s === "COMPLETED" || s === "CANCELLED")
  const showRunAllButton = isRequest && (isRunningAll || hasApprovedTask)
  const showDoneBadge = isRequest && !isRunningAll && !hasApprovedTask && isAllDone
  const message = isRequest ? (runAllState.message || taskMessage) : taskMessage

  if (!isApproved && !isRetryable && !showRunAllButton && !showDoneBadge && !message) {
    return null
  }

  const handleTaskAction = async (retry: boolean) => {
    setIsLoading(true)
    setTaskMessage(null)

    const res = await executeOverviewTaskAction(
      context,
      retry,
      fetchImpl,
      labels?.queued ?? "Đã đưa task vào hàng đợi.",
      {
        loadTaskError: labels?.loadTaskError,
        startTaskError: labels?.startTaskError,
      }
    )
    setTaskMessage(res.message)
    setIsLoading(false)
  }

  const handleRunAll = () => {
    if (!planId) return
    setTaskMessage(null)
    void startRunAll(planId, {
      fetchImpl,
    })
  }

  const handleStop = () => {
    if (!planId) return
    stopRunAll(planId)
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      {isApproved && (
        <Button
          type="button"
          size="sm"
          disabled={isLoading || isBlocked}
          data-testid="overview-run-task"
          onClick={() => handleTaskAction(false)}
        >
          {labels?.runTask ?? "Chạy task"}
        </Button>
      )}

      {blockedReason ? (
        <p
          data-testid="overview-blocked-reason"
          className="text-xs text-amber-600 dark:text-amber-400"
        >
          {blockedReason}
        </p>
      ) : null}

      {isRetryable && (
        <Button
          type="button"
          size="sm"
          disabled={isLoading}
          data-testid="overview-retry-task"
          onClick={() => handleTaskAction(true)}
        >
          {taskState === "CANCELLED"
            ? (labels?.restoreTask ?? "Khôi phục và chạy lại")
            : (labels?.retryTask ?? "Chạy lại")}
        </Button>
      )}

      {showRunAllButton && (
        <Button
          type="button"
          size="sm"
          variant={isRunningAll ? "outline" : "default"}
          disabled={isLoading}
          data-testid="overview-run-all"
          onClick={isRunningAll ? handleStop : handleRunAll}
        >
          {isRunningAll ? (labels?.stop ?? "Dừng") : (labels?.runAll ?? "Chạy tất cả task")}
        </Button>
      )}

      {showDoneBadge && (
        <span
          data-testid="overview-plan-done"
          className="inline-flex items-center rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300"
        >
          {(labels?.doneCount ?? "Đã xong {completed}/{total}")
            .replace("{completed}", String(completedCount))
            .replace("{total}", String(nonCancelledCount))}
        </span>
      )}

      {message ? (
        <p
          role="status"
          data-testid="overview-actions-status"
          className="text-xs text-muted-foreground"
        >
          {message}
        </p>
      ) : null}
    </div>
  )
}
