"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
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
import { shortId } from "@/modules/ai-office/display-name"
import { computePlanProgress } from "@/modules/ai-office/plan-progress"
import type { PlanTaskItem } from "@/modules/ai-office/run-all-plan"
import {
  clearRunAllTasks,
  start as startRunAll,
  stop as stopRunAll,
  useRunAllState,
  useRunningPlanId,
} from "@/modules/ai-office/run-all-store"

export type { PlanTaskItem } from "@/modules/ai-office/run-all-plan"

export interface PlanArtifactItem {
  id: string
  path: string
  type: string
  sha256: string
  version?: number
}

export interface PlanData {
  id: string
  requestId: string
  requestTitle?: string
  planVersion: number
  runCount?: number
  digest: string
  status: "draft" | "active" | "superseded"
  artifactDir?: string | null
  createdAt?: string
  artifacts?: PlanArtifactItem[]
  tasks?: PlanTaskItem[]
  approved?: boolean
  approvals?: unknown[]
}

export interface PlanViewerLabels {
  browserQaError?: string
  workflowError?: string
  noPlan?: string
  artifactLoadError?: string
  artifactFetchError?: string
  rewriteConfirm?: string
  rewriteError?: string
  selectPlanAriaLabel?: string
  runCount?: string
  planPrefix?: string
  requestPrefix?: string
  taskCount?: string
  statusApproved?: string
  statusWaitingApproval?: string
  rewritePlan?: string
  designApproved?: string
  approveDesign?: string
  approved?: string
  updateApproval?: string
  approvePlan?: string
  stopRunAll?: string
  runAll?: string
  tasksHeading?: string
  taskMeta?: string
  onDemandWorkflow?: string
  dependencies?: string
  browserQaAriaLabel?: string
  runBrowserQa?: string
  selectWorkflowAriaLabel?: string
  emptyTasks?: string
  artifactsHeading?: string
  emptyArtifacts?: string
}

export interface PlanViewerProps {
  locale?: "vi" | "en"
  plans: PlanData[]
  activePlanId?: string
  labels?: PlanViewerLabels
  onSelectPlan?: (planId: string) => void
  onPlanApproved?: () => void
  onSelectTask?: (task: PlanTaskItem) => void
}

// Re-writing replaces the plan, so it is only offered before the plan is approved.
const REWRITABLE_STATES = new Set(["WAITING_APPROVAL"])

const FALLBACK_WORKFLOW_IDS = [
  "full-sdlc",
  "frontend-feature",
  "frontend-implementation",
  "backend-feature",
  "small-change",
  "bugfix",
  "hotfix",
]

