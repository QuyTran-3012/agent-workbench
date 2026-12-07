import { createHash } from "node:crypto"
import { z } from "zod"
import type { EnforcementMode, PermissionSnapshot } from "./execution-permissions"
import type { MemoryManifest } from "./project-memory-contract"
import type { RunContext } from "./run-context"
import type { ArtifactReference } from "./types"
import type { ReceiptBinding, VerificationReceipt } from "./verification-receipts"

export const HANDOFF_SCHEMA_VERSIONS = [1, 2] as const
export type HandoffSchemaVersion = (typeof HANDOFF_SCHEMA_VERSIONS)[number]

export const SHA256_HEX_REGEX = /^[a-f0-9]{64}$/i
export const GIT_REVISION_HEX_REGEX = /^[a-f0-9]{40,64}$/i

/**
 * Platform-owned canonical fields that an agent must never supply or overwrite
 * in its untrusted `handoff.json` output.
 */
export const CANONICAL_HANDOFF_FIELDS = [
  "schemaVersion",
  "verification",
  "handoffBinding",
  "identity",
  "projectId",
  "taskId",
  "taskRunId",
  "agentRunId",
  "fromStage",
  "toStage",
  "objective",
  "acceptanceCriteria",
  "references",
  "baseCommit",
  "inputTreeHash",
  "outputTreeHash",
  "branch",
  "allowedFiles",
  "dependencies",
  "rules",
  "resolverVersion",
  "indexDigest",
  "policyDigest",
  "memory",
  "memoryDigest",
  "permissions",
  "checks",
  "checksTrust",
  "receipts",
  "canonicalChecks",
  "manifestDigest",
] as const

const CANONICAL_FIELD_SET = new Set<string>(CANONICAL_HANDOFF_FIELDS)

const ContractArtifactReferenceSchema = z.object({
  path: z.string().min(1, "Artifact path is required"),
  type: z.string().min(1, "Artifact type is required"),
  sha256: z
    .string()
    .regex(SHA256_HEX_REGEX, "SHA256 must be a 64-character hex string"),
})

export const HandoffChangeItemSchema = z
  .object({
    path: z.string().min(1).max(500),
    summary: z.string().min(1).max(1000),
  })
  .strict()

export const AgentExtraCheckInputSchema = z
  .object({
    name: z.string().min(1).max(200),
    status: z.string().min(1).max(60).optional(),
    detail: z.string().max(1000).optional(),
  })
  .strict()

export const HandoffAgentExtraCheckSchema = z
  .object({
    name: z.string().min(1).max(200),
    status: z.string().min(1).max(60),
    detail: z.string().max(1000).optional(),
    verification: z.literal("agent-reported/unverified"),
  })
  .strict()

/**
 * Untrusted agent-supplied `handoff.json` for V2 enforced runs.
 * Rejects any platform-owned canonical field via `.strict()` and explicit guard.
 */
export const AgentHandoffSupplySchema = z
  .object({
    fromRole: z.string().min(1),
    toRole: z.string().min(1),
    artifacts: z.array(ContractArtifactReferenceSchema),
    claimedChecks: z.record(z.string(), z.unknown()).default({}),
    changes: z.array(HandoffChangeItemSchema).max(200).optional(),
    remainingRisks: z.array(z.string().min(1).max(1000)).max(50).optional(),
    blockers: z.array(z.string().min(1).max(1000)).max(50).optional(),
    nextStep: z.string().max(1000).nullable().optional(),
    extraChecks: z.array(AgentExtraCheckInputSchema).max(50).optional(),
  })
  .strict()

export type AgentHandoffSupply = z.infer<typeof AgentHandoffSupplySchema>

export const HandoffIdentityV2Schema = z
  .object({
    projectId: z.string().min(1),
    taskId: z.string().min(1),
    taskRunId: z.string().min(1),
    agentRunId: z.string().min(1),
    fromStage: z.string().min(1),
    toStage: z.string().min(1),
    fromRole: z.string().min(1),
    toRole: z.string().min(1),
  })
  .strict()

export const HandoffReferencesV2Schema = z
  .object({
    planId: z.string().min(1).nullable(),
    requestId: z.string().min(1).nullable(),
    briefRef: ContractArtifactReferenceSchema.nullable().optional(),
    acceptanceRef: ContractArtifactReferenceSchema.nullable().optional(),
    planRef: ContractArtifactReferenceSchema.nullable().optional(),
  })
  .strict()

