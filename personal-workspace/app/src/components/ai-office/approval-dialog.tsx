"use client"

import * as React from "react"
import { CheckCircle2, AlertTriangle, X, ShieldAlert } from "lucide-react"

export interface TaskOption {
  id: string
  key: string
  title: string
  state: string
}

const APPROVAL_TEXT = {
  vi: {
    pickOne: "Vui lòng chọn ít nhất một tác vụ để phê duyệt.",
    errorDesign: "Lỗi khi phê duyệt thiết kế",
    errorPlan: "Lỗi khi phê duyệt kế hoạch",
    titleDesign: (v: number) => `Phê duyệt thiết kế (Design Approval - Plan Version ${v})`,
    titlePlan: (v: number) => `Phê duyệt kế hoạch (Plan Version ${v})`,
    rulesTitle: "Nguyên tắc bất biến của cổng phê duyệt:",
    rulesBody: (v: number) => ({
      before: "Phê duyệt gắn chặt với ",
      version: `phiên bản ${v}`,
      mid: " và ",
      digest: "digest SHA-256",
      after: " hiện hành. Phê duyệt là hành động tách biệt với Start; tác vụ sẽ không tự ý thực thi mã khi chưa được người dùng bấm Start.",
    }),
    digestLabel: "Mã băm kiểm toán (Digest SHA-256)",
    scope: (n: number, total: number) => `Các tác vụ thuộc phạm vi duyệt (${n}/${total})`,
    deselectAll: "Bỏ chọn tất cả",
    selectAll: "Chọn tất cả",
    noTasks: "Kế hoạch chưa có danh sách tác vụ.",
    cancel: "Hủy",
    working: "Đang xử lý…",
    confirm: "Xác nhận duyệt (Approve Plan)",
  },
  en: {
    pickOne: "Select at least one task to approve.",
    errorDesign: "Could not approve the design",
    errorPlan: "Could not approve the plan",
    titleDesign: (v: number) => `Approve design (Plan version ${v})`,
    titlePlan: (v: number) => `Approve plan (Plan version ${v})`,
    rulesTitle: "Immutable rules of the approval gate:",
    rulesBody: (v: number) => ({
      before: "An approval is bound to ",
      version: `version ${v}`,
      mid: " and the current ",
      digest: "SHA-256 digest",
      after: ". Approving is separate from Start; a task never runs code until someone presses Start.",
    }),
    digestLabel: "Audit digest (SHA-256)",
    scope: (n: number, total: number) => `Tasks in the approval scope (${n}/${total})`,
    deselectAll: "Deselect all",
    selectAll: "Select all",
    noTasks: "The plan has no task list.",
    cancel: "Cancel",
    working: "Working…",
    confirm: "Confirm approval (Approve Plan)",
  },
} as const

export interface ApprovalDialogProps {
  locale?: "vi" | "en"
  isOpen: boolean
  onClose: () => void
  scope?: "plan" | "design"
  plan: {
    id: string
    planVersion: number
    digest: string
    tasks?: TaskOption[]
  } | null
  onApproved?: (result: unknown) => void
}

