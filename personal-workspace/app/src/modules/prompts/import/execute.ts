import "server-only"

import { randomUUID } from "node:crypto"
import type { PrismaClient } from "@/generated/prisma/client"

import {
  LeaseLostError,
  updateSourceRunWithFencing,
  type FencedRunCounters,
} from "../data/crawl-repo"
import { normalizeRawPromptInput } from "../data/normalize"
import { updateMediaAssetStatusAndRollup } from "../data/media-repo"
import {
  ingestNormalizedOutcome,
  upsertNormalizedPrompt,
} from "../data/prompts-repo"
import type {
  MediaAssetStatus,
  MediaMappingConfidence,
  RawMediaCandidateInput,
  RawPromptNormalizationInput,
} from "../data/types"
import { computeManifestSha256 } from "./manifest"
import {
  defaultStorageAdapter,
  getPromptLegacyRoot,
  getPromptMediaRoot,
  resolveLegacyMediaFilePath,
} from "./storage-interop"
import type {
  ImportExecutionResult,
  LegacyImportCheckpoint,
  LegacyImportCheckpointCounters,
  LegacyImportManifest,
  LegacyStorageAdapter,
} from "./types"

function normalizeCheckpointCounters(
  initial?: Partial<LegacyImportCheckpointCounters>
): LegacyImportCheckpointCounters {
  return {
    totalProcessed: initial?.totalProcessed ?? 0,
    createdCount: initial?.createdCount ?? 0,
    revisionCount: initial?.revisionCount ?? 0,
    unchangedCount: initial?.unchangedCount ?? 0,
    mediaCopiedCount: initial?.mediaCopiedCount ?? 0,
    mediaFailedCount: initial?.mediaFailedCount ?? 0,
    missingMediaCount: initial?.missingMediaCount ?? 0,
    quarantinedCount: initial?.quarantinedCount ?? 0,
    skippedCount: initial?.skippedCount ?? 0,
  }
}

function buildCheckpoint(
  manifest: LegacyImportManifest,
  nextIndex: number,
  counters: LegacyImportCheckpointCounters
): LegacyImportCheckpoint {
  return {
    kind: "legacy_import",
    manifestId: manifest.manifestId,
    manifestSha256: manifest.manifestSha256,
    sourceSnapshotHash: manifest.sourceSnapshotHash,
    nextIndex,
    totalItems: manifest.items.length,
    counters: { ...counters },
  }
}

function toRunCounters(
  counters: LegacyImportCheckpointCounters,
  totalItems: number
): FencedRunCounters {
  return {
    discoveredCount: totalItems,
    processedCount: counters.totalProcessed,
    createdCount: counters.createdCount,
    updatedCount: counters.revisionCount,
    unchangedCount: counters.unchangedCount,
    needsReviewCount: counters.quarantinedCount,
    mediaReadyCount: counters.mediaCopiedCount,
    mediaMissingCount: counters.missingMediaCount,
    mediaFailedCount: counters.mediaFailedCount,
    errorCount: counters.mediaFailedCount + counters.quarantinedCount,
  }
}

