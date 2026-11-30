import { requestedRoleCapabilities, rolePermissionLimits, type ProfileSnapshotItem } from "./roles"
import { createHash } from "node:crypto"
import path from "node:path"
import { z } from "zod"
import type { PrismaTransactionClient } from "./events"

export const CAPABILITIES = ["start", "artifacts", "fs.read", "fs.write", "network", "git", "database", "deploy", "script"] as const
export type Capability = (typeof CAPABILITIES)[number]
export type EnforcementMode = "platform-enforced" | "cli-enforced" | "post-action-detected" | "prompt-only"
const capabilities = z.array(z.enum(CAPABILITIES)).max(CAPABILITIES.length).transform((v) => [...new Set(v)].sort())
const identity = { projectId: z.string().min(1), taskId: z.string().min(1), actorId: z.string().min(1) }
export const PermissionPolicySchema = z.object({
  schemaVersion: z.literal(1), ...identity,
  project: capabilities, task: capabilities,
}).strict()
export type PermissionPolicy = z.infer<typeof PermissionPolicySchema>
export const PermissionGrantSchema = z.object({
  schemaVersion: z.literal(1), ...identity, grantId: z.string().min(1),
  stage: z.string().min(1), role: z.string().min(1), capability: z.enum(CAPABILITIES),
  action: z.string().min(1), target: z.string().min(1), actionDigest: z.string().regex(/^[a-f0-9]{64}$/),
  expiresAt: z.string().datetime({ offset: true }),
}).strict()
export type PermissionGrant = z.infer<typeof PermissionGrantSchema>
export interface PermissionState {
  policy: PermissionPolicy
  grants: PermissionGrant[]
  revoked: string[]
}
export interface PermissionIdentity {
  projectId: string; taskId: string; actorId: string; stage: string; role: string
}
export interface PermissionSnapshot {
  schemaVersion: 1
  identity: PermissionIdentity
  requested: Capability[]
  effective: Capability[]
  capabilities: Record<Capability, { requested: boolean; effective: boolean; enforcementMode: EnforcementMode; reason: string }>
  policyDigest: string
  grantRefs: string[]
  expiresAt: string | null
  actionDigest: string | null
  hostMode: true
}
export interface PlatformAction {
  capability: Capability
  action: string
  target: string
  command: string
  args: string[]
  cwd: string
  /** Hash stdin/env instead of persisting potentially sensitive values. */
  input?: string | Buffer
  env?: Record<string, string | undefined>
}
const hash = (value: unknown) => createHash("sha256").update(JSON.stringify(value)).digest("hex")
export const permissionPolicyDigest = (policy: PermissionPolicy) => hash(PermissionPolicySchema.parse(policy))

export class PermissionDeniedError extends Error {
  constructor(public readonly reason: string, public readonly actionDigest?: string) {
    super(`Permission denied: ${reason}`)
    this.name = "PermissionDeniedError"
  }
}

