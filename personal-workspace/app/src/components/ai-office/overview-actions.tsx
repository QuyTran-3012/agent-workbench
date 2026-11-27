"use client"

import * as React from "react"
import { Button } from "@/components/ui/button"
import { isRetryableTaskState } from "@/modules/ai-office/state-machine"
import { runAllPlan } from "@/modules/ai-office/run-all-plan"

export interface OverviewActionsLabels {
  runTask?: string
  retryTask?: string
  restoreTask?: string
  runAll?: string
  stop?: string
  queued?: string
}

export interface OverviewActionsProps {
  context: string
  kind: "task" | "request" | "project"
  taskState?: string
  planId?: string
  labels?: OverviewActionsLabels
  initialMessage?: string
  fetchImpl?: typeof fetch
}

export async function executeOverviewTaskAction(
  taskId: string,
  retry: boolean,
  fetchImpl: typeof fetch = fetch,
  successMessage: string = "Đã đưa task vào hàng đợi."
): Promise<{ ok: boolean; message: string; expectedVersion?: number; idempotencyKey?: string }> {
  try {
    const getRes = await fetchImpl(`/api/ai-office/tasks/${encodeURIComponent(taskId)}`, {
      cache: "no-store",
    })
    const getJson = await getRes.json()
    if (!getRes.ok || !getJson.ok) {
      return { ok: false, message: getJson.error || "Không thể tải thông tin task" }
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
        message: postJson.error || "Không thể khởi động task",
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
  labels,
  initialMessage,
  fetchImpl = fetch,
}: OverviewActionsProps) {
  const [isLoading, setIsLoading] = React.useState(false)
  const [isRunningAll, setIsRunningAll] = React.useState(false)
  const [message, setMessage] = React.useState<string | null>(initialMessage ?? null)
  const runAllControllerRef = React.useRef<AbortController | null>(null)

  React.useEffect(() => {
    return () => {
      runAllControllerRef.current?.abort()
      runAllControllerRef.current = null
    }
  }, [context, planId])

  if (kind === "project") {
    return null
  }

  const isTask = kind === "task"
  const isApproved = isTask && taskState === "APPROVED"
  const isRetryable = isTask && Boolean(taskState && isRetryableTaskState(taskState))
  const isRequest = kind === "request" && Boolean(planId)

  if (!isApproved && !isRetryable && !isRequest && !message) {
    return null
  }

  const handleTaskAction = async (retry: boolean) => {
    setIsLoading(true)
    setMessage(null)

    const res = await executeOverviewTaskAction(
      context,
      retry,
      fetchImpl,
      labels?.queued ?? "Đã đưa task vào hàng đợi."
    )
    setMessage(res.message)
    setIsLoading(false)
  }

  const handleRunAll = () => {
    if (!planId) return
    const controller = new AbortController()
    runAllControllerRef.current = controller
    setIsRunningAll(true)
    setMessage(null)

    runAllPlan({
      planId,
      signal: controller.signal,
      fetchImpl,
      onMessage: (msg) => setMessage(msg),
    })
      .catch((err) => {
        if (!controller.signal.aborted) {
          setMessage(err instanceof Error ? err.message : String(err))
        }
      })
      .finally(() => {
        if (runAllControllerRef.current === controller) {
          runAllControllerRef.current = null
          setIsRunningAll(false)
        }
      })
  }

  const handleStop = () => {
    runAllControllerRef.current?.abort()
    runAllControllerRef.current = null
    setIsRunningAll(false)
  }

  return (
    <div className="flex items-center gap-2">
      {isApproved && (
        <Button
          type="button"
          size="sm"
          disabled={isLoading}
          data-testid="overview-run-task"
          onClick={() => handleTaskAction(false)}
        >
          {labels?.runTask ?? "Chạy task"}
        </Button>
      )}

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

      {isRequest && (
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