export const HandoffDependencyRefSchema = z
  .object({
    taskId: z.string().min(1),
    taskKey: z.string().min(1).optional(),
    acceptedCommit: z.string().regex(GIT_REVISION_HEX_REGEX).nullable(),
    reportHash: z.string().regex(SHA256_HEX_REGEX).nullable(),
  })
  .strict()

export const HandoffRuleRefSchema = z
  .object({
    id: z.string().min(1),
    version: z.union([z.number().int().min(1), z.string().min(1)]),
    sha256: z.string().regex(SHA256_HEX_REGEX),
  })
  .strict()

export const HandoffMemoryEntryRefSchema = z
  .object({
    id: z.string().min(1),
    version: z.union([z.number().int().min(1), z.string().min(1)]),
    sha256: z.string().regex(SHA256_HEX_REGEX),
    status: z.string().min(1),
  })
  .strict()

/** Reserved optional memory envelope for T10. */
export const HandoffMemoryEnvelopeSchema = z
  .object({
    projectId: z.string().min(1),
    sourceCommit: z.string().regex(GIT_REVISION_HEX_REGEX).nullable(),
    indexDigest: z.string().regex(SHA256_HEX_REGEX).nullable(),
    entries: z.array(HandoffMemoryEntryRefSchema),
    memoryDigest: z.string().regex(SHA256_HEX_REGEX),
  })
  .strict()

export type HandoffMemoryEnvelope = z.infer<typeof HandoffMemoryEnvelopeSchema>

/** Converts a frozen MemoryManifest and its frozen digest into a canonical HandoffMemoryEnvelope. */
export function toHandoffMemoryEnvelope(input: {
  manifest: MemoryManifest
  memoryDigest: string
}): HandoffMemoryEnvelope {
  return {
    projectId: input.manifest.projectId,
    sourceCommit: GIT_REVISION_HEX_REGEX.test(input.manifest.sourceCommit)
      ? input.manifest.sourceCommit
      : null,
    indexDigest: SHA256_HEX_REGEX.test(input.manifest.indexDigest)
      ? input.manifest.indexDigest
      : null,
    entries: input.manifest.entries.map((e) => ({
      id: e.id,
      version: e.version,
      sha256: e.sha256,
      status: e.status,
    })),
    memoryDigest: input.memoryDigest,
  }
}

const ENFORCEMENT_MODES = [
  "platform-enforced",
  "cli-enforced",
  "post-action-detected",
  "prompt-only",
] as const

export const HandoffPermissionsEnvelopeSchema = z
  .object({
    requested: z.array(z.string().min(1)),
    effective: z.array(z.string().min(1)),
    enforcementMode: z.record(z.string().min(1), z.enum(ENFORCEMENT_MODES)),
    grantRefs: z.array(z.string().min(1)),
    policyDigest: z.string().regex(SHA256_HEX_REGEX).nullable(),
    hostMode: z.literal(true),
  })
  .strict()

export const HandoffCanonicalCheckSchema = z
  .object({
    checkId: z.string().min(1),
    script: z.string().min(1),
    revision: z
      .object({
        baseCommit: z.string().regex(GIT_REVISION_HEX_REGEX).nullable(),
        inputTreeHash: z.string().regex(GIT_REVISION_HEX_REGEX).nullable(),
        outputTreeHash: z.string().regex(GIT_REVISION_HEX_REGEX).nullable(),
      })
      .strict(),
    status: z.enum(["passed", "failed", "skipped", "blocked"]),
    exitCode: z.number().int().nullable(),
    timedOut: z.boolean(),
    required: z.boolean(),
    evidenceHash: z.string().regex(SHA256_HEX_REGEX),
  })
  .strict()

