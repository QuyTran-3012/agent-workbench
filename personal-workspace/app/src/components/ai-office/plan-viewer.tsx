"use client"

import * as React from "react"
import {
  FileText,
  CheckCircle,
  ChevronRight,
  ListTodo,
  ExternalLink,
  RefreshCw,
  Play,
} from "lucide-react"
import { ApprovalDialog } from "./approval-dialog"
import { ArtifactViewer } from "./artifact-viewer"

export interface PlanArtifactItem {
  id: string
  path: string
  type: string
  sha256: string
  version?: number
}

export interface PlanTaskItem {
  id: string
  key: string
  title: string
  phase: string
  assignedRole: string
  priority: string
  state: string
  version: number
  workflowId?: string | null
  requiresUi?: boolean | null
  touchesBackend?: boolean | null
  workflowReason?: string | null
  browserQaRequested?: boolean
  dependencies?: Array<{
    dependsOnTask: { id: string; key: string; title: string; state: string; merged?: boolean }
  }>
}

export interface PlanData {
  id: string
  requestId: string
  requestTitle?: string
  planVersion: number
  digest: string
  status: "draft" | "active" | "superseded"
  artifactDir?: string | null
  createdAt?: string
  artifacts?: PlanArtifactItem[]
  tasks?: PlanTaskItem[]
  approvals?: unknown[]
}

export interface PlanViewerProps {
  plans: PlanData[]
  activePlanId?: string
  onPlanApproved?: () => void
  onSelectTask?: (task: PlanTaskItem) => void
}

// Re-writing replaces the plan, so it is only offered before the plan is approved.
const REWRITABLE_STATES = new Set(["WAITING_APPROVAL"])

const FALLBACK_WORKFLOW_IDS = [
  "full-sdlc",
  "frontend-feature",
  "backend-feature",
  "small-change",
  "bugfix",
  "hotfix",
]