export function ApprovalDialog({
  isOpen,
  onClose,
  scope = "plan",
  plan,
  onApproved,
  locale = "vi",
}: ApprovalDialogProps) {
  const tx = APPROVAL_TEXT[locale]
  const [userSelectedIds, setUserSelectedIds] = React.useState<string[] | null>(null)
  const [isSubmitting, setIsSubmitting] = React.useState(false)
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null)

  const defaultTaskIds = React.useMemo(() => {
    if (!plan?.tasks) return []
    const waiting = plan.tasks
      .filter((t) => t.state === "WAITING_APPROVAL")
      .map((t) => t.id)
    return waiting.length > 0 ? waiting : plan.tasks.map((t) => t.id)
  }, [plan])

  const selectedTaskIds = userSelectedIds ?? defaultTaskIds

  if (!isOpen || !plan) return null

  const handleToggleTask = (taskId: string) => {
    setUserSelectedIds((prev) => {
      const current = prev ?? defaultTaskIds
      return current.includes(taskId)
        ? current.filter((id) => id !== taskId)
        : [...current, taskId]
    })
  }

  const handleSelectAll = () => {
    if (!plan.tasks) return
    if (selectedTaskIds.length === plan.tasks.length) {
      setUserSelectedIds([])
    } else {
      setUserSelectedIds(plan.tasks.map((t) => t.id))
    }
  }

  const handleApprove = async () => {
    if (scope !== "design" && selectedTaskIds.length === 0) {
      setErrorMessage(tx.pickOne)
      return
    }

    setIsSubmitting(true)
    setErrorMessage(null)

    try {
      const endpoint =
        scope === "design"
          ? `/api/ai-office/designs/${plan.id}/approve`
          : `/api/ai-office/plans/${plan.id}/approve`

      const payload =
        scope === "design"
          ? { digest: plan.digest, action: "approve" }
          : {
              planVersion: plan.planVersion,
              digest: plan.digest,
              taskIds: selectedTaskIds,
              action: "approve",
            }

      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      })

      const json = await res.json()
      if (!res.ok || !json.ok) {
        throw new Error(
          json.error || (scope === "design" ? tx.errorDesign : tx.errorPlan)
        )
      }

      onApproved?.(json.data)
      onClose()
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : String(err))
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs">
      <div className="w-full max-w-lg rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 shadow-xl overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-800/50">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
            <h3 className="font-semibold text-neutral-900 dark:text-neutral-100">
              {scope === "design"
                ? tx.titleDesign(plan.planVersion)
                : tx.titlePlan(plan.planVersion)}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded text-neutral-400 hover:text-neutral-600 dark:hover:text-neutral-200"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-4">
          <div className="rounded-lg bg-amber-50 dark:bg-amber-950/40 p-3.5 border border-amber-200 dark:border-amber-900 text-xs text-amber-800 dark:text-amber-200 space-y-1">
            <div className="flex items-center gap-1.5 font-medium">
              <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
              {tx.rulesTitle}
            </div>
            <p>
              {tx.rulesBody(plan.planVersion).before}
              <strong>{tx.rulesBody(plan.planVersion).version}</strong>
              {tx.rulesBody(plan.planVersion).mid}
              <strong>{tx.rulesBody(plan.planVersion).digest}</strong>
              {tx.rulesBody(plan.planVersion).after}
            </p>
          </div>

          <div>
            <label className="block text-xs font-semibold text-neutral-600 dark:text-neutral-400 mb-1">
              {tx.digestLabel}
            </label>
            <div className="font-mono text-xs p-2 rounded bg-neutral-100 dark:bg-neutral-800 text-neutral-800 dark:text-neutral-200 break-all select-all">
              {plan.digest}
            </div>
          </div>

          {scope !== "design" && (
            <div>
              <div className="flex items-center justify-between mb-2">
                <label className="text-xs font-semibold text-neutral-700 dark:text-neutral-300">
                  {tx.scope(selectedTaskIds.length, plan.tasks?.length ?? 0)}
                </label>
                <button
                  type="button"
                  onClick={handleSelectAll}
                  className="text-xs text-indigo-600 dark:text-indigo-400 hover:underline"
                >
                  {selectedTaskIds.length === (plan.tasks?.length ?? 0) ? tx.deselectAll : tx.selectAll}
                </button>
              </div>

              <div className="max-h-48 overflow-y-auto space-y-2 border border-neutral-200 dark:border-neutral-800 rounded-lg p-2">
                {plan.tasks && plan.tasks.length > 0 ? (
                  plan.tasks.map((task) => (
                    <label
                      key={task.id}
                      className="flex items-center gap-2.5 p-2 rounded hover:bg-neutral-50 dark:hover:bg-neutral-800/50 cursor-pointer text-xs"
                    >
                      <input
                        type="checkbox"
                        checked={selectedTaskIds.includes(task.id)}
                        onChange={() => handleToggleTask(task.id)}
                        className="rounded border-neutral-300 text-indigo-600 focus:ring-indigo-500 w-4 h-4"
                      />
                      <span className="font-mono font-medium text-neutral-900 dark:text-neutral-100">
                        {task.key}
                      </span>
                      <span className="text-neutral-600 dark:text-neutral-400 truncate flex-1">
                        {task.title}
                      </span>
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-neutral-100 dark:bg-neutral-800 text-neutral-500">
                        {task.state}
                      </span>
                    </label>
                  ))
                ) : (
                  <p className="text-xs text-neutral-500 p-2">{tx.noTasks}</p>
                )}
              </div>
            </div>
          )}

          {errorMessage && (
            <div className="rounded-lg bg-red-50 dark:bg-red-950/40 p-3 border border-red-200 dark:border-red-900 text-red-700 dark:text-red-300 text-xs flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 shrink-0" />
              <span>{errorMessage}</span>
            </div>
          )}
        </div>

        <div className="flex items-center justify-end gap-3 px-6 py-4 border-t border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-800/50">
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            className="px-4 py-2 rounded-lg border border-neutral-300 dark:border-neutral-700 text-neutral-700 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800 text-xs font-medium transition-colors"
          >
            {tx.cancel}
          </button>
          <button
            type="button"
            onClick={handleApprove}
            disabled={isSubmitting || (scope !== "design" && selectedTaskIds.length === 0)}
            className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-medium transition-colors disabled:opacity-50"
          >
            {isSubmitting ? tx.working : tx.confirm}
          </button>
        </div>
      </div>
    </div>
  )
}