export const HandoffManifestV2Schema = z
  .object({
    schemaVersion: z.literal(2),
    handoffBinding: z.literal("platform-canonical"),
    identity: HandoffIdentityV2Schema,
    objective: z.string().min(1),
    acceptanceCriteria: z.array(z.string()),
    references: HandoffReferencesV2Schema,
    baseCommit: z.string().regex(GIT_REVISION_HEX_REGEX),
    inputTreeHash: z.string().regex(GIT_REVISION_HEX_REGEX),
    outputTreeHash: z.string().regex(GIT_REVISION_HEX_REGEX),
    branch: z.string().min(1),
    allowedFiles: z.array(z.string()),
    dependencies: z.array(HandoffDependencyRefSchema),
    rules: z.array(HandoffRuleRefSchema),
    resolverVersion: z.string().min(1),
    indexDigest: z.string().regex(SHA256_HEX_REGEX),
    policyDigest: z.string().regex(SHA256_HEX_REGEX),
    memory: HandoffMemoryEnvelopeSchema.nullable().optional(),
    permissions: HandoffPermissionsEnvelopeSchema,
    changes: z.array(HandoffChangeItemSchema),
    checks: z.array(HandoffCanonicalCheckSchema),
    checksTrust: z.enum(["runner-receipts", "agent-reported/unverified", "none"]),
    agentExtraChecks: z.array(HandoffAgentExtraCheckSchema),
    claimedChecks: z.record(z.string(), z.unknown()),
    artifacts: z.array(ContractArtifactReferenceSchema),
    remainingRisks: z.array(z.string()),
    blockers: z.array(z.string()),
    nextStep: z.string().nullable(),
  })
  .strict()

export type HandoffManifestV2 = z.infer<typeof HandoffManifestV2Schema>

export const LegacyHandoffV1Schema = z
  .object({
    schemaVersion: z.literal(1),
    legacy: z.literal(true),
    verification: z.literal("unverified"),
    identity: z
      .object({
        projectId: z.string().min(1).optional(),
        taskId: z.string().min(1).optional(),
        taskRunId: z.string().min(1).optional(),
        agentRunId: z.string().min(1).optional(),
        fromStage: z.string().min(1),
        toStage: z.string().min(1),
        fromRole: z.string().min(1),
        toRole: z.string().min(1),
      })
      .strict(),
    artifacts: z.array(ContractArtifactReferenceSchema),
    claimedChecks: z.record(z.string(), z.unknown()).default({}),
  })
  .strict()

export type LegacyHandoffV1 = z.infer<typeof LegacyHandoffV1Schema>

/**
 * Returns any platform-owned canonical keys present in an untrusted agent JSON object.
 */
export function findCanonicalFieldOverrides(raw: unknown): string[] {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return []
  return Object.keys(raw as Record<string, unknown>)
    .filter((key) => CANONICAL_FIELD_SET.has(key))
    .sort()
}

export interface BuildCanonicalHandoffV2Input {
  identity: {
    projectId: string
    taskId: string
    taskRunId: string
    agentRunId: string
    fromStage: string
    toStage: string
    fromRole: string
    toRole: string
  }
  objective: string
  acceptanceCriteria: readonly string[]
  references: {
    planId: string | null
    requestId: string | null
    briefRef?: ArtifactReference | null
    acceptanceRef?: ArtifactReference | null
    planRef?: ArtifactReference | null
  }
  baseCommit: string
  inputTreeHash: string
  outputTreeHash: string
  branch: string
  allowedFiles: readonly string[]
  dependencies: ReadonlyArray<{
    taskId: string
    taskKey?: string
    acceptedCommit: string | null
    reportHash: string | null
  }>
  rules: ReadonlyArray<{ id: string; version: number | string; sha256: string }>
  resolverVersion: string
  indexDigest: string
  policyDigest: string
  memory?: HandoffMemoryEnvelope | null
  permissionSnapshot?: PermissionSnapshot | null
  runContextPermissionFallback?: RunContext["permissionSnapshot"]
  receipts?: readonly VerificationReceipt[]
  receiptsVerified?: boolean
  artifacts: readonly ArtifactReference[]
  agentSupply: Pick<
    AgentHandoffSupply,
    "claimedChecks" | "changes" | "remainingRisks" | "blockers" | "nextStep" | "extraChecks"
  >
}

/**
 * Builds a platform-canonical HandoffV2 manifest by combining trusted platform
 * bindings with untrusted agent narrative/artifact refs (which never elevate checks).
 */
