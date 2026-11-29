export interface PlanTaskDependency {
  key: string
  state: string
  merged?: boolean
}

export interface PlanProgressTask {
  id: string
  key: string
  title: string
  state: string
  dependsOn?: PlanTaskDependency[]
}

export interface PlanProgressGroup {
  id: string
  title: string
  planId?: string
  createdAt?: string | number | Date
  tasks: PlanProgressTask[]
}

export interface BlockedTaskInfo {
  taskId: string
  taskKey: string
  blockedBy: string[]
}

export type PlanProgressStatusKind = "running" | "failed" | "completed" | "waiting"

export interface PlanProgressSummary {
  completed: number
  total: number
  percent: number
  failedCount: number
  runningTask: PlanProgressTask | null
  isFullyCompleted: boolean
  statusKind: PlanProgressStatusKind
  statusLabel: string
  blockedTasks: BlockedTaskInfo[]
  blockedByKeys: string[]
}

export const ACTIVE_TASK_STATES = new Set([
  "RUNNING",
  "VERIFYING",
  "REVIEWING",
  "QUEUED",
])

/**
 * Return the dependency task keys blocking a task from starting.
 * A dependency blocks when its state is not COMPLETED, or when it is
 * COMPLETED with `merged === false` on a project using an integration branch.
 */
export function computeBlockedBy(
  dependsOn: PlanTaskDependency[] | undefined,
  usesIntegrationBranch = false
): string[] {
  if (!dependsOn || dependsOn.length === 0) return []
  const seen = new Set<string>()
  const result: string[] = []
  for (const dep of dependsOn) {
    const isUnmerged =
      usesIntegrationBranch && dep.state === "COMPLETED" && dep.merged === false
    if (dep.state !== "COMPLETED" || isUnmerged) {
      if (!seen.has(dep.key)) {
        seen.add(dep.key)
        result.push(dep.key)
      }
    }
  }
  return result
}

/**
 * Compute progress counts, active task, failure count, and blocked dependencies
 * for a single plan group. Cancelled tasks are excluded from total N.
 */
export function computePlanProgress(
  plan: PlanProgressGroup,
  opts?: { usesIntegrationBranch?: boolean }
): PlanProgressSummary {
  const nonCancelled = plan.tasks.filter((t) => t.state !== "CANCELLED")
  const total = nonCancelled.length
  const completed = nonCancelled.filter((t) => t.state === "COMPLETED").length
  const failedCount = nonCancelled.filter((t) => t.state === "FAILED").length
  const runningTask =
    nonCancelled.find((t) => ACTIVE_TASK_STATES.has(t.state)) ?? null
  const isFullyCompleted = total > 0 && completed === total
  const percent = total > 0 ? Math.round((completed / total) * 100) : 0

  const blockedTasks: BlockedTaskInfo[] = []
  const blockedKeySet = new Set<string>()
  const blockedByKeys: string[] = []

  for (const task of nonCancelled) {
    if (task.state === "COMPLETED") continue
    const blockedBy = computeBlockedBy(
      task.dependsOn,
      opts?.usesIntegrationBranch
    )
    if (blockedBy.length > 0) {
      blockedTasks.push({
        taskId: task.id,
        taskKey: task.key,
        blockedBy,
      })
      for (const key of blockedBy) {
        if (!blockedKeySet.has(key)) {
          blockedKeySet.add(key)
          blockedByKeys.push(key)
        }
      }
    }
  }

  let statusKind: PlanProgressStatusKind = "waiting"
  let statusLabel = "Đang chờ"
  if (runningTask) {
    statusKind = "running"
    statusLabel = runningTask.key
  } else if (failedCount > 0) {
    statusKind = "failed"
    statusLabel = `Có lỗi (${failedCount})`
  } else if (isFullyCompleted) {
    statusKind = "completed"
    statusLabel = "Đã xong"
  }

  return {
    completed,
    total,
    percent,
    failedCount,
    runningTask,
    isFullyCompleted,
    statusKind,
    statusLabel,
    blockedTasks,
    blockedByKeys,
  }
}

/**
 * Pick the default plan context on first load:
 * 1. The plan with a running task (or active run-all loop)
 * 2. Else the newest plan that is not fully COMPLETED
 * 3. Else "project" ("All plans")
 */
export function pickDefaultPlanId(
  plans: PlanProgressGroup[],
  opts?: { runningPlanId?: string | null; usesIntegrationBranch?: boolean }
): string {
  if (plans.length === 0) return "project"

  if (opts?.runningPlanId) {
    const runAllMatch = plans.find((p) => p.planId === opts.runningPlanId)
    if (runAllMatch) return runAllMatch.id
  }

  const summaries = plans.map((plan) => ({
    plan,
    progress: computePlanProgress(plan, {
      usesIntegrationBranch: opts?.usesIntegrationBranch,
    }),
  }))

  const runningPlan = summaries.find((item) => item.progress.runningTask !== null)
  if (runningPlan) return runningPlan.plan.id

  const incomplete = summaries.filter((item) => !item.progress.isFullyCompleted)
  if (incomplete.length === 0) return "project"

  const withDates = incomplete.filter((item) => item.plan.createdAt !== undefined)
  if (withDates.length > 0) {
    withDates.sort(
      (a, b) =>
        new Date(b.plan.createdAt!).getTime() -
        new Date(a.plan.createdAt!).getTime()
    )
    return withDates[0].plan.id
  }

  return incomplete[0].plan.id
}
