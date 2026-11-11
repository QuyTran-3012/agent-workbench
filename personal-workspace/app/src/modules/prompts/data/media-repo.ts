import "server-only"

import { createHash, randomUUID } from "node:crypto"
import type { Prisma, PrismaClient } from "@/generated/prisma/client"

import {
  isSafePathSegment,
  isSafeRelativePath,
  redactLogMessage,
} from "../contracts"
import { assertActiveSourceRunLeaseTx } from "./crawl-repo"
import { computeMediaSummaryStatus } from "./normalize"
import type {
  MediaAssetStatus,
  MediaMappingConfidence,
  MediaRole,
  NormalizedMediaDescriptor,
  PromptMediaDTO,
  PromptMediaSummaryStatus,
  PromptSourceKey,
} from "./types"

type DbOrTx = PrismaClient | Prisma.TransactionClient

const MIME_TO_EXT: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/jpg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
  "video/mp4": "mp4",
  "video/webm": "webm",
  "video/quicktime": "mov",
}

function resolveMediaExtension(
  role: MediaRole,
  mimeType: string | null | undefined,
  pathHint: string | null | undefined
): string {
  if (mimeType) {
    const mimeExt = MIME_TO_EXT[mimeType.split(";")[0]!.trim().toLowerCase()]
    if (mimeExt) return mimeExt
  }
  if (pathHint) {
    const match = /\.([A-Za-z0-9]{2,5})$/.exec(pathHint.trim())
    if (match) {
      const ext = match[1]!.toLowerCase()
      if (/^[a-z0-9]+$/.test(ext)) return ext
    }
  }
  return role === "video" ? "mp4" : "jpg"
}

export function buildPromptMediaStorageKey(input: {
  sourceKey: PromptSourceKey
  promptId: string
  assetId: string
  role: MediaRole
  mimeType?: string | null
  pathHint?: string | null
}): string {
  if (
    !isSafePathSegment(input.sourceKey) ||
    !isSafePathSegment(input.promptId) ||
    !isSafePathSegment(input.assetId)
  ) {
    throw new Error("UNSAFE_MEDIA_STORAGE_KEY_SEGMENT")
  }
  const ext = resolveMediaExtension(input.role, input.mimeType, input.pathHint)
  const key = `${input.sourceKey}/${input.promptId}/${input.assetId}.${ext}`
  if (!isSafeRelativePath(key)) {
    throw new Error("UNSAFE_MEDIA_STORAGE_KEY")
  }
  return key
}

/**
 * Computes a deterministic physical fingerprint for media to distinguish
 * version changes on the same semantic mediaKey across revisions.
 */
export function computeMediaPhysicalFingerprint(item: {
  sha256?: string | null
  remoteUrl?: string | null
  rawRemoteUrl?: string | null
  legacyRelativePath?: string | null
  stagedRelativePath?: string | null
  bytes?: number | null
}): string {
  if (item.sha256 && item.sha256.trim().length > 0) {
    return `sha256:${item.sha256.trim().toLowerCase()}`
  }
  const sourceRef =
    item.remoteUrl ||
    item.rawRemoteUrl ||
    item.stagedRelativePath ||
    item.legacyRelativePath ||
    "unknown"
  const digest = createHash("sha256")
    .update(`${sourceRef}:${item.bytes ?? "none"}`)
    .digest("hex")
    .slice(0, 16)
  return `ref:${digest}`
}

export function buildPromptMediaApiUrl(assetId: string): string {
  return `/api/prompts/media/${encodeURIComponent(assetId)}`
}