export function buildPermissionSnapshot(input: {
  identity: PermissionIdentity; requested: Capability[]; system: readonly Capability[];
  project: readonly Capability[]; role: readonly Capability[]; task: readonly Capability[];
  state: PermissionState
}): PermissionSnapshot {
  const requested = [...new Set(input.requested)].sort()
  const ceilings = [input.system, input.project, input.role, input.task]
  const effective = requested.filter((c) => ceilings.every((set) => set.includes(c)))
  const decisions = Object.fromEntries(CAPABILITIES.map((capability) => {
    // No native CLI capability is claimed without a capability test. Host access remains reachable.
    // No post-action detector exists yet, so fs.write and non-platform git are prompt-only, not "detected".
    const enforcementMode: EnforcementMode = capability === "fs.write" || capability === "fs.read" || capability === "network"
        || (input.identity.role !== "platform" && ["git", "script", "database", "deploy"].includes(capability)) ? "prompt-only" : "platform-enforced"
    return [capability, {
      requested: requested.includes(capability), effective: effective.includes(capability), enforcementMode,
      reason: !requested.includes(capability) ? "not-requested" : !effective.includes(capability) ? "intersection-denied"
        : enforcementMode === "platform-enforced" ? "requires-current-action-grant" : "host-mode; no verified native CLI restriction",
    }]
  })) as PermissionSnapshot["capabilities"]
  const active = input.state.grants.filter((g) => !input.state.revoked.includes(g.grantId) && Date.parse(g.expiresAt) > Date.now()
    && g.projectId === input.identity.projectId && g.taskId === input.identity.taskId && g.actorId === input.identity.actorId
    && g.stage === input.identity.stage && g.role === input.identity.role)
  return {
    schemaVersion: 1, identity: { ...input.identity }, requested, effective, capabilities: decisions,
    policyDigest: permissionPolicyDigest(input.state.policy), grantRefs: active.map((g) => g.grantId).sort(),
    expiresAt: active.length ? active.map((g) => g.expiresAt).sort((a, b) => Date.parse(a) - Date.parse(b))[0] : null,
    actionDigest: null, hostMode: true,
  }
}

export function actionDigest(snapshot: PermissionSnapshot, action: PlatformAction): string {
  if (!path.isAbsolute(action.cwd) || !action.target || !action.command
    || [action.cwd, action.target, action.command, ...action.args].some((v) => typeof v !== "string" || v.includes("\0"))) {
    throw new PermissionDeniedError("invalid argv/cwd/target")
  }
  return hash({
    identity: { projectId: snapshot.identity.projectId, taskId: snapshot.identity.taskId, actorId: snapshot.identity.actorId,
      stage: snapshot.identity.stage, role: snapshot.identity.role }, policyDigest: snapshot.policyDigest,
    capability: action.capability, action: action.action, target: action.target,
    command: action.command, args: action.args, cwd: path.resolve(action.cwd),
    inputHash: createHash("sha256").update(action.input ?? "").digest("hex"),
    envHash: hash(Object.entries(action.env ?? {}).filter(([, v]) => v !== undefined).sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0)),
  })
}

/** Re-read authoritative events for every action. Never authorize from a saved effective array alone. */
export function assertPlatformAction(snapshot: PermissionSnapshot, state: PermissionState | undefined, action: PlatformAction, now = Date.now()): PermissionSnapshot {
  const digest = actionDigest(snapshot, action)
  if (!state || permissionPolicyDigest(state.policy) !== snapshot.policyDigest
    || state.policy.projectId !== snapshot.identity.projectId || state.policy.taskId !== snapshot.identity.taskId
    || state.policy.actorId !== snapshot.identity.actorId) throw new PermissionDeniedError("policy changed or missing", digest)
  const ceiling = rolePermissionLimits(snapshot.identity.stage, snapshot.identity.role)
  if (!snapshot.requested.includes(action.capability) || !snapshot.effective.includes(action.capability)
    || !ceiling.includes(action.capability) || !state.policy.project.includes(action.capability) || !state.policy.task.includes(action.capability)) {
    throw new PermissionDeniedError(`${action.capability}: intersection denied`, digest)
  }
  const grant = state.grants.find((g) => g.projectId === snapshot.identity.projectId && g.taskId === snapshot.identity.taskId
    && g.actorId === snapshot.identity.actorId && g.stage === snapshot.identity.stage && g.role === snapshot.identity.role
    && g.capability === action.capability && g.action === action.action && g.target === action.target
    && g.actionDigest === digest && Number.isFinite(Date.parse(g.expiresAt)) && Date.parse(g.expiresAt) > now
    && !state.revoked.includes(g.grantId))
  if (!grant) throw new PermissionDeniedError("no current grant for exact action/target/digest", digest)
  return { ...snapshot, grantRefs: [grant.grantId], expiresAt: grant.expiresAt, actionDigest: digest }
}

