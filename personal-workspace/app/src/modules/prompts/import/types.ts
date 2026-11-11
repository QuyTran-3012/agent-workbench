import type { MediaRole, PromptSourceKey } from "../contracts"
import type { MediaMappingConfidence } from "../data/types"

export type LegacyImportMediaCandidateStatus = "found" | "missing" | "ambiguous"

export type LegacyImportMediaCandidate = {
  role: MediaRole
  sourceRelativePath: string | null
  remoteUrl: string | null
  rawRemoteUrl?: string | null
  cdnOriginalUrl?: string | null
  expectedMime: string | null
  bytes: number | null
  sha256?: string | null
  status: LegacyImportMediaCandidateStatus
  position?: number
  mediaKey?: string
  mappingConfidence?: MediaMappingConfidence
  reason?: string | null
}

export type LegacyImportItemManifest = {
  sourceKey: PromptSourceKey
  legacyId: string | null
  sourceIdentity: string
  canonicalUrl: string
  title: string | null
  originalTitle?: string | null
  titleGenerated?: boolean
  promptText: string
  sourceType: string
  sourceModel?: string | null
  sourceModels?: string[]
  categories?: string[]
  tags?: string[]
  language?: string | null
  authorName?: string | null
  authorUrl?: string | null
  sourceCreatedAtRaw?: string | null
  sourceUpdatedAtRaw?: string | null
  scrapedAtRaw?: string | null
  description?: string | null
  originalPostUrl?: string | null
  sourceUrls?: string[]
  packSlug?: string | null
  collectionTitle?: string | null
  collectionUrl?: string | null
  childKey?: string | null
  childRouteUrl?: string | null
  ambiguous?: boolean
  media: LegacyImportMediaCandidate[]
  rawMetadata: Record<string, unknown>
}

export type LegacyImportManifest = {
  manifestId: string
  sourceKey: PromptSourceKey
  manifestSha256: string
  sourceSnapshotHash: string
  generatedAt: string
  totalItems: number
  estimatedBytesToCopy: number
  mediaFoundCount: number
  mediaMissingCount: number
  unreferencedMediaCount: number
  items: LegacyImportItemManifest[]
  unreferencedFiles: string[]
}

export type ImportDryRunResult = {
  manifest: LegacyImportManifest
  summary: {
    totalPrompts: number
    estimatedBytes: number
    mediaGroups: {
      noMediaNeeded: number
      mediaMissing: number
      mediaFound: number
      orphanFiles: number
    }
  }
}

export type LegacyImportPreviewDTO = {
  manifestId: string
  sourceKey: PromptSourceKey
  manifestSha256: string
  sourceSnapshotHash: string
  generatedAt: string
  totalItems: number
  estimatedBytesToCopy: number
  mediaFoundCount: number
  mediaMissingCount: number
  unreferencedMediaCount: number
  summary: {
    totalPrompts: number
    estimatedBytes: number
    mediaGroups: {
      noMediaNeeded: number
      mediaMissing: number
      mediaFound: number
      orphanFiles: number
    }
    reviewBreakdown: {
      validItems: number
      needsReview: number
      ambiguousItems: number
      missingMediaItems: number
    }
  }
  sampleUnreferencedFiles: string[]
}

export type ConfirmLegacyImportInput = {
  sourceKey: PromptSourceKey
  manifestId: string
  manifestSha256: string
  sourceSnapshotHash: string
}

export type LegacyImportEnqueueResult = {
  status: "created" | "duplicate_idempotency"
  batchId: string
  sourceRunIds: string[]
  manifestId: string
  manifestSha256: string
  sourceSnapshotHash: string
  totalItems: number
}

export type LegacyImportCheckpointCounters = {
  totalProcessed: number
  createdCount: number
  revisionCount: number
  unchangedCount: number
  mediaCopiedCount: number
  mediaFailedCount: number
  missingMediaCount: number
  quarantinedCount: number
  skippedCount: number
}

export type LegacyImportCheckpoint = {
  kind: "legacy_import"
  manifestId: string
  manifestSha256: string
  sourceSnapshotHash: string
  nextIndex: number
  totalItems: number
  counters: LegacyImportCheckpointCounters
}

export type ImportExecutionResult = {
  batchId: string
  sourceKey: PromptSourceKey
  manifestSha256: string
  totalProcessed: number
  createdCount: number
  revisionCount: number
  unchangedCount: number
  mediaCopiedCount: number
  mediaFailedCount: number
  missingMediaCount: number
  quarantinedCount?: number
  skippedCount?: number
  cancelled?: boolean
  leaseLost?: boolean
  nextIndex?: number
  checkpoint?: LegacyImportCheckpoint
}

export type LegacyStorageAdapter = {
  getPromptLegacyRoot?: () => string
  getPromptMediaRoot?: () => string
  resolveLegacyMediaFilePath?: (legacyRoot: string, sourceRelativePath: string) => string
  copyMediaToManagedStorage?: (input: {
    sourceFilePath: string
    storageKey: string
    mediaRoot?: string
    sourceRoot?: string
    expectedMime?: string | null
    expectedSha256?: string | null
    expectedBytes?: number | null
  }) => Promise<{ byteSize: number; sha256: string; mimeType: string }>
}
