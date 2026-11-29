"use client"

import { useState } from "react"
import {
  AlertTriangle,
  Ban,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  CircleDot,
  Clock,
  Loader2,
  OctagonX,
  type LucideIcon,
} from "lucide-react"

import {
  computeBlockedBy,
  computePlanProgress,
  planStatusKind,
  taskStatusKind,
  type PlanProgressGroup,
  type TaskStatusKind,
} from "@/modules/ai-office/plan-progress"
import { useRunningPlanId } from "@/modules/ai-office/run-all-store"

export interface PlanTreeProps {
  plans: PlanProgressGroup[]
  selectedPlanId: string
  selectedTaskId: string
  onSelectPlan: (planId: string) => void
  onSelectTask: (planId: string, taskId: string) => void
  usesIntegrationBranch?: boolean
  defaultExpandedCompleted?: boolean
}

interface StatusBadgeMeta {
  label: string
  icon: LucideIcon
  cls: string
  spin?: boolean
}

const STATUS_BADGE_META: Record<TaskStatusKind, StatusBadgeMeta> = {
  running: {
    label: "Đang chạy",
    icon: Loader2,
    spin: true,
    cls: "border-sky-200 bg-sky-50 text-sky-700 dark:border-sky-800 dark:bg-sky-950/40 dark:text-sky-300",
  },
  failed: {
    label: "Lỗi",
    icon: OctagonX,
    cls: "border-destructive/40 bg-destructive/10 text-destructive",
  },
  needs_input: {
    label: "Cần bạn",
    icon: AlertTriangle,
    cls: "border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-300",
  },
  completed: {
    label: "Hoàn tất",
    icon: CheckCircle2,
    cls: "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300",
  },
  approved: {
    label: "Sẵn sàng",
    icon: CircleDot,
    cls: "border-indigo-200 bg-indigo-50 text-indigo-700 dark:border-indigo-800 dark:bg-indigo-950/40 dark:text-indigo-300",
  },
  waiting_approval: {
    label: "Chờ duyệt",
    icon: Clock,
    cls: "border-border bg-muted text-muted-foreground",
  },
  cancelled: {
    label: "Đã hủy",
    icon: Ban,
    cls: "border-zinc-200 bg-zinc-100 text-zinc-600 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-400",
  },
}

function StatusBadge({ kind, testId }: { kind: TaskStatusKind; testId: string }) {
  const { label, icon: Icon, cls, spin } = STATUS_BADGE_META[kind]
  return (
    <span
      data-testid={testId}
      data-status-kind={kind}
      className={`inline-flex shrink-0 items-center gap-1 rounded border px-1.5 py-0.5 text-[11px] font-medium whitespace-nowrap ${cls}`}
    >
      <Icon
        className={`size-3 shrink-0 ${spin ? "animate-spin motion-reduce:animate-none" : ""}`}
        aria-hidden="true"
      />
      <span>{label}</span>
    </span>
  )
}

