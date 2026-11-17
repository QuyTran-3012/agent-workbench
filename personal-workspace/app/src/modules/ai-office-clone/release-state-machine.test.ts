import { describe, expect, it } from "vitest"
import {
  assertValidReleaseTransition,
  canTransitionRelease,
  getAllowedReleaseTransitions,
  InvalidReleaseTransitionError,
  isTerminalReleaseState,
  VALID_RELEASE_TRANSITIONS,
} from "./release-state-machine"
import { RELEASE_STATES } from "./types"

describe("AI Office Clone Release State Machine (Pure Data)", () => {
  it("should allow standard release deployment transitions", () => {
    // DRAFT -> WAITING_DEPLOY_APPROVAL -> DEPLOYING -> DEPLOYED
    expect(canTransitionRelease("DRAFT", "WAITING_DEPLOY_APPROVAL")).toBe(true)
    expect(
      canTransitionRelease("WAITING_DEPLOY_APPROVAL", "DEPLOYING")
    ).toBe(true)
    expect(canTransitionRelease("DEPLOYING", "DEPLOYED")).toBe(true)
  })

  it("should allow deployment failure and retry transitions", () => {
    expect(canTransitionRelease("DEPLOYING", "FAILED")).toBe(true)
    expect(canTransitionRelease("FAILED", "WAITING_DEPLOY_APPROVAL")).toBe(true)
  })

  it("should allow rollback transitions", () => {
    expect(canTransitionRelease("DEPLOYED", "ROLLING_BACK")).toBe(true)
    expect(canTransitionRelease("FAILED", "ROLLING_BACK")).toBe(true)
    expect(canTransitionRelease("ROLLING_BACK", "ROLLED_BACK")).toBe(true)
    expect(canTransitionRelease("ROLLING_BACK", "FAILED")).toBe(true)
  })

  it("should reject same-state release transitions", () => {
    for (const state of RELEASE_STATES) {
      expect(canTransitionRelease(state, state)).toBe(false)
      expect(() => assertValidReleaseTransition(state, state)).toThrow(
        InvalidReleaseTransitionError
      )
    }
  })

  it("should reject illegal jumping transitions", () => {
    expect(canTransitionRelease("DRAFT", "DEPLOYED")).toBe(false)
    expect(canTransitionRelease("DRAFT", "DEPLOYING")).toBe(false)
    expect(canTransitionRelease("ROLLED_BACK", "DEPLOYING")).toBe(false)
  })

  it("should correctly identify terminal states", () => {
    expect(isTerminalReleaseState("ROLLED_BACK")).toBe(true)
    expect(isTerminalReleaseState("DEPLOYED")).toBe(false)
    expect(isTerminalReleaseState("DRAFT")).toBe(false)
  })

  it("should return correct allowed release transitions for each state", () => {
    for (const state of RELEASE_STATES) {
      const allowed = getAllowedReleaseTransitions(state)
      expect(allowed).toEqual(VALID_RELEASE_TRANSITIONS[state])
    }
  })
})