export function buildCanonicalHandoffV2(input: BuildCanonicalHandoffV2Input): HandoffManifestV2 {
  const permissionSnapshot = input.permissionSnapshot
  const enforcementMode: Record<string, EnforcementMode> = {}
  if (permissionSnapshot) {
    for (const [cap, dec] of Object.entries(permissionSnapshot.capabilities)) {
      if (dec.requested || dec.effective) {
        enforcementMode[cap] = dec.enforcementMode
      }
    }
  } else if (input.runContextPermissionFallback) {
    enforcementMode["fs.write"] = input.runContextPermissionFallback.enforcementMode
  }

  const canonicalChecks =
    input.receiptsVerified && input.receipts?.length
      ? input.receipts.map((r) => ({
          checkId: r.checkId,
          script: r.script,
          revision: {
            baseCommit: r.revision.baseCommit,
            inputTreeHash: r.revision.inputTreeHash,
            outputTreeHash: r.revision.outputTreeHash,
          },
          status: r.status,
          exitCode: r.exitCode,
          timedOut: r.timedOut,
          required: r.required,
          evidenceHash: r.evidenceHash,
        }))
      : []

  const agentExtraChecks = (input.agentSupply.extraChecks ?? []).map((c) => ({
    name: c.name,
    status: c.status ?? "reported",
    ...(c.detail !== undefined ? { detail: c.detail } : {}),
    verification: "agent-reported/unverified" as const,
  }))

  const hasAgentClaims =
    Object.keys(input.agentSupply.claimedChecks ?? {}).length > 0 || agentExtraChecks.length > 0

  const checksTrust: HandoffManifestV2["checksTrust"] =
    canonicalChecks.length > 0
      ? "runner-receipts"
      : input.identity.fromStage === "verification" || hasAgentClaims
        ? "agent-reported/unverified"
        : "none"

  const manifest: HandoffManifestV2 = {
    schemaVersion: 2,
    handoffBinding: "platform-canonical",
    identity: { ...input.identity },
    objective: input.objective,
    acceptanceCriteria: [...input.acceptanceCriteria],
    references: {
      planId: input.references.planId,
      requestId: input.references.requestId,
      ...(input.references.briefRef !== undefined ? { briefRef: input.references.briefRef } : {}),
      ...(input.references.acceptanceRef !== undefined
        ? { acceptanceRef: input.references.acceptanceRef }
        : {}),
      ...(input.references.planRef !== undefined ? { planRef: input.references.planRef } : {}),
    },
    baseCommit: input.baseCommit,
    inputTreeHash: input.inputTreeHash,
    outputTreeHash: input.outputTreeHash,
    branch: input.branch,
    allowedFiles: [...input.allowedFiles],
    dependencies: input.dependencies.map((d) => ({ ...d })),
    rules: input.rules.map((r) => ({ id: r.id, version: r.version, sha256: r.sha256 })),
    resolverVersion: input.resolverVersion,
    indexDigest: input.indexDigest,
    policyDigest: input.policyDigest,
    ...(input.memory ? { memory: input.memory } : {}),
    permissions: {
      requested: permissionSnapshot ? [...permissionSnapshot.requested] : [],
      effective: permissionSnapshot ? [...permissionSnapshot.effective] : [],
      enforcementMode,
      grantRefs: permissionSnapshot ? [...permissionSnapshot.grantRefs] : [],
      policyDigest: permissionSnapshot?.policyDigest ?? null,
      hostMode: true,
    },
    changes: (input.agentSupply.changes ?? []).map((c) => ({ path: c.path, summary: c.summary })),
    checks: canonicalChecks,
    checksTrust,
    agentExtraChecks,
    claimedChecks: { ...(input.agentSupply.claimedChecks ?? {}) },
    artifacts: input.artifacts.map((a) => ({ path: a.path, type: a.type, sha256: a.sha256 })),
    remainingRisks: [...(input.agentSupply.remainingRisks ?? [])],
    blockers: [...(input.agentSupply.blockers ?? [])],
    nextStep: input.agentSupply.nextStep ?? null,
  }

  return HandoffManifestV2Schema.parse(manifest)
}

export type HandoffV2VerificationErrorReason =
  | "schema_invalid"
  | "identity_mismatch"
  | "revision_mismatch"
  | "hash_mismatch"
  | "receipt_invalid"
  | "artifact_missing"

export interface VerifyCanonicalHandoffV2Expected {
  projectId?: string
  taskId?: string
  taskRunId?: string
  agentRunId?: string
  fromStage?: string
  toStage?: string
  fromRole?: string
  toRole?: string
  branch?: string
  baseCommit?: string
  inputTreeHash?: string
  outputTreeHash?: string
  resolverVersion?: string
  indexDigest?: string
  policyDigest?: string
  permissionPolicyDigest?: string | null
  memoryDigest?: string | null
  requiredArtifacts?: readonly string[]
  receipts?: readonly VerificationReceipt[]
  receiptBinding?: ReceiptBinding
  requirePassingReceipts?: boolean
}

export type VerifyCanonicalHandoffV2Result =
  | { ok: true; manifest: HandoffManifestV2 }
  | { ok: false; reason: HandoffV2VerificationErrorReason; detail: string }

