import { type TaskState } from "./types"

export class InvalidStateTransitionError extends Error {
  constructor(
    public readonly from: TaskState,
    public readonly to: TaskState,
    message?: string
  ) {
    super(
      message ??
        `Invalid task state transition from '${from}' to '${to}'.`
    )
    this.name = "InvalidStateTransitionError"
  }
}

export const VALID_TASK_TRANSITIONS: Record<TaskState, readonly TaskState[]> = {
  DRAFT: ["PLANNED", "CANCEL_REQUESTED"],
  PLANNED: ["WAITING_APPROVAL", "CANCEL_REQUESTED"],
  WAITING_APPROVAL: ["APPROVED", "CANCEL_REQUESTED"],
  APPROVED: ["WAITING_APPROVAL", "QUEUED", "BLOCKED", "CANCEL_REQUESTED"],
  BLOCKED: ["APPROVED", "QUEUED", "CANCEL_REQUESTED"],
  QUEUED: ["RUNNING", "CANCEL_REQUESTED"],
  RUNNING: [
    "VERIFYING",
    "PAUSE_REQUESTED",
    "FAILED",
    "NEEDS_INPUT",
    "CANCEL_REQUESTED",
  ],
  VERIFYING: ["RUNNING", "REVIEWING", "FAILED", "NEEDS_INPUT", "CANCEL_REQUESTED"],
  REVIEWING: ["RUNNING", "COMPLETED", "FAILED", "NEEDS_INPUT", "CANCEL_REQUESTED"],
  PAUSE_REQUESTED: ["PAUSED", "CANCEL_REQUESTED"],
  PAUSED: ["QUEUED", "CANCEL_REQUESTED"],
  CANCEL_REQUESTED: ["CANCELLED"],
  NEEDS_INPUT: ["QUEUED", "CANCEL_REQUESTED"], // A person decides, then Retry re-queues
  FAILED: ["QUEUED"], // Retry creates new run attempt and re-queues
  CANCELLED: ["QUEUED"], // Explicit retry creates a new attempt.
  COMPLETED: [], // Terminal
} as const

export function isRetryableTaskState(state: string): boolean {
  return state === "FAILED" || state === "NEEDS_INPUT" || state === "BLOCKED" || state === "CANCELLED"
}

export function canTransitionTask(from: TaskState, to: TaskState): boolean {
  if (from === to) return false
  const allowed = VALID_TASK_TRANSITIONS[from]
  return allowed ? allowed.includes(to) : false
}

export function assertValidTaskTransition(
  from: TaskState,
  to: TaskState
): void {
  if (!canTransitionTask(from, to)) {
    throw new InvalidStateTransitionError(from, to)
  }
}

export function getAllowedTaskTransitions(
  state: TaskState
): readonly TaskState[] {
  return VALID_TASK_TRANSITIONS[state] ?? []
}

export function isTerminalTaskState(state: TaskState): boolean {
  return state === "COMPLETED" || state === "CANCELLED"
}

export function isCancellableTaskState(state: TaskState): boolean {
  return !isTerminalTaskState(state) && state !== "CANCEL_REQUESTED"
}
