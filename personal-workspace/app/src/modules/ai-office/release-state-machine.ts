import { type ReleaseState } from "./types"

export class InvalidReleaseTransitionError extends Error {
  constructor(
    public readonly from: ReleaseState,
    public readonly to: ReleaseState,
    message?: string
  ) {
    super(
      message ??
        `Invalid release state transition from '${from}' to '${to}'.`
    )
    this.name = "InvalidReleaseTransitionError"
  }
}

export const VALID_RELEASE_TRANSITIONS: Record<
  ReleaseState,
  readonly ReleaseState[]
> = {
  DRAFT: ["WAITING_DEPLOY_APPROVAL"],
  WAITING_DEPLOY_APPROVAL: ["DEPLOYING"],
  DEPLOYING: ["DEPLOYED", "FAILED"],
  DEPLOYED: ["ROLLING_BACK"],
  FAILED: ["WAITING_DEPLOY_APPROVAL", "ROLLING_BACK"],
  ROLLING_BACK: ["ROLLED_BACK", "FAILED"],
  ROLLED_BACK: [], // Terminal
} as const

export function canTransitionRelease(
  from: ReleaseState,
  to: ReleaseState
): boolean {
  if (from === to) return false
  const allowed = VALID_RELEASE_TRANSITIONS[from]
  return allowed ? allowed.includes(to) : false
}

export function assertValidReleaseTransition(
  from: ReleaseState,
  to: ReleaseState
): void {
  if (!canTransitionRelease(from, to)) {
    throw new InvalidReleaseTransitionError(from, to)
  }
}

export function getAllowedReleaseTransitions(
  state: ReleaseState
): readonly ReleaseState[] {
  return VALID_RELEASE_TRANSITIONS[state] ?? []
}

export function isTerminalReleaseState(state: ReleaseState): boolean {
  return state === "ROLLED_BACK"
}
