"use client"

import { useState } from "react"
import { ChevronDown, ChevronRight } from "lucide-react"

import {
  computePlanProgress,
  type PlanProgressGroup,
  type PlanProgressSummary,
} from "@/modules/ai-office/plan-progress"
import { useRunningPlanId } from "@/modules/ai-office/run-all-store"

export interface PlanProgressProps {
  plans: PlanProgressGroup[]
  selectedPlanId: string
  onSelectPlan: (planId: string) => void
  usesIntegrationBranch?: boolean
  defaultExpandedCompleted?: boolean
}

const STATUS_BADGE_CLASSES: Record<PlanProgressSummary["statusKind"], string> = {
  running:
    "border-sky-200 bg-sky-50 text-sky-700 dark:border-sky-800 dark:bg-sky-950/40 dark:text-sky-300",
  failed:
    "border-destructive/40 bg-destructive/10 text-destructive",
  completed:
    "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300",
  waiting:
    "border-border bg-muted text-muted-foreground",
}

function PlanProgressRow({
  plan,
  progress,
  isSelected,
  isRunAllActive,
  onSelect,
}: {
  plan: PlanProgressGroup
  progress: PlanProgressSummary
  isSelected: boolean
  isRunAllActive: boolean
  onSelect: () => void
}) {
  return (
    <button
      type="button"
      onClick={onSelect}
      aria-pressed={isSelected}
      data-testid={`plan-progress-row-${plan.id}`}
      className={`flex w-full min-w-0 flex-wrap items-center justify-between gap-x-3 gap-y-1.5 rounded-md border px-3 py-2 text-left text-xs transition-colors focus-visible:outline-2 focus-visible:outline-ring ${
        isSelected
          ? "border-primary bg-primary/5 ring-1 ring-primary/30"
          : "border-border bg-background hover:bg-muted/50"
      }`}
    >
      <span className="min-w-0 flex-1 truncate font-medium text-foreground">
        {plan.title}
      </span>

      <span className="flex max-w-full flex-wrap items-center gap-2 shrink-0">
        {isRunAllActive && (
          <span
            data-testid="plan-progress-run-all"
            className="inline-flex items-center rounded border border-primary/30 bg-primary/10 px-1.5 py-0.5 text-[11px] font-medium text-primary whitespace-nowrap"
          >
            Run all đang chạy
          </span>
        )}

        {progress.blockedByKeys.length > 0 &&
          progress.statusLabel !== "Chờ duyệt" && (
          <span
            data-testid={`plan-progress-blocked-${plan.id}`}
            className="inline-flex items-center rounded border border-amber-200 bg-amber-50 px-1.5 py-0.5 text-[11px] font-medium text-amber-700 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-300 whitespace-nowrap"
          >
            {`Chờ ${progress.blockedByKeys.join(", ")}`}
          </span>
        )}

        <span
          data-testid={`plan-progress-status-${plan.id}`}
          className={`inline-flex items-center rounded border px-1.5 py-0.5 text-[11px] font-medium whitespace-nowrap ${STATUS_BADGE_CLASSES[progress.statusKind]}`}
        >
          {progress.statusLabel}
        </span>

        <span className="flex items-center gap-1.5 shrink-0">
          <span
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={progress.total}
            aria-valuenow={progress.completed}
            aria-label={`${plan.title} ${progress.completed}/${progress.total}`}
            className="h-1.5 w-16 overflow-hidden rounded-full bg-muted"
          >
            <span
              className="block h-full rounded-full bg-primary transition-[width]"
              style={{ width: `${progress.percent}%` }}
            />
          </span>
          <span
            data-testid={`plan-progress-count-${plan.id}`}
            className="tabular-nums text-[11px] text-muted-foreground whitespace-nowrap"
          >
            {`${progress.completed}/${progress.total}`}
          </span>
        </span>
      </span>
    </button>
  )
}

export function PlanProgress({
  plans,
  selectedPlanId,
  onSelectPlan,
  usesIntegrationBranch = false,
  defaultExpandedCompleted = false,
}: PlanProgressProps) {
  const runningPlanId = useRunningPlanId()
  const [showCompleted, setShowCompleted] = useState(defaultExpandedCompleted)

  if (plans.length === 0) {
    return null
  }

  const items = plans.map((plan) => ({
    plan,
    progress: computePlanProgress(plan, { usesIntegrationBranch }),
  }))

  const activeItems = items.filter((item) => !item.progress.isFullyCompleted)
  const completedItems = items.filter((item) => item.progress.isFullyCompleted)

  return (
    <div
      data-testid="plan-progress"
      className="flex min-w-0 flex-col gap-1.5 rounded-lg border bg-card/50 p-2.5"
    >
      {activeItems.map(({ plan, progress }) => (
        <PlanProgressRow
          key={plan.id}
          plan={plan}
          progress={progress}
          isSelected={plan.id === selectedPlanId}
          isRunAllActive={Boolean(runningPlanId && plan.planId === runningPlanId)}
          onSelect={() => onSelectPlan(plan.id)}
        />
      ))}

      {completedItems.length > 0 && (
        <div className="flex min-w-0 flex-col gap-1.5">
          <button
            type="button"
            data-testid="plan-progress-completed-toggle"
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
              {completedItems.map(({ plan, progress }) => (
                <PlanProgressRow
                  key={plan.id}
                  plan={plan}
                  progress={progress}
                  isSelected={plan.id === selectedPlanId}
                  isRunAllActive={Boolean(
                    runningPlanId && plan.planId === runningPlanId
                  )}
                  onSelect={() => onSelectPlan(plan.id)}
                />
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