export async function updateTaskBrowserQa(taskId: string, checked: boolean) {
  const res = await fetch(`/api/ai-office/tasks/${taskId}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ browserQaRequested: checked }),
  })
  const json = await res.json()
  if (!res.ok || !json.ok) {
    throw new Error(json.error || "Không thể cập nhật cài đặt Browser QA")
  }
  return json.data as {
    id: string
    workflowId: string | null
    workflowReason: string | null
    browserQaRequested: boolean
  }
}

export function PlanViewer({
  plans,
  activePlanId,
  onPlanApproved,
  onSelectTask,
}: PlanViewerProps) {
  const [userSelectedPlanId, setUserSelectedPlanId] = React.useState<string | null>(null)
  const selectedPlanId = userSelectedPlanId ?? activePlanId ?? plans[0]?.id ?? ""
  const [isApprovalOpen, setIsApprovalOpen] = React.useState(false)
  const [activeArtifact, setActiveArtifact] = React.useState<
    (PlanArtifactItem & { content?: string; sizeBytes?: number }) | null
  >(null)
  const [isLoadingArtifact, setIsLoadingArtifact] = React.useState(false)
  const [isRewriting, setIsRewriting] = React.useState(false)
  const [rewriteError, setRewriteError] = React.useState<string | null>(null)
  const [availableWorkflows, setAvailableWorkflows] = React.useState<string[]>(FALLBACK_WORKFLOW_IDS)
  const [taskWorkflowOverrides, setTaskWorkflowOverrides] = React.useState<
    Record<string, { workflowId?: string; workflowReason?: string; browserQaRequested?: boolean }>
  >({})
  const [taskErrors, setTaskErrors] = React.useState<Record<string, string | null>>({})
  const [updatingTaskIds, setUpdatingTaskIds] = React.useState<Record<string, boolean>>({})

  const [runningPlanId, setRunningPlanId] = React.useState<string | null>(null)
  const [runAllMessage, setRunAllMessage] = React.useState("")
  const [liveTasks, setLiveTasks] = React.useState<{ planId: string; tasks: PlanTaskItem[] } | null>(null)
  const runAllController = React.useRef<AbortController | null>(null)

  React.useEffect(() => () => runAllController.current?.abort(), [])

  React.useEffect(() => {
    let ignore = false
    fetch("/api/ai-office/workflows")
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (!ignore && json?.ok && Array.isArray(json.data) && json.data.length > 0) {
          const ids = json.data
            .map((w: { id?: string }) => w?.id)
            .filter((id: unknown): id is string => typeof id === "string" && id.length > 0)
          if (ids.length > 0) {
            setAvailableWorkflows(ids)
          }
        }
      })
      .catch(() => {})
    return () => {
      ignore = true
    }
  }, [])

  const handleWorkflowChange = async (taskId: string, newWorkflowId: string) => {
    setTaskErrors((prev) => ({ ...prev, [taskId]: null }))
    setUpdatingTaskIds((prev) => ({ ...prev, [taskId]: true }))
    try {
      const res = await fetch(`/api/ai-office/tasks/${taskId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ workflowId: newWorkflowId }),
      })
      const json = await res.json()
      if (!res.ok || !json.ok) {
        throw new Error(json.error || "Không thể cập nhật quy trình")
      }
      setTaskWorkflowOverrides((prev) => ({
        ...prev,
        [taskId]: {
          ...prev[taskId],
          workflowId: json.data.workflowId,
          workflowReason: json.data.workflowReason,
        },
      }))
    } catch (err) {
      setTaskErrors((prev) => ({
        ...prev,
        [taskId]: err instanceof Error ? err.message : String(err),
      }))
    } finally {
      setUpdatingTaskIds((prev) => ({ ...prev, [taskId]: false }))
    }
  }

  const handleBrowserQaChange = async (taskId: string, checked: boolean) => {
    setTaskErrors((prev) => ({ ...prev, [taskId]: null }))
    setUpdatingTaskIds((prev) => ({ ...prev, [taskId]: true }))
    try {
      const data = await updateTaskBrowserQa(taskId, checked)
      setTaskWorkflowOverrides((prev) => ({
        ...prev,
        [taskId]: {
          ...prev[taskId],
          browserQaRequested: data.browserQaRequested,
        },
      }))
    } catch (err) {
      setTaskErrors((prev) => ({
        ...prev,
        [taskId]: err instanceof Error ? err.message : String(err),
      }))
    } finally {
      setUpdatingTaskIds((prev) => ({ ...prev, [taskId]: false }))
    }
  }

  const selectedPlan = plans.find((p) => p.id === selectedPlanId) || plans[0]
  const currentPlan = selectedPlan && liveTasks?.planId === selectedPlan.id
    ? { ...selectedPlan, tasks: liveTasks.tasks }
    : selectedPlan

  if (!currentPlan) {
    return (
      <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 p-8 text-center text-sm text-neutral-500">
        Chưa có kế hoạch nào được lập cho yêu cầu này.
      </div>
    )
  }

  const handleOpenArtifact = async (artifact: PlanArtifactItem) => {
    setIsLoadingArtifact(true)
    try {
      const res = await fetch(
        `/api/ai-office/plans/${currentPlan.id}/artifacts/${artifact.id}`
      )
      const json = await res.json()
      if (res.ok && json.ok) {
        setActiveArtifact(json.data)
      } else {
        setActiveArtifact({
          ...artifact,
          content: `// Không thể tải nội dung: ${json.error || "Unknown error"}`,
        })
      }
    } catch (err) {
      setActiveArtifact({
        ...artifact,
        content: `// Lỗi tải file: ${err instanceof Error ? err.message : String(err)}`,
      })
    } finally {
      setIsLoadingArtifact(false)
    }
  }

  const handleRewrite = async () => {
    if (!window.confirm("Viết lại plan? Plan hiện tại bị thay thế và các task phải duyệt lại.")) return
    setIsRewriting(true)
    setRewriteError(null)
    try {
      const res = await fetch(`/api/ai-office/requests/${currentPlan.requestId}/plan`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      })
      const json = await res.json()
      if (res.ok && json.ok) {
        onPlanApproved?.()
      } else {
        setRewriteError(json.error || "Không viết lại được plan")
      }
    } catch (err) {
      setRewriteError(err instanceof Error ? err.message : String(err))
    } finally {
      setIsRewriting(false)
    }
  }

  const handleRunAll = async () => {
    if (runAllController.current) return
    const planId = currentPlan.id
    const selectedIds = new Set(currentPlan.tasks?.filter((task) => task.state === "APPROVED").map((task) => task.id))
    if (!selectedIds.size) return

    const controller = new AbortController()
    runAllController.current = controller
    const { signal } = controller
    const rejected = new Map<string, string>()
    const started = new Set<string>()
    const activeStates = new Set(["QUEUED", "RUNNING", "VERIFYING", "REVIEWING", "PAUSE_REQUESTED", "CANCEL_REQUESTED"])
    setRunningPlanId(planId)
    setRunAllMessage("Đang chạy plan. Giữ tab này mở để tự khởi động các task tiếp theo.")

    try {
      while (!signal.aborted) {
        const response = await fetch(`/api/ai-office/plans/${planId}?runAll=1`, { signal, cache: "no-store" })
        const result = await response.json()
        if (!response.ok || !result.ok) throw new Error(result.error || "Không thể tải trạng thái plan.")
        if (result.data.status !== "active") throw new Error("Plan đang chạy đã được thay thế hoặc không còn hoạt động.")

        const tasks: PlanTaskItem[] = result.data.tasks
        setLiveTasks({ planId, tasks })
        const pending = tasks.filter((task) =>
          selectedIds.has(task.id) && task.state === "APPROVED" && !rejected.has(task.id)
        )
        let retry = false

        for (const task of pending) {
          if (signal.aborted) break
          if (task.dependencies?.some((dependency) =>
            dependency.dependsOnTask.state !== "COMPLETED" || !dependency.dependsOnTask.merged
          )) continue

          const start = await fetch(`/api/ai-office/tasks/${task.id}/start`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              expectedVersion: task.version,
              idempotencyKey: `plan-start-${task.id}-v${task.version}`,
            }),
            signal,
          })
          const payload = await start.json()
          if (start.ok && payload.ok) {
            started.add(task.id)
          } else if (payload.code === "ConcurrencyLimitExceededError") {
            retry = true
            break
          } else if (payload.code === "ConcurrencyVersionError") {
            retry = true
          } else {
            rejected.set(task.id, `${task.key}: ${payload.error || "Không thể Start"}`)
          }
        }

        const waiting = pending.filter((task) => !started.has(task.id) && !rejected.has(task.id))
        const active = tasks.some((task) => activeStates.has(task.state))
        const canUnblock = waiting.some((task) => task.dependencies?.some(({ dependsOnTask }) =>
          activeStates.has(dependsOnTask.state) ||
          (dependsOnTask.state === "COMPLETED" && !dependsOnTask.merged)
        ))
        if (!waiting.length || (!active && !retry && !canUnblock && !pending.some((task) => started.has(task.id)))) {
          const remaining = waiting.map((task) => task.key)
          setRunAllMessage([
            `Đã gửi Start cho ${started.size} task.`,
            remaining.length ? `Task còn chờ phụ thuộc hoàn tất và có trên nhánh nền: ${remaining.join(", ")}.` : "",
            ...rejected.values(),
          ].filter(Boolean).join(" "))
          break
        }

        setRunAllMessage(`Đã gửi Start cho ${started.size} task. Còn ${waiting.length} task chờ lượt, phụ thuộc hoặc merge. Giữ tab này mở để tiếp tục.`)
        await new Promise<void>((resolve) => {
          const finish = () => {
            clearTimeout(timer)
            signal.removeEventListener("abort", finish)
            resolve()
          }
          const timer = setTimeout(finish, 3000)
          signal.addEventListener("abort", finish, { once: true })
          if (signal.aborted) finish()
        })
      }
    } catch (error) {
      if (!signal.aborted) setRunAllMessage(error instanceof Error ? error.message : "Không thể chạy plan.")
    } finally {
      runAllController.current = null
      setRunningPlanId(null)
    }
  }

  const isApproved = currentPlan.tasks?.some((t) => t.state === "APPROVED")
  const canRewrite = (currentPlan.tasks ?? []).every((t) => REWRITABLE_STATES.has(t.state))

  return (
    <div className="space-y-6">
      {/* Plan picker: one dropdown for all plans */}
      {plans.length > 1 && (
        <select
          value={currentPlan.id}
          onChange={(e) => setUserSelectedPlanId(e.target.value)}
          aria-label="Chọn plan"
          disabled={runningPlanId !== null}
          className="w-full sm:w-80 text-sm rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 px-3 py-2 dark:[color-scheme:dark] [color-scheme:light]"
        >
          {plans.map((p) => (
            <option key={p.id} value={p.id}>
              {p.requestTitle ?? p.requestId.slice(0, 8)}
            </option>
          ))}
        </select>
      )}

      {/* Header: what this plan is for + actions */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 p-5 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 shadow-xs">
        <div className="min-w-0">
          <h2 className="text-base font-semibold text-neutral-900 dark:text-neutral-100 truncate">
            Plan: {currentPlan.requestTitle ?? `Yêu cầu ${currentPlan.requestId.slice(0, 8)}`}
          </h2>
          <p className="mt-1 text-xs text-neutral-500">
            {currentPlan.tasks?.length ?? 0} tác vụ
            {isApproved ? " • đã duyệt" : " • chờ duyệt"}
          </p>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          {canRewrite && (
            <button
              type="button"
              onClick={handleRewrite}
              disabled={isRewriting}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-neutral-300 dark:border-neutral-700 text-xs font-medium hover:bg-neutral-100 dark:hover:bg-neutral-800 disabled:opacity-50"
            >
              <RefreshCw className={`w-4 h-4 ${isRewriting ? "animate-spin" : ""}`} />
              Viết lại plan
            </button>
          )}

          <button
            type="button"
            onClick={() => setIsApprovalOpen(true)}
            disabled={!currentPlan.tasks?.length}
            className="disabled:opacity-50 inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-medium text-xs transition-colors shadow-xs"
          >
            <CheckCircle className="w-4 h-4" />
            {isApproved ? "Cập nhật phê duyệt" : "Phê duyệt kế hoạch"}
          </button>
          <button
            type="button"
            onClick={() => {
              if (runningPlanId) {
                runAllController.current?.abort()
                setRunAllMessage("Đã dừng gửi Start. Các task đã vào hàng đợi vẫn tiếp tục.")
              } else {
                void handleRunAll()
              }
            }}
            disabled={!runningPlanId && (!isApproved || currentPlan.status !== "active")}
            className="disabled:opacity-50 inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-medium text-xs"
          >
            <Play className="w-4 h-4" />
            {runningPlanId === currentPlan.id ? "Dừng Run All" : "Run All"}
          </button>
        </div>
      </div>

      {runAllMessage && <p role="status" className="text-xs text-neutral-600 dark:text-neutral-300">{runAllMessage}</p>}

      {rewriteError && (
        <p className="text-xs text-red-600 dark:text-red-400">{rewriteError}</p>
      )}

      {/* Tasks first: this is what the plan actually does */}
      <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-5 shadow-xs">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-neutral-500 mb-3 flex items-center gap-1.5">
          <ListTodo className="w-4 h-4" />
          Danh sách tác vụ ({currentPlan.tasks?.length ?? 0})
        </h3>

        <div className="divide-y divide-neutral-100 dark:divide-neutral-800">
          {currentPlan.tasks && currentPlan.tasks.length > 0 ? (
            currentPlan.tasks.map((rawTask) => {
              const override = taskWorkflowOverrides[rawTask.id]
              const task = override ? { ...rawTask, ...override } : rawTask
              const depKeys = task.dependencies
                ?.map((d) => d.dependsOnTask?.key)
                .filter(Boolean)
                .join(", ")

              const workflowOptions =
                task.workflowId && !availableWorkflows.includes(task.workflowId)
                  ? [task.workflowId, ...availableWorkflows]
                  : availableWorkflows

              return (
                <div
                  key={task.id}
                  onClick={() => onSelectTask?.(task)}
                  className="py-3 flex items-center justify-between hover:bg-neutral-50 dark:hover:bg-neutral-800/40 px-2 rounded-lg cursor-pointer transition-colors"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="font-mono text-xs font-semibold text-indigo-600 dark:text-indigo-400 shrink-0">
                      {task.key}
                    </span>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <p className="text-xs font-medium text-neutral-900 dark:text-neutral-100 truncate">
                          {task.title}
                        </p>
                        {(() => {
                          const scopeLabel =
                            task.requiresUi && task.touchesBackend
                              ? "UI + Backend"
                              : task.requiresUi
                                ? "UI"
                                : task.touchesBackend
                                  ? "Backend"
                                  : null
                          return scopeLabel ? (
                            <span className="text-[10px] px-1.5 py-0.5 rounded bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 font-medium shrink-0">
                              {scopeLabel}
                            </span>
                          ) : null
                        })()}
                      </div>
                      <p className="text-[10px] text-neutral-500">
                        {`Vai trò: ${task.assignedRole} • Giai đoạn: ${task.phase} • Ưu tiên: ${task.priority} • Quy trình: ${task.workflowId ?? "theo yêu cầu"}`}
                      </p>
                      {task.workflowReason && (
                        <p className="text-[10px] text-neutral-400 truncate">
                          {task.workflowReason}
                        </p>
                      )}
                      {depKeys ? (
                        <p className="text-[10px] text-neutral-400">
                          {`Phụ thuộc: ${depKeys}`}
                        </p>
                      ) : null}
                      {taskErrors[task.id] && (
                        <p className="text-[10px] text-red-600 dark:text-red-400">
                          {taskErrors[task.id]}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {task.state === "WAITING_APPROVAL" && (
                      <>
                        <label
                          className={`inline-flex items-center gap-1.5 text-xs select-none ${
                            !task.requiresUi || updatingTaskIds[task.id]
                              ? "opacity-50 cursor-not-allowed text-neutral-400"
                              : "cursor-pointer text-neutral-700 dark:text-neutral-300"
                          }`}
                          onClick={(e) => e.stopPropagation()}
                        >
                          <input
                            type="checkbox"
                            checked={Boolean(task.browserQaRequested)}
                            disabled={!task.requiresUi || updatingTaskIds[task.id]}
                            aria-label={`Chạy Browser QA cho ${task.key}`}
                            onChange={(e) => {
                              e.stopPropagation()
                              handleBrowserQaChange(task.id, e.target.checked)
                            }}
                            className="rounded border-neutral-300 dark:border-neutral-700 text-indigo-600 focus:ring-indigo-500 h-3.5 w-3.5"
                          />
                          <span>Chạy Browser QA</span>
                        </label>
                        <select
                          aria-label={`Chọn quy trình cho ${task.key}`}
                          value={task.workflowId ?? ""}
                          disabled={updatingTaskIds[task.id]}
                          onClick={(e) => e.stopPropagation()}
                          onChange={(e) => {
                            e.stopPropagation()
                            handleWorkflowChange(task.id, e.target.value)
                          }}
                          className="text-xs rounded border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-800 px-2 py-1 text-neutral-800 dark:text-neutral-200 dark:[color-scheme:dark] [color-scheme:light]"
                        >
                          {!task.workflowId && (
                            <option value="" disabled>
                              theo yêu cầu
                            </option>
                          )}
                          {workflowOptions.map((wId) => (
                            <option key={wId} value={wId}>
                              {wId}
                            </option>
                          ))}
                        </select>
                      </>
                    )}
                    <span
                      className={`text-[10px] px-2 py-0.5 rounded font-medium ${
                        task.state === "APPROVED"
                          ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300"
                          : task.state === "WAITING_APPROVAL"
                          ? "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300"
                          : task.state === "QUEUED" || task.state === "RUNNING"
                          ? "bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-300"
                          : "bg-neutral-100 text-neutral-600 dark:bg-neutral-800 dark:text-neutral-400"
                      }`}
                    >
                      {task.state}
                    </span>
                    <ChevronRight className="w-4 h-4 text-neutral-400" />
                  </div>
                </div>
              )
            })
          ) : (
            <p className="text-xs text-neutral-500 py-2">Kế hoạch chưa có tác vụ nào.</p>
          )}
        </div>
      </div>

      {/* Technical files, closed by default */}
      <details className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-5 shadow-xs">
        <summary className="cursor-pointer text-xs font-semibold uppercase tracking-wider text-neutral-500 flex items-center gap-1.5">
          <FileText className="w-4 h-4" />
          Tài liệu kỹ thuật ({currentPlan.artifacts?.length ?? 0})
        </summary>

        <p className="mt-3 text-[10px] text-neutral-400 font-mono break-all">
          Digest: {currentPlan.digest}
        </p>

        <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
          {currentPlan.artifacts && currentPlan.artifacts.length > 0 ? (
            currentPlan.artifacts.map((art) => {
              const name = art.path.split(/[/\\]/).pop() || art.path
              return (
                <button
                  key={art.id}
                  type="button"
                  onClick={() => handleOpenArtifact(art)}
                  disabled={isLoadingArtifact}
                  className="flex items-center justify-between p-3 rounded-lg border border-neutral-200 dark:border-neutral-800 hover:bg-neutral-50 dark:hover:bg-neutral-800/60 transition-colors text-left group"
                >
                  <div className="min-w-0 pr-2">
                    <p className="text-xs font-mono font-medium text-neutral-900 dark:text-neutral-100 truncate group-hover:text-indigo-600 dark:group-hover:text-indigo-400">
                      {name}
                    </p>
                    <p className="text-[10px] text-neutral-400 font-mono mt-0.5 truncate">
                      sha256: {art.sha256.slice(0, 8)}…
                    </p>
                  </div>
                  <ExternalLink className="w-3.5 h-3.5 text-neutral-400 group-hover:text-neutral-600 dark:group-hover:text-neutral-200 shrink-0" />
                </button>
              )
            })
          ) : (
            <p className="text-xs text-neutral-500 col-span-full">Chưa có tài liệu nào được liên kết.</p>
          )}
        </div>
      </details>

      {/* Active Artifact Viewer Drawer/Modal */}
      {activeArtifact && (
        <ArtifactViewer
          artifact={activeArtifact}
          onClose={() => setActiveArtifact(null)}
        />
      )}

      {/* Approval Dialog */}
      <ApprovalDialog
        isOpen={isApprovalOpen}
        onClose={() => setIsApprovalOpen(false)}
        plan={currentPlan}
        onApproved={() => {
          onPlanApproved?.()
        }}
      />
    </div>
  )
}