export async function registerOrRecoverMediaAsset(
  tx: DbOrTx,
  input: {
    sourceKey: PromptSourceKey
    promptId: string
    role: MediaRole
    expectedMime?: string | null
    pathHint?: string | null
    bytes?: number | null
    sha256?: string | null
    status?: MediaAssetStatus
    idempotencyKey?: string | null
    error?: string | null
  }
): Promise<{ id: string; storageKey: string; status: MediaAssetStatus }> {
  if (input.sha256) {
    const existingReady = await tx.mediaAsset.findFirst({
      where: { sha256: input.sha256, status: "ready" },
      select: { id: true, storageKey: true, status: true },
    })
    if (existingReady) {
      return {
        id: existingReady.id,
        storageKey: existingReady.storageKey,
        status: existingReady.status as MediaAssetStatus,
      }
    }
  }

  if (input.idempotencyKey) {
    const existingByIdem = await tx.mediaAsset.findUnique({
      where: { idempotencyKey: input.idempotencyKey },
      select: { id: true, storageKey: true, status: true },
    })
    if (existingByIdem) {
      return {
        id: existingByIdem.id,
        storageKey: existingByIdem.storageKey,
        status: existingByIdem.status as MediaAssetStatus,
      }
    }
  }

  const assetId = randomUUID()
  const storageKey = buildPromptMediaStorageKey({
    sourceKey: input.sourceKey,
    promptId: input.promptId,
    assetId,
    role: input.role,
    mimeType: input.expectedMime,
    pathHint: input.pathHint,
  })

  const created = await tx.mediaAsset.create({
    data: {
      id: assetId,
      storageKey,
      mediaKind:
        input.role === "video"
          ? "video"
          : input.role === "image" ||
              input.role === "thumbnail" ||
              input.role === "derived_thumbnail"
            ? "image"
            : "other",
      mimeType: input.expectedMime ?? null,
      byteSize:
        typeof input.bytes === "number" && input.bytes >= 0
          ? BigInt(Math.trunc(input.bytes))
          : null,
      sha256: input.sha256 ?? null,
      status: input.status ?? "pending",
      lastError: input.error ? redactLogMessage(input.error) : null,
      lastCheckedAt: input.status === "ready" ? new Date() : null,
      idempotencyKey: input.idempotencyKey ?? null,
    },
    select: { id: true, storageKey: true, status: true },
  })

  return {
    id: created.id,
    storageKey: created.storageKey,
    status: created.status as MediaAssetStatus,
  }
}

/**
 * Links normalized media descriptors to a specific `PromptRevision` without
 * guessing positional pairings across unrelated arrays and preserving ambiguous flags.
 */
export async function syncRevisionMediaLinks(
  tx: DbOrTx,
  input: {
    sourceKey: PromptSourceKey
    promptId: string
    revisionId: string
    media: readonly NormalizedMediaDescriptor[]
  }
): Promise<{
  mediaSummaryStatus: PromptMediaSummaryStatus
  hasLocalMedia: boolean
}> {
  const existing = await tx.promptMedia.findMany({
    where: { revisionId: input.revisionId },
    select: { mediaKey: true, assetId: true },
  })
  const existingAssetByKey = new Map(
    existing.map((row) => [row.mediaKey, row.assetId])
  )

  const effectiveMediaItems: Array<{
    role: MediaRole
    status: MediaAssetStatus
    mappingConfidence: MediaMappingConfidence
  }> = []

  for (const item of input.media) {
    let assetId = existingAssetByKey.get(item.mediaKey) ?? null
    let assetStatus: MediaAssetStatus = "pending"

    const shouldAllocateAsset =
      item.mappingConfidence !== "ambiguous" &&
      (item.legacyRelativePath !== null ||
        item.stagedRelativePath !== null ||
        item.remoteUrl !== null ||
        item.status === "ready" ||
        item.status === "missing")

    if (shouldAllocateAsset) {
      const physicalFingerprint = computeMediaPhysicalFingerprint(item)
      const idempotencyKey = `${input.sourceKey}:${input.promptId}:${item.mediaKey}:${physicalFingerprint}`
      const requestedStatus: MediaAssetStatus =
        item.status === "failed" || item.status === "missing"
          ? item.status
          : "pending"

      const asset = await registerOrRecoverMediaAsset(tx, {
        sourceKey: input.sourceKey,
        promptId: input.promptId,
        role: item.role,
        expectedMime: item.expectedMime,
        pathHint:
          item.stagedRelativePath ?? item.legacyRelativePath ?? item.remoteUrl,
        bytes: item.bytes,
        sha256: item.sha256,
        status: requestedStatus,
        idempotencyKey,
        error: item.error,
      })
      assetId = asset.id
      assetStatus = asset.status
    }

    const effectiveStatus: MediaAssetStatus = assetId
      ? assetStatus
      : item.status === "ready"
        ? "pending"
        : item.status

    effectiveMediaItems.push({
      role: item.role,
      status: effectiveStatus,
      mappingConfidence: item.mappingConfidence,
    })

    await tx.promptMedia.upsert({
      where: {
        revisionId_mediaKey: {
          revisionId: input.revisionId,
          mediaKey: item.mediaKey,
        },
      },
      create: {
        revisionId: input.revisionId,
        assetId,
        mediaKey: item.mediaKey,
        role: item.role,
        position: item.position,
        remoteUrl: item.remoteUrl,
        rawRemoteUrl: item.rawRemoteUrl,
        cdnOriginalUrl: item.cdnOriginalUrl,
        legacyRelativePath: item.legacyRelativePath,
        expectedMime: item.expectedMime,
        status: effectiveStatus,
        mappingConfidence: item.mappingConfidence,
        errorMessage: item.error ? redactLogMessage(item.error) : null,
      },
      update: {
        assetId: assetId ?? undefined,
        role: item.role,
        position: item.position,
        remoteUrl: item.remoteUrl,
        rawRemoteUrl: item.rawRemoteUrl,
        cdnOriginalUrl: item.cdnOriginalUrl,
        legacyRelativePath: item.legacyRelativePath,
        expectedMime: item.expectedMime,
        status: effectiveStatus,
        mappingConfidence: item.mappingConfidence,
        errorMessage: item.error ? redactLogMessage(item.error) : null,
      },
    })
  }

  return computeMediaSummaryStatus(effectiveMediaItems)
}

