"use client"

import * as React from "react"
import { Sparkles, AlertCircle, CheckCircle2, ArrowRight } from "lucide-react"

export interface ProjectOption {
  id: string
  key: string
  name: string
}

export interface WorkflowOption {
  id: string
  version?: number
  stages?: Array<{ id: string; role?: string; gate?: string }>
}

export interface IntakeRequestData {
  id: string
  title: string
  state: string
  [key: string]: unknown
}

export interface IntakePlanResult {
  planId: string
  requestId: string
  planVersion: number
  digest: string
  artifacts: Record<string, { path: string; sha256: string }>
  createdTasks: Array<{ id: string; key: string; title: string }>
}

export interface IntakeFormProps {
  projects: ProjectOption[]
  workflows?: WorkflowOption[]
  onRequestCreated?: (request: IntakeRequestData) => void
  onPlanGenerated?: (plan: IntakePlanResult) => void
}

function formatWorkflowLabel(id: string): string {
  switch (id) {
    case "full-sdlc":
      return "Full SDLC (requirements → plan → arch → dev → verify → review)"
    case "frontend-feature":
      return "Frontend Feature (design + dev + verify)"
    case "backend-feature":
      return "Backend Feature (arch + dev + security + verify)"
    case "small-change":
      return "Small Change (plan → dev → verify, no design)"
    case "bugfix":
      return "Bugfix (triage → fix → verify)"
    case "hotfix":
      return "Hotfix (quick fix → deploy)"
    default:
      return id
  }
}

