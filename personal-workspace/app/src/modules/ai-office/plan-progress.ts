export interface PlanTaskDependency {
  key: string
  state: string
  merged?: boolean
  planLabel?: string
  isExternal?: boolean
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

export type TaskStatusKind =
  | "running"
  | "failed"
  | "needs_input"
  | "completed"
  | "approved"
  | "waiting_approval"
  | "cancelled"

const RUNNING_STATUS_STATES = new Set([
  "RUNNING",
  "VERIFYING",
  "REVIEWING",
  "QUEUED",
  "PAUSE_REQUESTED",
  "CANCEL_REQUESTED",
])

const PLAN_STATUS_PRIORITY: readonly TaskStatusKind[] = [
  "failed",
  "needs_input",
  "running",
  "approved",
  "waiting_approval",
  "completed",
  "cancelled",
]

/**
 * Map a task state string to its normalized UI status kind.
 */
export function taskStatusKind(state: string): TaskStatusKind {
  if (RUNNING_STATUS_STATES.has(state)) return "running"
  if (state === "FAILED") return "failed"
  if (state === "NEEDS_INPUT" || state === "BLOCKED") return "needs_input"
  if (state === "COMPLETED") return "completed"
  if (state === "APPROVED") return "approved"
  if (state === "CANCELLED") return "cancelled"
  return "waiting_approval"
}

/**
 * Aggregate a plan's task states into a single plan status kind by priority:
 * Lỗi > Cần bạn > Đang chạy > Sẵn sàng > Chờ duyệt > Hoàn tất (> Đã hủy).
 */
export function planStatusKind(tasks: ReadonlyArray<{ state: string }>): TaskStatusKind {
  if (tasks.length === 0) return "waiting_approval"
  const kinds = new Set(tasks.map((t) => taskStatusKind(t.state)))
  for (const candidate of PLAN_STATUS_PRIORITY) {
    if (kinds.has(candidate)) return candidate
  }
  return "waiting_approval"
}

export interface PlanProgressLabels {
  waiting?: string
  failedCount?: string
  completed?: string
  waitingApproval?: string
}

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
  waitingOnPlans: string[]
}

export const ACTIVE_TASK_STATES = new Set([
  "RUNNING",
  "VERIFYING",
  "REVIEWING",
  "QUEUED",
])

/**
 * Extract the short prefix (e.g. "P03" or "P02-E") before the first " · "
 * in a plan's request title, falling back to the full title.
 */
export function extractPlanLabel(title: string): string {
  const idx = title.indexOf(" · ")
  if (idx > 0) {
    const prefix = title.slice(0, idx).trim()
    if (prefix.length > 0) return prefix
  }
  return title
}

function isBlockingDep(
  dep: PlanTaskDependency,
  usesIntegrationBranch: boolean
): boolean {
  const isUnmerged =
    usesIntegrationBranch && dep.state === "COMPLETED" && dep.merged === false
  return dep.state !== "COMPLETED" || isUnmerged
}

/**
 * Return unique blocking dependencies in encounter order.
 */
export function getBlockingDependencies(
  dependsOn: PlanTaskDependency[] | undefined,
  usesIntegrationBranch = false
): PlanTaskDependency[] {
  if (!dependsOn || dependsOn.length === 0) return []
  const seen = new Set<string>()
  const result: PlanTaskDependency[] = []
  for (const dep of dependsOn) {
    if (isBlockingDep(dep, usesIntegrationBranch)) {
      const id =
        dep.isExternal && dep.planLabel ? `${dep.planLabel}\0${dep.key}` : dep.key
      if (!seen.has(id)) {
        seen.add(id)
        result.push(dep)
      }
    }
  }
  return result
}

/**
 * Format a single dependency for UI display:
 * "P02 · TASK-202" for external plan blockers, "TASK-401" for own-plan blockers.
 */
export function formatBlockingDependency(
  dep: Pick<PlanTaskDependency, "key" | "planLabel" | "isExternal">
): string {
  if (dep.isExternal && dep.planLabel) {
    return `${dep.planLabel} · ${dep.key}`
  }
  return dep.key
}

/**
 * Return formatted blocking dependency labels for UI display
 * ("P02 · TASK-202" for external blockers, "TASK-401" for own-plan blockers).
 */
export function formatBlockingDeps(
  dependsOn: PlanTaskDependency[] | undefined,
  usesIntegrationBranch = false
): string[] {
  return getBlockingDependencies(dependsOn, usesIntegrationBranch).map(
    formatBlockingDependency
  )
}

/**
 * Return unique formatted labels of external blocking dependencies across
 * non-completed, non-cancelled tasks in a plan, in plan order.
 */