export async function executeLegacyImport(
  db: PrismaClient,
  input: {
    manifest: LegacyImportManifest
    sourceId: string
    batchId?: string
    sourceRunId?: string
    leaseToken?: string
    legacyRoot?: string
    mediaRoot?: string
    dryRunOnly?: boolean
    chunkSize?: number
    startIndex?: number
    initialCounters?: Partial<LegacyImportCheckpointCounters>
    shouldAbort?: () => Promise<boolean> | boolean
    onChunk?: (progress: {
      processed: number
      total: number
      nextIndex: number
      checkpoint: LegacyImportCheckpoint
    }) => Promise<void> | void
    storage?: LegacyStorageAdapter
  }
): Promise<ImportExecutionResult> {
  const { manifest } = input
  const storage = input.storage ?? defaultStorageAdapter

  const legacyRoot =
    input.legacyRoot ??
    (storage.getPromptLegacyRoot
      ? storage.getPromptLegacyRoot()
      : getPromptLegacyRoot())

  const mediaRoot =
    input.mediaRoot ??
    (storage.getPromptMediaRoot
      ? storage.getPromptMediaRoot()
      : getPromptMediaRoot())

  const executionBatchId = input.batchId ?? `legacy-import-${randomUUID()}`

  // 1. Validate manifest integrity before executing
  const computedSha256 = computeManifestSha256(manifest.items)
  if (computedSha256.toLowerCase() !== manifest.manifestSha256.toLowerCase()) {
    throw new Error("MANIFEST_OUTDATED_PREVIEW_REQUIRED")
  }

  const counters = normalizeCheckpointCounters(input.initialCounters)
  const items = manifest.items
  const safeStartIndex = Math.max(
    0,
    Math.min(Math.trunc(input.startIndex ?? 0), items.length)
  )

  // If dry-run only requested
  if (input.dryRunOnly) {
    return {
      batchId: executionBatchId,
      sourceKey: manifest.sourceKey,
      manifestSha256: manifest.manifestSha256,
      totalProcessed: 0,
      createdCount: 0,
      revisionCount: 0,
      unchangedCount: 0,
      mediaCopiedCount: 0,
      mediaFailedCount: 0,
      missingMediaCount: manifest.mediaMissingCount,
      quarantinedCount: 0,
      skippedCount: 0,
      nextIndex: 0,
      checkpoint: buildCheckpoint(manifest, 0, counters),
    }
  }

  const resolvePathFn =
    storage.resolveLegacyMediaFilePath ?? resolveLegacyMediaFilePath
  const copyFn =
    storage.copyMediaToManagedStorage ??
    defaultStorageAdapter.copyMediaToManagedStorage!

  const leaseInfo =
    input.sourceRunId && input.leaseToken
      ? {
          sourceRunId: input.sourceRunId,
          leaseToken: input.leaseToken,
        }
      : undefined

  const chunkSize = Math.max(1, Math.min(100, input.chunkSize ?? 25))
  let nextIndex = safeStartIndex
  let cancelled = false
  let leaseLost = false

  const persistCheckpoint = async (index: number): Promise<boolean> => {
    const checkpoint = buildCheckpoint(manifest, index, counters)
    if (leaseInfo) {
      const res = await updateSourceRunWithFencing(db, {
        sourceRunId: leaseInfo.sourceRunId,
        leaseToken: leaseInfo.leaseToken,
        checkpointJson: checkpoint as unknown as Record<string, unknown>,
        counters: toRunCounters(counters, items.length),
      })
      if (!res.applied) {
        leaseLost = true
        return false
      }
    }
    await input.onChunk?.({
      processed: counters.totalProcessed,
      total: items.length,
      nextIndex: index,
      checkpoint,
    })
    return true
  }

  try {
    outer: for (let i = safeStartIndex; i < items.length; i += chunkSize) {
      if (input.shouldAbort && (await input.shouldAbort())) {
        cancelled = true
        nextIndex = i
        await persistCheckpoint(nextIndex)
        break
      }

      const chunkEnd = Math.min(i + chunkSize, items.length)
      let abortedItemIndex: number | null = null

      for (let idx = i; idx < chunkEnd; idx++) {
        if (input.shouldAbort && (await input.shouldAbort())) {
          cancelled = true
          abortedItemIndex = idx
          break
        }

        const item = items[idx]!
        const mediaInput: RawMediaCandidateInput[] = item.media.map(
          (m, mPos) => ({
            mediaKey:
              m.mediaKey ?? `${item.sourceIdentity}:${m.role}:${m.position ?? mPos}`,
            role: m.role,
            position: m.position ?? mPos,
            remoteUrl: m.remoteUrl ?? undefined,
            rawRemoteUrl: m.rawRemoteUrl ?? undefined,
            cdnOriginalUrl: m.cdnOriginalUrl ?? undefined,
            legacyRelativePath: m.sourceRelativePath ?? undefined,
            expectedMime: m.expectedMime ?? undefined,
            bytes: m.bytes ?? undefined,
            sha256: m.sha256 ?? undefined,
            status:
              m.status === "found"
                ? ("pending" as MediaAssetStatus)
                : m.status === "missing"
                  ? ("missing" as MediaAssetStatus)
                  : ("restricted" as MediaAssetStatus),
            mappingConfidence:
              m.mappingConfidence ??
              (m.status === "ambiguous"
                ? ("ambiguous" as MediaMappingConfidence)
                : ("exact" as MediaMappingConfidence)),
          })
        )

        const rawInput: RawPromptNormalizationInput = {
          sourceKey: manifest.sourceKey,
          rawId: item.legacyId,
          legacyId: item.legacyId,
          canonicalUrl: item.canonicalUrl,
          title: item.title,
          originalTitle: item.originalTitle,
          titleGenerated: item.titleGenerated,
          promptText: item.promptText,
          sourceType: item.sourceType,
          sourceModel: item.sourceModel,
          sourceModels: item.sourceModels,
          categories: item.categories,
          tags: item.tags,
          language: item.language,
          author: item.authorName
            ? {
                name: item.authorName,
                url: item.authorUrl,
              }
            : null,
          originalPostUrl: item.originalPostUrl,
          sourceUrls: item.sourceUrls,
          packSlug: item.packSlug,
          collectionTitle: item.collectionTitle,
          collectionUrl: item.collectionUrl,
          childKey: item.childKey,
          childRouteUrl: item.childRouteUrl,
          ambiguous: item.ambiguous,
          description: item.description,
          scrapedAtRaw: item.scrapedAtRaw,
          sourceCreatedAtRaw: item.sourceCreatedAtRaw,
          sourceUpdatedAtRaw: item.sourceUpdatedAtRaw,
          media: mediaInput,
          rawMetadata: item.rawMetadata,
        }

        const outcome = normalizeRawPromptInput(rawInput)

        if (outcome.status === "quarantined") {
          await ingestNormalizedOutcome(db, {
            sourceId: input.sourceId,
            outcome,
            batchId: input.batchId ?? null,
            sourceRunId: input.sourceRunId ?? null,
            lease: leaseInfo,
            isBaselineImport: true,
          })
          counters.quarantinedCount++
          counters.totalProcessed++
          continue
        }

        // Upsert normalized prompt inside lease-fenced transaction when run under a lease
        const upsertResult = await upsertNormalizedPrompt(db, {
          sourceId: input.sourceId,
          data: outcome.data,
          batchId: input.batchId ?? null,
          sourceRunId: input.sourceRunId ?? null,
          lease: leaseInfo,
          isBaselineImport: true,
        })

        if (upsertResult.action === "created") {
          counters.createdCount++
        } else if (upsertResult.action === "updated_revision") {
          counters.revisionCount++
        } else if (upsertResult.action === "unchanged") {
          counters.unchangedCount++
        } else if (upsertResult.action === "quarantined") {
          counters.quarantinedCount++
        }

        if (
          upsertResult.action !== "quarantined" &&
          upsertResult.revisionId
        ) {
          for (let mIdx = 0; mIdx < item.media.length; mIdx++) {
            if (input.shouldAbort && (await input.shouldAbort())) {
              cancelled = true
              // Item was upserted, but abort before finishing all media -> resume from this item cleanly
              // (upsert is idempotent and ready assets are skipped on resume)
              nextIndex = idx
              await persistCheckpoint(nextIndex)
              break outer
            }

            const m = item.media[mIdx]!

            if (m.status === "missing") {
              counters.missingMediaCount++
              continue
            }

            if (m.status === "found" && m.sourceRelativePath) {
              let sourceFilePath: string
              try {
                sourceFilePath = resolvePathFn(legacyRoot, m.sourceRelativePath)
              } catch {
                counters.mediaFailedCount++
                continue
              }

              const targetPosition = m.position ?? mIdx
              const pm = await db.promptMedia.findFirst({
                where: {
                  revisionId: upsertResult.revisionId,
                  position: targetPosition,
                },
                include: {
                  asset: true,
                },
              })

              if (pm?.asset) {
                if (pm.asset.status === "ready") {
                  continue
                }

                try {
                  const copyRes = await copyFn({
                    sourceFilePath,
                    storageKey: pm.asset.storageKey,
                    mediaRoot,
                    sourceRoot: legacyRoot,
                    expectedMime: m.expectedMime,
                    expectedSha256: m.sha256,
                    expectedBytes: m.bytes,
                  })

                  await db.$transaction(async (tx) => {
                    await updateMediaAssetStatusAndRollup(tx, {
                      assetId: pm.asset!.id,
                      status: "ready",
                      byteSize: copyRes.byteSize,
                      sha256: copyRes.sha256,
                      mimeType: copyRes.mimeType,
                      lease: leaseInfo,
                    })
                  })

                  counters.mediaCopiedCount++
                } catch (copyErr) {
                  if (copyErr instanceof LeaseLostError) {
                    throw copyErr
                  }
                  counters.mediaFailedCount++
                  const errMsg =
                    copyErr instanceof Error ? copyErr.message : String(copyErr)
                  try {
                    await db.$transaction(async (tx) => {
                      await updateMediaAssetStatusAndRollup(tx, {
                        assetId: pm.asset!.id,
                        status: "failed",
                        error: errMsg,
                        lease: leaseInfo,
                      })
                    })
                  } catch (failTxErr) {
                    if (failTxErr instanceof LeaseLostError) {
                      throw failTxErr
                    }
                  }
                }
              }
            }
          }
        }

        counters.totalProcessed++
      }

      if (abortedItemIndex !== null) {
        nextIndex = abortedItemIndex
        await persistCheckpoint(nextIndex)
        break
      }

      nextIndex = chunkEnd
      const applied = await persistCheckpoint(nextIndex)
      if (!applied) {
        leaseLost = true
        break
      }
    }
  } catch (err) {
    if (err instanceof LeaseLostError) {
      leaseLost = true
    } else {
      throw err
    }
  }

  return {
    batchId: executionBatchId,
    sourceKey: manifest.sourceKey,
    manifestSha256: manifest.manifestSha256,
    totalProcessed: counters.totalProcessed,
    createdCount: counters.createdCount,
    revisionCount: counters.revisionCount,
    unchangedCount: counters.unchangedCount,
    mediaCopiedCount: counters.mediaCopiedCount,
    mediaFailedCount: counters.mediaFailedCount,
    missingMediaCount: counters.missingMediaCount,
    quarantinedCount: counters.quarantinedCount,
    skippedCount: counters.skippedCount,
    cancelled,
    leaseLost,
    nextIndex,
    checkpoint: buildCheckpoint(manifest, nextIndex, counters),
  }
}
