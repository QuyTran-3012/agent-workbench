export interface PlanTaskItem {
  id: string
  key: string
  title: string
  phase: string
  assignedRole: string
  priority: string
  state: string
  version: number
  workflowId?: string | null
  requiresUi?: boolean | null
  touchesBackend?: boolean | null
  workflowReason?: string | null
  browserQaRequested?: boolean
  dependencies?: Array<{
    dependsOnTask: { id: string; key: string; title: string; state: string; merged?: boolean }
  }>
}

export interface RunAllPlanOptions {
  planId: string
  signal: AbortSignal
  fetchImpl?: typeof fetch
  intervalMs?: number
  onTasks?: (tasks: PlanTaskItem[]) => void
  onMessage: (message: string) => void
  selectedTaskIds?: Set<string>
}

const activePlanIds = new Set<string>()

export async function runAllPlan(opts: RunAllPlanOptions): Promise<void> {
  const { planId, signal, fetchImpl = fetch, intervalMs = 3000, onTasks, onMessage } = opts

  if (activePlanIds.has(planId)) {
    return
  }
  activePlanIds.add(planId)

  let selectedIds = opts.selectedTaskIds ?? null
  const rejected = new Map<string, string>()
  const started = new Set<string>()
  const activeStates = new Set([
    "QUEUED",
    "RUNNING",
    "VERIFYING",
    "REVIEWING",
    "PAUSE_REQUESTED",
    "CANCEL_REQUESTED",
  ])

  try {
    onMessage("Đang chạy plan. Giữ tab này mở để tự khởi động các task tiếp theo.")

    try {
      while (!signal.aborted) {
        const response = await fetchImpl(`/api/ai-office/plans/${planId}?runAll=1`, {
          signal,
          cache: "no-store",
        })
        const result = await response.json()
        if (!response.ok || !result.ok) {
          throw new Error(result.error || "Không thể tải trạng thái plan.")
        }
        if (result.data.status !== "active") {
          throw new Error("Plan đang chạy đã được thay thế hoặc không còn hoạt động.")
        }

        const tasks: PlanTaskItem[] = result.data.tasks
        onTasks?.(tasks)

        if (!selectedIds) {
          selectedIds = new Set(
            tasks.filter((task) => task.state === "APPROVED").map((task) => task.id)
          )
        }

        const pending = tasks.filter(
          (task) =>
            selectedIds!.has(task.id) &&
            task.state === "APPROVED" &&
            !rejected.has(task.id)
        )
        let retry = false

        for (const task of pending) {
          if (signal.aborted) break
          if (
            task.dependencies?.some(
              (dependency) =>
                dependency.dependsOnTask.state !== "COMPLETED" ||
                !dependency.dependsOnTask.merged
            )
          ) {
            continue
          }

          const start = await fetchImpl(`/api/ai-office/tasks/${task.id}/start`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              expectedVersion: task.version,
              idempotencyKey: `plan-start-${task.id}-v${task.version}`,
            }),
            signal,
          })
          const payload = await start.json()
          if (start.ok && payload.ok) {
            started.add(task.id)
          } else if (payload.code === "ConcurrencyLimitExceededError") {
            retry = true
            break
          } else if (payload.code === "ConcurrencyVersionError") {
            retry = true
          } else {
            rejected.set(task.id, `${task.key}: ${payload.error || "Không thể Start"}`)
          }
        }

        const waiting = pending.filter(
          (task) => !started.has(task.id) && !rejected.has(task.id)
        )
        const active = tasks.some((task) => activeStates.has(task.state))
        const canUnblock = waiting.some((task) =>
          task.dependencies?.some(
            ({ dependsOnTask }) =>
              activeStates.has(dependsOnTask.state) ||
              (dependsOnTask.state === "COMPLETED" && !dependsOnTask.merged)
          )
        )

        if (
          !waiting.length ||
          (!active &&
            !retry &&
            !canUnblock &&
            !pending.some((task) => started.has(task.id)))
        ) {
          const remaining = waiting.map((task) => task.key)
          onMessage(
            [
              `Đã gửi Start cho ${started.size} task.`,
              remaining.length
                ? `Task còn chờ phụ thuộc hoàn tất và có trên nhánh nền: ${remaining.join(", ")}.`
                : "",
              ...rejected.values(),
            ]
              .filter(Boolean)
              .join(" ")
          )
          break
        }

        onMessage(
          `Đã gửi Start cho ${started.size} task. Còn ${waiting.length} task chờ lượt, phụ thuộc hoặc merge. Giữ tab này mở để tiếp tục.`
        )

        await new Promise<void>((resolve) => {
          if (signal.aborted) {
            resolve()
            return
          }
          const finish = () => {
            clearTimeout(timer)
            signal.removeEventListener("abort", finish)
            resolve()
          }
          const timer = setTimeout(finish, intervalMs)
          signal.addEventListener("abort", finish, { once: true })
        })
      }
    } catch (error) {
      if (!signal.aborted) {
        onMessage(error instanceof Error ? error.message : "Không thể chạy plan.")
      }
    }
  } finally {
    activePlanIds.delete(planId)
  }
}