export function getExternalBlockingLabels(
  plan: PlanProgressGroup,
  usesIntegrationBranch = false
): string[] {
  const seen = new Set<string>()
  const labels: string[] = []
  for (const task of plan.tasks) {
    if (task.state === "COMPLETED" || task.state === "CANCELLED") continue
    for (const dep of getBlockingDependencies(task.dependsOn, usesIntegrationBranch)) {
      if (!dep.isExternal) continue
      const formatted = formatBlockingDependency(dep)
      if (!seen.has(formatted)) {
        seen.add(formatted)
        labels.push(formatted)
      }
    }
  }
  return labels
}

/**
 * Return the dependency task keys blocking a task from starting.
 * A dependency blocks when its state is not COMPLETED, or when it is
 * COMPLETED with `merged === false` on a project using an integration branch.
 */
export function computeBlockedBy(
  dependsOn: PlanTaskDependency[] | undefined,
  usesIntegrationBranch = false
): string[] {
  const seen = new Set<string>()
  const result: string[] = []
  for (const dep of getBlockingDependencies(dependsOn, usesIntegrationBranch)) {
    if (!seen.has(dep.key)) {
      seen.add(dep.key)
      result.push(dep.key)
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
  opts?: { usesIntegrationBranch?: boolean; labels?: PlanProgressLabels }
): PlanProgressSummary {
  const nonCancelled = plan.tasks.filter((t) => t.state !== "CANCELLED")
  const total = nonCancelled.length
  const completed = nonCancelled.filter((t) => t.state === "COMPLETED").length
  const failedCount = nonCancelled.filter((t) => t.state === "FAILED").length
  const runningTask =
    nonCancelled.find((t) => ACTIVE_TASK_STATES.has(t.state)) ?? null
  const isFullyCompleted = total > 0 && completed === total
  const percent = total > 0 ? Math.round((completed / total) * 100) : 0
  const remaining = nonCancelled.filter((t) => t.state !== "COMPLETED")
  const allWaitingApproval =
    remaining.length > 0 &&
    remaining.every((t) => t.state === "WAITING_APPROVAL")

  const blockedTasks: BlockedTaskInfo[] = []
  const blockedKeySet = new Set<string>()
  const blockedByKeys: string[] = []
  const waitingOnPlanSet = new Set<string>()
  const waitingOnPlans: string[] = []

  for (const task of remaining) {
    const blockingDeps = getBlockingDependencies(
      task.dependsOn,
      opts?.usesIntegrationBranch
    )
    for (const dep of blockingDeps) {
      if (dep.isExternal && dep.planLabel && !waitingOnPlanSet.has(dep.planLabel)) {
        waitingOnPlanSet.add(dep.planLabel)
        waitingOnPlans.push(dep.planLabel)
      }
    }
  }

  if (!allWaitingApproval) {
    for (const task of remaining) {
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
  }

  const labels = opts?.labels
  let statusKind: PlanProgressStatusKind = "waiting"
  let statusLabel = labels?.waiting ?? "Đang chờ"
  if (runningTask) {
    statusKind = "running"
    statusLabel = runningTask.key
  } else if (failedCount > 0) {
    statusKind = "failed"
    const template = labels?.failedCount ?? "Có lỗi ({count})"
    statusLabel = template.replace("{count}", String(failedCount))
  } else if (isFullyCompleted) {
    statusKind = "completed"
    statusLabel = labels?.completed ?? "Đã xong"
  } else if (allWaitingApproval) {
    statusKind = "waiting"
    statusLabel = labels?.waitingApproval ?? "Chờ duyệt"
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
    waitingOnPlans,
  }
}

/**
 * Pick the default plan context on first load:
 * 1. The plan with a running task (or active run-all loop)
 * 2. Else among plans with at least one APPROVED task, the one with the most
 *    APPROVED tasks (ties broken by newest createdAt)
 * 3. Else the newest plan that is not fully COMPLETED
 * 4. Else "project" ("All plans")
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

  const createdAtMs = (plan: PlanProgressGroup): number => {
    if (plan.createdAt === undefined) return -Infinity
    const ms = new Date(plan.createdAt).getTime()
    return Number.isNaN(ms) ? -Infinity : ms
  }

  const withApproved = summaries
    .map((item) => ({
      plan: item.plan,
      approvedCount: item.plan.tasks.filter((t) => t.state === "APPROVED").length,
    }))
    .filter((item) => item.approvedCount > 0)

  if (withApproved.length > 0) {
    withApproved.sort((a, b) => {
      if (b.approvedCount !== a.approvedCount) {
        return b.approvedCount - a.approvedCount
      }
      return createdAtMs(b.plan) - createdAtMs(a.plan)
    })
    return withApproved[0].plan.id
  }

  const incomplete = summaries.filter((item) => !item.progress.isFullyCompleted)
  if (incomplete.length === 0) return "project"

  const withDates = incomplete.filter((item) => item.plan.createdAt !== undefined)
  if (withDates.length > 0) {
    withDates.sort(
      (a, b) => createdAtMs(b.plan) - createdAtMs(a.plan)
    )
    return withDates[0].plan.id
  }

  return incomplete[0].plan.id
}
