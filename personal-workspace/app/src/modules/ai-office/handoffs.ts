import path from "node:path"
import type { ExecutionStage, StageRunOutcome } from "./adapters/types"
import {
  ArtifactHashMismatchError,
  ArtifactPathTraversalError,
  ArtifactSizeLimitError,
  ArtifactSymlinkError,
  readArtifact,
  writeArtifactAtomic,
} from "./artifacts"
import { recordEvent, type PrismaTransactionClient } from "./events"
import {
  AgentHandoffSupplySchema,
  buildCanonicalHandoffV2,
  findCanonicalFieldOverrides,
  verifyCanonicalHandoffV2,
  type BuildCanonicalHandoffV2Input,
  type HandoffManifestV2,
  type VerifyCanonicalHandoffV2Expected,
} from "./handoff-contract"
import type { ArtifactReference } from "./types"
import { HandoffFileSchema, type HandoffFile } from "./validation"

export const REQUIRED_ARTIFACTS: Record<ExecutionStage, string[]> & Record<string, string[]> = {
  implementation: ["implementation.md", "changed-files.json"],
  verification: ["test-report.json"],
  security: ["security-report.md"],
  "browser-qa": ["browser-report.json", "browser-qa.md"],
  git: [],
  "final-review": ["final-review.md"],
  "ui-design": ["ux-spec.md", "design-spec.md", "tokens.json", "component-spec.md"],
  "ux-research": ["ux-spec.md"],
  wireframe: ["design-spec.md"],
  "design-system": ["tokens.json", "component-spec.md"],
  "design-validation": ["design-validation.md"],
}

export type HandoffRejectReason =
  | "exit_nonzero"
  | "timed_out"
  | "runner_failed"
  | "schema_invalid"
  | "artifact_missing"
  | "hash_mismatch"
  | "path_traversal"
  | "check_failed"
  | "canonical_override"
  | "identity_mismatch"
  | "revision_mismatch"
  | "receipt_invalid"

export type HandoffVerdict =
  | {
      ok: true
      schemaVersion: 1 | 2
      legacy: boolean
      verification: "platform-canonical" | "unverified"
      artifacts: ArtifactReference[]
      handoff: HandoffFile
      manifest?: HandoffManifestV2
    }
  | {
      ok: false
      schemaVersion?: 1 | 2
      reason: HandoffRejectReason
      detail: string
    }

const reject = (
  reason: HandoffRejectReason,
  detail: string,
  schemaVersion?: 1 | 2
): HandoffVerdict => ({
  ok: false,
  ...(schemaVersion ? { schemaVersion } : {}),
  reason,
  detail,
})

/** Never trust the agent's claims: re-hash every declared and required artifact from disk. */
export async function verifyHandoff(p: {
  stage: ExecutionStage
  outcome: StageRunOutcome
  outputDir: string
  contractMode?: "v1" | "v2"
  expectedFromRole?: string
  expectedToRole?: string
}): Promise<HandoffVerdict> {
  const { stage, outcome, outputDir } = p
  const mode = p.contractMode ?? "v1"
  const schemaVersion: 1 | 2 = mode === "v2" ? 2 : 1

  if (outcome.timedOut) return reject("timed_out", "stage timed out", schemaVersion)
  if (outcome.failureDetail) return reject("runner_failed", outcome.failureDetail, schemaVersion)
  if (outcome.exitCode !== 0) return reject("exit_nonzero", `exit code ${outcome.exitCode}`, schemaVersion)

  let handoff: HandoffFile
  try {
    const raw = await readArtifact(outputDir, "handoff.json")
    const rawJson: unknown = JSON.parse(raw.content)
    if (mode === "v2") {
      const overrides = findCanonicalFieldOverrides(rawJson)
      if (overrides.length > 0) {
        return reject(
          "canonical_override",
          `agent handoff.json cannot set canonical fields: ${overrides.join(", ")}`,
          2
        )
      }
      const parsed = AgentHandoffSupplySchema.safeParse(rawJson)
      if (!parsed.success) {
        return reject("schema_invalid", parsed.error.issues[0]?.message ?? "invalid handoff.json", 2)
      }
      if (p.expectedFromRole && parsed.data.fromRole !== p.expectedFromRole) {
        return reject(
          "identity_mismatch",
          `fromRole mismatch: expected '${p.expectedFromRole}', got '${parsed.data.fromRole}'`,
          2
        )
      }
      if (p.expectedToRole && parsed.data.toRole !== p.expectedToRole) {
        return reject(
          "identity_mismatch",
          `toRole mismatch: expected '${p.expectedToRole}', got '${parsed.data.toRole}'`,
          2
        )
      }
      handoff = parsed.data
    } else {
      const parsed = HandoffFileSchema.safeParse(rawJson)
      if (!parsed.success) {
        return reject("schema_invalid", parsed.error.issues[0]?.message ?? "invalid handoff.json", 1)
      }
      handoff = parsed.data
    }
  } catch (err) {
    return mapReadError(err, "handoff.json", schemaVersion)
  }

  const artifacts: ArtifactReference[] = []
  for (const ref of handoff.artifacts) {
    try {
      const res = await readArtifact(outputDir, ref.path, ref.sha256)
      artifacts.push({ path: ref.path, type: ref.type, sha256: res.sha256 })
    } catch (err) {
      return mapReadError(err, ref.path, schemaVersion)
    }
  }

  const declared = new Map<string, ArtifactReference>()
  for (const a of artifacts) {
    const norm = path.normalize(a.path)
    const prev = declared.get(norm)
    if (prev && prev.sha256.toLowerCase() !== a.sha256.toLowerCase()) {
      return reject("hash_mismatch", `conflicting hashes for artifact ${a.path}`, schemaVersion)
    }
    declared.set(norm, a)
  }

  for (const req of REQUIRED_ARTIFACTS[stage]) {
    if (!declared.has(path.normalize(req))) {
      return reject("artifact_missing", `handoff does not declare ${req}`, schemaVersion)
    }
  }

  return {
    ok: true,
    schemaVersion,
    legacy: mode === "v1",
    verification: mode === "v2" ? "platform-canonical" : "unverified",
    artifacts,
    handoff,
  }
}

