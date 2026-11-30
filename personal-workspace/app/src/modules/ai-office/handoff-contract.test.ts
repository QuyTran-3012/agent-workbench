import { describe, expect, it } from "vitest"
import {
  AgentHandoffSupplySchema,
  buildCanonicalHandoffV2,
  CANONICAL_HANDOFF_FIELDS,
  computeManifestSha256,
  evaluateAgentLease,
  findCanonicalFieldOverrides,
  HandoffManifestV2Schema,
  LegacyHandoffV1Schema,
  summarizeHandoffVersion,
  toHandoffMemoryEnvelope,
  verifyCanonicalHandoffV2,
  type BuildCanonicalHandoffV2Input,
} from "./handoff-contract"
import { CAPABILITIES, capturePermissionSnapshots, type PermissionState } from "./execution-permissions"
import type { ReceiptBinding, VerificationReceipt } from "./verification-receipts"

const HASH_A = "a".repeat(64)
const HASH_B = "b".repeat(64)
const HASH_C = "c".repeat(64)
const COMMIT_1 = "1".repeat(40)
const TREE_1 = "2".repeat(40)
const TREE_2 = "3".repeat(40)

function makePermissionSnapshot() {
  const state: PermissionState = {
    policy: {
      schemaVersion: 1,
      projectId: "proj-1",
      taskId: "task-1",
      actorId: "human-1",
      project: [...CAPABILITIES],
      task: [...CAPABILITIES],
    },
    grants: [
      {
        schemaVersion: 1,
        projectId: "proj-1",
        taskId: "task-1",
        actorId: "human-1",
        grantId: "grant-1",
        stage: "verification",
        role: "qa-engineer",
        capability: "script",
        action: "platform.script",
        target: "/repo/app",
        actionDigest: HASH_C,
        expiresAt: "2099-01-01T00:00:00Z",
      },
    ],
    revoked: [],
  }
  return capturePermissionSnapshots(state, [
    { stage: "verification", role: "qa-engineer", enabled: true, permissions: { fs: "read_only" } },
  ]).verification
}

function makeReceipts(): { binding: ReceiptBinding; receipts: VerificationReceipt[] } {
  const identity = {
    projectId: "proj-1",
    taskId: "task-1",
    taskRunId: "tr-1",
    agentRunId: "ar-1",
    stage: "verification",
  }
  const binding: ReceiptBinding = {
    identity,
    baseCommit: COMMIT_1,
    inputTreeHash: TREE_1,
    treeHash: TREE_2,
    scripts: ["test"],
    cwd: "/repo/app",
    allowedFiles: ["src/a.ts"],
  }
  const receipts: VerificationReceipt[] = [
    {
      schemaVersion: 1,
      checkId: "required-1",
      identity,
      revision: { baseCommit: COMMIT_1, inputTreeHash: TREE_1, outputTreeHash: TREE_2 },
      script: "test",
      argv: ["node", "npm-cli.js", "run", "test"],
      cwd: "/repo/app",
      allowedFiles: ["src/a.ts"],
      environment: [],
      startedAt: "2026-11-30T00:00:00.000Z",
      endedAt: "2026-11-30T00:00:01.000Z",
      durationMs: 1000,
      exitCode: 0,
      timedOut: false,
      status: "passed",
      required: true,
      evidenceHash: HASH_A,
      evidencePath: "check-1.json",
      output: "ok",
    },
  ]
  return { binding, receipts }
}

function baseBuildInput(): BuildCanonicalHandoffV2Input {
  const perm = makePermissionSnapshot()
  const { receipts } = makeReceipts()
  return {
    identity: {
      projectId: "proj-1",
      taskId: "task-1",
      taskRunId: "tr-1",
      agentRunId: "ar-1",
      fromStage: "verification",
      toStage: "security",
      fromRole: "qa-engineer",
      toRole: "auditor",
    },
    objective: "TASK-1: Verify feature",
    acceptanceCriteria: ["npm run test"],
    references: {
      planId: "plan-1",
      requestId: "req-1",
      briefRef: { path: "brief.md", type: "text/markdown", sha256: HASH_A },
    },
    baseCommit: COMMIT_1,
    inputTreeHash: TREE_1,
    outputTreeHash: TREE_2,
    branch: "ai-office/TASK-1",
    allowedFiles: ["src/a.ts"],
    dependencies: [{ taskId: "task-0", taskKey: "TASK-0", acceptedCommit: COMMIT_1, reportHash: HASH_B }],
    rules: [{ id: "core", version: 1, sha256: HASH_A }],
    resolverVersion: "1",
    indexDigest: HASH_B,
    policyDigest: HASH_C,
    memory: {
      projectId: "proj-1",
      sourceCommit: COMMIT_1,
      indexDigest: HASH_A,
      entries: [{ id: "mem-1", version: 1, sha256: HASH_B, status: "accepted" }],
      memoryDigest: HASH_C,
    },
    permissionSnapshot: perm,
    receipts,
    receiptsVerified: true,
    artifacts: [{ path: "test-report.json", type: "application/json", sha256: HASH_A }],
    agentSupply: {
      claimedChecks: { passed: 1, failed: 0 },
      changes: [{ path: "src/a.ts", summary: "verified tests" }],
      remainingRisks: ["none"],
      blockers: [],
      nextStep: "security review",
      extraChecks: [{ name: "manual-smoke", status: "passed" }],
    },
  }
}