export async function updateTaskBrowserQa(
  taskId: string,
  checked: boolean,
  errorFallback = "Không thể cập nhật cài đặt Browser QA"
) {
  const res = await fetch(`/api/ai-office/tasks/${taskId}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ browserQaRequested: checked }),
  })
  const json = await res.json()
  if (!res.ok || !json.ok) {
    throw new Error(json.error || errorFallback)
  }
  return json.data as {
    id: string
    workflowId: string | null
    workflowReason: string | null
    browserQaRequested: boolean
  }
}

export function PlanViewer({
  locale = "vi",
  plans,
  activePlanId,
  labels,
  onSelectPlan,
  onPlanApproved,
  onSelectTask,
}: PlanViewerProps) {
  const router = useRouter()
  const [uncontrolledPlanId, setUncontrolledPlanId] = React.useState<string | null>(null)
  const selectedPlanId = onSelectPlan
    ? (activePlanId ?? plans[0]?.id ?? "")
    : (uncontrolledPlanId ?? activePlanId ?? plans[0]?.id ?? "")
  const [isApprovalOpen, setIsApprovalOpen] = React.useState(false)
  const [isDesignApprovalOpen, setIsDesignApprovalOpen] = React.useState(false)
  const [designInfo, setDesignInfo] = React.useState<{ digest: string | null; approved: boolean } | null>(null)
  const [designReload, setDesignReload] = React.useState(0)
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

  const runningPlanId = useRunningPlanId()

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
        throw new Error(json.error || (labels?.workflowError ?? "Không thể cập nhật quy trình"))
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
      const data = await updateTaskBrowserQa(
        taskId,
        checked,
        labels?.browserQaError ?? "Không thể cập nhật cài đặt Browser QA"
      )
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
  const runAllState = useRunAllState(selectedPlan?.id)
  const currentPlan = selectedPlan && runAllState.tasks
    ? { ...selectedPlan, tasks: runAllState.tasks }
    : selectedPlan
  const runAllMessage = runAllState.message
  const effectivePlanId = selectedPlan?.id ?? ""

  // The design approval is a separate gate (UI tasks refuse to start without it): show where it stands for the selected plan.
  React.useEffect(() => {
    if (!effectivePlanId) return
    let active = true
    fetch(`/api/ai-office/designs/${encodeURIComponent(effectivePlanId)}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (active) setDesignInfo(json?.ok ? json.data : null)
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [effectivePlanId, designReload])

  if (!currentPlan) {
    return (
      <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 p-8 text-center text-sm text-neutral-500">
        {labels?.noPlan ?? "Chưa có kế hoạch nào được lập cho yêu cầu này."}
      </div>
    )
  }

  const notifyPlanUpdated = () => {
    clearRunAllTasks(currentPlan.id)
    if (onPlanApproved) {
      onPlanApproved()
    } else {
      router.refresh()
    }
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
          content: (labels?.artifactLoadError ?? "// Không thể tải nội dung: {error}").replace(
            "{error}",
            json.error || "Unknown error"
          ),
        })
      }
    } catch (err) {
      setActiveArtifact({
        ...artifact,
        content: (labels?.artifactFetchError ?? "// Lỗi tải file: {error}").replace(
          "{error}",
          err instanceof Error ? err.message : String(err)
        ),
      })
    } finally {
      setIsLoadingArtifact(false)
    }
  }

  const handleRewrite = async () => {
    if (
      !window.confirm(
        labels?.rewriteConfirm ??
          "Viết lại plan? Plan hiện tại bị thay thế và các task phải duyệt lại."
      )
    )
      return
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
        notifyPlanUpdated()
      } else {
        setRewriteError(json.error || (labels?.rewriteError ?? "Không viết lại được plan"))
      }
    } catch (err) {
      setRewriteError(err instanceof Error ? err.message : String(err))
    } finally {
      setIsRewriting(false)
    }
  }

  const handleRunAll = () => {
    if (runningPlanId) return
    const planId = currentPlan.id
    const selectedIds = new Set(currentPlan.tasks?.filter((task) => task.state === "APPROVED").map((task) => task.id))
    if (!selectedIds.size) return

    void startRunAll(planId, {
      selectedTaskIds: selectedIds,
    })
  }

  const hasApprovedTask = Boolean(currentPlan.tasks?.some((t) => t.state === "APPROVED"))
  const hasApprovalRecord =
    Boolean(currentPlan.approved) ||
    (Array.isArray(currentPlan.approvals) && currentPlan.approvals.length > 0)
  const isApproved = hasApprovalRecord || hasApprovedTask
  const canRewrite = (currentPlan.tasks ?? []).every((t) => REWRITABLE_STATES.has(t.state))

  return (
    <div className="space-y-6">
      {/* Plan picker: one dropdown for all plans */}
      {plans.length > 1 && (
        <select
          value={currentPlan.id}
          onChange={(e) => {
            const nextPlanId = e.target.value
            if (!onSelectPlan) {
              setUncontrolledPlanId(nextPlanId)
            }
            onSelectPlan?.(nextPlanId)
          }}
          aria-label={labels?.selectPlanAriaLabel ?? "Chọn plan"}
          disabled={runningPlanId !== null}
          className="w-full sm:w-80 text-sm rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 px-3 py-2 dark:[color-scheme:dark] [color-scheme:light]"
        >
          {plans.map((p) => {
            const progress = computePlanProgress({
              id: p.id,
              title: p.requestTitle ?? shortId(p.requestId),
              tasks: p.tasks ?? [],
            })
            return (
              <option key={p.id} value={p.id}>
                {p.requestTitle ?? shortId(p.requestId)}
                {typeof p.runCount === "number"
                  ? ` · ${(labels?.runCount ?? "{count} lần chạy").replace("{count}", String(p.runCount))}`
                  : ""}
                {` · ${progress.completed}/${progress.total}`}
              </option>
            )
          })}
        </select>
      )}

      {/* Header: what this plan is for + actions */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 p-5 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 shadow-xs">
        <div className="min-w-0">
          <h2 className="text-base font-semibold text-neutral-900 dark:text-neutral-100 truncate">
            {(labels?.planPrefix ?? "Plan: {title}").replace(
              "{title}",
              currentPlan.requestTitle ??
                (labels?.requestPrefix ?? "Yêu cầu {id}").replace(
                  "{id}",
                  shortId(currentPlan.requestId)
                )
            )}
          </h2>
          <p className="mt-1 text-xs text-neutral-500">
            v{currentPlan.planVersion} •{" "}
            {(labels?.taskCount ?? "{count} tác vụ").replace(
              "{count}",
              String(currentPlan.tasks?.length ?? 0)
            )}
            {typeof currentPlan.runCount === "number"
              ? ` • ${(labels?.runCount ?? "{count} lần chạy").replace("{count}", String(currentPlan.runCount))}`
              : ""}
            {isApproved
              ? ` • ${labels?.statusApproved ?? "đã duyệt"}`
              : ` • ${labels?.statusWaitingApproval ?? "chờ duyệt"}`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          {canRewrite && (
            <button
              type="button"
              onClick={handleRewrite}
              disabled={isRewriting}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-neutral-300 dark:border-neutral-700 text-xs font-medium hover:bg-neutral-100 dark:hover:bg-neutral-800 disabled:opacity-50"
            >
              <RefreshCw className={`w-4 h-4 ${isRewriting ? "animate-spin" : ""}`} />
              {labels?.rewritePlan ?? "Viết lại plan"}
            </button>
          )}

          {designInfo?.digest && (
            designInfo.approved ? (
              <span className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-emerald-300 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 text-xs font-medium">
                <CheckCircle className="w-4 h-4" />
                {labels?.designApproved ?? "Thiết kế đã duyệt"}
              </span>
            ) : (
              <button
                type="button"
                onClick={() => setIsDesignApprovalOpen(true)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-medium text-xs transition-colors shadow-xs"
              >
                <CheckCircle className="w-4 h-4" />
                {labels?.approveDesign ?? "Duyệt thiết kế"}
              </button>
            )
          )}
          {hasApprovalRecord ? (
            <span className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-emerald-300 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 text-xs font-medium">
              <CheckCircle className="w-4 h-4" />
              {labels?.approved ?? "Đã duyệt"}
            </span>
          ) : (
            <button
              type="button"
              onClick={() => setIsApprovalOpen(true)}
              disabled={!currentPlan.tasks?.length}
              className="disabled:opacity-50 inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-medium text-xs transition-colors shadow-xs"
            >
              <CheckCircle className="w-4 h-4" />
              {isApproved
                ? (labels?.updateApproval ?? "Cập nhật phê duyệt")
                : (labels?.approvePlan ?? "Phê duyệt kế hoạch")}
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              if (runningPlanId === currentPlan.id) {
                stopRunAll(currentPlan.id)
              } else {
                handleRunAll()
              }
            }}
            disabled={
              runningPlanId !== null
                ? runningPlanId !== currentPlan.id
                : !hasApprovedTask || currentPlan.status !== "active"
            }
            className="disabled:opacity-50 inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-medium text-xs"
          >
            <Play className="w-4 h-4" />
            {runningPlanId === currentPlan.id
              ? (labels?.stopRunAll ?? "Dừng Run All")
              : (labels?.runAll ?? "Run All")}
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
          {(labels?.tasksHeading ?? "Danh sách tác vụ ({count})").replace(
            "{count}",
            String(currentPlan.tasks?.length ?? 0)
          )}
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
                  className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 hover:bg-neutral-50 dark:hover:bg-neutral-800/40 px-2 rounded-lg cursor-pointer transition-colors"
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
                        {(
                          labels?.taskMeta ??
                          "Vai trò: {role} • Giai đoạn: {phase} • Ưu tiên: {priority} • Quy trình: {workflow}"
                        )
                          .replace("{role}", task.assignedRole)
                          .replace("{phase}", task.phase)
                          .replace("{priority}", task.priority)
                          .replace(
                            "{workflow}",
                            task.workflowId ?? (labels?.onDemandWorkflow ?? "theo yêu cầu")
                          )}
                      </p>
                      {task.workflowReason && (
                        <p className="text-[10px] text-neutral-400 truncate">
                          {task.workflowReason}
                        </p>
                      )}
                      {depKeys ? (
                        <p className="text-[10px] text-neutral-400">
                          {(labels?.dependencies ?? "Phụ thuộc: {keys}").replace("{keys}", depKeys)}
                        </p>
                      ) : null}
                      {taskErrors[task.id] && (
                        <p className="text-[10px] text-red-600 dark:text-red-400">
                          {taskErrors[task.id]}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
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
                            aria-label={(labels?.browserQaAriaLabel ?? "Chạy Browser QA cho {key}").replace(
                              "{key}",
                              task.key
                            )}
                            onChange={(e) => {
                              e.stopPropagation()
                              handleBrowserQaChange(task.id, e.target.checked)
                            }}
                            className="rounded border-neutral-300 dark:border-neutral-700 text-indigo-600 focus:ring-indigo-500 h-3.5 w-3.5"
                          />
                          <span>{labels?.runBrowserQa ?? "Chạy Browser QA"}</span>
                        </label>
                        <select
                          aria-label={(labels?.selectWorkflowAriaLabel ?? "Chọn quy trình cho {key}").replace(
                            "{key}",
                            task.key
                          )}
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
                              {labels?.onDemandWorkflow ?? "theo yêu cầu"}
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
            <p className="text-xs text-neutral-500 py-2">
              {labels?.emptyTasks ?? "Kế hoạch chưa có tác vụ nào."}
            </p>
          )}
        </div>
      </div>

      {/* Technical files, closed by default */}
      <details className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-5 shadow-xs">
        <summary className="cursor-pointer text-xs font-semibold uppercase tracking-wider text-neutral-500 flex items-center gap-1.5">
          <FileText className="w-4 h-4" />
          {(labels?.artifactsHeading ?? "Tài liệu kỹ thuật ({count})").replace(
            "{count}",
            String(currentPlan.artifacts?.length ?? 0)
          )}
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
            <p className="text-xs text-neutral-500 col-span-full">
              {labels?.emptyArtifacts ?? "Chưa có tài liệu nào được liên kết."}
            </p>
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

      {designInfo?.digest && (
        <ApprovalDialog
          locale={locale}
          isOpen={isDesignApprovalOpen}
          onClose={() => setIsDesignApprovalOpen(false)}
          scope="design"
          plan={{ id: currentPlan.id, planVersion: currentPlan.planVersion, digest: designInfo.digest }}
          onApproved={() => {
            setDesignReload((n) => n + 1)
            notifyPlanUpdated()
          }}
        />
      )}

      {/* Approval Dialog */}
      <ApprovalDialog
        locale={locale}
        isOpen={isApprovalOpen}
        onClose={() => setIsApprovalOpen(false)}
        plan={currentPlan}
        onApproved={() => {
          notifyPlanUpdated()
        }}
      />
    </div>
  )
}