/**
 * Validates a canonical HandoffV2 manifest against schema, identity, roles,
 * stages, git revisions, rule/policy/permission/memory digests, and runner receipts.
 */
export function verifyCanonicalHandoffV2(
  rawManifest: unknown,
  expected: VerifyCanonicalHandoffV2Expected = {}
): VerifyCanonicalHandoffV2Result {
  const parsed = HandoffManifestV2Schema.safeParse(rawManifest)
  if (!parsed.success) {
    return {
      ok: false,
      reason: "schema_invalid",
      detail: parsed.error.issues[0]?.message ?? "invalid HandoffManifestV2",
    }
  }
  const m = parsed.data

  const idChecks: Array<[string, string | undefined, string]> = [
    ["projectId", expected.projectId, m.identity.projectId],
    ["taskId", expected.taskId, m.identity.taskId],
    ["taskRunId", expected.taskRunId, m.identity.taskRunId],
    ["agentRunId", expected.agentRunId, m.identity.agentRunId],
    ["fromStage", expected.fromStage, m.identity.fromStage],
    ["toStage", expected.toStage, m.identity.toStage],
    ["fromRole", expected.fromRole, m.identity.fromRole],
    ["toRole", expected.toRole, m.identity.toRole],
  ]
  for (const [field, exp, actual] of idChecks) {
    if (exp !== undefined && exp !== actual) {
      return {
        ok: false,
        reason: "identity_mismatch",
        detail: `${field} mismatch: expected '${exp}', got '${actual}'`,
      }
    }
  }

  const revChecks: Array<[string, string | undefined, string]> = [
    ["branch", expected.branch, m.branch],
    ["baseCommit", expected.baseCommit, m.baseCommit],
    ["inputTreeHash", expected.inputTreeHash, m.inputTreeHash],
    ["outputTreeHash", expected.outputTreeHash, m.outputTreeHash],
  ]
  for (const [field, exp, actual] of revChecks) {
    if (exp !== undefined && exp.toLowerCase() !== actual.toLowerCase()) {
      return {
        ok: false,
        reason: "revision_mismatch",
        detail: `${field} mismatch: expected '${exp}', got '${actual}'`,
      }
    }
  }

  if (expected.resolverVersion !== undefined && expected.resolverVersion !== m.resolverVersion) {
    return {
      ok: false,
      reason: "identity_mismatch",
      detail: `resolverVersion mismatch: expected '${expected.resolverVersion}', got '${m.resolverVersion}'`,
    }
  }

  const digestChecks: Array<[string, string | null | undefined, string | null | undefined]> = [
    ["indexDigest", expected.indexDigest, m.indexDigest],
    ["policyDigest", expected.policyDigest, m.policyDigest],
    ["permissionPolicyDigest", expected.permissionPolicyDigest, m.permissions.policyDigest],
    ["memoryDigest", expected.memoryDigest, m.memory?.memoryDigest ?? null],
  ]
  for (const [field, exp, actual] of digestChecks) {
    if (exp !== undefined && (exp ?? null)?.toLowerCase() !== (actual ?? null)?.toLowerCase()) {
      return {
        ok: false,
        reason: "hash_mismatch",
        detail: `${field} mismatch`,
      }
    }
  }

  if (expected.memoryDigest && m.memory && m.memory.projectId !== m.identity.projectId) {
    return {
      ok: false,
      reason: "identity_mismatch",
      detail: "memory projectId mismatch",
    }
  }

  if (m.checks.length > 0 && m.checksTrust !== "runner-receipts") {
    return {
      ok: false,
      reason: "receipt_invalid",
      detail: "canonical checks present without runner-receipts trust",
    }
  }

  if (expected.receipts !== undefined) {
    if (m.checks.length !== expected.receipts.length) {
      return {
        ok: false,
        reason: "receipt_invalid",
        detail: `receipt count mismatch: expected ${expected.receipts.length}, got ${m.checks.length}`,
      }
    }
    for (let i = 0; i < expected.receipts.length; i++) {
      const r = expected.receipts[i]
      const c = m.checks[i]
      if (
        c.checkId !== r.checkId ||
        c.script !== r.script ||
        c.status !== r.status ||
        c.exitCode !== r.exitCode ||
        c.timedOut !== r.timedOut ||
        c.required !== r.required ||
        c.evidenceHash.toLowerCase() !== r.evidenceHash.toLowerCase() ||
        c.revision.baseCommit !== r.revision.baseCommit ||
        c.revision.inputTreeHash !== r.revision.inputTreeHash ||
        c.revision.outputTreeHash !== r.revision.outputTreeHash
      ) {
        return {
          ok: false,
          reason: "receipt_invalid",
          detail: `canonical check '${c.checkId}' does not match runner receipt`,
        }
      }
    }
  }

  if (expected.receiptBinding) {
    if (
      expected.receiptBinding.identity.projectId !== m.identity.projectId ||
      expected.receiptBinding.identity.taskId !== m.identity.taskId ||
      expected.receiptBinding.identity.taskRunId !== m.identity.taskRunId ||
      expected.receiptBinding.identity.agentRunId !== m.identity.agentRunId ||
      expected.receiptBinding.identity.stage !== m.identity.fromStage
    ) {
      return {
        ok: false,
        reason: "receipt_invalid",
        detail: "receipt binding identity mismatch",
      }
    }
    if (m.checks.length !== expected.receiptBinding.scripts.length) {
      return {
        ok: false,
        reason: "receipt_invalid",
        detail: "receipt binding script count mismatch",
      }
    }
    for (let i = 0; i < expected.receiptBinding.scripts.length; i++) {
      const c = m.checks[i]
      if (
        c.script !== expected.receiptBinding.scripts[i] ||
        c.revision.baseCommit !== expected.receiptBinding.baseCommit
      ) {
        return {
          ok: false,
          reason: "receipt_invalid",
          detail: `receipt binding mismatch at check ${i + 1}`,
        }
      }
      if (expected.requirePassingReceipts && (c.status !== "passed" || c.exitCode !== 0 || c.timedOut)) {
        return {
          ok: false,
          reason: "receipt_invalid",
          detail: `required check '${c.script}' did not pass`,
        }
      }
    }
  }

  if (expected.requiredArtifacts?.length) {
    const declared = new Set(m.artifacts.map((a) => a.path))
    for (const req of expected.requiredArtifacts) {
      if (!declared.has(req)) {
        return {
          ok: false,
          reason: "artifact_missing",
          detail: `manifest does not declare required artifact ${req}`,
        }
      }
    }
  }

  return { ok: true, manifest: m }
}

