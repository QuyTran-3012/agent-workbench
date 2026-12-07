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

export interface RunAllMessages {
  running: string
  loadFailed: string
  replaced: string
  startFailed: string
  /** Message after each polling round: how many were sent and how many are still waiting. */
  progress: (started: number, waiting: number) => string
  /** Final message when nothing more can start. */
  summary: (started: number, remaining: string[], rejected: string[]) => string
  runFailed: string
}

const RUN_ALL_MESSAGES: Record<"vi" | "en", RunAllMessages> = {
  vi: {
    running: "Đang chạy plan. Giữ tab này mở để tự khởi động các task tiếp theo.",
    loadFailed: "Không thể tải trạng thái plan.",
    replaced: "Plan đang chạy đã được thay thế hoặc không còn hoạt động.",
    startFailed: "Không thể Start",
    progress: (started, waiting) =>
      `Đã gửi Start cho ${started} task. Còn ${waiting} task chờ lượt, phụ thuộc hoặc merge. Giữ tab này mở để tiếp tục.`,
    summary: (started, remaining, rejected) =>
      [
        `Đã gửi Start cho ${started} task.`,
        remaining.length ? `Task còn chờ phụ thuộc hoàn tất và có trên nhánh nền: ${remaining.join(", ")}.` : "",
        ...rejected,
      ]
        .filter(Boolean)
        .join(" "),
    runFailed: "Không thể chạy plan.",
  },
  en: {
    running: "Running the plan. Keep this tab open so the next tasks start automatically.",
    loadFailed: "Could not load the plan status.",
    replaced: "The running plan was replaced or is no longer active.",
    startFailed: "Could not start",
    progress: (started, waiting) =>
      `Start sent for ${started} task(s). ${waiting} still waiting for a slot, a dependency or a merge. Keep this tab open to continue.`,
    summary: (started, remaining, rejected) =>
      [
        `Start sent for ${started} task(s).`,
        remaining.length ? `Waiting for dependencies to finish and reach the base branch: ${remaining.join(", ")}.` : "",
        ...rejected,
      ]
        .filter(Boolean)
        .join(" "),
    runFailed: "Could not run the plan.",
  },
}

/** Locale cookie name, same as `LOCALE_COOKIE` in lib/i18n (not imported to keep that dictionary out of the client bundle). */
const LOCALE_COOKIE_NAME = "locale"

export function runAllMessagesFor(locale: "vi" | "en"): RunAllMessages {
  return RUN_ALL_MESSAGES[locale]
}

/** Picks the messages from the locale cookie in the browser; English is the app default, Vietnamese in tests and on the server. */
function defaultRunAllMessages(): RunAllMessages {
  if (typeof document === "undefined") return RUN_ALL_MESSAGES.vi
  const m = document.cookie.match(new RegExp(`(?:^|; )${LOCALE_COOKIE_NAME}=([^;]*)`))
  return RUN_ALL_MESSAGES[m?.[1] === "vi" ? "vi" : "en"]
}

export interface RunAllPlanOptions {
  messages?: RunAllMessages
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
  const msg = opts.messages ?? defaultRunAllMessages()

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
    onMessage(msg.running)

    try {
      while (!signal.aborted) {
        const response = await fetchImpl(`/api/ai-office/plans/${planId}?runAll=1`, {
          signal,
          cache: "no-store",
        })
        const result = await response.json()
        if (!response.ok || !result.ok) {
          throw new Error(result.error || msg.loadFailed)
        }
        if (result.data.status !== "active") {
          throw new Error(msg.replaced)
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
            rejected.set(task.id, `${task.key}: ${payload.error || msg.startFailed}`)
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
          onMessage(msg.summary(started.size, remaining, [...rejected.values()]))
          break
        }

        onMessage(msg.progress(started.size, waiting.length))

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
        onMessage(error instanceof Error ? error.message : msg.runFailed)
      }
    }
  } finally {
    activePlanIds.delete(planId)
  }
}
