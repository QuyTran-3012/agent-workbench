"use client"

import { useEffect, useRef, useState } from "react"
import {
  AlertTriangle,
  Ban,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  CircleDot,
  Clock,
  OctagonX,
  Play,
  RotateCcw,
  Square,
  type LucideIcon,
} from "lucide-react"

import {
  computePlanProgress,
  formatBlockingDeps,
  getExternalBlockingLabels,
  planStatusKind,
  taskStatusKind,
  type PlanProgressGroup,
  type PlanProgressLabels,
  type TaskStatusKind,
} from "@/modules/ai-office/plan-progress"
import {
  start as startRunAll,
  stop as stopRunAll,
  useRunAllState,
  useRunningPlanId,
} from "@/modules/ai-office/run-all-store"
import { isRetryableTaskState } from "@/modules/ai-office/state-machine"
import { executeOverviewTaskAction, type OverviewActionsLabels } from "./overview-actions"
import { BouncingDots } from "./status-indicator"

export interface PlanTreeLabels {
  statuses?: Partial<Record<TaskStatusKind, string>>
  progress?: PlanProgressLabels
  collapsePlan?: string
  expandPlan?: string
  doneCount?: string
  completedPlans?: string
  waitingFor?: string
  waitingComplete?: string
  waitingOnPlans?: string
  runningPlan?: string
  runAllPlan?: string
}

export interface PlanTreeProps {
  plans: PlanProgressGroup[]
  selectedPlanId: string
  selectedTaskId: string
  onSelectPlan: (planId: string) => void
  onSelectTask: (planId: string, taskId: string) => void
  usesIntegrationBranch?: boolean
  defaultExpandedCompleted?: boolean
  labels?: PlanTreeLabels
  actionLabels?: OverviewActionsLabels
  fetchImpl?: typeof fetch
}

interface StatusBadgeMeta {
  label: string
  icon?: LucideIcon
  cls: string
  spin?: boolean
}