/**
 * Classifies persisted or historical handoff payloads without ever backfilling V1 into V2.
 */
export function summarizeHandoffVersion(raw: unknown): {
  schemaVersion: 1 | 2 | "unknown"
  legacy: boolean
  verification: "platform-canonical" | "unknown/unverified"
} {
  if (raw && typeof raw === "object" && (raw as { schemaVersion?: unknown }).schemaVersion === 2) {
    const parsed = HandoffManifestV2Schema.safeParse(raw)
    if (parsed.success) {
      return { schemaVersion: 2, legacy: false, verification: "platform-canonical" }
    }
    return { schemaVersion: "unknown", legacy: false, verification: "unknown/unverified" }
  }
  if (raw && typeof raw === "object") {
    const sv = (raw as { schemaVersion?: unknown }).schemaVersion
    if (sv === 1 || sv === undefined) {
      return { schemaVersion: 1, legacy: true, verification: "unknown/unverified" }
    }
  }
  return { schemaVersion: "unknown", legacy: true, verification: "unknown/unverified" }
}

export function computeManifestSha256(manifest: HandoffManifestV2 | LegacyHandoffV1): string {
  return createHash("sha256").update(JSON.stringify(manifest, null, 2)).digest("hex")
}

export interface AgentLeaseInput {
  id: string
  status: string
  heartbeatAt?: Date | string | null
  startedAt?: Date | string | null
}

/**
 * Evaluates whether an existing `running` agent run holds an active lease or an expired orphan lease.
 */
export function evaluateAgentLease(
  agentRun: AgentLeaseInput,
  options: { now?: number; heartbeatTimeoutMs?: number } = {}
): { state: "none" | "active" | "expired"; ageMs?: number } {
  if (agentRun.status !== "running") return { state: "none" }
  const now = options.now ?? Date.now()
  const timeoutMs = options.heartbeatTimeoutMs ?? 60_000
  const ref = agentRun.heartbeatAt ?? agentRun.startedAt
  if (!ref) return { state: "expired" }
  const ts = ref instanceof Date ? ref.getTime() : Date.parse(ref)
  if (!Number.isFinite(ts)) return { state: "expired" }
  const ageMs = now - ts
  return ageMs <= timeoutMs ? { state: "active", ageMs } : { state: "expired", ageMs }
}
