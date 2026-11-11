import "server-only"

import { Prisma, type PrismaClient } from "@/generated/prisma/client"

import { assertActiveSourceRunLeaseTx } from "./crawl-repo"
import {
  buildPromptSearchFields,
  computeMediaSummaryStatus,
  normalizePromptTerm,
} from "./normalize"
import { mapPromptMediaToDTO, syncRevisionMediaLinks } from "./media-repo"
import {
  clampPromptPage,
  clampPromptPageSize,
  decodePromptCursor,
  encodePromptCursor,
  PROMPT_NOTE_MAX_LENGTH,
  PROMPT_OVERRIDE_REASON_MAX_LENGTH,
  PROMPT_SEARCH_MAX_LENGTH,
  resolveEffectivePromptFields,
  type ContentStatus,
  type IdentityKind,
  type MediaAssetStatus,
  type MediaMappingConfidence,
  type MediaRole,
  type NormalizedPromptData,
  type NormalizedPromptType,
  type NormalizePromptOutcome,
  type PackChildKeySource,
  type PersistedIdentityReviewStatus,
  type PromptArchiveFilter,
  type PromptDetailDTO,
  type PromptListQuery,
  type PromptListResult,
  type PromptMediaSummaryStatus,
  type PromptOverrideDTO,
  type PromptOverrideInput,
  type PromptRevisionDTO,
  type PromptSort,
  type PromptSourceKey,
  type PromptSummaryDTO,
  type PromptTaxonomyItemDTO,
  type PromptUserStateDTO,
  type PromptUserStateInput,
} from "./types"

type DbOrTx = PrismaClient | Prisma.TransactionClient

async function runInPromptTx<T>(
  db: DbOrTx,
  fn: (tx: Prisma.TransactionClient) => Promise<T>
): Promise<T> {
  if ("$transaction" in db && typeof db.$transaction === "function") {
    return db.$transaction(fn)
  }
  return fn(db as Prisma.TransactionClient)
}

function escapeLikePattern(raw: string): string {
  return raw.replace(/[\\%_]/g, "\\$&")
}

function normalizeArrayFilter(value?: string | string[]): string[] {
  if (!value) return []
  const arr = Array.isArray(value) ? value : [value]
  return Array.from(
    new Set(arr.map((item) => item.trim()).filter((item) => item.length > 0))
  )
}

function parseDateFilterBoundary(
  raw: string | undefined,
  bound: "start" | "end"
): Date | null {
  if (!raw || !raw.trim()) return null
  const trimmed = raw.trim()
  const dateOnly = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed)
  if (dateOnly) {
    const year = Number(dateOnly[1])
    const month = Number(dateOnly[2])
    const day = Number(dateOnly[3])
    const probe = new Date(0)
    probe.setUTCFullYear(year, month - 1, day)
    if (bound === "start") {
      probe.setUTCHours(0, 0, 0, 0)
    } else {
      probe.setUTCHours(23, 59, 59, 999)
    }
    if (
      probe.getUTCFullYear() !== year ||
      probe.getUTCMonth() !== month - 1 ||
      probe.getUTCDate() !== day
    ) {
      return null
    }
    return probe
  }
  const parsed = new Date(trimmed)
  return Number.isNaN(parsed.getTime()) ? null : parsed
}

function pickPrimaryThumbnail(media: PromptSummaryDTO["thumbnail"][]) {
  const candidates = media.filter((m): m is NonNullable<typeof m> => m !== null)
  return (
    candidates.find((m) => m.role === "thumbnail") ??
    candidates.find((m) => m.role === "derived_thumbnail") ??
    candidates.find((m) => m.role === "image") ??
    candidates[0] ??
    null
  )
}

async function upsertCategoryRow(
  tx: DbOrTx,
  name: string,
  normalized: string,
  slug: string
) {
  const byNorm = await tx.promptCategory.findUnique({
    where: { nameNormalized: normalized },
    select: { id: true },
  })
  if (byNorm) return byNorm.id

  const slugCollision = await tx.promptCategory.findUnique({
    where: { slug },
    select: { id: true },
  })
  const finalSlug = slugCollision ? `${slug}-${Date.now().toString(36)}` : slug
  const created = await tx.promptCategory.create({
    data: { name, nameNormalized: normalized, slug: finalSlug },
    select: { id: true },
  })
  return created.id
}

async function upsertTagRow(
  tx: DbOrTx,
  name: string,
  normalized: string,
  slug: string
) {
  const byNorm = await tx.promptTag.findUnique({
    where: { nameNormalized: normalized },
    select: { id: true },
  })
  if (byNorm) return byNorm.id

  const slugCollision = await tx.promptTag.findUnique({
    where: { slug },
    select: { id: true },
  })
  const finalSlug = slugCollision ? `${slug}-${Date.now().toString(36)}` : slug
  const created = await tx.promptTag.create({
    data: { name, nameNormalized: normalized, slug: finalSlug },
    select: { id: true },
  })
  return created.id
}

async function syncPromptTaxonomy(
  tx: DbOrTx,
  promptId: string,
  terms: {
    categories: ReadonlyArray<{
      name: string
      nameNormalized: string
      slug: string
    }>
    tags: ReadonlyArray<{ name: string; nameNormalized: string; slug: string }>
  },
  isManual: boolean
): Promise<void> {
  await tx.promptEntryCategory.deleteMany({
    where: { promptId, isManual },
  })

  const categoryIds: string[] = []
  for (let i = 0; i < terms.categories.length; i++) {
    const term = terms.categories[i]!
    const categoryId = await upsertCategoryRow(
      tx,
      term.name,
      term.nameNormalized,
      term.slug
    )
    categoryIds.push(categoryId)
    await tx.promptEntryCategory.upsert({
      where: { promptId_categoryId: { promptId, categoryId } },
      create: { promptId, categoryId, isManual, position: i },
      update: isManual ? { isManual: true, position: i } : { position: i },
    })
  }

  await tx.promptEntryTag.deleteMany({
    where: { promptId, isManual },
  })

  for (let i = 0; i < terms.tags.length; i++) {
    const term = terms.tags[i]!
    const tagId = await upsertTagRow(
      tx,
      term.name,
      term.nameNormalized,
      term.slug
    )
    await tx.promptEntryTag.upsert({
      where: { promptId_tagId: { promptId, tagId } },
      create: { promptId, tagId, isManual, position: i },
      update: isManual ? { isManual: true, position: i } : { position: i },
    })
  }
}