const STATUS_BADGE_META: Record<TaskStatusKind, StatusBadgeMeta> = {
  running: {
    label: "Đang chạy",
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

function StatusBadge({
  kind,
  testId,
  labelOverride,
}: {
  kind: TaskStatusKind
  testId: string
  labelOverride?: string
}) {
  const { label: defaultLabel, icon: Icon, cls, spin } = STATUS_BADGE_META[kind]
  const label = labelOverride ?? defaultLabel
  return (
    <span
      data-testid={testId}
      data-status-kind={kind}
      className={`inline-flex shrink-0 items-center gap-1 rounded border px-1.5 py-0.5 text-[11px] font-medium whitespace-nowrap ${cls}`}
    >
      {kind === "running" ? (
        <BouncingDots />
      ) : (
        Icon && (
          <Icon
            className={`size-3 shrink-0 ${spin ? "animate-spin motion-reduce:animate-none" : ""}`}
            aria-hidden="true"
          />
        )
      )}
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
  labels,
  actionLabels,
  fetchImpl,
  loadingTaskId,
  taskStatus,
  onBeforeAction,
  onTaskAction,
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
  labels?: PlanTreeLabels
  actionLabels?: OverviewActionsLabels
  fetchImpl?: typeof fetch
  loadingTaskId: string | null
  taskStatus: { taskId: string; ok: boolean; text: string } | null
  onBeforeAction: () => void
  onTaskAction: (taskId: string, retry: boolean) => void
  onToggleExpand: (planId: string) => void
  onSelectPlan: (planId: string) => void
  onSelectTask: (planId: string, taskId: string) => void
}) {
  const progress = computePlanProgress(plan, {
    usesIntegrationBranch,
    labels: labels?.progress,
  })
  const planKind = planStatusKind(plan.tasks)
  const isPlanSelected = plan.id === selectedPlanId && !selectedTaskId
  const hasSelectedTask = plan.id === selectedPlanId && Boolean(selectedTaskId)
  const runAllState = useRunAllState(plan.planId)
  const isPlanRunAllActive = Boolean(runAllState.running || isRunAllActive)
  const approvedCount = plan.tasks.filter((t) => t.state === "APPROVED").length
  const showPlanAction =
    Boolean(plan.planId) &&
    (isPlanRunAllActive || (!progress.isFullyCompleted && approvedCount > 0))
  const runAllLabel = labels?.runAllPlan ?? actionLabels?.runAllPlan ?? "Chạy tất cả task của plan"
  const stopLabel = actionLabels?.stop ?? "Dừng"
  const runAllMessage =
    runAllState.message || (labels?.runningPlan ?? "Đang chạy plan, giữ tab này mở")
  const toggleAriaLabel = isExpanded
    ? (labels?.collapsePlan ?? "Thu gọn {title}").replace("{title}", plan.title)
    : (labels?.expandPlan ?? "Mở rộng {title}").replace("{title}", plan.title)
  const showWaitingPlansChip =
    progress.waitingOnPlans.length > 0 &&
    (planKind === "approved" || planKind === "waiting_approval")
  const waitingPlansText = progress.waitingOnPlans.join(", ")
  const waitingPlansChipLabel = (labels?.waitingOnPlans ?? "Chờ {plans}").replace(
    "{plans}",
    waitingPlansText
  )
  const externalBlockingKeys = showWaitingPlansChip
    ? getExternalBlockingLabels(plan, usesIntegrationBranch)
    : []
  const waitingPlansTooltip =
    externalBlockingKeys.length > 0
      ? (labels?.waitingComplete ?? actionLabels?.blockedWait ?? "Chờ {keys} hoàn tất").replace(
          "{keys}",
          externalBlockingKeys.join(", ")
        )
      : waitingPlansChipLabel

  return (
    <div className="flex min-w-0 flex-col gap-1">
      <div
        data-testid={`plan-tree-row-${plan.id}`}
        className={`group/plan flex min-w-0 items-start gap-1 rounded-md border transition-colors ${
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
          aria-label={toggleAriaLabel}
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
          className="flex min-w-0 flex-1 flex-col gap-1 py-1.5 pr-1 text-left text-xs focus-visible:outline-2 focus-visible:outline-ring"
        >
          <span
            title={plan.title}
            className="block w-full truncate font-medium text-foreground"
          >
            {plan.title}
          </span>

          {isPlanRunAllActive && (
            <span
              data-testid="plan-tree-run-all"
              title={runAllMessage}
              className="block w-full truncate text-[11px] font-medium text-primary"
            >
              {runAllMessage}
            </span>
          )}

          <span className="flex w-full min-w-0 flex-wrap items-center gap-1.5">
            <StatusBadge
              kind={planKind}
              testId={`plan-tree-status-${plan.id}`}
              labelOverride={labels?.statuses?.[planKind]}
            />
            {showWaitingPlansChip && (
              <span
                data-testid={`plan-tree-waiting-${plan.id}`}
                title={waitingPlansTooltip}
                className="inline-flex max-w-full items-center rounded border border-amber-200 bg-amber-50 px-1.5 py-0.5 text-[10px] font-medium text-amber-700 break-words dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-300"
              >
                {waitingPlansChipLabel}
              </span>
            )}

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
                className={`tabular-nums text-[11px] whitespace-nowrap ${
                  progress.isFullyCompleted
                    ? "font-medium text-emerald-700 dark:text-emerald-400"
                    : "text-muted-foreground"
                }`}
              >
                {progress.isFullyCompleted
                  ? (labels?.doneCount ?? "Đã xong {completed}/{total}")
                      .replace("{completed}", String(progress.completed))
                      .replace("{total}", String(progress.total))
                  : `${progress.completed}/${progress.total}`}
              </span>
            </span>
          </span>
        </button>

        {showPlanAction && (
          <button
            type="button"
            data-testid={`plan-tree-run-all-btn-${plan.id}`}
            aria-label={isPlanRunAllActive ? stopLabel : runAllLabel}
            title={isPlanRunAllActive ? stopLabel : runAllLabel}
            onClick={(e) => {
              e.stopPropagation()
              if (!plan.planId) return
              onBeforeAction()
              if (isPlanRunAllActive) {
                stopRunAll(plan.planId)
              } else {
                void startRunAll(plan.planId, { fetchImpl })
              }
            }}
            className={`mt-1 mr-1 inline-flex h-7 shrink-0 items-center justify-center gap-1 rounded-md border px-1.5 text-[11px] font-medium transition-opacity focus-visible:outline-2 focus-visible:outline-ring ${
              isPlanRunAllActive
                ? "w-7 border-border bg-background text-foreground hover:bg-muted opacity-100"
                : `min-w-7 border-primary/30 bg-primary/10 text-primary hover:bg-primary/20 ${
                    isPlanSelected
                      ? "opacity-100"
                      : "opacity-100 md:opacity-0 md:group-hover/plan:opacity-100 md:group-focus-within/plan:opacity-100 focus-visible:opacity-100 [@media(hover:none)]:opacity-100"
                  }`
            }`}
          >
            {isPlanRunAllActive ? (
              <Square className="size-3.5 shrink-0 fill-current" aria-hidden="true" />
            ) : (
              <>
                <Play className="size-3.5 shrink-0 fill-current" aria-hidden="true" />
                <span
                  data-testid={`plan-tree-run-all-count-${plan.id}`}
                  className="tabular-nums leading-none"
                >
                  {approvedCount}
                </span>
              </>
            )}
          </button>
        )}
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
                ? formatBlockingDeps(task.dependsOn, usesIntegrationBranch)
                : []
            const fullLabel = `${task.key} · ${task.title}`
            const isApproved = task.state === "APPROVED"
            const isBlocked = isApproved && blockedBy.length > 0
            const blockedKeys = blockedBy.join(", ")
            const blockedReason = isBlocked
              ? (labels?.waitingComplete ?? actionLabels?.blockedWait ?? "Chờ {keys} hoàn tất").replace(
                  "{keys}",
                  blockedKeys
                )
              : null
            const isRetryable = isRetryableTaskState(task.state)
            const hasAction = isApproved || isRetryable
            const isLoading = loadingTaskId === task.id
            const actionLabel = isApproved
              ? (blockedReason ?? (actionLabels?.runTask ?? "Chạy task"))
              : task.state === "CANCELLED"
                ? (actionLabels?.restoreTask ?? "Khôi phục và chạy lại")
                : (actionLabels?.retryTask ?? "Chạy lại")

            return (
              <div key={task.id} className="flex min-w-0 flex-col gap-0.5">
                <div
                  data-testid={`plan-tree-task-row-${task.id}`}
                  className={`group/task flex w-full min-w-0 items-center gap-1 rounded-md border transition-colors ${
                    isTaskSelected
                      ? "border-primary bg-primary/5 ring-1 ring-primary/30"
                      : "border-border/70 bg-background hover:bg-muted/50"
                  }`}
                >
                  <button
                    type="button"
                    data-testid={`plan-tree-task-${task.id}`}
                    aria-pressed={isTaskSelected}
                    title={fullLabel}
                    onClick={() => onSelectTask(plan.id, task.id)}
                    className="flex min-w-0 flex-1 flex-col gap-1 px-2 py-1.5 text-left text-xs focus-visible:outline-2 focus-visible:outline-ring"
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
                        labelOverride={labels?.statuses?.[taskKind]}
                      />
                      {blockedBy.length > 0 && (
                        <span
                          data-testid={`plan-tree-task-blocked-${task.id}`}
                          className="inline-flex max-w-full items-center rounded border border-amber-200 bg-amber-50 px-1.5 py-0.5 text-[10px] font-medium text-amber-700 break-words dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-300"
                        >
                          {(labels?.waitingFor ?? "Chờ {keys}").replace("{keys}", blockedKeys)}
                        </span>
                      )}
                    </span>
                  </button>

                  {hasAction && (
                    <button
                      type="button"
                      data-testid={`plan-tree-task-action-${task.id}`}
                      data-action-kind={isApproved ? "run" : "retry"}
                      disabled={isLoading || isBlocked}
                      aria-label={actionLabel}
                      title={actionLabel}
                      onClick={(e) => {
                        e.stopPropagation()
                        onTaskAction(task.id, !isApproved)
                      }}
                      className={`mr-1 inline-flex size-7 shrink-0 items-center justify-center rounded-md border transition-opacity focus-visible:outline-2 focus-visible:outline-ring disabled:cursor-not-allowed ${
                        isBlocked
                          ? "border-border bg-muted/40 text-muted-foreground"
                          : "border-border bg-background text-foreground hover:bg-muted"
                      } ${
                        isTaskSelected
                          ? "opacity-100"
                          : "opacity-100 md:opacity-0 md:group-hover/task:opacity-100 md:group-focus-within/task:opacity-100 focus-visible:opacity-100 [@media(hover:none)]:opacity-100"
                      }`}
                    >
                      {isApproved ? (
                        <Play
                          className={`size-3.5 shrink-0 fill-current ${
                            isBlocked || isLoading ? "opacity-45" : ""
                          }`}
                          aria-hidden="true"
                        />
                      ) : (
                        <RotateCcw
                          className={`size-3.5 shrink-0 ${
                            isLoading ? "opacity-45" : ""
                          }`}
                          aria-hidden="true"
                        />
                      )}
                    </button>
                  )}
                </div>

                {taskStatus?.taskId === task.id && (
                  <p
                    role="status"
                    data-testid={`plan-tree-task-status-msg-${task.id}`}
                    className={`px-2 text-[11px] leading-snug ${
                      taskStatus.ok
                        ? "text-emerald-700 dark:text-emerald-400"
                        : "text-destructive"
                    }`}
                  >
                    {taskStatus.text}
                  </p>
                )}
              </div>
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
  labels,
  actionLabels,
  fetchImpl = fetch,
}: PlanTreeProps) {
  const runningPlanId = useRunningPlanId()
  const [loadingTaskId, setLoadingTaskId] = useState<string | null>(null)
  const [taskStatus, setTaskStatus] = useState<{
    taskId: string
    ok: boolean
    text: string
  } | null>(null)
  const statusTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    return () => {
      if (statusTimerRef.current) {
        clearTimeout(statusTimerRef.current)
      }
    }
  }, [])

  const clearTaskStatus = () => {
    if (statusTimerRef.current) {
      clearTimeout(statusTimerRef.current)
      statusTimerRef.current = null
    }
    setTaskStatus(null)
  }

  const handleTaskAction = (taskId: string, retry: boolean) => {
    clearTaskStatus()
    setLoadingTaskId(taskId)
    void executeOverviewTaskAction(
      taskId,
      retry,
      fetchImpl,
      actionLabels?.queued ?? "Đã đưa task vào hàng đợi.",
      {
        loadTaskError: actionLabels?.loadTaskError,
        startTaskError: actionLabels?.startTaskError,
      }
    ).then((res) => {
      setLoadingTaskId((current) => (current === taskId ? null : current))
      setTaskStatus({ taskId, ok: res.ok, text: res.message })
      statusTimerRef.current = setTimeout(() => {
        setTaskStatus(null)
        statusTimerRef.current = null
      }, 6000)
    })
  }

  const items = plans.map((plan) => ({
    plan,
    progress: computePlanProgress(plan, { usesIntegrationBranch, labels: labels?.progress }),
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
          labels={labels}
          actionLabels={actionLabels}
          fetchImpl={fetchImpl}
          loadingTaskId={loadingTaskId}
          taskStatus={taskStatus}
          onBeforeAction={clearTaskStatus}
          onTaskAction={handleTaskAction}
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
            <span>
              {(labels?.completedPlans ?? "{count} plan đã xong").replace(
                "{count}",
                String(completedItems.length)
              )}
            </span>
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
                  labels={labels}
                  actionLabels={actionLabels}
                  fetchImpl={fetchImpl}
                  loadingTaskId={loadingTaskId}
                  taskStatus={taskStatus}
                  onBeforeAction={clearTaskStatus}
                  onTaskAction={handleTaskAction}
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
