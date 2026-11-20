"use client"

import * as React from "react"
import {
  FileText,
  CheckCircle,
  ChevronRight,
  ListTodo,
  ExternalLink,
  RefreshCw,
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
  dependencies?: Array<{
    dependsOnTask: { id: string; key: string; title: string; state: string }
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

  const currentPlan = plans.find((p) => p.id === selectedPlanId) || plans[0]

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
        </div>
      </div>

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
            currentPlan.tasks.map((task) => (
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
                    <p className="text-xs font-medium text-neutral-900 dark:text-neutral-100 truncate">
                      {task.title}
                    </p>
                    <p className="text-[10px] text-neutral-500">
                      Vai trò: {task.assignedRole} • Giai đoạn: {task.phase} • Ưu tiên: {task.priority}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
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
            ))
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