export type UpsertNormalizedPromptResult =
  | {
      action: "created" | "updated_revision" | "unchanged"
      promptId: string
      revisionId: string
      version: number
      identityReviewStatus: PersistedIdentityReviewStatus
    }
  | {
      action: "quarantined"
      reason: string
    }

/**
 * Persists a normalized prompt record idempotently by `(sourceId, sourceIdentity)`:
 * - Strictly quarantines `ambiguous` items without creating or merging rows.
 * - Creates a new `PromptRevision` ONLY when `contentHash` changes.
 * - Never overwrites admin overrides, archive status, personal notes/favorites, or `firstSeenAt`.
 */
export async function upsertNormalizedPrompt(
  db: DbOrTx,
  input: {
    sourceId: string
    data: NormalizedPromptData
    batchId?: string | null
    sourceRunId?: string | null
    lease?: {
      sourceRunId: string
      leaseToken: string
      now?: Date
    }
    isBaselineImport?: boolean
    seenAt?: Date
  }
): Promise<UpsertNormalizedPromptResult> {
  const { data } = input
  if ((data.identityReviewStatus as string) === "ambiguous") {
    return { action: "quarantined", reason: "AMBIGUOUS_IDENTITY" }
  }

  const seenAt = input.seenAt ?? new Date()
  const lockKey = `${input.sourceId}:${data.sourceIdentity}`

  return runInPromptTx(db, async (tx) => {
    if (input.lease) {
      await assertActiveSourceRunLeaseTx(tx, {
        sourceRunId: input.lease.sourceRunId,
        leaseToken: input.lease.leaseToken,
        now: input.lease.now,
      })
    }

    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${lockKey}))`

    const existing = await tx.promptEntry.findUnique({
      where: {
        sourceId_sourceIdentity: {
          sourceId: input.sourceId,
          sourceIdentity: data.sourceIdentity,
        },
      },
      include: { adminOverride: true },
    })

    if (!existing) {
      const createdEntry = await tx.promptEntry.create({
        data: {
          sourceId: input.sourceId,
          sourceIdentity: data.sourceIdentity,
          identityKind: data.identityKind,
          identityReviewStatus: data.identityReviewStatus,
          legacyId: data.legacyId,
          canonicalUrl: data.canonicalUrl,
          sourceUrls: data.sourceUrls,
          originalPostUrl: data.originalPostUrl,
          slug: data.slug,
          collectionPackSlug: data.collection?.packSlug ?? null,
          collectionTitle: data.collection?.title ?? null,
          collectionUrl: data.collection?.url ?? null,
          collectionChildKey: data.collection?.childKey ?? null,
          collectionChildKeySource: data.collection?.childKeySource ?? null,
          collectionChildUrl: data.collection?.childUrl ?? null,
          rawTitle: data.rawTitle,
          titleGenerated: data.titleGenerated,
          displayTitle: data.rawTitle,
          sourceType: data.sourceType,
          autoNormalizedType: data.autoNormalizedType,
          normalizedType: data.autoNormalizedType,
          sourceModel: data.sourceModel,
          sourceModels: data.sourceModels,
          autoNormalizedModel: data.autoNormalizedModel,
          normalizedModel: data.autoNormalizedModel,
          language: data.language,
          authorName: data.authorName,
          authorUrl: data.authorUrl,
          promptExcerpt: data.promptExcerpt,
          searchText: data.searchText,
          autoContentStatus: data.autoContentStatus,
          contentStatus: data.autoContentStatus,
          contentWarnings: data.contentWarnings,
          currentRevisionNumber: 1,
          currentContentHash: data.contentHash,
          sourceCreatedAt: data.sourceCreatedAt,
          sourceUpdatedAt: data.sourceUpdatedAt,
          firstSeenAt: seenAt,
          isBaselineImport: Boolean(input.isBaselineImport),
          lastSeenAt: seenAt,
        },
        select: { id: true },
      })

      const rev = await tx.promptRevision.create({
        data: {
          promptId: createdEntry.id,
          version: 1,
          promptText: data.promptText,
          description: data.description,
          contentHash: data.contentHash,
          contentHashVersion: data.contentHashVersion,
          rawMetadata: data.rawMetadata as Prisma.InputJsonValue,
          sourceCreatedAt: data.sourceCreatedAt,
          sourceCreatedAtRaw: data.sourceCreatedAtRaw,
          sourceUpdatedAt: data.sourceUpdatedAt,
          sourceUpdatedAtRaw: data.sourceUpdatedAtRaw,
          scrapedAt: data.scrapedAt,
          scrapedAtRaw: data.scrapedAtRaw,
          batchId: input.batchId ?? null,
          sourceRunId: input.sourceRunId ?? null,
        },
        select: { id: true, version: true },
      })

      await syncPromptTaxonomy(
        tx,
        createdEntry.id,
        { categories: data.categories, tags: data.tags },
        false
      )

      const mediaSummary = await syncRevisionMediaLinks(tx, {
        sourceKey: data.sourceKey,
        promptId: createdEntry.id,
        revisionId: rev.id,
        media: data.media,
      })

      await tx.promptEntry.update({
        where: { id: createdEntry.id },
        data: {
          currentRevisionId: rev.id,
          mediaSummaryStatus: mediaSummary.mediaSummaryStatus,
          hasLocalMedia: mediaSummary.hasLocalMedia,
        },
      })

      return {
        action: "created",
        promptId: createdEntry.id,
        revisionId: rev.id,
        version: rev.version,
        identityReviewStatus: data.identityReviewStatus,
      }
    }

    const effective = resolveEffectivePromptFields({
      rawTitle: data.rawTitle,
      titleOverride: existing.adminOverride?.titleOverride,
      autoNormalizedType: data.autoNormalizedType,
      typeOverride:
        (existing.adminOverride?.typeOverride as NormalizedPromptType | null) ??
        null,
      autoNormalizedModel: data.autoNormalizedModel,
      modelOverride: existing.adminOverride?.modelOverride,
      autoContentStatus: data.autoContentStatus,
      contentStatusOverride:
        (existing.adminOverride
          ?.contentStatusOverride as ContentStatus | null) ?? null,
    })

    const searchFields = buildPromptSearchFields({
      displayTitle: effective.displayTitle,
      description: data.description,
      promptText: data.promptText,
      categories: data.categories.map((c) => c.name),
      tags: data.tags.map((t) => t.name),
      sourceModels: data.sourceModels,
      normalizedModel: effective.normalizedModel,
      authorName: data.authorName,
      legacyId: data.legacyId ?? existing.legacyId,
      sourceIdentity: existing.sourceIdentity,
    })

    const mergedUrls = Array.from(
      new Set([
        ...((existing.sourceUrls as string[]) ?? []),
        ...data.sourceUrls,
      ])
    )

    const contentChanged =
      existing.currentContentHash !== data.contentHash ||
      !existing.currentRevisionId

    let activeRevisionId = existing.currentRevisionId
    let activeRevisionNumber = existing.currentRevisionNumber

    if (contentChanged) {
      const nextVersion = existing.currentRevisionNumber + 1
      const rev = await tx.promptRevision.create({
        data: {
          promptId: existing.id,
          version: nextVersion,
          promptText: data.promptText,
          description: data.description,
          contentHash: data.contentHash,
          contentHashVersion: data.contentHashVersion,
          rawMetadata: data.rawMetadata as Prisma.InputJsonValue,
          sourceCreatedAt: data.sourceCreatedAt,
          sourceCreatedAtRaw: data.sourceCreatedAtRaw,
          sourceUpdatedAt: data.sourceUpdatedAt,
          sourceUpdatedAtRaw: data.sourceUpdatedAtRaw,
          scrapedAt: data.scrapedAt,
          scrapedAtRaw: data.scrapedAtRaw,
          batchId: input.batchId ?? null,
          sourceRunId: input.sourceRunId ?? null,
        },
        select: { id: true, version: true },
      })
      activeRevisionId = rev.id
      activeRevisionNumber = rev.version
    }

    await syncPromptTaxonomy(
      tx,
      existing.id,
      { categories: data.categories, tags: data.tags },
      false
    )

    const mediaSummary = await syncRevisionMediaLinks(tx, {
      sourceKey: data.sourceKey,
      promptId: existing.id,
      revisionId: activeRevisionId!,
      media: data.media,
    })

    await tx.promptEntry.update({
      where: { id: existing.id },
      data: {
        identityKind: data.identityKind,
        identityReviewStatus: data.identityReviewStatus,
        legacyId: data.legacyId ?? existing.legacyId,
        canonicalUrl: data.canonicalUrl,
        sourceUrls: mergedUrls,
        originalPostUrl: data.originalPostUrl ?? existing.originalPostUrl,
        collectionPackSlug:
          data.collection?.packSlug ?? existing.collectionPackSlug,
        collectionTitle: data.collection?.title ?? existing.collectionTitle,
        collectionUrl: data.collection?.url ?? existing.collectionUrl,
        collectionChildKey:
          data.collection?.childKey ?? existing.collectionChildKey,
        collectionChildKeySource:
          data.collection?.childKeySource ?? existing.collectionChildKeySource,
        collectionChildUrl:
          data.collection?.childUrl ?? existing.collectionChildUrl,
        rawTitle: data.rawTitle,
        titleGenerated: data.titleGenerated,
        displayTitle: effective.displayTitle,
        sourceType: data.sourceType,
        autoNormalizedType: data.autoNormalizedType,
        normalizedType: effective.normalizedType,
        sourceModel: data.sourceModel,
        sourceModels: data.sourceModels,
        autoNormalizedModel: data.autoNormalizedModel,
        normalizedModel: effective.normalizedModel,
        language: data.language,
        authorName: data.authorName,
        authorUrl: data.authorUrl,
        promptExcerpt: searchFields.promptExcerpt,
        searchText: searchFields.searchText,
        autoContentStatus: data.autoContentStatus,
        contentStatus: effective.contentStatus,
        contentWarnings: data.contentWarnings,
        mediaSummaryStatus: mediaSummary.mediaSummaryStatus,
        hasLocalMedia: mediaSummary.hasLocalMedia,
        currentRevisionId: activeRevisionId,
        currentRevisionNumber: activeRevisionNumber,
        currentContentHash: data.contentHash,
        sourceCreatedAt: data.sourceCreatedAt ?? existing.sourceCreatedAt,
        sourceUpdatedAt: data.sourceUpdatedAt ?? existing.sourceUpdatedAt,
        lastSeenAt: seenAt,
      },
    })

    return {
      action: contentChanged ? "updated_revision" : "unchanged",
      promptId: existing.id,
      revisionId: activeRevisionId!,
      version: activeRevisionNumber,
      identityReviewStatus: data.identityReviewStatus,
    }
  })
}

export async function ingestNormalizedOutcome(
  db: DbOrTx,
  input: {
    sourceId: string
    outcome: NormalizePromptOutcome
    batchId?: string | null
    sourceRunId?: string | null
    lease?: {
      sourceRunId: string
      leaseToken: string
      now?: Date
    }
    isBaselineImport?: boolean
    seenAt?: Date
  }
): Promise<UpsertNormalizedPromptResult> {
  if (input.outcome.status === "quarantined") {
    const quarantined = input.outcome
    if (input.batchId) {
      await runInPromptTx(db, async (tx) => {
        if (input.lease) {
          await assertActiveSourceRunLeaseTx(tx, {
            sourceRunId: input.lease.sourceRunId,
            leaseToken: input.lease.leaseToken,
            now: input.lease.now,
          })
        }
        await tx.crawlEvent.create({
          data: {
            batchId: input.batchId!,
            sourceRunId: input.sourceRunId ?? null,
            sourceId: input.sourceId,
            level: "warn",
            eventCode: quarantined.reason,
            message: quarantined.message,
            detailsJson: {
              sourceKey: quarantined.sourceKey,
              legacyId: quarantined.legacyId,
              canonicalUrl: quarantined.canonicalUrl,
              warnings: quarantined.warnings,
            },
          },
        })
      })
    }
    return { action: "quarantined", reason: quarantined.reason }
  }

  return upsertNormalizedPrompt(db, {
    sourceId: input.sourceId,
    data: input.outcome.data,
    batchId: input.batchId,
    sourceRunId: input.sourceRunId,
    lease: input.lease,
    isBaselineImport: input.isBaselineImport,
    seenAt: input.seenAt,
  })
}

/**
 * Sets or updates persistent manual overrides without modifying source raw columns,
 * so future crawls preserve manual classification decisions.
 */
export async function setPromptAdminOverride(
  db: PrismaClient,
  promptId: string,
  adminUserId: string,
  input: PromptOverrideInput
): Promise<PromptOverrideDTO | null> {
  const reason = input.reason?.trim()
    ? input.reason.trim().slice(0, PROMPT_OVERRIDE_REASON_MAX_LENGTH)
    : null

  return db.$transaction(async (tx) => {
    const entry = await tx.promptEntry.findUnique({
      where: { id: promptId },
      include: {
        currentRevision: {
          select: { promptText: true, description: true },
        },
        categories: { include: { category: { select: { name: true } } } },
        tags: { include: { tag: { select: { name: true } } } },
      },
    })
    if (!entry) return null

    const saved = await tx.promptAdminOverride.upsert({
      where: { promptId },
      create: {
        promptId,
        titleOverride: input.titleOverride?.trim() || null,
        typeOverride: input.typeOverride ?? null,
        modelOverride: input.modelOverride?.trim() || null,
        contentStatusOverride: input.contentStatusOverride ?? null,
        reason,
        updatedById: adminUserId,
      },
      update: {
        ...(input.titleOverride !== undefined
          ? { titleOverride: input.titleOverride?.trim() || null }
          : {}),
        ...(input.typeOverride !== undefined
          ? { typeOverride: input.typeOverride }
          : {}),
        ...(input.modelOverride !== undefined
          ? { modelOverride: input.modelOverride?.trim() || null }
          : {}),
        ...(input.contentStatusOverride !== undefined
          ? { contentStatusOverride: input.contentStatusOverride }
          : {}),
        ...(input.reason !== undefined ? { reason } : {}),
        updatedById: adminUserId,
      },
    })

    const effective = resolveEffectivePromptFields({
      rawTitle: entry.rawTitle,
      titleOverride: saved.titleOverride,
      autoNormalizedType: entry.autoNormalizedType as NormalizedPromptType,
      typeOverride: (saved.typeOverride as NormalizedPromptType | null) ?? null,
      autoNormalizedModel: entry.autoNormalizedModel,
      modelOverride: saved.modelOverride,
      autoContentStatus: entry.autoContentStatus as ContentStatus,
      contentStatusOverride:
        (saved.contentStatusOverride as ContentStatus | null) ?? null,
    })

    const searchFields = buildPromptSearchFields({
      displayTitle: effective.displayTitle,
      description: entry.currentRevision?.description ?? null,
      promptText: entry.currentRevision?.promptText ?? entry.promptExcerpt,
      categories: entry.categories.map((c) => c.category.name),
      tags: entry.tags.map((t) => t.tag.name),
      sourceModels: (entry.sourceModels as string[]) ?? [],
      normalizedModel: effective.normalizedModel,
      authorName: entry.authorName,
      legacyId: entry.legacyId,
      sourceIdentity: entry.sourceIdentity,
    })

    await tx.promptEntry.update({
      where: { id: promptId },
      data: {
        displayTitle: effective.displayTitle,
        normalizedType: effective.normalizedType,
        normalizedModel: effective.normalizedModel,
        contentStatus: effective.contentStatus,
        searchText: searchFields.searchText,
      },
    })

    return {
      promptId: saved.promptId,
      titleOverride: saved.titleOverride,
      typeOverride: (saved.typeOverride as NormalizedPromptType | null) ?? null,
      modelOverride: saved.modelOverride,
      contentStatusOverride:
        (saved.contentStatusOverride as ContentStatus | null) ?? null,
      reason: saved.reason,
      updatedById: saved.updatedById,
      updatedAt: saved.updatedAt.toISOString(),
    }
  })
}

export async function clearPromptAdminOverride(
  db: PrismaClient,
  promptId: string
): Promise<boolean> {
  return db.$transaction(async (tx) => {
    const entry = await tx.promptEntry.findUnique({
      where: { id: promptId },
      include: {
        currentRevision: { select: { promptText: true, description: true } },
        categories: { include: { category: { select: { name: true } } } },
        tags: { include: { tag: { select: { name: true } } } },
      },
    })
    if (!entry) return false

    await tx.promptAdminOverride.deleteMany({ where: { promptId } })

    const searchFields = buildPromptSearchFields({
      displayTitle: entry.rawTitle,
      description: entry.currentRevision?.description ?? null,
      promptText: entry.currentRevision?.promptText ?? entry.promptExcerpt,
      categories: entry.categories.map((c) => c.category.name),
      tags: entry.tags.map((t) => t.tag.name),
      sourceModels: (entry.sourceModels as string[]) ?? [],
      normalizedModel: entry.autoNormalizedModel,
      authorName: entry.authorName,
      legacyId: entry.legacyId,
      sourceIdentity: entry.sourceIdentity,
    })

    await tx.promptEntry.update({
      where: { id: promptId },
      data: {
        displayTitle: entry.rawTitle,
        normalizedType: entry.autoNormalizedType,
        normalizedModel: entry.autoNormalizedModel,
        contentStatus: entry.autoContentStatus,
        searchText: searchFields.searchText,
      },
    })
    return true
  })
}

export async function setPromptManualTaxonomy(
  db: PrismaClient,
  promptId: string,
  input: { categories?: readonly string[]; tags?: readonly string[] }
): Promise<boolean> {
  return db.$transaction(async (tx) => {
    const existing = await tx.promptEntry.findUnique({
      where: { id: promptId },
      select: { id: true },
    })
    if (!existing) return false

    const categories = (input.categories ?? [])
      .map(normalizePromptTerm)
      .filter((t): t is NonNullable<typeof t> => t !== null)
    const tags = (input.tags ?? [])
      .map(normalizePromptTerm)
      .filter((t): t is NonNullable<typeof t> => t !== null)

    await syncPromptTaxonomy(tx, promptId, { categories, tags }, true)
    return true
  })
}

export async function archivePromptEntry(
  db: DbOrTx,
  promptId: string,
  actorUserId: string
): Promise<boolean> {
  const res = await db.promptEntry.updateMany({
    where: { id: promptId, archivedAt: null },
    data: { archivedAt: new Date(), archivedById: actorUserId },
  })
  return res.count > 0
}

export async function restorePromptEntry(
  db: DbOrTx,
  promptId: string
): Promise<boolean> {
  const res = await db.promptEntry.updateMany({
    where: { id: promptId, archivedAt: { not: null } },
    data: { archivedAt: null, archivedById: null },
  })
  return res.count > 0
}

/**
 * Updates per-user favorite/note strictly scoped to `userId`.
 */
export async function upsertPromptUserState(
  db: DbOrTx,
  userId: string,
  promptId: string,
  input: PromptUserStateInput
): Promise<PromptUserStateDTO | null> {
  if (!userId.trim()) throw new Error("USER_ID_REQUIRED")

  const promptExists = await db.promptEntry.findUnique({
    where: { id: promptId },
    select: { id: true },
  })
  if (!promptExists) return null

  const existing = await db.promptUserState.findUnique({
    where: { userId_promptId: { userId, promptId } },
  })

  const now = new Date()
  const nextFavorite =
    input.isFavorite !== undefined
      ? Boolean(input.isFavorite)
      : (existing?.isFavorite ?? false)

  const nextFavoritedAt =
    input.isFavorite !== undefined
      ? input.isFavorite
        ? (existing?.favoritedAt ?? now)
        : null
      : (existing?.favoritedAt ?? null)

  let nextNote = existing?.note ?? null
  let nextNoteUpdatedAt = existing?.noteUpdatedAt ?? null
  if (input.note !== undefined) {
    const trimmed = input.note === null ? "" : input.note.trim()
    if (trimmed.length > PROMPT_NOTE_MAX_LENGTH) {
      throw new Error("NOTE_TOO_LONG")
    }
    nextNote = trimmed.length > 0 ? trimmed : null
    nextNoteUpdatedAt = now
  }

  const saved = await db.promptUserState.upsert({
    where: { userId_promptId: { userId, promptId } },
    create: {
      userId,
      promptId,
      isFavorite: nextFavorite,
      favoritedAt: nextFavoritedAt,
      note: nextNote,
      noteUpdatedAt: nextNoteUpdatedAt,
    },
    update: {
      isFavorite: nextFavorite,
      favoritedAt: nextFavoritedAt,
      note: nextNote,
      noteUpdatedAt: nextNoteUpdatedAt,
    },
  })

  return {
    isFavorite: saved.isFavorite,
    favoritedAt: saved.favoritedAt ? saved.favoritedAt.toISOString() : null,
    note: saved.note,
    noteUpdatedAt: saved.noteUpdatedAt
      ? saved.noteUpdatedAt.toISOString()
      : null,
  }
}

export async function getPromptUserState(
  db: DbOrTx,
  userId: string,
  promptId: string
): Promise<PromptUserStateDTO | null> {
  if (!userId.trim()) return null
  const row = await db.promptUserState.findUnique({
    where: { userId_promptId: { userId, promptId } },
  })
  if (!row) return null
  return {
    isFavorite: row.isFavorite,
    favoritedAt: row.favoritedAt ? row.favoritedAt.toISOString() : null,
    note: row.note,
    noteUpdatedAt: row.noteUpdatedAt ? row.noteUpdatedAt.toISOString() : null,
  }
}

function buildFilterSqlConditions(
  query: PromptListQuery,
  viewerUserId: string
): Prisma.Sql[] {
  const conditions: Prisma.Sql[] = []

  const archive: PromptArchiveFilter = query.archive ?? "active"
  if (archive === "active") {
    conditions.push(Prisma.sql`pe."archived_at" IS NULL`)
  } else if (archive === "archived") {
    conditions.push(Prisma.sql`pe."archived_at" IS NOT NULL`)
  }

  const sources = normalizeArrayFilter(query.sources)
  if (sources.length > 0) {
    conditions.push(Prisma.sql`ps."key" IN (${Prisma.join(sources)})`)
  }

  const types = normalizeArrayFilter(query.types)
  if (types.length > 0) {
    conditions.push(Prisma.sql`pe."normalized_type" IN (${Prisma.join(types)})`)
  }

  const models = normalizeArrayFilter(query.models)
  if (models.length > 0) {
    conditions.push(
      Prisma.sql`pe."normalized_model" IN (${Prisma.join(models)})`
    )
  }

  const categories = normalizeArrayFilter(query.categories).map((c) =>
    c.toLowerCase()
  )
  if (categories.length > 0) {
    conditions.push(Prisma.sql`EXISTS (
      SELECT 1 FROM "prompt_entry_categories" pec
      JOIN "prompt_categories" pc ON pc."id" = pec."category_id"
      WHERE pec."prompt_id" = pe."id"
        AND (pc."slug" IN (${Prisma.join(categories)}) OR pc."name_normalized" IN (${Prisma.join(categories)}))
    )`)
  }

  const tags = normalizeArrayFilter(query.tags).map((t) => t.toLowerCase())
  if (tags.length > 0) {
    conditions.push(Prisma.sql`EXISTS (
      SELECT 1 FROM "prompt_entry_tags" pet
      JOIN "prompt_tags" pt ON pt."id" = pet."tag_id"
      WHERE pet."prompt_id" = pe."id"
        AND (pt."slug" IN (${Prisma.join(tags)}) OR pt."name_normalized" IN (${Prisma.join(tags)}))
    )`)
  }

  const contentStatuses = normalizeArrayFilter(query.contentStatuses)
  if (contentStatuses.length > 0) {
    conditions.push(
      Prisma.sql`pe."content_status" IN (${Prisma.join(contentStatuses)})`
    )
  }

  const reviewStatuses = normalizeArrayFilter(query.identityReviewStatuses)
  if (reviewStatuses.length > 0) {
    conditions.push(
      Prisma.sql`pe."identity_review_status" IN (${Prisma.join(reviewStatuses)})`
    )
  }

  if (query.mediaFilter && query.mediaFilter !== "all") {
    if (query.mediaFilter === "has_local") {
      conditions.push(Prisma.sql`pe."has_local_media" = true`)
    } else {
      conditions.push(
        Prisma.sql`pe."media_summary_status" = ${query.mediaFilter}`
      )
    }
  }

  if (query.favoritesOnly) {
    conditions.push(Prisma.sql`EXISTS (
      SELECT 1 FROM "prompt_user_states" pus
      WHERE pus."prompt_id" = pe."id"
        AND pus."user_id" = ${viewerUserId}
        AND pus."is_favorite" = true
    )`)
  }

  if (query.hasNoteOnly) {
    conditions.push(Prisma.sql`EXISTS (
      SELECT 1 FROM "prompt_user_states" pus
      WHERE pus."prompt_id" = pe."id"
        AND pus."user_id" = ${viewerUserId}
        AND pus."note" IS NOT NULL
        AND length(btrim(pus."note")) > 0
    )`)
  }

  if (query.includeBaseline === false) {
    conditions.push(Prisma.sql`pe."is_baseline_import" = false`)
  }

  const fromDate = parseDateFilterBoundary(query.firstSeenFrom, "start")
  if (fromDate) {
    conditions.push(Prisma.sql`pe."first_seen_at" >= ${fromDate}`)
  }

  const toDate = parseDateFilterBoundary(query.firstSeenTo, "end")
  if (toDate) {
    conditions.push(Prisma.sql`pe."first_seen_at" <= ${toDate}`)
  }

  const q = query.q?.trim().slice(0, PROMPT_SEARCH_MAX_LENGTH)
  if (q && q.length > 0) {
    const likePattern = `%${escapeLikePattern(q)}%`
    conditions.push(Prisma.sql`(
      to_tsvector('simple', pe."display_title" || ' ' || pe."search_text") @@ websearch_to_tsquery('simple', ${q})
      OR pe."display_title" ILIKE ${likePattern} ESCAPE '\\'
      OR pe."search_text" ILIKE ${likePattern} ESCAPE '\\'
    )`)
  }

  return conditions
}

function buildCursorCondition(
  sort: PromptSort,
  cursorRaw: string | null | undefined
): Prisma.Sql | null {
  const cursor = decodePromptCursor(cursorRaw, sort)
  if (!cursor) return null

  if (sort === "last_seen_desc" && cursor.primaryIso) {
    const dt = new Date(cursor.primaryIso)
    if (Number.isNaN(dt.getTime())) return null
    return Prisma.sql`(pe."last_seen_at", pe."id") < (${dt}, ${cursor.id})`
  }

  if (sort === "first_seen_desc" && cursor.primaryIso) {
    const dt = new Date(cursor.primaryIso)
    if (Number.isNaN(dt.getTime())) return null
    return Prisma.sql`(pe."first_seen_at", pe."id") < (${dt}, ${cursor.id})`
  }

  if (sort === "title_asc" && cursor.primaryText !== null) {
    return Prisma.sql`(pe."display_title", pe."id") > (${cursor.primaryText}, ${cursor.id})`
  }

  if (sort === "source_created_desc" && cursor.secondaryIso) {
    const secDt = new Date(cursor.secondaryIso)
    if (Number.isNaN(secDt.getTime())) return null
    if (cursor.primaryIso) {
      const primDt = new Date(cursor.primaryIso)
      if (Number.isNaN(primDt.getTime())) return null
      return Prisma.sql`(
        (pe."source_created_at" IS NULL)
        OR (
          pe."source_created_at" IS NOT NULL
          AND (
            pe."source_created_at" < ${primDt}
            OR (pe."source_created_at" = ${primDt} AND (pe."last_seen_at", pe."id") < (${secDt}, ${cursor.id}))
          )
        )
      )`
    }
    return Prisma.sql`(pe."source_created_at" IS NULL AND (pe."last_seen_at", pe."id") < (${secDt}, ${cursor.id}))`
  }

  return null
}

function buildOrderBySql(sort: PromptSort): Prisma.Sql {
  switch (sort) {
    case "first_seen_desc":
      return Prisma.sql`ORDER BY pe."first_seen_at" DESC, pe."id" DESC`
    case "source_created_desc":
      return Prisma.sql`ORDER BY pe."source_created_at" DESC NULLS LAST, pe."last_seen_at" DESC, pe."id" DESC`
    case "title_asc":
      return Prisma.sql`ORDER BY pe."display_title" ASC, pe."id" ASC`
    case "last_seen_desc":
    default:
      return Prisma.sql`ORDER BY pe."last_seen_at" DESC, pe."id" DESC`
  }
}

/**
 * Queries prompt catalog with indexed filters, FTS + pg_trgm multilingual search,
 * deterministic sorting with unique `id` tiebreakers, and cursor or page pagination.
 * Personal user states (`isFavorite`, `note`) are scoped exclusively to `viewerUserId`.
 */
export async function listPrompts(
  db: PrismaClient,
  viewerUserId: string,
  query: PromptListQuery = {}
): Promise<PromptListResult> {
  if (!viewerUserId.trim()) throw new Error("VIEWER_USER_ID_REQUIRED")

  const sort: PromptSort = query.sort ?? "last_seen_desc"
  const pageSize = clampPromptPageSize(query.pageSize)
  const page = clampPromptPage(query.page)

  const baseConditions = buildFilterSqlConditions(query, viewerUserId)
  const baseWhereSql =
    baseConditions.length > 0
      ? Prisma.sql`WHERE ${Prisma.join(baseConditions, " AND ")}`
      : Prisma.empty

  const countRows = await db.$queryRaw<Array<{ total: bigint }>>`
    SELECT COUNT(*)::bigint AS total
    FROM "prompt_entries" pe
    JOIN "prompt_sources" ps ON ps."id" = pe."source_id"
    ${baseWhereSql}
  `
  const total = Number(countRows[0]?.total ?? BigInt(0))
  const totalPages = Math.max(1, Math.ceil(total / pageSize))

  if (total === 0) {
    return {
      items: [],
      total: 0,
      page,
      pageSize,
      totalPages: 1,
      hasMore: false,
      nextCursor: null,
    }
  }

  const cursorCondition = buildCursorCondition(sort, query.cursor)
  const pagedConditions = cursorCondition
    ? [...baseConditions, cursorCondition]
    : baseConditions
  const pagedWhereSql =
    pagedConditions.length > 0
      ? Prisma.sql`WHERE ${Prisma.join(pagedConditions, " AND ")}`
      : Prisma.empty

  const orderBySql = buildOrderBySql(sort)
  const offsetSql = cursorCondition
    ? Prisma.empty
    : Prisma.sql`OFFSET ${(page - 1) * pageSize}`

  const matchedIds = await db.$queryRaw<Array<{ id: string }>>`
    SELECT pe."id"
    FROM "prompt_entries" pe
    JOIN "prompt_sources" ps ON ps."id" = pe."source_id"
    ${pagedWhereSql}
    ${orderBySql}
    LIMIT ${pageSize + 1}
    ${offsetSql}
  `

  const hasMore = matchedIds.length > pageSize
  const pageIds = matchedIds.slice(0, pageSize).map((row) => row.id)

  if (pageIds.length === 0) {
    return {
      items: [],
      total,
      page,
      pageSize,
      totalPages,
      hasMore: false,
      nextCursor: null,
    }
  }

  const rows = await db.promptEntry.findMany({
    where: { id: { in: pageIds } },
    include: {
      source: { select: { id: true, key: true, name: true } },
      adminOverride: { select: { promptId: true } },
      categories: {
        orderBy: [{ position: "asc" }],
        include: { category: { select: { id: true, name: true, slug: true } } },
      },
      tags: {
        orderBy: [{ position: "asc" }],
        include: { tag: { select: { id: true, name: true, slug: true } } },
      },
      currentRevision: {
        select: {
          media: {
            orderBy: [{ position: "asc" }],
            include: {
              asset: {
                select: {
                  id: true,
                  storageKey: true,
                  mimeType: true,
                  byteSize: true,
                  status: true,
                },
              },
            },
          },
        },
      },
      userStates: {
        where: { userId: viewerUserId },
        take: 1,
      },
    },
  })

  const rowById = new Map(rows.map((r) => [r.id, r]))
  const orderedRows = pageIds
    .map((id) => rowById.get(id))
    .filter((r): r is NonNullable<typeof r> => r !== undefined)

  const items: PromptSummaryDTO[] = orderedRows.map((row) => {
    const mediaDtos = (row.currentRevision?.media ?? []).map(
      mapPromptMediaToDTO
    )
    const userState = row.userStates[0]
    return {
      id: row.id,
      sourceId: row.sourceId,
      sourceKey: row.source.key as PromptSourceKey,
      sourceName: row.source.name,
      sourceIdentity: row.sourceIdentity,
      identityKind: row.identityKind as IdentityKind,
      identityReviewStatus:
        row.identityReviewStatus as PersistedIdentityReviewStatus,
      legacyId: row.legacyId,
      canonicalUrl: row.canonicalUrl,
      slug: row.slug,
      displayTitle: row.displayTitle,
      rawTitle: row.rawTitle,
      titleGenerated: row.titleGenerated,
      sourceType: row.sourceType,
      autoNormalizedType: row.autoNormalizedType as NormalizedPromptType,
      normalizedType: row.normalizedType as NormalizedPromptType,
      sourceModel: row.sourceModel,
      autoNormalizedModel: row.autoNormalizedModel,
      normalizedModel: row.normalizedModel,
      language: row.language,
      authorName: row.authorName,
      promptExcerpt: row.promptExcerpt,
      contentStatus: row.contentStatus as ContentStatus,
      contentWarnings: (row.contentWarnings as string[]) ?? [],
      mediaSummaryStatus: row.mediaSummaryStatus as PromptMediaSummaryStatus,
      hasLocalMedia: row.hasLocalMedia,
      currentRevisionNumber: row.currentRevisionNumber,
      currentContentHash: row.currentContentHash,
      sourceCreatedAt: row.sourceCreatedAt
        ? row.sourceCreatedAt.toISOString()
        : null,
      firstSeenAt: row.firstSeenAt.toISOString(),
      isBaselineImport: row.isBaselineImport,
      lastSeenAt: row.lastSeenAt.toISOString(),
      archivedAt: row.archivedAt ? row.archivedAt.toISOString() : null,
      hasOverride: row.adminOverride !== null,
      categories: row.categories.map((c): PromptTaxonomyItemDTO => ({
        id: c.category.id,
        name: c.category.name,
        slug: c.category.slug,
        isManual: c.isManual,
      })),
      tags: row.tags.map((t): PromptTaxonomyItemDTO => ({
        id: t.tag.id,
        name: t.tag.name,
        slug: t.tag.slug,
        isManual: t.isManual,
      })),
      thumbnail: pickPrimaryThumbnail(mediaDtos),
      userState: userState
        ? {
            isFavorite: userState.isFavorite,
            favoritedAt: userState.favoritedAt
              ? userState.favoritedAt.toISOString()
              : null,
            note: userState.note,
            noteUpdatedAt: userState.noteUpdatedAt
              ? userState.noteUpdatedAt.toISOString()
              : null,
          }
        : null,
    }
  })

  const tail = orderedRows.at(-1)
  const nextCursor =
    hasMore && tail
      ? encodePromptCursor({
          v: 1,
          sort,
          primaryIso:
            sort === "first_seen_desc"
              ? tail.firstSeenAt.toISOString()
              : sort === "source_created_desc"
                ? (tail.sourceCreatedAt?.toISOString() ?? null)
                : sort === "last_seen_desc"
                  ? tail.lastSeenAt.toISOString()
                  : null,
          primaryText: sort === "title_asc" ? tail.displayTitle : null,
          secondaryIso: tail.lastSeenAt.toISOString(),
          id: tail.id,
        })
      : null

  return {
    items,
    total,
    page,
    pageSize,
    totalPages,
    hasMore,
    nextCursor,
  }
}

export async function getPromptDetail(
  db: PrismaClient,
  viewerUserId: string,
  promptId: string
): Promise<PromptDetailDTO | null> {
  if (!viewerUserId.trim()) throw new Error("VIEWER_USER_ID_REQUIRED")

  const row = await db.promptEntry.findUnique({
    where: { id: promptId },
    include: {
      source: { select: { id: true, key: true, name: true } },
      adminOverride: true,
      categories: {
        orderBy: [{ position: "asc" }],
        include: { category: { select: { id: true, name: true, slug: true } } },
      },
      tags: {
        orderBy: [{ position: "asc" }],
        include: { tag: { select: { id: true, name: true, slug: true } } },
      },
      revisions: {
        orderBy: [{ version: "desc" }],
        take: 50,
      },
      currentRevision: {
        include: {
          media: {
            orderBy: [{ position: "asc" }],
            include: {
              asset: {
                select: {
                  id: true,
                  storageKey: true,
                  mimeType: true,
                  byteSize: true,
                  status: true,
                },
              },
            },
          },
        },
      },
      userStates: {
        where: { userId: viewerUserId },
        take: 1,
      },
    },
  })

  if (!row) return null

  const currentMedia = (row.currentRevision?.media ?? []).map(
    mapPromptMediaToDTO
  )
  const userState = row.userStates[0]

  const mapRevision = (rev: {
    id: string
    version: number
    promptText: string
    description: string | null
    contentHash: string
    contentHashVersion: number
    sourceCreatedAt: Date | null
    sourceCreatedAtRaw: string | null
    sourceUpdatedAt: Date | null
    sourceUpdatedAtRaw: string | null
    scrapedAt: Date
    batchId: string | null
    createdAt: Date
  }): PromptRevisionDTO => ({
    id: rev.id,
    version: rev.version,
    promptText: rev.promptText,
    description: rev.description,
    contentHash: rev.contentHash,
    contentHashVersion: rev.contentHashVersion,
    sourceCreatedAt: rev.sourceCreatedAt
      ? rev.sourceCreatedAt.toISOString()
      : null,
    sourceCreatedAtRaw: rev.sourceCreatedAtRaw,
    sourceUpdatedAt: rev.sourceUpdatedAt
      ? rev.sourceUpdatedAt.toISOString()
      : null,
    sourceUpdatedAtRaw: rev.sourceUpdatedAtRaw,
    scrapedAt: rev.scrapedAt.toISOString(),
    batchId: rev.batchId,
    createdAt: rev.createdAt.toISOString(),
  })

  const collection =
    row.collectionPackSlug && row.collectionTitle && row.collectionUrl
      ? {
          packSlug: row.collectionPackSlug,
          title: row.collectionTitle,
          url: row.collectionUrl,
          childKey: row.collectionChildKey,
          childKeySource:
            (row.collectionChildKeySource as PackChildKeySource | null) ??
            "unresolved",
          childUrl: row.collectionChildUrl,
        }
      : null

  return {
    id: row.id,
    sourceId: row.sourceId,
    sourceKey: row.source.key as PromptSourceKey,
    sourceName: row.source.name,
    sourceIdentity: row.sourceIdentity,
    identityKind: row.identityKind as IdentityKind,
    identityReviewStatus:
      row.identityReviewStatus as PersistedIdentityReviewStatus,
    legacyId: row.legacyId,
    canonicalUrl: row.canonicalUrl,
    sourceUrls: (row.sourceUrls as string[]) ?? [],
    originalPostUrl: row.originalPostUrl,
    slug: row.slug,
    collection,
    displayTitle: row.displayTitle,
    rawTitle: row.rawTitle,
    titleGenerated: row.titleGenerated,
    sourceType: row.sourceType,
    autoNormalizedType: row.autoNormalizedType as NormalizedPromptType,
    normalizedType: row.normalizedType as NormalizedPromptType,
    sourceModel: row.sourceModel,
    sourceModels: (row.sourceModels as string[]) ?? [],
    autoNormalizedModel: row.autoNormalizedModel,
    normalizedModel: row.normalizedModel,
    language: row.language,
    authorName: row.authorName,
    authorUrl: row.authorUrl,
    promptExcerpt: row.promptExcerpt,
    contentStatus: row.contentStatus as ContentStatus,
    contentWarnings: (row.contentWarnings as string[]) ?? [],
    mediaSummaryStatus: row.mediaSummaryStatus as PromptMediaSummaryStatus,
    hasLocalMedia: row.hasLocalMedia,
    currentRevisionNumber: row.currentRevisionNumber,
    currentContentHash: row.currentContentHash,
    sourceCreatedAt: row.sourceCreatedAt
      ? row.sourceCreatedAt.toISOString()
      : null,
    firstSeenAt: row.firstSeenAt.toISOString(),
    isBaselineImport: row.isBaselineImport,
    lastSeenAt: row.lastSeenAt.toISOString(),
    archivedAt: row.archivedAt ? row.archivedAt.toISOString() : null,
    hasOverride: row.adminOverride !== null,
    categories: row.categories.map((c) => ({
      id: c.category.id,
      name: c.category.name,
      slug: c.category.slug,
      isManual: c.isManual,
    })),
    tags: row.tags.map((t) => ({
      id: t.tag.id,
      name: t.tag.name,
      slug: t.tag.slug,
      isManual: t.isManual,
    })),
    thumbnail: pickPrimaryThumbnail(currentMedia),
    userState: userState
      ? {
          isFavorite: userState.isFavorite,
          favoritedAt: userState.favoritedAt
            ? userState.favoritedAt.toISOString()
            : null,
          note: userState.note,
          noteUpdatedAt: userState.noteUpdatedAt
            ? userState.noteUpdatedAt.toISOString()
            : null,
        }
      : null,
    currentRevision: row.currentRevision
      ? {
          ...mapRevision(row.currentRevision),
          rawMetadata:
            (row.currentRevision.rawMetadata as Record<string, unknown>) ?? {},
          media: currentMedia,
        }
      : null,
    revisions: row.revisions.map(mapRevision),
    override: row.adminOverride
      ? {
          promptId: row.adminOverride.promptId,
          titleOverride: row.adminOverride.titleOverride,
          typeOverride:
            (row.adminOverride.typeOverride as NormalizedPromptType | null) ??
            null,
          modelOverride: row.adminOverride.modelOverride,
          contentStatusOverride:
            (row.adminOverride.contentStatusOverride as ContentStatus | null) ??
            null,
          reason: row.adminOverride.reason,
          updatedById: row.adminOverride.updatedById,
          updatedAt: row.adminOverride.updatedAt.toISOString(),
        }
      : null,
  }
}

/**
 * Advisory-only cross-source duplicate suggestions sharing the same contentHash.
 * Never merges or deletes across sources (Rule 4.1 #5).
 */
export async function findAdvisoryCrossSourceDuplicates(
  db: PrismaClient,
  promptId: string
): Promise<
  Array<{
    id: string
    sourceKey: PromptSourceKey
    sourceIdentity: string
    displayTitle: string
  }>
> {
  const target = await db.promptEntry.findUnique({
    where: { id: promptId },
    select: { id: true, sourceId: true, currentContentHash: true },
  })
  if (!target?.currentContentHash) return []

  const matches = await db.promptEntry.findMany({
    where: {
      currentContentHash: target.currentContentHash,
      id: { not: target.id },
      sourceId: { not: target.sourceId },
      archivedAt: null,
    },
    take: 20,
    select: {
      id: true,
      sourceIdentity: true,
      displayTitle: true,
      source: { select: { key: true } },
    },
  })

  return matches.map((m) => ({
    id: m.id,
    sourceKey: m.source.key as PromptSourceKey,
    sourceIdentity: m.sourceIdentity,
    displayTitle: m.displayTitle,
  }))
}

export function recomputeMediaSummaryFromRows(
  rows: ReadonlyArray<{
    role: string
    status: string
    mappingConfidence: string
  }>
) {
  return computeMediaSummaryStatus(
    rows.map((r) => ({
      role: r.role as MediaRole,
      status: r.status as MediaAssetStatus,
      mappingConfidence: r.mappingConfidence as MediaMappingConfidence,
    }))
  )
}
