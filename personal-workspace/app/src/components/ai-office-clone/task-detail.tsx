"use client"

import * as React from "react"
import {
  Play,
  Pause,
  Ban,
  AlertCircle,
  CheckCircle2,
  Lock,
  GitBranch,
  Layers,
  Clock,
  ArrowLeft,
} from "lucide-react"

export interface TaskDetailProps {
  task: {
    id: string
    key: string
    title: string
    phase: string
    assignedRole: string
    priority: string
    state: string
    version: number
    projectId?: string
    planId?: string
    branch?: string | null
    worktreePath?: string | null
    plan?: {
      id: string
      planVersion: number
      digest: string
      request?: {
        id: string
        workflowId?: string | null
        requiresUi?: boolean
      } | null
    } | null
    dependencies?: Array<{
      dependsOnTaskId: string
      dependsOnTask: {
        id: string
        key: string
        title: string
        state: string
      }
    }>
    runs?: Array<{
      id: string
      attempt: number
      status: string
      startedAt?: string
      endedAt?: string
    }>
  } | null
  onBack?: () => void
  onTaskUpdated?: () => void
}

export function TaskDetail({ task, onBack, onTaskUpdated }: TaskDetailProps) {
  const [isActionLoading, setIsActionLoading] = React.useState(false)
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null)
  const [successMessage, setSuccessMessage] = React.useState<string | null>(null)

  if (!task) return null

  const hasIncompleteDependencies = task.dependencies?.some(
    (d) => d.dependsOnTask.state !== "COMPLETED"
  )

  const handleStart = async () => {
    setIsActionLoading(true)
    setErrorMessage(null)
    setSuccessMessage(null)

    try {
      const idempotencyKey = `start-${task.id}-v${task.version}-${Date.now()}`
      const res = await fetch(`/api/ai-office-clone/tasks/${task.id}/start`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          expectedVersion: task.version,
          idempotencyKey,
        }),
      })

      const json = await res.json()
      if (!res.ok || !json.ok) {
        throw new Error(json.error || "Không thể khởi động tác vụ")
      }

      setSuccessMessage(
        json.data.enqueued
          ? "Đã khởi động tác vụ và đưa vào hàng đợi worker."
          : "Đã chuyển tác vụ sang QUEUED (chờ worker xử lý)."
      )
      onTaskUpdated?.()
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : String(err))
    } finally {
      setIsActionLoading(false)
    }
  }

  const handlePause = async () => {
    setIsActionLoading(true)
    setErrorMessage(null)
    try {
      const res = await fetch(`/api/ai-office-clone/tasks/${task.id}/pause`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ expectedVersion: task.version }),
      })
      const json = await res.json()
      if (!res.ok || !json.ok) throw new Error(json.error || "Lỗi tạm dừng")
      setSuccessMessage("Đã gửi yêu cầu tạm dừng tác vụ.")
      onTaskUpdated?.()
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : String(err))
    } finally {
      setIsActionLoading(false)
    }
  }

  const handleResume = async () => {
    setIsActionLoading(true)
    setErrorMessage(null)
    try {
      const res = await fetch(`/api/ai-office-clone/tasks/${task.id}/resume`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ expectedVersion: task.version }),
      })
      const json = await res.json()
      if (!res.ok || !json.ok) throw new Error(json.error || "Lỗi tiếp tục")
      setSuccessMessage("Đã tiếp tục tác vụ.")
      onTaskUpdated?.()
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : String(err))
    } finally {
      setIsActionLoading(false)
    }
  }

  const handleCancel = async () => {
    setIsActionLoading(true)
    setErrorMessage(null)
    try {
      const res = await fetch(`/api/ai-office-clone/tasks/${task.id}/cancel`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ expectedVersion: task.version }),
      })
      const json = await res.json()
      if (!res.ok || !json.ok) throw new Error(json.error || "Lỗi hủy tác vụ")
      setSuccessMessage("Đã gửi yêu cầu hủy tác vụ.")
      onTaskUpdated?.()
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : String(err))
    } finally {
      setIsActionLoading(false)
    }
  }

  const isApproved = task.state === "APPROVED"

  return (
    <div className="space-y-6">
      {onBack && (
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-xs text-neutral-500 hover:text-neutral-900 dark:hover:text-neutral-100 transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Quay lại danh sách tác vụ
        </button>
      )}

      {/* Main Task Header Card */}
      <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-6 shadow-xs">
        <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="font-mono text-sm font-bold text-indigo-600 dark:text-indigo-400">
                {task.key}
              </span>
              <span
                className={`text-xs px-2.5 py-0.5 rounded-full font-medium ${
                  task.state === "APPROVED"
                    ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300"
                    : task.state === "WAITING_APPROVAL"
                    ? "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300"
                    : task.state === "QUEUED" || task.state === "RUNNING"
                    ? "bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-300"
                    : task.state === "BLOCKED"
                    ? "bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300"
                    : "bg-neutral-100 text-neutral-600 dark:bg-neutral-800 dark:text-neutral-400"
                }`}
              >
                {task.state}
              </span>
              <span className="text-xs text-neutral-400 font-mono">v{task.version}</span>
            </div>

            <h1 className="text-lg font-semibold text-neutral-900 dark:text-neutral-100 mt-2">
              {task.title}
            </h1>

            <div className="flex flex-wrap items-center gap-4 text-xs text-neutral-500 mt-3">
              <span className="flex items-center gap-1">
                <Layers className="w-3.5 h-3.5" />
                Giai đoạn: <strong>{task.phase}</strong>
              </span>
              <span>
                Vai trò: <strong>{task.assignedRole}</strong>
              </span>
              <span>
                Ưu tiên: <strong>{task.priority}</strong>
              </span>
              {task.plan && (
                <span>
                  Kế hoạch: <strong>v{task.plan.planVersion}</strong>
                </span>
              )}
              {task.plan?.request?.workflowId && (
                <span>
                  Quy trình: <strong>{task.plan.request.workflowId}</strong>
                </span>
              )}
              {task.plan?.request?.requiresUi && (
                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 font-medium">
                  Requires UI
                </span>
              )}
            </div>
          </div>

          {/* Action Buttons */}
          <div className="flex flex-wrap items-center gap-2">
            {task.state === "APPROVED" && (
              <button
                type="button"
                onClick={handleStart}
                disabled={isActionLoading}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-medium text-xs transition-colors shadow-xs disabled:opacity-50"
              >
                <Play className="w-3.5 h-3.5 fill-current" />
                Bắt đầu thực thi (Start)
              </button>
            )}

            {task.state === "RUNNING" && (
              <>
                <button
                  type="button"
                  onClick={handlePause}
                  disabled={isActionLoading}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-amber-300 dark:border-amber-700 text-amber-700 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-950/40 text-xs font-medium transition-colors"
                >
                  <Pause className="w-3.5 h-3.5" />
                  Tạm dừng
                </button>
                <button
                  type="button"
                  onClick={handleCancel}
                  disabled={isActionLoading}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-red-300 dark:border-red-700 text-red-700 dark:text-red-300 hover:bg-red-50 dark:hover:bg-red-950/40 text-xs font-medium transition-colors"
                >
                  <Ban className="w-3.5 h-3.5" />
                  Hủy
                </button>
              </>
            )}

            {task.state === "PAUSED" && (
              <button
                type="button"
                onClick={handleResume}
                disabled={isActionLoading}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-medium text-xs transition-colors shadow-xs"
              >
                <Play className="w-3.5 h-3.5 fill-current" />
                Tiếp tục (Resume)
              </button>
            )}

            {task.state === "WAITING_APPROVAL" && (
              <div className="flex items-center gap-1.5 text-xs text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/40 px-3 py-1.5 rounded-lg border border-amber-200 dark:border-amber-900">
                <Lock className="w-3.5 h-3.5" />
                Chờ duyệt kế hoạch trước khi Start
              </div>
            )}
          </div>
        </div>

        {errorMessage && (
          <div className="mt-4 rounded-lg bg-red-50 dark:bg-red-950/40 p-3 border border-red-200 dark:border-red-900 text-red-700 dark:text-red-300 text-xs flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{errorMessage}</span>
          </div>
        )}

        {successMessage && (
          <div className="mt-4 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 p-3 border border-emerald-200 dark:border-emerald-900 text-emerald-700 dark:text-emerald-300 text-xs flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{successMessage}</span>
          </div>
        )}
      </div>

      {/* Dependencies Section */}
      <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-6 shadow-xs">
        <h3 className="text-sm font-semibold text-neutral-900 dark:text-neutral-100 mb-3 flex items-center gap-2">
          <GitBranch className="w-4 h-4 text-neutral-500" />
          Phụ thuộc (Dependencies)
        </h3>

        {hasIncompleteDependencies && isApproved && (
          <div className="mb-4 rounded-lg bg-amber-50 dark:bg-amber-950/40 p-3 border border-amber-200 dark:border-amber-900 text-xs text-amber-800 dark:text-amber-200 flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>
              Một hoặc nhiều tác vụ phụ thuộc chưa hoàn tất. Bấm Start sẽ đưa tác vụ vào trạng thái <strong>BLOCKED</strong> theo đúng thiết kế fail-closed.
            </span>
          </div>
        )}

        <div className="space-y-2">
          {task.dependencies && task.dependencies.length > 0 ? (
            task.dependencies.map((dep) => (
              <div
                key={dep.dependsOnTaskId}
                className="flex items-center justify-between p-3 rounded-lg border border-neutral-200 dark:border-neutral-800 text-xs"
              >
                <div className="flex items-center gap-2">
                  <span className="font-mono font-medium text-neutral-900 dark:text-neutral-100">
                    {dep.dependsOnTask.key}
                  </span>
                  <span className="text-neutral-600 dark:text-neutral-400">
                    {dep.dependsOnTask.title}
                  </span>
                </div>
                <span
                  className={`text-[10px] px-2 py-0.5 rounded font-medium ${
                    dep.dependsOnTask.state === "COMPLETED"
                      ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300"
                      : "bg-neutral-100 text-neutral-600 dark:bg-neutral-800 dark:text-neutral-400"
                  }`}
                >
                  {dep.dependsOnTask.state}
                </span>
              </div>
            ))
          ) : (
            <p className="text-xs text-neutral-500">Tác vụ này không có phụ thuộc nào.</p>
          )}
        </div>
      </div>

      {/* Execution Runs / History Section */}
      <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-6 shadow-xs">
        <h3 className="text-sm font-semibold text-neutral-900 dark:text-neutral-100 mb-3 flex items-center gap-2">
          <Clock className="w-4 h-4 text-neutral-500" />
          Lịch sử các lần thực thi (Runs)
        </h3>

        <div className="space-y-2">
          {task.runs && task.runs.length > 0 ? (
            task.runs.map((run) => (
              <div
                key={run.id}
                className="flex items-center justify-between p-3 rounded-lg border border-neutral-200 dark:border-neutral-800 text-xs font-mono"
              >
                <div>
                  <span className="font-semibold text-neutral-900 dark:text-neutral-100">
                    Lần chạy #{run.attempt}
                  </span>
                  <span className="text-neutral-500 ml-2">ID: {run.id.slice(0, 10)}…</span>
                </div>
                <span className="px-2 py-0.5 rounded bg-neutral-100 dark:bg-neutral-800 text-neutral-600 dark:text-neutral-400">
                  {run.status}
                </span>
              </div>
            ))
          ) : (
            <p className="text-xs text-neutral-500">Chưa có phiên thực thi nào.</p>
          )}
        </div>
      </div>
    </div>
  )
}