export async function updateMediaAssetStatusAndRollup(
  tx: Prisma.TransactionClient,
  input: {
    assetId: string
    status: MediaAssetStatus
    mimeType?: string | null
    byteSize?: bigint | number | null
    sha256?: string | null
    error?: string | null
    checkedAt?: Date
    lease?: {
      sourceRunId: string
      leaseToken: string
      now?: Date
    }
  }
): Promise<void> {
  if (input.lease) {
    await assertActiveSourceRunLeaseTx(tx, {
      sourceRunId: input.lease.sourceRunId,
      leaseToken: input.lease.leaseToken,
      now: input.lease.now,
    })
  }
  const checkedAt = input.checkedAt ?? new Date()
  const sanitizedError = input.error ? redactLogMessage(input.error) : null

  await tx.mediaAsset.update({
    where: { id: input.assetId },
    data: {
      status: input.status,
      mimeType: input.mimeType !== undefined ? input.mimeType : undefined,
      byteSize:
        input.byteSize !== undefined
          ? input.byteSize === null
            ? null
            : typeof input.byteSize === "bigint"
              ? input.byteSize
              : BigInt(Math.trunc(input.byteSize))
          : undefined,
      sha256: input.sha256 !== undefined ? input.sha256 : undefined,
      lastError: sanitizedError,
      lastCheckedAt: checkedAt,
    },
  })

  await tx.promptMedia.updateMany({
    where: { assetId: input.assetId },
    data: {
      status: input.status,
      errorMessage: sanitizedError,
    },
  })

  const linkedMedia = await tx.promptMedia.findMany({
    where: { assetId: input.assetId },
    select: {
      revision: {
        select: {
          currentForEntry: { select: { id: true, currentRevisionId: true } },
        },
      },
    },
  })

  const promptIds = new Set<string>()
  for (const row of linkedMedia) {
    const entry = row.revision.currentForEntry
    if (entry) promptIds.add(entry.id)
  }

  for (const promptId of promptIds) {
    const entry = await tx.promptEntry.findUnique({
      where: { id: promptId },
      select: { currentRevisionId: true },
    })
    if (!entry?.currentRevisionId) continue
    const items = await tx.promptMedia.findMany({
      where: { revisionId: entry.currentRevisionId },
      select: { role: true, status: true, mappingConfidence: true },
    })
    const summary = computeMediaSummaryStatus(
      items.map((m) => ({
        role: m.role as MediaRole,
        status: m.status as MediaAssetStatus,
        mappingConfidence: m.mappingConfidence as MediaMappingConfidence,
      }))
    )
    await tx.promptEntry.update({
      where: { id: promptId },
      data: {
        mediaSummaryStatus: summary.mediaSummaryStatus,
        hasLocalMedia: summary.hasLocalMedia,
      },
    })
  }
}

export function mapPromptMediaToDTO(row: {
  id: string
  mediaKey: string
  role: string
  position: number
  assetId: string | null
  remoteUrl: string | null
  rawRemoteUrl: string | null
  cdnOriginalUrl: string | null
  legacyRelativePath: string | null
  expectedMime: string | null
  status: string
  mappingConfidence: string
  errorMessage: string | null
  asset: {
    id: string
    storageKey: string
    mimeType: string | null
    byteSize: bigint | null
    status: string
  } | null
}): PromptMediaDTO {
  const effectiveStatus = (row.asset?.status ?? row.status) as MediaAssetStatus
  return {
    id: row.id,
    mediaKey: row.mediaKey,
    role: row.role as MediaRole,
    position: row.position,
    assetId: row.assetId,
    storageKey: row.asset?.storageKey ?? null,
    mediaUrl:
      row.asset && effectiveStatus === "ready"
        ? buildPromptMediaApiUrl(row.asset.id)
        : null,
    remoteUrl: row.remoteUrl,
    rawRemoteUrl: row.rawRemoteUrl,
    cdnOriginalUrl: row.cdnOriginalUrl,
    legacyRelativePath: row.legacyRelativePath,
    expectedMime: row.expectedMime,
    mimeType: row.asset?.mimeType ?? null,
    byteSize:
      row.asset?.byteSize !== null && row.asset?.byteSize !== undefined
        ? Number(row.asset.byteSize)
        : null,
    status: effectiveStatus,
    mappingConfidence: row.mappingConfidence as MediaMappingConfidence,
    errorMessage: row.errorMessage,
  }
}