/**
 * Builds, validates, and atomically writes the platform-owned canonical `handoff-manifest.json`.
 */
export async function writeCanonicalHandoffManifest(
  runDir: string,
  input: BuildCanonicalHandoffV2Input,
  expected: VerifyCanonicalHandoffV2Expected = {}
): Promise<
  | { ok: true; manifest: HandoffManifestV2; path: string; sha256: string }
  | { ok: false; reason: HandoffRejectReason; detail: string }
> {
  const manifest = buildCanonicalHandoffV2(input)
  const check = verifyCanonicalHandoffV2(manifest, {
    projectId: input.identity.projectId,
    taskId: input.identity.taskId,
    taskRunId: input.identity.taskRunId,
    agentRunId: input.identity.agentRunId,
    fromStage: input.identity.fromStage,
    toStage: input.identity.toStage,
    fromRole: input.identity.fromRole,
    toRole: input.identity.toRole,
    branch: input.branch,
    baseCommit: input.baseCommit,
    inputTreeHash: input.inputTreeHash,
    outputTreeHash: input.outputTreeHash,
    resolverVersion: input.resolverVersion,
    indexDigest: input.indexDigest,
    policyDigest: input.policyDigest,
    requiredArtifacts: REQUIRED_ARTIFACTS[input.identity.fromStage as ExecutionStage] ?? [],
    ...expected,
  })
  if (!check.ok) return { ok: false, reason: check.reason, detail: check.detail }

  const written = await writeArtifactAtomic(
    runDir,
    "handoff-manifest.json",
    JSON.stringify(check.manifest, null, 2)
  )
  return { ok: true, manifest: check.manifest, path: written.path, sha256: written.sha256 }
}

/**
 * Reads and verifies a persisted `handoff-manifest.json` from disk, including
 * manifest hash, V2 schema/identity/revision/receipt binding, and artifact hashes.
 */
export async function verifyCanonicalHandoffOnDisk(p: {
  manifestDir: string
  manifestFile?: string
  expectedManifestSha256?: string
  outputDir?: string
  expected?: VerifyCanonicalHandoffV2Expected
}): Promise<
  | { ok: true; manifest: HandoffManifestV2; sha256: string }
  | { ok: false; reason: HandoffRejectReason; detail: string }
