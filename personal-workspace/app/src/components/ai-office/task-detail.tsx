"use client"

import * as React from "react"
import {
  Play,
  RotateCcw,
  Pause,
  Ban,
  AlertCircle,
  CheckCircle2,
  Lock,
  GitBranch,
  Layers,
  Clock,
  ArrowLeft,
  ChevronDown,
  ChevronRight,
  ShieldCheck,
  FileText,
  Check,
  X,
} from "lucide-react"

import { isRetryableTaskState } from "@/modules/ai-office/state-machine"
import { groupHandoffs } from "@/modules/ai-office/handoff-group"
import { ArtifactViewer, type ArtifactViewerProps } from "./artifact-viewer"
import { InputRequestDialog } from "./input-request-dialog"
import { RunContextPanel, type RunContextPanelView } from "./run-context-panel"
import { dictionaries, type Locale } from "@/lib/i18n"

export interface ArtifactItem {
  id?: string
  path?: string
  type?: string
  sha256?: string
  content?: string
}

export interface HandoffItem {
  id: string
  fromRunId?: string
  fromRole: string
  toRole: string
  status: string
  validatedAt?: string | Date | null
  artifacts?: ArtifactItem[] | unknown
  claimedChecks?: Record<string, unknown> | unknown
  rejectionReason?: string
  reason?: string
}

export interface RuleLayerItem {
  layer?: string
  source?: string
  sha256?: string
  text?: string
}

export interface TaskRunItem {
  id: string
  attempt: number
  status: string
  startedAt?: string
  endedAt?: string
  profileSnapshot?: Record<string, unknown> | null
  policySnapshot?: {
    sha256?: string
    layers?: RuleLayerItem[]
  } | null
  agentRuns?: Array<unknown>
  handoffs?: HandoffItem[]
}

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
    workflowId?: string | null
    requiresUi?: boolean | null
    workflowReason?: string | null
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
    handoffs?: HandoffItem[]
    runs?: TaskRunItem[]
    contextView?: RunContextPanelView | null
  } | null
  onBack?: () => void
  onTaskUpdated?: () => void
  locale?: string
  defaultExpandedAll?: boolean
}

interface SnapshotProfileItem {
  role?: string
  permissions?: Record<string, unknown>
}

function extractPermissionsFromSnapshot(
  snapshot: unknown,
  assignedRole?: string
): Record<string, unknown> {
  if (!snapshot || typeof snapshot !== "object") return {}
  const s = snapshot as {
    profiles?: SnapshotProfileItem[]
    permissions?: Record<string, unknown>
    [key: string]: unknown
  }
  if (Array.isArray(s.profiles)) {
    const roleProfile = s.profiles.find((p) => p.role === assignedRole)
    if (roleProfile?.permissions && typeof roleProfile.permissions === "object") {
      return roleProfile.permissions
    }
    if (s.profiles[0]?.permissions && typeof s.profiles[0].permissions === "object") {
      return s.profiles[0].permissions
    }
  }
  if (s.permissions && typeof s.permissions === "object") {
    return s.permissions
  }
  if ("fs" in s || "network" in s || "git" in s || "deploy" in s) {
    return s as Record<string, unknown>
  }
  return {}
}

function extractRejectionReason(h: HandoffItem): string | null {
  if (h.status !== "rejected") return null
  const checks =
    h.claimedChecks && typeof h.claimedChecks === "object"
      ? (h.claimedChecks as Record<string, unknown>)
      : {}
  return (
    h.rejectionReason ||
    (typeof checks.rejectionReason === "string" ? checks.rejectionReason : null) ||
    (typeof checks.detail === "string" ? checks.detail : null) ||
    h.reason ||
    "Bị từ chối (Rejected)"
  )
}