function PlanTreeNode({
  plan,
  selectedPlanId,
  selectedTaskId,
  isExpanded,
  isRunAllActive,
  usesIntegrationBranch,
  onToggleExpand,
  onSelectPlan,
  onSelectTask,
}: {
  plan: PlanProgressGroup
  selectedPlanId: string
  selectedTaskId: string
  isExpanded: boolean
  isRunAllActive: boolean
  usesIntegrationBranch: boolean
  onToggleExpand: (planId: string) => void
  onSelectPlan: (planId: string) => void
  onSelectTask: (planId: string, taskId: string) => void
}) {
  const progress = computePlanProgress(plan, { usesIntegrationBranch })
  const planKind = planStatusKind(plan.tasks)
  const isPlanSelected = plan.id === selectedPlanId && !selectedTaskId
  const hasSelectedTask = plan.id === selectedPlanId && Boolean(selectedTaskId)

  return (
    <div className="flex min-w-0 flex-col gap-1">
      <div
        data-testid={`plan-tree-row-${plan.id}`}
        className={`flex min-w-0 items-start gap-1 rounded-md border transition-colors ${
          isPlanSelected
            ? "border-primary bg-primary/5 ring-1 ring-primary/30"
            : hasSelectedTask
              ? "border-primary/40 bg-background"
              : "border-border bg-background hover:bg-muted/50"
        }`}
      >
        <button
          type="button"
          data-testid={`plan-tree-toggle-${plan.id}`}
          aria-expanded={isExpanded}
          aria-label={isExpanded ? `Thu gọn ${plan.title}` : `Mở rộng ${plan.title}`}
          onClick={() => onToggleExpand(plan.id)}
          className="mt-1.5 ml-1 shrink-0 rounded p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
        >
          {isExpanded ? (
            <ChevronDown className="size-3.5" aria-hidden="true" />
          ) : (
            <ChevronRight className="size-3.5" aria-hidden="true" />
          )}
        </button>

        <button
          type="button"
          data-testid={`plan-tree-plan-${plan.id}`}
          aria-pressed={isPlanSelected}
          title={plan.title}
          onClick={() => onSelectPlan(plan.id)}
          className="flex min-w-0 flex-1 flex-col gap-1 py-1.5 pr-2 text-left text-xs focus-visible:outline-2 focus-visible:outline-ring"
        >
          <span
            title={plan.title}
            className="block w-full truncate font-medium text-foreground"
          >
            {plan.title}
          </span>

          <span className="flex w-full min-w-0 flex-wrap items-center gap-1.5">
            <StatusBadge
              kind={planKind}
              testId={`plan-tree-status-${plan.id}`}
            />

            <span className="flex shrink-0 items-center gap-1.5">
              <span
                role="progressbar"
                aria-valuemin={0}
                aria-valuemax={progress.total}
                aria-valuenow={progress.completed}
                aria-label={`${plan.title} ${progress.completed}/${progress.total}`}
                className="h-1.5 w-12 overflow-hidden rounded-full bg-muted"
              >
                <span
                  className="block h-full rounded-full bg-primary transition-[width]"
                  style={{ width: `${progress.percent}%` }}
                />
              </span>
              <span
                data-testid={`plan-tree-count-${plan.id}`}
                className="tabular-nums text-[11px] text-muted-foreground whitespace-nowrap"
              >
                {`${progress.completed}/${progress.total}`}
              </span>
            </span>

            {isRunAllActive && (
              <span
                data-testid="plan-tree-run-all"
                className="inline-flex items-center rounded border border-primary/30 bg-primary/10 px-1.5 py-0.5 text-[11px] font-medium text-primary whitespace-nowrap"
              >
                Run all đang chạy
              </span>
            )}
          </span>
        </button>
      </div>

      {isExpanded && plan.tasks.length > 0 && (
        <div
          role="group"
          aria-label={plan.title}
          data-testid={`plan-tree-tasks-${plan.id}`}
          className="ml-3 flex min-w-0 flex-col gap-1 border-l border-border/70 pl-2"
        >
          {plan.tasks.map((task) => {
            const taskKind = taskStatusKind(task.state)
            const isTaskSelected = task.id === selectedTaskId
            const blockedBy =
              task.state !== "COMPLETED" && task.state !== "CANCELLED"
                ? computeBlockedBy(task.dependsOn, usesIntegrationBranch)
                : []
            const fullLabel = `${task.key} · ${task.title}`

            return (
              <button
                key={task.id}
                type="button"
                data-testid={`plan-tree-task-${task.id}`}
                aria-pressed={isTaskSelected}
                title={fullLabel}
                onClick={() => onSelectTask(plan.id, task.id)}
                className={`flex w-full min-w-0 flex-col gap-1 rounded-md border px-2 py-1.5 text-left text-xs transition-colors focus-visible:outline-2 focus-visible:outline-ring ${
                  isTaskSelected
                    ? "border-primary bg-primary/5 ring-1 ring-primary/30"
                    : "border-border/70 bg-background hover:bg-muted/50"
                }`}
              >
                <span className="flex w-full min-w-0 items-center gap-1.5">
                  <span className="shrink-0 font-mono text-[11px] font-semibold text-foreground">
                    {task.key}
                  </span>
                  <span
                    title={task.title}
                    className="min-w-0 flex-1 truncate text-muted-foreground"
                  >
                    {task.title}
                  </span>
                </span>

                <span className="flex w-full min-w-0 flex-wrap items-center gap-1.5">
                  <StatusBadge
                    kind={taskKind}
                    testId={`plan-tree-task-status-${task.id}`}
                  />
                  {blockedBy.length > 0 && (
                    <span
                      data-testid={`plan-tree-task-blocked-${task.id}`}
                      className="inline-flex items-center rounded border border-amber-200 bg-amber-50 px-1.5 py-0.5 text-[10px] font-medium text-amber-700 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-300"
                    >
                      {`Chờ ${blockedBy.join(", ")}`}
                    </span>
                  )}
                </span>
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}

export function PlanTree({
  plans,
  selectedPlanId,
  selectedTaskId,
  onSelectPlan,
  onSelectTask,
  usesIntegrationBranch = false,
  defaultExpandedCompleted = false,
}: PlanTreeProps) {
  const runningPlanId = useRunningPlanId()

  const items = plans.map((plan) => ({
    plan,
    progress: computePlanProgress(plan, { usesIntegrationBranch }),
  }))

  const activeItems = items.filter((item) => !item.progress.isFullyCompleted)
  const completedItems = items.filter((item) => item.progress.isFullyCompleted)

  const [expandedPlanIds, setExpandedPlanIds] = useState<Set<string>>(() => {
    const initial = new Set<string>()
    if (selectedPlanId && selectedPlanId !== "project") {
      initial.add(selectedPlanId)
    }
    if (selectedTaskId) {
      for (const p of plans) {
        if (p.tasks.some((t) => t.id === selectedTaskId)) {
          initial.add(p.id)
        }
      }
    }
    return initial
  })
  const [showCompleted, setShowCompleted] = useState(
    () =>
      defaultExpandedCompleted ||
      completedItems.some((item) => item.plan.id === selectedPlanId)
  )

  if (plans.length === 0) {
    return null
  }

  const handleToggleExpand = (planId: string) => {
    setExpandedPlanIds((prev) => {
      const next = new Set(prev)
      if (next.has(planId)) {
        next.delete(planId)
      } else {
        next.add(planId)
      }
      return next
    })
  }

  const handleSelectPlan = (planId: string) => {
    setExpandedPlanIds((prev) => {
      if (prev.has(planId)) return prev
      const next = new Set(prev)
      next.add(planId)
      return next
    })
    onSelectPlan(planId)
  }

  const handleSelectTask = (planId: string, taskId: string) => {
    setExpandedPlanIds((prev) => {
      if (prev.has(planId)) return prev
      const next = new Set(prev)
      next.add(planId)
      return next
    })
    onSelectTask(planId, taskId)
  }

  return (
    <div
      data-testid="plan-tree"
      className="flex min-w-0 flex-col gap-1.5"
    >
      {activeItems.map(({ plan }) => (
        <PlanTreeNode
          key={plan.id}
          plan={plan}
          selectedPlanId={selectedPlanId}
          selectedTaskId={selectedTaskId}
          isExpanded={expandedPlanIds.has(plan.id)}
          isRunAllActive={Boolean(runningPlanId && plan.planId === runningPlanId)}
          usesIntegrationBranch={usesIntegrationBranch}
          onToggleExpand={handleToggleExpand}
          onSelectPlan={handleSelectPlan}
          onSelectTask={handleSelectTask}
        />
      ))}

      {completedItems.length > 0 && (
        <div className="flex min-w-0 flex-col gap-1.5">
          <button
            type="button"
            data-testid="plan-tree-completed-toggle"
            aria-expanded={showCompleted}
            onClick={() => setShowCompleted((prev) => !prev)}
            className="flex w-full min-w-0 items-center gap-1.5 rounded px-2 py-1 text-left text-xs text-muted-foreground hover:bg-muted/50 focus-visible:outline-2 focus-visible:outline-ring"
          >
            {showCompleted ? (
              <ChevronDown className="size-3.5 shrink-0" aria-hidden="true" />
            ) : (
              <ChevronRight className="size-3.5 shrink-0" aria-hidden="true" />
            )}
            <span>{`${completedItems.length} plan đã xong`}</span>
          </button>

          {showCompleted && (
            <div className="flex min-w-0 flex-col gap-1.5">
              {completedItems.map(({ plan }) => (
                <PlanTreeNode
                  key={plan.id}
                  plan={plan}
                  selectedPlanId={selectedPlanId}
                  selectedTaskId={selectedTaskId}
                  isExpanded={expandedPlanIds.has(plan.id)}
                  isRunAllActive={Boolean(runningPlanId && plan.planId === runningPlanId)}
                  usesIntegrationBranch={usesIntegrationBranch}
                  onToggleExpand={handleToggleExpand}
                  onSelectPlan={handleSelectPlan}
                  onSelectTask={handleSelectTask}
                />
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