describe("handoff-contract", () => {
  it("detects every platform-owned canonical field in untrusted agent output", () => {
    for (const field of CANONICAL_HANDOFF_FIELDS) {
      expect(findCanonicalFieldOverrides({ [field]: "forged" })).toEqual([field])
    }
    expect(
      findCanonicalFieldOverrides({
        fromRole: "developer",
        toRole: "qa-engineer",
        artifacts: [],
        claimedChecks: {},
        changes: [],
      })
    ).toEqual([])
  })

  it("validates untrusted agent supply strictly and rejects canonical overrides", () => {
    const valid = AgentHandoffSupplySchema.safeParse({
      fromRole: "developer",
      toRole: "qa-engineer",
      artifacts: [{ path: "implementation.md", type: "text/markdown", sha256: HASH_A }],
      claimedChecks: {},
      changes: [{ path: "src/a.ts", summary: "implemented handler" }],
      remainingRisks: ["follow-up perf"],
      blockers: [],
      nextStep: "run verification",
      extraChecks: [{ name: "quick-check", status: "passed" }],
    })
    expect(valid.success).toBe(true)

    const withCanonical = AgentHandoffSupplySchema.safeParse({
      fromRole: "developer",
      toRole: "qa-engineer",
      artifacts: [],
      identity: { taskId: "forged" },
    })
    expect(withCanonical.success).toBe(false)
  })

  it("builds a canonical HandoffManifestV2 binding identity, revisions, rules, permissions, memory, and receipts", () => {
    const manifest = buildCanonicalHandoffV2(baseBuildInput())
    expect(HandoffManifestV2Schema.safeParse(manifest).success).toBe(true)
    expect(manifest.schemaVersion).toBe(2)
    expect(manifest.checksTrust).toBe("runner-receipts")
    expect(manifest.agentExtraChecks[0]).toMatchObject({
      name: "manual-smoke",
      verification: "agent-reported/unverified",
    })
    expect(manifest.permissions.hostMode).toBe(true)
    expect(manifest.permissions.grantRefs).toEqual(["grant-1"])
    expect(manifest.memory?.memoryDigest).toBe(HASH_C)
    expect(computeManifestSha256(manifest)).toMatch(/^[a-f0-9]{64}$/)
  })

  it("never promotes agent self-reported checks when runner receipts are absent or unverified", () => {
    const manifest = buildCanonicalHandoffV2({
      ...baseBuildInput(),
      receipts: [],
      receiptsVerified: false,
      agentSupply: {
        claimedChecks: { passed: 99, failed: 0, verified: true },
        extraChecks: [{ name: "agent-lint", status: "passed" }],
      },
    })
    expect(manifest.checks).toEqual([])
    expect(manifest.checksTrust).toBe("agent-reported/unverified")
    expect(manifest.agentExtraChecks[0].verification).toBe("agent-reported/unverified")
  })

  it("rejects wrong task, run, stage, role, revision, hash, schema, or receipt in verifyCanonicalHandoffV2", () => {
    const manifest = buildCanonicalHandoffV2(baseBuildInput())
    const { binding, receipts } = makeReceipts()

    expect(
      verifyCanonicalHandoffV2(manifest, {
        projectId: "proj-1",
        taskId: "task-1",
        taskRunId: "tr-1",
        agentRunId: "ar-1",
        fromStage: "verification",
        toStage: "security",
        fromRole: "qa-engineer",
        toRole: "auditor",
        branch: "ai-office/TASK-1",
        baseCommit: COMMIT_1,
        inputTreeHash: TREE_1,
        outputTreeHash: TREE_2,
        indexDigest: HASH_B,
        policyDigest: HASH_C,
        memoryDigest: HASH_C,
        requiredArtifacts: ["test-report.json"],
        receipts,
        receiptBinding: binding,
        requirePassingReceipts: true,
      }).ok
    ).toBe(true)

    expect(verifyCanonicalHandoffV2({}, {})).toMatchObject({ ok: false, reason: "schema_invalid" })
    expect(verifyCanonicalHandoffV2(manifest, { taskId: "wrong-task" })).toMatchObject({
      ok: false,
      reason: "identity_mismatch",
    })
    expect(verifyCanonicalHandoffV2(manifest, { taskRunId: "wrong-run" })).toMatchObject({
      ok: false,
      reason: "identity_mismatch",
    })
    expect(verifyCanonicalHandoffV2(manifest, { fromStage: "implementation" })).toMatchObject({
      ok: false,
      reason: "identity_mismatch",
    })
    expect(verifyCanonicalHandoffV2(manifest, { fromRole: "developer" })).toMatchObject({
      ok: false,
      reason: "identity_mismatch",
    })
    expect(verifyCanonicalHandoffV2(manifest, { baseCommit: "9".repeat(40) })).toMatchObject({
      ok: false,
      reason: "revision_mismatch",
    })
    expect(verifyCanonicalHandoffV2(manifest, { outputTreeHash: "9".repeat(40) })).toMatchObject({
      ok: false,
      reason: "revision_mismatch",
    })
    expect(verifyCanonicalHandoffV2(manifest, { policyDigest: HASH_A })).toMatchObject({
      ok: false,
      reason: "hash_mismatch",
    })
    expect(verifyCanonicalHandoffV2(manifest, { requiredArtifacts: ["missing.md"] })).toMatchObject({
      ok: false,
      reason: "artifact_missing",
    })

    const tamperedReceipt = [{ ...receipts[0], status: "failed" as const, exitCode: 1 }]
    expect(
      verifyCanonicalHandoffV2(manifest, { receipts: tamperedReceipt })
    ).toMatchObject({
      ok: false,
      reason: "receipt_invalid",
    })

    const forgedChecks = { ...manifest, checksTrust: "none" as const }
    expect(verifyCanonicalHandoffV2(forgedChecks, {})).toMatchObject({
      ok: false,
      reason: "receipt_invalid",
    })
  })

  it("labels legacy V1 handoffs as unknown/unverified and never backfills them to V2", () => {
    const legacyV1 = LegacyHandoffV1Schema.parse({
      schemaVersion: 1,
      legacy: true,
      verification: "unverified",
      identity: {
        fromStage: "implementation",
        toStage: "verification",
        fromRole: "developer",
        toRole: "qa-engineer",
      },
      artifacts: [],
      claimedChecks: {},
    })
    expect(summarizeHandoffVersion(legacyV1)).toEqual({
      schemaVersion: 1,
      legacy: true,
      verification: "unknown/unverified",
    })
    expect(summarizeHandoffVersion({ fromRole: "dev", toRole: "qa", artifacts: [] })).toEqual({
      schemaVersion: 1,
      legacy: true,
      verification: "unknown/unverified",
    })
    expect(summarizeHandoffVersion({ schemaVersion: 2, bogus: true })).toEqual({
      schemaVersion: "unknown",
      legacy: false,
      verification: "unknown/unverified",
    })
  })

  it("evaluates active vs expired agent leases", () => {
    const now = Date.UTC(2026, 10, 30, 12, 0, 0)
    expect(
      evaluateAgentLease(
        { id: "ar-1", status: "running", heartbeatAt: new Date(now - 5_000) },
        { now, heartbeatTimeoutMs: 60_000 }
      )
    ).toMatchObject({ state: "active" })
    expect(
      evaluateAgentLease(
        { id: "ar-1", status: "running", heartbeatAt: new Date(now - 120_000) },
        { now, heartbeatTimeoutMs: 60_000 }
      )
    ).toMatchObject({ state: "expired" })
    expect(evaluateAgentLease({ id: "ar-1", status: "paused" }, { now })).toEqual({ state: "none" })
  })

  it("handoff memoryDigest mismatch fails verification and field is absent when memory is off", () => {
    const manifestWithMemory = buildCanonicalHandoffV2({
      ...baseBuildInput(),
      memory: toHandoffMemoryEnvelope({
        manifest: {
          projectId: "proj-1",
          sourceCommit: COMMIT_1,
          indexDigest: HASH_A,
          entries: [{ id: "mem-1", version: 1, sha256: HASH_B, status: "accepted", selectionReason: "tags: db" }],
        },
        memoryDigest: HASH_C,
      }),
    })
    expect(manifestWithMemory.memory?.memoryDigest).toBe(HASH_C)
    expect(verifyCanonicalHandoffV2(manifestWithMemory, { memoryDigest: HASH_A })).toMatchObject({
      ok: false,
      reason: "hash_mismatch",
    })

    const manifestWithoutMemory = buildCanonicalHandoffV2({
      ...baseBuildInput(),
      memory: null,
    })
    expect("memory" in manifestWithoutMemory).toBe(false)
    expect(verifyCanonicalHandoffV2(manifestWithoutMemory, { memoryDigest: HASH_C })).toMatchObject({
      ok: false,
      reason: "hash_mismatch",
    })
  })
})