function renderClaimedChecks(checks: unknown) {
  if (!checks || typeof checks !== "object") {
    return <span className="text-neutral-400 italic">—</span>
  }
  const entries = Object.entries(checks as Record<string, unknown>).filter(
    ([k]) => k !== "rejectionReason" && k !== "detail"
  )
  if (entries.length === 0) {
    return <span className="text-neutral-400 italic">—</span>
  }
  return (
    <div className="flex flex-wrap gap-1.5">
      {entries.map(([name, val]) => {
        const isPass = val === true || val === "pass" || val === "passed"
        const isFail = val === false || val === "fail" || val === "failed"
        return (
          <span
            key={name}
            className={`inline-flex items-center gap-1 text-[10px] font-mono px-1.5 py-0.5 rounded border ${
              isPass
                ? "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300"
                : isFail
                ? "border-red-200 bg-red-50 text-red-800 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300"
                : "border-neutral-200 bg-neutral-50 text-neutral-700 dark:border-neutral-800 dark:bg-neutral-800/40 dark:text-neutral-300"
            }`}
          >
            {isPass && <Check className="w-3 h-3 text-emerald-500 shrink-0" />}
            {isFail && <X className="w-3 h-3 text-red-500 shrink-0" />}
            <span>{name}</span>
          </span>
        )
      })}
    </div>
  )
}

function renderPermissions(snapshot: unknown, assignedRole: string, emptyText: string) {
  const perms = extractPermissionsFromSnapshot(snapshot, assignedRole)
  const entries = Object.entries(perms)
  if (entries.length === 0) {
    return <span className="text-xs text-neutral-400 italic">{emptyText}</span>
  }
  return entries.map(([key, val]) => {
    const valStr = typeof val === "boolean" ? (val ? "true" : "false") : String(val ?? "")
    return (
      <span
        key={key}
        className="inline-flex items-center text-[10px] font-mono px-2 py-0.5 rounded border border-neutral-200 dark:border-neutral-800 bg-neutral-100 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300"
      >
        {key}: {valStr}
      </span>
    )
  })
}

