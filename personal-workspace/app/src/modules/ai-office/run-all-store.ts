import { useSyncExternalStore } from "react"
import { runAllPlan, type PlanTaskItem, type RunAllPlanOptions } from "./run-all-plan"

export interface RunAllState {
  running: boolean
  message: string
  controller: AbortController | null
  tasks: PlanTaskItem[] | null
}

export type StartRunAllOptions = Omit<
  RunAllPlanOptions,
  "planId" | "signal" | "onMessage"
> & {
  onMessage?: (message: string) => void
}

const EMPTY_STATE: RunAllState = Object.freeze({
  running: false,
  message: "",
  controller: null,
  tasks: null,
})

const entries = new Map<string, RunAllState>()
const listeners = new Set<() => void>()
let cachedRunningPlanId: string | null = null
let unloadListenerRegistered = false

function recomputeRunningPlanId(): void {
  for (const [planId, entry] of entries.entries()) {
    if (entry.running) {
      cachedRunningPlanId = planId
      return
    }
  }
  cachedRunningPlanId = null
}

function notifyListeners(): void {
  for (const listener of listeners) {
    listener()
  }
}

function setEntry(planId: string, next: RunAllState): void {
  entries.set(planId, next)
  recomputeRunningPlanId()
  notifyListeners()
}

function abortAllOnUnload(): void {
  let changed = false
  for (const [planId, entry] of entries.entries()) {
    if (entry.running && entry.controller) {
      entry.controller.abort()
      entries.set(planId, {
        ...entry,
        running: false,
        controller: null,
      })
      changed = true
    }
  }
  if (changed) {
    recomputeRunningPlanId()
    notifyListeners()
  }
}

function ensureUnloadListener(): void {
  if (unloadListenerRegistered) return
  if (typeof window !== "undefined" && typeof window.addEventListener === "function") {
    window.addEventListener("beforeunload", abortAllOnUnload)
    unloadListenerRegistered = true
  }
}

/** Subscribe to changes in the client-side run-all store. */
export function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

/** Return the current cached snapshot for a plan, or an empty snapshot. */
export function getSnapshot(planId: string): RunAllState {
  return entries.get(planId) ?? EMPTY_STATE
}

/** Return the server-side fallback snapshot for React hydration. */
export function getServerSnapshot(): RunAllState {
  return EMPTY_STATE
}

/** Return the planId that is currently running, or null if none is active. */
export function getRunningPlanIdSnapshot(): string | null {
  return cachedRunningPlanId
}

/** Start runAllPlan for a plan unless it is already running. */
export function start(planId: string, opts: StartRunAllOptions = {}): Promise<void> {
  const existing = entries.get(planId)
  if (existing?.running) {
    return Promise.resolve()
  }

  ensureUnloadListener()
  const controller = new AbortController()
  setEntry(planId, {
    running: true,
    message: "",
    controller,
    tasks: null,
  })

  return runAllPlan({
    ...opts,
    planId,
    signal: controller.signal,
    onTasks: (tasks) => {
      const current = entries.get(planId)
      if (current?.controller === controller) {
        setEntry(planId, { ...current, tasks })
      }
      opts.onTasks?.(tasks)
    },
    onMessage: (message) => {
      const current = entries.get(planId)
      if (current?.controller === controller) {
        setEntry(planId, { ...current, message })
      }
      opts.onMessage?.(message)
    },
  })
    .catch((err) => {
      if (!controller.signal.aborted) {
        const current = entries.get(planId)
        if (current?.controller === controller) {
          setEntry(planId, {
            ...current,
            message: err instanceof Error ? err.message : String(err),
          })
        }
      }
    })
    .finally(() => {
      const current = entries.get(planId)
      if (current?.controller === controller) {
        setEntry(planId, {
          ...current,
          running: false,
          controller: null,
        })
      }
    })
}

/** Explicitly stop an active run-all loop for the given plan. */
export function stop(planId: string): void {
  const entry = entries.get(planId)
  if (!entry || !entry.running) return
  entry.controller?.abort()
  setEntry(planId, {
    ...entry,
    running: false,
    controller: null,
    message: "Đã dừng gửi Start. Các task đã vào hàng đợi vẫn tiếp tục.",
  })
}

/** Clear cached live tasks for a plan so refreshed server task states take over. */
export function clearRunAllTasks(planId: string): void {
  const entry = entries.get(planId)
  if (!entry || entry.running || entry.tasks === null) return
  setEntry(planId, { ...entry, tasks: null })
}

/** Clear cached live tasks for all non-running plans after a server refresh. */
export function clearFinishedRunAllTasks(): void {
  let changed = false
  for (const [planId, entry] of entries.entries()) {
    if (!entry.running && entry.tasks !== null) {
      entries.set(planId, { ...entry, tasks: null })
      changed = true
    }
  }
  if (changed) {
    notifyListeners()
  }
}

/** React hook subscribing to run-all state for a single planId. */
export function useRunAllState(planId?: string): RunAllState {
  const select = () => (planId ? getSnapshot(planId) : EMPTY_STATE)
  return useSyncExternalStore(subscribe, select, select)
}

/** React hook returning the currently running planId, or null. */
export function useRunningPlanId(): string | null {
  return useSyncExternalStore(subscribe, getRunningPlanIdSnapshot, getRunningPlanIdSnapshot)
}

export const runAllStore = {
  subscribe,
  getSnapshot,
  getServerSnapshot,
  getRunningPlanIdSnapshot,
  start,
  stop,
  clearRunAllTasks,
  clearFinishedRunAllTasks,
}