export function IntakeForm({
  projects,
  workflows: initialWorkflows,
  onRequestCreated,
}: IntakeFormProps) {
  const [projectId, setProjectId] = React.useState(projects[0]?.id ?? "")
  const [title, setTitle] = React.useState("")
  const [body, setBody] = React.useState("")
  const [workflowId, setWorkflowId] = React.useState("full-sdlc")
  const [requiresUi, setRequiresUi] = React.useState(false)
  const [availableWorkflows, setAvailableWorkflows] = React.useState<WorkflowOption[]>(
    initialWorkflows ?? [
      { id: "full-sdlc" },
      { id: "frontend-feature" },
      { id: "backend-feature" },
      { id: "small-change" },
      { id: "bugfix" },
      { id: "hotfix" },
    ]
  )

  React.useEffect(() => {
    let ignore = false
    fetch("/api/ai-office/workflows")
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (!ignore && json?.ok && Array.isArray(json.data) && json.data.length > 0) {
          setAvailableWorkflows(json.data)
        }
      })
      .catch(() => {})
    return () => {
      ignore = true
    }
  }, [])

  const [isSubmitting, setIsSubmitting] = React.useState(false)
  const [isGeneratingPlan, setIsGeneratingPlan] = React.useState(false)
  const [planQueued, setPlanQueued] = React.useState(false)
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null)
  const [createdRequest, setCreatedRequest] = React.useState<IntakeRequestData | null>(null)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!title.trim() || !body.trim() || !projectId) return

    setIsSubmitting(true)
    setErrorMessage(null)

    try {
      const res = await fetch("/api/ai-office/requests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectId,
          title: title.trim(),
          body: body.trim(),
          workflowId,
          requiresUi,
        }),
      })

      const json = await res.json()
      if (!res.ok || !json.ok) {
        throw new Error(json.error || "Failed to create intake request")
      }

      setCreatedRequest(json.data)
      onRequestCreated?.(json.data)
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : String(err))
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleGeneratePlan = async () => {
    if (!createdRequest) return

    setIsGeneratingPlan(true)
    setErrorMessage(null)

    try {
      const res = await fetch(`/api/ai-office/requests/${createdRequest.id}/plan`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
      })

      const json = await res.json()
      if (!res.ok || !json.ok) {
        throw new Error(json.error || "Failed to generate plan")
      }

      // 202: planning runs in the worker; the button stays locked and the result shows under Plans.
      setPlanQueued(true)
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : String(err))
      setIsGeneratingPlan(false)
    }
  }

  return (
    <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-6 shadow-xs">
      <div className="mb-6">
        <h2 className="text-lg font-semibold text-neutral-900 dark:text-neutral-100 flex items-center gap-2">
          <Sparkles className="w-5 h-5 text-indigo-500" />
          Tạo yêu cầu mới (Intake)
        </h2>
        <p className="text-sm text-neutral-500 dark:text-neutral-400 mt-1">
          Nhập thông tin yêu cầu tính năng hoặc sửa lỗi để bắt đầu quy trình SDLC đa agent.
        </p>
      </div>

      {errorMessage && (
        <div className="mb-4 rounded-lg bg-red-50 dark:bg-red-950/40 p-4 border border-red-200 dark:border-red-900 text-red-700 dark:text-red-300 text-sm flex items-start gap-2">
          <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
          <span>{errorMessage}</span>
        </div>
      )}

      {createdRequest && (
        <div className="mb-6 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 p-4 border border-emerald-200 dark:border-emerald-900 text-emerald-800 dark:text-emerald-200 text-sm flex items-center justify-between">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <div>
              <p className="font-medium">Đã tạo yêu cầu: {createdRequest.title}</p>
              <p className="text-xs text-emerald-600 dark:text-emerald-400">Trạng thái: {createdRequest.state}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleGeneratePlan}
            disabled={isGeneratingPlan}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-medium text-xs transition-colors disabled:opacity-50"
          >
            {planQueued ? "Đang lập plan ở nền (vài phút), xem kết quả ở tab Plans" : isGeneratingPlan ? "Đang gửi…" : "Lập kế hoạch ngay (Generate Plan)"}
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="block text-xs font-semibold text-neutral-700 dark:text-neutral-300 mb-1">
            Dự án mục tiêu
          </label>
          <select
            value={projectId}
            onChange={(e) => setProjectId(e.target.value)}
            disabled={isSubmitting || !!createdRequest}
            className="w-full rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-800 px-3 py-2 text-sm text-neutral-900 dark:text-neutral-100 focus:outline-hidden focus:ring-2 focus:ring-indigo-500"
          >
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} ({p.key})
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-xs font-semibold text-neutral-700 dark:text-neutral-300 mb-1">
            Tiêu đề yêu cầu
          </label>
          <input
            type="text"
            required
            placeholder="Ví dụ: Triển khai xác thực người dùng bằng JWT"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            disabled={isSubmitting || !!createdRequest}
            className="w-full rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-800 px-3 py-2 text-sm text-neutral-900 dark:text-neutral-100 focus:outline-hidden focus:ring-2 focus:ring-indigo-500"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-neutral-700 dark:text-neutral-300 mb-1">
            Mô tả chi tiết yêu cầu
          </label>
          <textarea
            required
            rows={4}
            placeholder="Mô tả mục tiêu, bài toán cần giải quyết, ranh giới và các yêu cầu cụ thể..."
            value={body}
            onChange={(e) => setBody(e.target.value)}
            disabled={isSubmitting || !!createdRequest}
            className="w-full rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-800 px-3 py-2 text-sm text-neutral-900 dark:text-neutral-100 focus:outline-hidden focus:ring-2 focus:ring-indigo-500"
          />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-neutral-700 dark:text-neutral-300 mb-1">
              Quy trình phát triển (Workflow)
            </label>
            <select
              value={workflowId}
              onChange={(e) => setWorkflowId(e.target.value)}
              disabled={isSubmitting || !!createdRequest}
              className="w-full rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-800 px-3 py-2 text-sm text-neutral-900 dark:text-neutral-100 focus:outline-hidden focus:ring-2 focus:ring-indigo-500"
            >
              {availableWorkflows.map((w) => (
                <option key={w.id} value={w.id}>
                  {formatWorkflowLabel(w.id)}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center pt-6">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={requiresUi}
                onChange={(e) => setRequiresUi(e.target.checked)}
                disabled={isSubmitting || !!createdRequest}
                className="rounded border-neutral-300 text-indigo-600 focus:ring-indigo-500 w-4 h-4"
              />
              <span className="text-sm text-neutral-700 dark:text-neutral-300">
                Yêu cầu thiết kế giao diện (Requires UI)
              </span>
            </label>
          </div>
        </div>

        {!createdRequest && (
          <div className="pt-2">
            <button
              type="submit"
              disabled={isSubmitting}
              className="inline-flex items-center justify-center px-4 py-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-medium text-sm transition-colors shadow-xs disabled:opacity-50"
            >
              {isSubmitting ? "Đang tạo yêu cầu…" : "Tạo yêu cầu (Submit Request)"}
            </button>
          </div>
        )}
      </form>
    </div>
  )
}