function renderRulesSnapshot(
  run: TaskRunItem,
  expandedRuleLayers: Record<string, boolean>,
  onToggleLayer: (runId: string, layerIdx: number) => void,
  loadingPolicyRunId: string | null,
  t: (typeof dictionaries)["vi"]["aiOffice"]["taskDetail"]
) {
  const layers = run.policySnapshot?.layers || []
  if (layers.length === 0) {
    return (
      <div className="p-3 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900">
        <p className="text-xs text-neutral-500 italic">{t.noRules}</p>
      </div>
    )
  }

  return (
    <div className="rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 overflow-hidden">
      <div className="divide-y divide-neutral-200 dark:divide-neutral-800">
        {layers.map((layer, idx) => {
          const layerKey = `${run.id}-${idx}`
          const isExpanded = !!expandedRuleLayers[layerKey]
          const shaShort = layer.sha256 ? layer.sha256.slice(0, 8) : "—"

          return (
            <div
              key={layerKey}
              className="p-3 hover:bg-neutral-50/50 dark:hover:bg-neutral-800/20 transition-colors"
            >
              <div
                className="flex items-center justify-between cursor-pointer select-none"
                onClick={() => onToggleLayer(run.id, idx)}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span className="text-neutral-400">
                    {isExpanded ? (
                      <ChevronDown className="w-3.5 h-3.5" />
                    ) : (
                      <ChevronRight className="w-3.5 h-3.5" />
                    )}
                  </span>
                  <span className="font-mono text-xs font-semibold text-neutral-900 dark:text-neutral-100">
                    {layer.source || `Layer ${idx + 1}`}
                  </span>
                  {layer.layer && (
                    <span className="text-[10px] px-1.5 py-0.2 rounded bg-neutral-100 dark:bg-neutral-800 text-neutral-600 dark:text-neutral-400 font-medium uppercase tracking-wider">
                      {layer.layer}
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  <code className="text-[11px] font-mono bg-neutral-100 dark:bg-neutral-800 px-1.5 py-0.5 rounded text-neutral-600 dark:text-neutral-400">
                    {shaShort}
                  </code>
                  <span className="text-xs text-indigo-600 dark:text-indigo-400 hover:underline">
                    {isExpanded ? t.hideContent : t.viewContent}
                  </span>
                </div>
              </div>

              {isExpanded && (
                <div className="mt-2.5">
                  <pre className="p-3 rounded-lg bg-neutral-950/5 dark:bg-neutral-950/40 text-xs font-mono text-neutral-800 dark:text-neutral-200 overflow-x-auto whitespace-pre-wrap leading-relaxed max-h-60 overflow-y-auto border border-neutral-200 dark:border-neutral-800">
                    {layer.text ||
                      (loadingPolicyRunId === run.id ? t.loadingPolicy : t.emptyPolicyContent)}
                  </pre>
                </div>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}

export function TaskDetail({
  task,
  onBack,
  onTaskUpdated,
  locale = "vi",
  defaultExpandedAll = false,
}: TaskDetailProps) {
  const t = dictionaries[(locale as Locale) ?? "vi"].aiOffice.taskDetail

  const [fetchedTask, setFetchedTask] = React.useState<Partial<
    NonNullable<TaskDetailProps["task"]>
  > | null>(null)

  const taskData = React.useMemo(() => {
    if (!task) return null
    return fetchedTask ? { ...task, ...fetchedTask } : task
  }, [task, fetchedTask])

  const taskId = task?.id
  const hasContextView = Boolean(task?.contextView)
  React.useEffect(() => {
    if (!taskId || hasContextView) return
    let cancelled = false
    fetch(`/api/ai-office/tasks/${taskId}`)
      .then((res) => res.json())
      .then((json) => {
        if (!cancelled && json?.ok && json.data?.contextView) {
          setFetchedTask((prev) => ({ ...prev, contextView: json.data.contextView }))
        }
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [taskId, hasContextView])

  const [isActionLoading, setIsActionLoading] = React.useState(false)
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null)
  const [successMessage, setSuccessMessage] = React.useState<string | null>(null)

  const [expandedRuns, setExpandedRuns] = React.useState<Record<string, boolean>>(() => {
    if (!defaultExpandedAll || !task?.runs) return {}
    return Object.fromEntries(task.runs.map((r) => [r.id, true]))
  })
  const [expandedRuleLayers, setExpandedRuleLayers] = React.useState<Record<string, boolean>>(() => {
    if (!defaultExpandedAll || !task?.runs) return {}
    const initial: Record<string, boolean> = {}
    task.runs.forEach((r) => {
      r.policySnapshot?.layers?.forEach((_, idx) => {
        initial[`${r.id}-${idx}`] = true
      })
    })
    return initial
  })
  const [expandedHandoffPairs, setExpandedHandoffPairs] = React.useState<Record<string, boolean>>({})
  const toggleHandoffPair = (runId: string, pairKey: string) => {
    const k = `${runId}:${pairKey}`
    setExpandedHandoffPairs((prev) => ({
      ...prev,
      [k]: !(defaultExpandedAll ? (prev[k] ?? true) : prev[k]),
    }))
  }
  const [selectedArtifact, setSelectedArtifact] = React.useState<
    ArtifactViewerProps["artifact"] | null
  >(null)
  const [loadingPolicyRunId, setLoadingPolicyRunId] = React.useState<string | null>(null)

  const [hasOpenInputRequest, setHasOpenInputRequest] = React.useState<boolean | null>(null)
  const [isInputDialogOpen, setIsInputDialogOpen] = React.useState(false)
  const [decision, setDecision] = React.useState<{
    findings: { title: string; problem: string; fix: string }[]
    scopeFiles: string[]
  } | null>(null)
  React.useEffect(() => {
    if (!task?.id || task.state !== "NEEDS_INPUT") return
    let active = true
    fetch(`/api/ai-office/tasks/${task.id}/input-request`)
      .then((res) => {
        if (!active) return false
        if (res.ok) {
          setHasOpenInputRequest(true)
          setDecision(null)
          return true
        }
        setHasOpenInputRequest(false)
        return false
      })
      .then((hasInput) => {
        if (!active || hasInput) return null
        return fetch(`/api/ai-office/tasks/${task.id}/decision`)
          .then((res) => (res.ok ? res.json() : null))
          .then((json) => active && setDecision(json?.ok ? json.data : null))
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [task?.id, task?.state, task?.version])


  // Fetch full details if handoffs or snapshots are absent
  React.useEffect(() => {
    if (!task?.id) return
    let active = true
    fetch(`/api/ai-office/tasks/${task.id}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (active && json?.ok && json.data) {
          setFetchedTask(json.data)
        }
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [task?.id])

  if (!taskData) return null

  const hasIncompleteDependencies = taskData.dependencies?.some(
    (d) => d.dependsOnTask.state !== "COMPLETED"
  )

  const handleApproveDecision = async () => {
    setIsActionLoading(true)
    setErrorMessage(null)
    try {
      const res = await fetch(`/api/ai-office/tasks/${taskData.id}/decision`, { method: "POST" })
      const json = await res.json()
      if (!res.ok || !json.ok) throw new Error(json.error || "Không thể lưu quyết định")
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : String(err))
      setIsActionLoading(false)
      return
    }
    setIsActionLoading(false)
    await handleStart(true)
  }

  const handleStart = async (retry = false) => {
    setIsActionLoading(true)
    setErrorMessage(null)
    setSuccessMessage(null)

    try {
      const idempotencyKey = `${retry ? "retry" : "start"}-${taskData.id}-v${taskData.version}-${Date.now()}`
      const res = await fetch(`/api/ai-office/tasks/${taskData.id}/start`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          expectedVersion: taskData.version,
          idempotencyKey,
          ...(retry ? { retry: true } : {}),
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
      const res = await fetch(`/api/ai-office/tasks/${taskData.id}/pause`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ expectedVersion: taskData.version }),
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
      const res = await fetch(`/api/ai-office/tasks/${taskData.id}/resume`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ expectedVersion: taskData.version }),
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
      const res = await fetch(`/api/ai-office/tasks/${taskData.id}/cancel`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ expectedVersion: taskData.version }),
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

  const toggleRun = (runId: string) => {
    setExpandedRuns((prev) => ({ ...prev, [runId]: !prev[runId] }))
  }

  const toggleRuleLayer = async (runId: string, layerIdx: number) => {
    const layerKey = `${runId}-${layerIdx}`
    const nextExpanded = !expandedRuleLayers[layerKey]
    setExpandedRuleLayers((prev) => ({ ...prev, [layerKey]: nextExpanded }))

    const run = taskData?.runs?.find((r) => r.id === runId)
    const layer = run?.policySnapshot?.layers?.[layerIdx]
    if (nextExpanded && !layer?.text && !loadingPolicyRunId && taskData?.id) {
      setLoadingPolicyRunId(runId)
      try {
        const res = await fetch(`/api/ai-office/tasks/${taskData.id}?include=policy`)
        const json = await res.json()
        if (res.ok && json.ok && json.data?.runs) {
          setFetchedTask((prev) => ({
            ...prev,
            runs: json.data.runs,
          }))
        }
      } catch {
        // ignore
      } finally {
        setLoadingPolicyRunId(null)
      }
    }
  }

  const isApproved = taskData.state === "APPROVED"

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
                {taskData.key}
              </span>
              <span
                className={`text-xs px-2.5 py-0.5 rounded-full font-medium ${
                  taskData.state === "APPROVED"
                    ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300"
                    : taskData.state === "WAITING_APPROVAL"
                    ? "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300"
                    : taskData.state === "QUEUED" || taskData.state === "RUNNING"
                    ? "bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-300"
                    : taskData.state === "BLOCKED"
                    ? "bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300"
                    : "bg-neutral-100 text-neutral-600 dark:bg-neutral-800 dark:text-neutral-400"
                }`}
              >
                {taskData.state}
              </span>
              <span className="text-xs text-neutral-400 font-mono">v{taskData.version}</span>
            </div>

            <h1 className="text-lg font-semibold text-neutral-900 dark:text-neutral-100 mt-2">
              {taskData.title}
            </h1>

            {taskData.workflowReason && (
              <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-1 truncate">
                {taskData.workflowReason}
              </p>
            )}

            <div className="flex flex-wrap items-center gap-4 text-xs text-neutral-500 mt-3">
              <span className="flex items-center gap-1">
                <Layers className="w-3.5 h-3.5" />
                Giai đoạn: <strong>{taskData.phase}</strong>
              </span>
              <span>
                Vai trò: <strong>{taskData.assignedRole}</strong>
              </span>
              <span>
                Ưu tiên: <strong>{taskData.priority}</strong>
              </span>
              {taskData.plan && (
                <span>
                  Kế hoạch: <strong>v{taskData.plan.planVersion}</strong>
                </span>
              )}
              {(taskData.workflowId ?? taskData.plan?.request?.workflowId) && (
                <span>
                  Quy trình:{" "}
                  <strong>
                    {taskData.workflowId ?? taskData.plan?.request?.workflowId}
                  </strong>
                </span>
              )}
              {(taskData.requiresUi ?? taskData.plan?.request?.requiresUi) && (
                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 font-medium">
                  Requires UI
                </span>
              )}
            </div>
          </div>

          {/* Action Buttons */}
          <div className="flex flex-wrap items-center gap-2">
            {taskData.state === "APPROVED" && (
              <button
                type="button"
                onClick={() => void handleStart()}
                disabled={isActionLoading}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-medium text-xs transition-colors shadow-xs disabled:opacity-50"
              >
                <Play className="w-3.5 h-3.5 fill-current" />
                Bắt đầu thực thi (Start)
              </button>
            )}

            {isRetryableTaskState(taskData.state) && (
              <button
                type="button"
                onClick={() => void handleStart(true)}
                disabled={isActionLoading}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-medium text-xs transition-colors disabled:opacity-50"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                {taskData.state === "CANCELLED" ? "Khôi phục và chạy lại" : "Chạy lại (Retry)"}
              </button>
            )}

            {taskData.state === "RUNNING" && (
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

            {taskData.state === "PAUSED" && (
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

            {taskData.state === "WAITING_APPROVAL" && (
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

      {taskData.state === "NEEDS_INPUT" && hasOpenInputRequest !== false && (
        <div className="rounded-lg border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/30 p-3 text-xs flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="font-semibold text-amber-800 dark:text-amber-200">Cần bạn xử lý</p>
            <p className="text-amber-700 dark:text-amber-300">
              Tác vụ đang chờ bạn cung cấp thông tin hoặc phê duyệt để chạy tiếp.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setIsInputDialogOpen(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-medium text-xs"
          >
            Xem cần làm gì
          </button>
        </div>
      )}

      {hasOpenInputRequest === false && decision && taskData.state === "NEEDS_INPUT" && (
        <div className="rounded-lg border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/30 p-3 text-xs space-y-2">
          <p className="font-semibold text-amber-800 dark:text-amber-200">Cần bạn quyết định</p>
          {decision.findings.map((f, i) => (
            <div key={i} className="space-y-0.5">
              <p className="font-medium">{f.title}</p>
              <p>{f.problem}</p>
              <p className="text-muted-foreground">Cách sửa: {f.fix}</p>
            </div>
          ))}
          {decision.scopeFiles.length > 0 && (
            <p>
              Duyệt nghĩa là cho phép agent sửa thêm: <code>{decision.scopeFiles.join(", ")}</code>, rồi chạy lại.
            </p>
          )}
          {decision.scopeFiles.length > 0 && (
            <button
              type="button"
              onClick={() => void handleApproveDecision()}
              disabled={isActionLoading}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-medium text-xs disabled:opacity-50"
            >
              Duyệt và chạy lại
            </button>
          )}
        </div>
      )}

      <InputRequestDialog
        taskId={taskData.id}
        open={isInputDialogOpen}
        onOpenChange={setIsInputDialogOpen}
        onResolved={onTaskUpdated}
      />

      <RunContextPanel view={taskData.contextView ?? null} text={t.runContext} />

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
              Một hoặc nhiều tác vụ phụ thuộc chưa hoàn tất. Bấm Start sẽ đưa tác vụ vào trạng thái{" "}
              <strong>BLOCKED</strong> theo đúng thiết kế fail-closed.
            </span>
          </div>
        )}

        <div className="space-y-2">
          {taskData.dependencies && taskData.dependencies.length > 0 ? (
            taskData.dependencies.map((dep) => (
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
          {t.runsHistory}
        </h3>

        <div className="space-y-3">
          {taskData.runs && taskData.runs.length > 0 ? (
            taskData.runs.map((run) => {
              const isRunExpanded = !!expandedRuns[run.id]
              const runHandoffs =
                run.handoffs ??
                (taskData.handoffs?.filter(
                  (h) => h.fromRunId === run.id || (!h.fromRunId && taskData.runs?.length === 1)
                ) || [])

              return (
                <div
                  key={run.id}
                  className="rounded-lg border border-neutral-200 dark:border-neutral-800 overflow-hidden"
                >
                  {/* Run Header (Clickable for expansion) */}
                  <div
                    onClick={() => toggleRun(run.id)}
                    className="flex items-center justify-between p-3 bg-neutral-50/70 dark:bg-neutral-800/40 hover:bg-neutral-100/60 dark:hover:bg-neutral-800/60 cursor-pointer transition-colors text-xs font-mono"
                  >
                    <div className="flex items-center gap-2">
                      <span className="text-neutral-400">
                        {isRunExpanded ? (
                          <ChevronDown className="w-4 h-4" />
                        ) : (
                          <ChevronRight className="w-4 h-4" />
                        )}
                      </span>
                      <span className="font-semibold text-neutral-900 dark:text-neutral-100">
                        {t.runAttempt}
                        {run.attempt}
                      </span>
                      <span className="text-neutral-500 ml-2">ID: {run.id.slice(0, 10)}…</span>
                    </div>

                    <div className="flex items-center gap-3">
                      <span className="px-2 py-0.5 rounded bg-neutral-200 dark:bg-neutral-700 text-neutral-700 dark:text-neutral-300 font-semibold uppercase text-[10px]">
                        {run.status}
                      </span>
                    </div>
                  </div>

                  {/* Expandable Run Section */}
                  {isRunExpanded && (
                    <div className="p-4 border-t border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900/50 space-y-5">
                      {/* (a) Handoffs table */}
                      <div>
                        <div className="flex items-center justify-between mb-2">
                          <h4 className="text-xs font-semibold text-neutral-900 dark:text-neutral-100 flex items-center gap-1.5 uppercase tracking-wider">
                            <GitBranch className="w-3.5 h-3.5 text-indigo-500" />
                            {t.handoffsTitle}
                          </h4>
                          <span className="text-[11px] text-neutral-500 font-mono">
                            {runHandoffs.length}
                          </span>
                        </div>

                        {runHandoffs.length > 0 ? (
                          <div className="overflow-x-auto rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900">
                            <table className="w-full text-left text-xs border-collapse">
                              <thead>
                                <tr className="border-b bg-neutral-50 dark:bg-neutral-800/50 text-[11px] text-neutral-500 uppercase tracking-wider">
                                  <th className="py-2.5 px-3 font-semibold">
                                    {t.fromRole} &rarr; {t.toRole}
                                  </th>
                                  <th className="py-2.5 px-3 font-semibold">{t.status}</th>
                                  <th className="py-2.5 px-3 font-semibold">{t.validatedAt}</th>
                                  <th className="py-2.5 px-3 font-semibold">{t.artifacts}</th>
                                  <th className="py-2.5 px-3 font-semibold">{t.claimedChecks}</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-neutral-200 dark:divide-neutral-800 font-sans">
                                {groupHandoffs(runHandoffs).flatMap((group) => {
                                  const pairStateKey = `${run.id}:${group.key}`
                                  const isPairExpanded = defaultExpandedAll
                                    ? (expandedHandoffPairs[pairStateKey] ?? true)
                                    : Boolean(expandedHandoffPairs[pairStateKey])
                                  const hasOlder = group.older.length > 0

                                  const renderRow = (h: HandoffItem, isOlderRow: boolean) => {
                                    const isRejected = h.status === "rejected"
                                    const rejectionReason = extractRejectionReason(h)
                                    const artifactsList = Array.isArray(h.artifacts)
                                      ? (h.artifacts as ArtifactItem[])
                                      : []
                                    const rowHighlight = isRejected
                                      ? "bg-red-50/70 text-red-900 dark:bg-red-950/30 dark:text-red-200 hover:bg-red-100/60 dark:hover:bg-red-950/50"
                                      : isOlderRow
                                      ? "bg-neutral-50/70 dark:bg-neutral-800/20 hover:bg-neutral-100/60 dark:hover:bg-neutral-800/40"
                                      : "hover:bg-neutral-50/60 dark:hover:bg-neutral-800/30"

                                    return (
                                      <tr
                                        key={h.id}
                                        data-testid={isOlderRow ? `handoff-older-row-${h.id}` : `handoff-row-${group.key}`}
                                        className={`align-top transition-colors ${rowHighlight}`}
                                      >
                                        <td className={`py-2.5 px-3 font-mono font-medium whitespace-nowrap ${isOlderRow ? "pl-7 text-neutral-500" : ""}`}>
                                          <div className="flex items-center gap-1.5">
                                            {!isOlderRow && hasOlder && (
                                              <button
                                                type="button"
                                                aria-expanded={isPairExpanded}
                                                data-testid={`handoff-toggle-${group.key}`}
                                                onClick={() => toggleHandoffPair(run.id, group.key)}
                                                className="inline-flex items-center gap-1 rounded px-1 py-0.5 text-[10px] font-semibold bg-neutral-200/80 text-neutral-700 hover:bg-neutral-300 dark:bg-neutral-800 dark:text-neutral-300 dark:hover:bg-neutral-700"
                                              >
                                                {isPairExpanded ? (
                                                  <ChevronDown className="w-3 h-3" />
                                                ) : (
                                                  <ChevronRight className="w-3 h-3" />
                                                )}
                                                <span>{`×${group.totalCount}`}</span>
                                              </button>
                                            )}
                                            <span className={isRejected && !isOlderRow ? "text-red-700 dark:text-red-300" : ""}>
                                              {h.fromRole}
                                            </span>
                                            <span className="text-neutral-400">&rarr;</span>
                                            <span
                                              className={
                                                isRejected && !isOlderRow
                                                  ? "text-red-700 dark:text-red-300"
                                                  : "text-indigo-600 dark:text-indigo-400"
                                              }
                                            >
                                              {h.toRole}
                                            </span>
                                          </div>
                                        </td>
                                        <td className="py-2.5 px-3 whitespace-nowrap">
                                          <span
                                            className={`inline-flex items-center px-2 py-0.5 rounded text-[10px] font-semibold uppercase tracking-wider ${
                                              h.status === "accepted"
                                                ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300"
                                                : h.status === "rejected"
                                                ? "bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300"
                                                : "bg-neutral-100 text-neutral-700 dark:bg-neutral-800 dark:text-neutral-300"
                                            }`}
                                          >
                                            {h.status}
                                          </span>
                                          {isRejected && rejectionReason && (
                                            <div className="mt-1 text-[11px] font-mono text-red-600 dark:text-red-400 flex items-start gap-1">
                                              <AlertCircle className="w-3 h-3 shrink-0 mt-0.5" />
                                              <span>
                                                {t.rejectionReason}: {rejectionReason}
                                              </span>
                                            </div>
                                          )}
                                        </td>
                                        <td className="py-2.5 px-3 text-neutral-500 whitespace-nowrap font-mono text-[11px]">
                                          {h.validatedAt
                                            ? new Date(h.validatedAt).toLocaleString(
                                                locale === "en" ? "en-US" : "vi-VN"
                                              )
                                            : "—"}
                                        </td>
                                        <td className="py-2.5 px-3">
                                          {artifactsList.length > 0 ? (
                                            <div className="flex flex-wrap gap-1.5">
                                              {artifactsList.map((art, aIdx) => {
                                                const name =
                                                  art.path?.split(/[/\\]/).pop() ||
                                                  art.path ||
                                                  `artifact-${aIdx}`
                                                const shaShort = art.sha256
                                                  ? art.sha256.slice(0, 8)
                                                  : ""
                                                return (
                                                  <button
                                                    key={`${h.id}-art-${aIdx}`}
                                                    type="button"
                                                    onClick={() =>
                                                      setSelectedArtifact({
                                                        path: art.path || name,
                                                        type: art.type || "file",
                                                        sha256: art.sha256 || "",
                                                        content: art.content,
                                                      })
                                                    }
                                                    className="inline-flex items-center gap-1 px-2 py-1 rounded bg-neutral-100 dark:bg-neutral-800 hover:bg-neutral-200 dark:hover:bg-neutral-700 text-[11px] font-mono text-neutral-700 dark:text-neutral-300 transition-colors"
                                                  >
                                                    <FileText className="w-3 h-3 text-neutral-500" />
                                                    <span className="underline decoration-dotted">
                                                      {name}
                                                    </span>
                                                    {shaShort && (
                                                      <span className="text-[10px] text-neutral-400">
                                                        ({shaShort})
                                                      </span>
                                                    )}
                                                  </button>
                                                )
                                              })}
                                            </div>
                                          ) : (
                                            <span className="text-neutral-400 italic">—</span>
                                          )}
                                        </td>
                                        <td className="py-2.5 px-3">
                                          {renderClaimedChecks(h.claimedChecks)}
                                        </td>
                                      </tr>
                                    )
                                  }

                                  const rows = [renderRow(group.latest, false)]
                                  if (hasOlder && isPairExpanded) {
                                    for (const olderItem of group.older) {
                                      rows.push(renderRow(olderItem, true))
                                    }
                                  }
                                  return rows
                                })}
                              </tbody>
                            </table>
                          </div>
                        ) : (
                          <p className="text-xs text-neutral-500 italic p-3 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900">
                            {t.noHandoffs}
                          </p>
                        )}
                      </div>

                      {/* (b) Permissions snapshot */}
                      <div>
                        <h4 className="text-xs font-semibold text-neutral-900 dark:text-neutral-100 mb-2 flex items-center gap-1.5 uppercase tracking-wider">
                          <ShieldCheck className="w-3.5 h-3.5 text-indigo-500" />
                          {t.permissionsTitle}
                        </h4>
                        <div className="p-3 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900">
                          <div className="flex flex-wrap gap-1.5">
                            {renderPermissions(
                              run.profileSnapshot,
                              taskData.assignedRole,
                              t.noPermissions
                            )}
                          </div>
                        </div>
                      </div>

                      {/* (c) Rules from policySnapshot */}
                      <div>
                        <h4 className="text-xs font-semibold text-neutral-900 dark:text-neutral-100 mb-2 flex items-center gap-1.5 uppercase tracking-wider">
                          <Layers className="w-3.5 h-3.5 text-indigo-500" />
                          {t.rulesTitle}
                        </h4>
                        {renderRulesSnapshot(
                          run,
                          expandedRuleLayers,
                          toggleRuleLayer,
                          loadingPolicyRunId,
                          t
                        )}
                      </div>
                    </div>
                  )}
                </div>
              )
            })
          ) : (
            <p className="text-xs text-neutral-500">{t.noRuns}</p>
          )}
        </div>
      </div>

      {/* Artifact Viewer Modal */}
      {selectedArtifact && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs">
          <div className="w-full max-w-3xl">
            <ArtifactViewer
              artifact={selectedArtifact}
              onClose={() => setSelectedArtifact(null)}
            />
          </div>
        </div>
      )}
    </div>
  )
}
