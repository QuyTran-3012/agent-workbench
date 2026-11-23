import path from "node:path"
import type { ExecutionStage, StageRunOutcome } from "./adapters/types"
import { ArtifactHashMismatchError, ArtifactPathTraversalError, ArtifactSizeLimitError, ArtifactSymlinkError, readArtifact } from "./artifacts"
import { recordEvent, type PrismaTransactionClient } from "./events"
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

export type HandoffVerdict =
  | { ok: true; artifacts: ArtifactReference[]; handoff: HandoffFile }
  | { ok: false; reason: HandoffRejectReason; detail: string }

const reject = (reason: HandoffRejectReason, detail: string): HandoffVerdict => ({ ok: false, reason, detail })

/** Never trust the agent's claims: re-hash every declared and required artifact from disk. */
export async function verifyHandoff(p: {
  stage: ExecutionStage
  outcome: StageRunOutcome
  outputDir: string
}): Promise<HandoffVerdict> {
  const { stage, outcome, outputDir } = p
  if (outcome.timedOut) return reject("timed_out", "stage timed out")
  if (outcome.failureDetail) return reject("runner_failed", outcome.failureDetail)
  if (outcome.exitCode !== 0) return reject("exit_nonzero", `exit code ${outcome.exitCode}`)

  let handoff: HandoffFile
  try {
    const raw = await readArtifact(outputDir, "handoff.json")
    const parsed = HandoffFileSchema.safeParse(JSON.parse(raw.content))
    if (!parsed.success) return reject("schema_invalid", parsed.error.issues[0]?.message ?? "invalid handoff.json")
    handoff = parsed.data
  } catch (err) {
    return mapReadError(err, "handoff.json")
  }

  const artifacts: ArtifactReference[] = []
  for (const ref of handoff.artifacts) {
    try {
      const res = await readArtifact(outputDir, ref.path, ref.sha256)
      artifacts.push({ path: ref.path, type: ref.type, sha256: res.sha256 })
    } catch (err) {
      return mapReadError(err, ref.path)
    }
  }
  const declared = new Map(handoff.artifacts.map((a) => [path.normalize(a.path), a]))
  for (const req of REQUIRED_ARTIFACTS[stage]) {
    if (!declared.has(path.normalize(req))) return reject("artifact_missing", `handoff does not declare ${req}`)
  }

  return { ok: true, artifacts, handoff }
}

function mapReadError(err: unknown, file: string): HandoffVerdict {
  if (err instanceof ArtifactPathTraversalError || err instanceof ArtifactSymlinkError)
    return reject("path_traversal", file)
  if (err instanceof ArtifactHashMismatchError) return reject("hash_mismatch", file)
  if (err instanceof ArtifactSizeLimitError) return reject("check_failed", `${file} is too large`)
  if ((err as NodeJS.ErrnoException)?.code === "ENOENT") return reject("artifact_missing", file)
  if (err instanceof SyntaxError) return reject("schema_invalid", `${file} is not valid JSON`)
  // Any other fs error (EISDIR, EACCES, ...) is agent-output trouble: never throw.
  return reject("check_failed", `${file} unreadable`)
}

export async function persistHandoffVerdict(
  tx: PrismaTransactionClient,
  p: { taskId: string; fromRunId: string; verdict: HandoffVerdict; fromStage: string; toStage: string; fromRole?: string; toRole?: string }
): Promise<string> {
  const { verdict } = p
  const task = await tx.aiOfficeTask.findUniqueOrThrow({
    where: { id: p.taskId },
    select: { projectId: true },
  })
  const fromRole = verdict.ok ? verdict.handoff.fromRole : (p.fromRole ?? "unknown")
  const toRole = verdict.ok ? verdict.handoff.toRole : (p.toRole ?? "unknown")
  const accepted = verdict.ok
  const row = await tx.aiOfficeHandoff.create({
    data: {
      taskId: p.taskId,
      fromRunId: p.fromRunId,
      fromRole,
      toRole,
      artifacts: verdict.ok ? (verdict.artifacts as unknown as object[]) : [],
      claimedChecks: verdict.ok
        ? (verdict.handoff.claimedChecks as object)
        : { rejectionReason: verdict.reason, detail: verdict.detail },
      status: accepted ? "accepted" : "rejected",
      validatedAt: new Date(),
    },
  })
  const base = { projectId: task.projectId, taskId: p.taskId, runId: p.fromRunId }
  const payload = { fromStage: p.fromStage, toStage: p.toStage, fromRole, toRole }
  await recordEvent(tx, { ...base, type: "handoff.created", payload })
  await recordEvent(tx, {
    ...base,
    type: accepted ? "handoff.accepted" : "handoff.rejected",
    payload: verdict.ok ? payload : { ...payload, reason: verdict.reason },
  })
  return row.id
}