export interface PermissionGuard {
  snapshot: PermissionSnapshot
  readCurrent: () => Promise<PermissionState | undefined>
  action: Omit<PlatformAction, "command" | "args" | "cwd" | "input" | "env">
}
export async function checkProcessPermission(guard: PermissionGuard | undefined, invocation: Pick<PlatformAction, "command" | "args" | "cwd" | "input" | "env">) {
  if (guard) return assertPlatformAction(guard.snapshot, await guard.readCurrent(), { ...guard.action, ...invocation })
}

/** Only DB events emitted by the authenticated backend service are a grant source. Agent JSON is never accepted. */
export async function loadPermissionState(db: PrismaTransactionClient, projectId: string, taskId: string): Promise<PermissionState | undefined> {
  const events = await db.aiOfficeEvent.findMany({
    where: { projectId, taskId, type: { in: ["permissions.policy", "permissions.granted", "permissions.revoked"] } }, orderBy: { id: "asc" },
  })
  let policy: PermissionPolicy | undefined
  const grants = new Map<string, PermissionGrant>()
  const revoked = new Set<string>()
  for (const event of events) {
    if (event.projectId !== projectId || event.taskId !== taskId) continue
    const payload = event.payload as { source?: string; actorId?: string; policy?: unknown; grant?: unknown; grantId?: unknown } | null
    if (payload?.source !== "authenticated-session" || !payload.actorId) continue
    if (event.type === "permissions.policy") {
      const result = PermissionPolicySchema.safeParse(payload.policy)
      if (!result.success || result.data.projectId !== projectId || result.data.taskId !== taskId) throw new PermissionDeniedError("invalid trusted policy event")
      policy = result.data
    } else if (event.type === "permissions.granted") {
      const result = PermissionGrantSchema.safeParse(payload.grant)
      if (!result.success || result.data.projectId !== projectId || result.data.taskId !== taskId) throw new PermissionDeniedError("invalid trusted grant event")
      if (grants.has(result.data.grantId)) revoked.add(result.data.grantId) // ambiguous IDs fail closed
      else grants.set(result.data.grantId, result.data)
    } else if (event.type === "permissions.revoked" && typeof payload.grantId === "string") revoked.add(payload.grantId)
  }
  return policy ? { policy, grants: [...grants.values()], revoked: [...revoked] } : undefined
}

/** Always derive security snapshots from DB profiles, never StartTaskInput.profileSnapshot or skill declarations. */
export function capturePermissionSnapshots(state: PermissionState, profiles: Pick<ProfileSnapshotItem, "stage" | "role" | "permissions" | "enabled">[]): Record<string, PermissionSnapshot> {
  const snapshots: Record<string, PermissionSnapshot> = Object.create(null)
  for (const profile of profiles.filter((p) => p.enabled)) {
    if (snapshots[profile.stage]) continue // pipeline resolves the first enabled profile for a stage
    const requested = requestedRoleCapabilities(profile.stage, profile.permissions)
    snapshots[profile.stage] = buildPermissionSnapshot({
      identity: { projectId: state.policy.projectId, taskId: state.policy.taskId, actorId: state.policy.actorId, stage: profile.stage, role: profile.role }, requested,
      system: CAPABILITIES, project: state.policy.project, task: state.policy.task,
      role: rolePermissionLimits(profile.stage, profile.role), state,
    })
  }
  for (const stage of ["setup", "git", "push", "deployment", "preflight"]) {
    snapshots[`platform:${stage}`] = buildPermissionSnapshot({
      identity: { projectId: state.policy.projectId, taskId: state.policy.taskId, actorId: state.policy.actorId, stage, role: "platform" },
      requested: [...CAPABILITIES], system: CAPABILITIES, project: state.policy.project,
      role: rolePermissionLimits(stage, "platform"), task: state.policy.task, state,
    })
  }
  return snapshots
}
