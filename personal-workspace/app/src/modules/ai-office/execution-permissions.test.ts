import { rolePermissionLimits } from "./roles"
import { describe, expect, it, vi } from "vitest"
import type { PrismaTransactionClient } from "./events"
import {
  CAPABILITIES, PermissionDeniedError, actionDigest, assertPlatformAction, buildPermissionSnapshot,
  loadPermissionState, type PermissionGrant, type PermissionState, type PlatformAction,
} from "./execution-permissions"

const identity = { projectId: "p1", taskId: "t1", actorId: "human-1", stage: "git", role: "platform" }
const action: PlatformAction = { capability: "git", action: "platform.git", target: "branch:feature", command: "git", args: ["push", "origin", "feature"], cwd: "/worktree" }
function fixture() {
  const state: PermissionState = {
    policy: { schemaVersion: 1, projectId: "p1", taskId: "t1", actorId: "human-1", project: [...CAPABILITIES], task: [...CAPABILITIES] }, grants: [], revoked: [],
  }
  const snapshot = buildPermissionSnapshot({ identity, requested: [...CAPABILITIES], system: CAPABILITIES, project: CAPABILITIES, role: rolePermissionLimits(identity.stage, identity.role), task: CAPABILITIES, state })
  const grant: PermissionGrant = { schemaVersion: 1, ...identity, grantId: "g1", capability: action.capability, action: action.action, target: action.target,
    actionDigest: actionDigest(snapshot, action), expiresAt: "2099-01-01T00:00:00Z" }
  state.grants.push(grant)
  return { state, snapshot, grant }
}

describe("execution permissions", () => {
  it("requires the intersection of all four ceilings", () => {
    const { state } = fixture()
    for (const ceiling of ["system", "project", "role", "task"] as const) {
      const limits = { system: CAPABILITIES, project: CAPABILITIES, role: CAPABILITIES, task: CAPABILITIES, [ceiling]: ["start"] as const }
      const snapshot = buildPermissionSnapshot({ identity, requested: ["start", "git"], ...limits, state })
      expect(snapshot.effective).toEqual(["start"])
      expect(snapshot.capabilities.git.reason).toBe("intersection-denied")
      expect(() => assertPlatformAction(snapshot, state, action)).toThrow(PermissionDeniedError)
    }
  })
  it("accepts an exact current grant and records its digest and expiry", () => {
    const { snapshot, state, grant } = fixture()
    expect(assertPlatformAction(snapshot, state, action)).toMatchObject({ grantRefs: ["g1"], actionDigest: grant.actionDigest, expiresAt: grant.expiresAt, hostMode: true })
  })
  it.each(["missing", "expired", "revoked", "actor", "project", "task", "stage", "role", "target", "digest"])("rejects a %s grant", (kind) => {
    const { snapshot, state, grant } = fixture()
    if (kind === "missing") state.grants = []
    else if (kind === "expired") grant.expiresAt = "2000-01-01T00:00:00Z"
    else if (kind === "revoked") state.revoked = ["g1"]
    else if (kind === "actor") grant.actorId = "agent-forged-actor"
    else if (kind === "project") grant.projectId = "p2"
    else if (kind === "task") grant.taskId = "t2"
    else if (kind === "stage") grant.stage = "implementation"
    else if (kind === "role") grant.role = "developer"
    else if (kind === "target") grant.target = "branch:main"
    else grant.actionDigest = "0".repeat(64)
    expect(() => assertPlatformAction(snapshot, state, action)).toThrow(PermissionDeniedError)
  })
  it.each([
    { args: ["push", "--force", "origin", "feature"] }, { cwd: "/other" }, { target: "branch:main" },
    { command: "docker" }, { input: "DROP DATABASE production" }, { env: { GIT_INDEX_FILE: "/other/index" } },
  ])("rejects changed action bytes: %j", (change) => {
    const { snapshot, state } = fixture()
    expect(() => assertPlatformAction(snapshot, state, { ...action, ...change })).toThrow(PermissionDeniedError)
  })
  it("invalidates frozen permissions when policy changes or disappears", () => {
    const { snapshot, state } = fixture()
    state.policy.task = ["start"]
    expect(() => assertPlatformAction(snapshot, state, action)).toThrow(/policy changed/)
    expect(() => assertPlatformAction(snapshot, undefined, action)).toThrow(/missing/)
  })
  it("never calls host file/network access CLI-enforced", () => {
    const { snapshot } = fixture()
    expect(snapshot.capabilities["fs.read"].enforcementMode).toBe("prompt-only")
    expect(snapshot.capabilities.network.enforcementMode).toBe("prompt-only")
    expect(snapshot.capabilities["fs.write"].enforcementMode).toBe("prompt-only")
  })
  it("rejects relative cwd and NUL argv before authorizing", () => {
    const { snapshot, state } = fixture()
    expect(() => assertPlatformAction(snapshot, state, { ...action, cwd: "relative" })).toThrow(/argv\/cwd\/target/)
    expect(() => assertPlatformAction(snapshot, state, { ...action, args: ["push\0"] })).toThrow(/argv\/cwd\/target/)
  })
  it("loads only scoped authenticated backend events; revocations survive a later duplicate grant", async () => {
    const { state, grant } = fixture()
    const event = (type: string, payload: object, projectId = "p1") => ({ projectId, taskId: "t1", type, payload })
    const findMany = vi.fn().mockResolvedValue([
      event("permissions.policy", { source: "authenticated-session", actorId: "human-1", policy: state.policy }),
      event("permissions.granted", { source: "agent", actorId: "human-1", grant: { ...grant, grantId: "forged" } }),
      event("permissions.granted", { source: "authenticated-session", actorId: "human-1", grant }, "p2"),
      event("permissions.granted", { source: "authenticated-session", actorId: "human-1", grant }),
      event("permissions.revoked", { source: "authenticated-session", actorId: "human-1", grantId: "g1" }),
      event("permissions.granted", { source: "authenticated-session", actorId: "human-1", grant }),
    ])
    const loaded = await loadPermissionState({ aiOfficeEvent: { findMany } } as unknown as PrismaTransactionClient, "p1", "t1")
    expect(loaded?.grants).toHaveLength(1)
    expect(loaded?.revoked).toEqual(["g1"])
    expect(findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { projectId: "p1", taskId: "t1", type: { in: expect.any(Array) } } }))
  })
})