> {
  const file = p.manifestFile ?? "handoff-manifest.json"
  let parsedJson: unknown
  let manifestSha256: string
  try {
    const raw = await readArtifact(p.manifestDir, file, p.expectedManifestSha256)
    manifestSha256 = raw.sha256
    parsedJson = JSON.parse(raw.content)
  } catch (err) {
    const mapped = mapReadError(err, file, 2)
    return mapped.ok ? { ok: false, reason: "check_failed", detail: "unexpected" } : mapped
  }

  const check = verifyCanonicalHandoffV2(parsedJson, p.expected)
  if (!check.ok) return { ok: false, reason: check.reason, detail: check.detail }

  if (p.outputDir) {
    for (const ref of check.manifest.artifacts) {
      try {
        await readArtifact(p.outputDir, ref.path, ref.sha256)
      } catch (err) {
        const mapped = mapReadError(err, ref.path, 2)
        return mapped.ok ? { ok: false, reason: "check_failed", detail: "unexpected" } : mapped
      }
    }
  }

  return { ok: true, manifest: check.manifest, sha256: manifestSha256 }
}

function mapReadError(err: unknown, file: string, schemaVersion?: 1 | 2): HandoffVerdict {
  if (err instanceof ArtifactPathTraversalError || err instanceof ArtifactSymlinkError)
    return reject("path_traversal", file, schemaVersion)
  if (err instanceof ArtifactHashMismatchError) return reject("hash_mismatch", file, schemaVersion)
  if (err instanceof ArtifactSizeLimitError) return reject("check_failed", `${file} is too large`, schemaVersion)
  if ((err as NodeJS.ErrnoException)?.code === "ENOENT") return reject("artifact_missing", file, schemaVersion)
  if (err instanceof SyntaxError) return reject("schema_invalid", `${file} is not valid JSON`, schemaVersion)
  // Any other fs error (EISDIR, EACCES, ...) is agent-output trouble: never throw.
  return reject("check_failed", `${file} unreadable`, schemaVersion)
}

export async function persistHandoffVerdict(
  tx: PrismaTransactionClient,
  p: {
    taskId: string
    fromRunId: string
    verdict: HandoffVerdict
    fromStage: string
    toStage: string
    fromRole?: string
    toRole?: string
    schemaVersion?: 1 | 2
    manifest?: HandoffManifestV2
    manifestRef?: { path: string; sha256: string }
  }
): Promise<string> {
  const { verdict } = p
  const task = await tx.aiOfficeTask.findUniqueOrThrow({
    where: { id: p.taskId },
    select: { projectId: true },
  })
  const manifest = p.manifest ?? (verdict.ok ? verdict.manifest : undefined)
  const schemaVersion: 1 | 2 = manifest
    ? 2
    : (p.schemaVersion ?? verdict.schemaVersion ?? 1)
  const fromRole = manifest
    ? manifest.identity.fromRole
    : verdict.ok
      ? verdict.handoff.fromRole
      : (p.fromRole ?? "unknown")
  const toRole = manifest
    ? manifest.identity.toRole
    : verdict.ok
      ? (p.toRole ?? verdict.handoff.toRole)
      : (p.toRole ?? "unknown")
  const accepted = verdict.ok

  const claimedChecks: Record<string, unknown> = verdict.ok
    ? manifest
      ? {
          ...verdict.handoff.claimedChecks,
          schemaVersion: 2,
          checksTrust: manifest.checksTrust,
          ...(p.manifestRef
            ? { manifestPath: p.manifestRef.path, manifestSha256: p.manifestRef.sha256 }
            : {}),
        }
      : {
          ...verdict.handoff.claimedChecks,
          schemaVersion: 1,
          verification: "unknown/unverified",
        }
    : {
        rejectionReason: verdict.reason,
        detail: verdict.detail,
        schemaVersion,
      }

  const row = await tx.aiOfficeHandoff.create({
    data: {
      taskId: p.taskId,
      fromRunId: p.fromRunId,
      fromRole,
      toRole,
      artifacts: verdict.ok ? (verdict.artifacts as unknown as object[]) : [],
      claimedChecks: claimedChecks as object,
      status: accepted ? "accepted" : "rejected",
      validatedAt: new Date(),
    },
  })
  const base = { projectId: task.projectId, taskId: p.taskId, runId: p.fromRunId }
  const payload = {
    fromStage: p.fromStage,
    toStage: p.toStage,
    fromRole,
    toRole,
    schemaVersion,
    ...(manifest
      ? {
          checksTrust: manifest.checksTrust,
          manifestSha256: p.manifestRef?.sha256 ?? null,
        }
      : {
          verification: "unknown/unverified",
        }),
  }
  await recordEvent(tx, { ...base, type: "handoff.created", payload })
  await recordEvent(tx, {
    ...base,
    type: accepted ? "handoff.accepted" : "handoff.rejected",
    payload: verdict.ok ? payload : { ...payload, reason: verdict.reason },
  })
  return row.id
}
