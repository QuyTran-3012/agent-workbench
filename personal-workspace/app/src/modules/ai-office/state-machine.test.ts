import { describe, expect, it } from "vitest"
import {
  assertValidTaskTransition,
  canTransitionTask,
  getAllowedTaskTransitions,
  InvalidStateTransitionError,
  isCancellableTaskState,
  isTerminalTaskState,
  VALID_TASK_TRANSITIONS,
} from "./state-machine"
import { TASK_STATES } from "./types"

describe("AI Office Task State Machine", () => {
  it("should allow valid standard SDLC lifecycle transitions", () => {
    // DRAFT -> PLANNED -> WAITING_APPROVAL -> APPROVED -> QUEUED -> RUNNING -> VERIFYING -> REVIEWING -> COMPLETED
    expect(canTransitionTask("DRAFT", "PLANNED")).toBe(true)
    expect(canTransitionTask("PLANNED", "WAITING_APPROVAL")).toBe(true)
    expect(canTransitionTask("WAITING_APPROVAL", "APPROVED")).toBe(true)
    expect(canTransitionTask("APPROVED", "QUEUED")).toBe(true)
    expect(canTransitionTask("QUEUED", "RUNNING")).toBe(true)
    expect(canTransitionTask("RUNNING", "VERIFYING")).toBe(true)
    expect(canTransitionTask("VERIFYING", "REVIEWING")).toBe(true)
    expect(canTransitionTask("REVIEWING", "COMPLETED")).toBe(true)
  })

  it("should allow plan invalidation: APPROVED -> WAITING_APPROVAL", () => {
    expect(canTransitionTask("APPROVED", "WAITING_APPROVAL")).toBe(true)
  })

  it("should allow blocking: APPROVED -> BLOCKED and unblocking: BLOCKED -> APPROVED", () => {
    expect(canTransitionTask("APPROVED", "BLOCKED")).toBe(true)
    expect(canTransitionTask("BLOCKED", "APPROVED")).toBe(true)
  })

  it("should allow verification loop feedback: VERIFYING -> RUNNING and REVIEWING -> RUNNING", () => {
    expect(canTransitionTask("VERIFYING", "RUNNING")).toBe(true)
    expect(canTransitionTask("REVIEWING", "RUNNING")).toBe(true)
  })

  it("should allow pause and resume transitions", () => {
    expect(canTransitionTask("RUNNING", "PAUSE_REQUESTED")).toBe(true)
    expect(canTransitionTask("PAUSE_REQUESTED", "PAUSED")).toBe(true)
    expect(canTransitionTask("PAUSED", "QUEUED")).toBe(true)
  })

  it("should allow failure and retry transitions", () => {
    expect(canTransitionTask("RUNNING", "FAILED")).toBe(true)
    expect(canTransitionTask("VERIFYING", "FAILED")).toBe(true)
    expect(canTransitionTask("REVIEWING", "FAILED")).toBe(true)
    expect(canTransitionTask("FAILED", "QUEUED")).toBe(true)
    expect(canTransitionTask("REVIEWING", "NEEDS_INPUT")).toBe(true)
    expect(canTransitionTask("NEEDS_INPUT", "QUEUED")).toBe(true)
    expect(canTransitionTask("NEEDS_INPUT", "CANCEL_REQUESTED")).toBe(true)
    expect(canTransitionTask("NEEDS_INPUT", "RUNNING")).toBe(false)
  })

  it("should allow cancellation flow", () => {
    expect(canTransitionTask("RUNNING", "CANCEL_REQUESTED")).toBe(true)
    expect(canTransitionTask("QUEUED", "CANCEL_REQUESTED")).toBe(true)
    expect(canTransitionTask("CANCEL_REQUESTED", "CANCELLED")).toBe(true)
  })

  it("should reject same-state transition", () => {
    for (const state of TASK_STATES) {
      expect(canTransitionTask(state, state)).toBe(false)
      expect(() => assertValidTaskTransition(state, state)).toThrow(
        InvalidStateTransitionError
      )
    }
  })

  it("should reject illegal jumping transitions", () => {
    expect(canTransitionTask("DRAFT", "COMPLETED")).toBe(false)
    expect(canTransitionTask("DRAFT", "RUNNING")).toBe(false)
    expect(canTransitionTask("WAITING_APPROVAL", "RUNNING")).toBe(false)
    expect(canTransitionTask("COMPLETED", "RUNNING")).toBe(false)
    expect(canTransitionTask("CANCELLED", "RUNNING")).toBe(false)
  })

  it("allows a new queued attempt after a blocked or cancelled task", () => {
    expect(canTransitionTask("BLOCKED", "QUEUED")).toBe(true)
    expect(canTransitionTask("CANCELLED", "QUEUED")).toBe(true)
  })

  it("should correctly identify terminal states", () => {
    expect(isTerminalTaskState("COMPLETED")).toBe(true)
    expect(isTerminalTaskState("CANCELLED")).toBe(true)
    expect(isTerminalTaskState("RUNNING")).toBe(false)
    expect(isTerminalTaskState("APPROVED")).toBe(false)
  })

  it("should correctly identify cancellable states", () => {
    expect(isCancellableTaskState("DRAFT")).toBe(true)
    expect(isCancellableTaskState("RUNNING")).toBe(true)
    expect(isCancellableTaskState("COMPLETED")).toBe(false)
    expect(isCancellableTaskState("CANCELLED")).toBe(false)
    expect(isCancellableTaskState("CANCEL_REQUESTED")).toBe(false)
  })

  it("should return correct allowed transitions list for each state", () => {
    for (const state of TASK_STATES) {
      const allowed = getAllowedTaskTransitions(state)
      expect(allowed).toEqual(VALID_TASK_TRANSITIONS[state])
    }
  })
})
