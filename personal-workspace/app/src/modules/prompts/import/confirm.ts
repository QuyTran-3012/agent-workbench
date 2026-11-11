import "server-only"

import type { PrismaClient } from "@/generated/prisma/client"

import { canManagePrompts } from "../access"
import { PromptSourceKeySchema } from "../contracts"
import { createCrawlBatch } from "../jobs/actions"
import { loadVerifiedPersistedLegacyManifest } from "./manifest"
import type {
  ConfirmLegacyImportInput,
  LegacyImportEnqueueResult,
} from "./types"

/**
 * Verifies a persisted legacy import manifest and enqueues an asynchronous
 * background `legacy_import` crawl batch without executing the import inline.
 */
export async function confirmLegacyImportBatch(
  db: PrismaClient,
  input: ConfirmLegacyImportInput & {
    actorId?: string | null
    legacyRoot?: string
    manifestsRoot?: string
  }
): Promise<LegacyImportEnqueueResult> {
  if (input.actorId !== undefined && input.actorId !== null) {
    if (!input.actorId.trim()) {
      throw new Error("FORBIDDEN_PROMPTS_ADMIN_REQUIRED")
    }
    const actor = await db.user.findUnique({
      where: { id: input.actorId },
      select: { role: true, banned: true },
    })
    if (!actor || !canManagePrompts(actor)) {
      throw new Error("FORBIDDEN_PROMPTS_ADMIN_REQUIRED")
    }
  }

  const sourceKey = PromptSourceKeySchema.parse(input.sourceKey)

  const manifest = await loadVerifiedPersistedLegacyManifest({
    manifestId: input.manifestId,
    sourceKey,
    expectedManifestSha256: input.manifestSha256,
    expectedSourceSnapshotHash: input.sourceSnapshotHash,
    legacyRoot: input.legacyRoot,
    manifestsRoot: input.manifestsRoot,
  })

  const source = await db.promptSource.findUnique({
    where: { key: manifest.sourceKey },
    select: { id: true },
  })
  if (!source) {
    throw new Error(
      `PROMPT_SOURCE_NOT_FOUND: Source '${manifest.sourceKey}' not found`
    )
  }

  const batchResult = await createCrawlBatch(db, {
    mode: "legacy_import",
    triggerType: "manual",
    sourceIds: [source.id],
    triggeredById: input.actorId ?? null,
    idempotencyKey: `legacy-import:${manifest.manifestId}`,
    requestJson: {
      manifestId: manifest.manifestId,
      manifestSha256: manifest.manifestSha256,
      sourceSnapshotHash: manifest.sourceSnapshotHash,
      sourceKey: manifest.sourceKey,
      totalItems: manifest.totalItems,
    },
  })

  if (batchResult.status === "created") {
    return {
      status: "created",
      batchId: batchResult.batchId,
      sourceRunIds: batchResult.sourceRunIds,
      manifestId: manifest.manifestId,
      manifestSha256: manifest.manifestSha256,
      sourceSnapshotHash: manifest.sourceSnapshotHash,
      totalItems: manifest.totalItems,
    }
  }

  if (batchResult.status === "duplicate_idempotency") {
    const existingRuns = await db.crawlSourceRun.findMany({
      where: { batchId: batchResult.existingBatchId },
      select: { id: true },
      orderBy: [{ createdAt: "asc" }],
    })
    return {
      status: "duplicate_idempotency",
      batchId: batchResult.existingBatchId,
      sourceRunIds: existingRuns.map((run) => run.id),
      manifestId: manifest.manifestId,
      manifestSha256: manifest.manifestSha256,
      sourceSnapshotHash: manifest.sourceSnapshotHash,
      totalItems: manifest.totalItems,
    }
  }

  throw new Error("LEGACY_IMPORT_ENQUEUE_CONFLICT")
}
