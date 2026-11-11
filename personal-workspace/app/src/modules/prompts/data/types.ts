import type {
  AdapterErrorCode as ContractAdapterErrorCode,
  AdapterPromptItem as ContractAdapterPromptItem,
  ContentStatus as ContractContentStatus,
  CrawlMode as ContractCrawlMode,
  CrawlPhase as ContractCrawlPhase,
  CrawlRunStatus as ContractCrawlRunStatus,
  CrawlWorkItemStatus as ContractCrawlWorkItemStatus,
  IdentityKind as ContractIdentityKind,
  IdentityReviewStatus as ContractIdentityReviewStatus,
  MediaAssetStatus as ContractMediaAssetStatus,
  MediaRole as ContractMediaRole,
  NormalizedPromptType as ContractNormalizedPromptType,
  PackChildKeySource as ContractPackChildKeySource,
  PromptSourceKey as ContractPromptSourceKey,
} from "../contracts"

export const PROMPT_SOURCE_KEYS = [
  "meigen",
  "prompthero",
  "prompts-chat",
  "youmind",
] as const satisfies readonly ContractPromptSourceKey[]

export type PromptSourceKey = (typeof PROMPT_SOURCE_KEYS)[number]

export const NORMALIZED_PROMPT_TYPES = [
  "image",
  "video",
  "text",
  "audio",
  "website",
  "skill",
  "structured",
  "taste",
  "other",
] as const satisfies readonly ContractNormalizedPromptType[]

export type NormalizedPromptType = (typeof NORMALIZED_PROMPT_TYPES)[number]

export const CONTENT_STATUSES = [
  "valid",
  "incomplete",
  "needs_review",
] as const satisfies readonly ContractContentStatus[]

export type ContentStatus = (typeof CONTENT_STATUSES)[number]

export const MEDIA_ASSET_STATUSES = [
  "pending",
  "downloading",
  "ready",
  "missing",
  "failed",
  "restricted",
  "not_available",
] as const satisfies readonly ContractMediaAssetStatus[]

export type MediaAssetStatus = (typeof MEDIA_ASSET_STATUSES)[number]

export const MEDIA_ROLES = [
  "image",
  "video",
  "thumbnail",
  "derived_thumbnail",
] as const satisfies readonly ContractMediaRole[]

export type MediaRole = (typeof MEDIA_ROLES)[number]

export const IDENTITY_KINDS = [
  "site_id",
  "route_site_id",
  "pack_child_key",
  "legacy_fallback",
] as const satisfies readonly ContractIdentityKind[]

export type IdentityKind = (typeof IDENTITY_KINDS)[number]

export const IDENTITY_REVIEW_STATUSES = [
  "ok",
  "needs_review",
  "ambiguous",
] as const satisfies readonly ContractIdentityReviewStatus[]

export type IdentityReviewStatus = (typeof IDENTITY_REVIEW_STATUSES)[number]
export type PersistedIdentityReviewStatus = Exclude<
  IdentityReviewStatus,
  "ambiguous"
>

export const PACK_CHILD_KEY_SOURCES = [
  "child_route_id",
  "site_dom_id",
  "manifest_verified",
  "legacy_manifest",
  "unresolved",
] as const satisfies readonly ContractPackChildKeySource[]

export type PackChildKeySource = (typeof PACK_CHILD_KEY_SOURCES)[number]

export const MEDIA_MAPPING_CONFIDENCES = [
  "exact",
  "derived",
  "ambiguous",
] as const

export type MediaMappingConfidence = (typeof MEDIA_MAPPING_CONFIDENCES)[number]

export const CRAWL_MODES = [
  "legacy_import",
  "check_new",
  "incremental_sync",
  "reconcile_scan",
  "retry_media",
] as const satisfies readonly ContractCrawlMode[]

export type CrawlMode = (typeof CRAWL_MODES)[number]

export const CRAWL_RUN_STATUSES = [
  "queued",
  "running",
  "succeeded",
  "partial",
  "failed",
  "cancelled",
  "cancelling",
  "waiting_for_user",
] as const satisfies readonly ContractCrawlRunStatus[]

export type CrawlRunStatus = (typeof CRAWL_RUN_STATUSES)[number]

export const ACTIVE_PIPELINE_RUN_STATUSES = [
  "running",
  "cancelling",
  "waiting_for_user",
] as const satisfies readonly CrawlRunStatus[]

export const CRAWL_WORK_ITEM_STATUSES = [
  "queued",
  "running",
  "succeeded",
  "retry_wait",
  "failed",
  "skipped",
  "cancelled",
] as const satisfies readonly ContractCrawlWorkItemStatus[]

export type CrawlWorkItemStatus = (typeof CRAWL_WORK_ITEM_STATUSES)[number]

export const CRAWL_PHASES = [
  "discovery",
  "extraction",
  "normalization",
  "media",
  "reconciliation",
] as const satisfies readonly ContractCrawlPhase[]

export type CrawlPhase = (typeof CRAWL_PHASES)[number]

export const CRAWL_WORK_OPERATIONS = [
  "discover",
  "fetch_detail",
  "normalize",
  "download_media",
  "import_legacy",
  "reconcile",
] as const

export type CrawlWorkOperation = (typeof CRAWL_WORK_OPERATIONS)[number]

export const CRAWL_EVENT_LEVELS = ["debug", "info", "warn", "error"] as const
export type CrawlEventLevel = (typeof CRAWL_EVENT_LEVELS)[number]

export const CRAWL_TRIGGER_TYPES = ["manual", "scheduler", "catch_up"] as const
export type CrawlTriggerType = (typeof CRAWL_TRIGGER_TYPES)[number]

export type AdapterErrorCode = ContractAdapterErrorCode
export type AdapterPromptItem = ContractAdapterPromptItem

export const PROMPT_MEDIA_SUMMARY_STATUSES = [
  "none",
  "ready",
  "pending",
  "partial",
  "missing",
  "failed",
  "restricted",
  "not_available",
  "ambiguous",
] as const

export type PromptMediaSummaryStatus =
  (typeof PROMPT_MEDIA_SUMMARY_STATUSES)[number]

export const PROMPT_LIST_ALLOWED_PAGE_SIZES = [25, 50] as const
export const PROMPT_LIST_DEFAULT_PAGE_SIZE = 25
export const PROMPT_LIST_MAX_PAGE_SIZE = 50
export const PROMPT_SEARCH_MAX_LENGTH = 200
export const PROMPT_NOTE_MAX_LENGTH = 20_000
export const PROMPT_OVERRIDE_REASON_MAX_LENGTH = 500
export const PROMPT_EXCERPT_MAX_LENGTH = 360
export const PROMPT_SEARCH_TEXT_MAX_LENGTH = 65_536

export const PROMPT_SORT_OPTIONS = [
  "last_seen_desc",
  "first_seen_desc",
  "source_created_desc",
  "title_asc",
] as const

export type PromptSort = (typeof PROMPT_SORT_OPTIONS)[number]

export const PROMPT_ARCHIVE_FILTERS = ["active", "archived", "all"] as const
export type PromptArchiveFilter = (typeof PROMPT_ARCHIVE_FILTERS)[number]

export const PROMPT_MEDIA_FILTERS = [
  "all",
  "has_local",
  "ready",
  "pending",
  "missing",
  "failed",
  "ambiguous",
  "none",
] as const

export type PromptMediaFilter = (typeof PROMPT_MEDIA_FILTERS)[number]

export type PromptSourceDefaults = {
  key: PromptSourceKey
  name: string
  baseUrl: string
  scheduleHour: number
  scheduleMinute: number
  scheduleTimezone: string
}

export const DEFAULT_PROMPT_SOURCES: Record<
  PromptSourceKey,
  PromptSourceDefaults
> = {
  meigen: {
    key: "meigen",
    name: "MeiGen",
    baseUrl: "https://www.meigen.ai",
    scheduleHour: 6,
    scheduleMinute: 0,
    scheduleTimezone: "Asia/Ho_Chi_Minh",
  },
  prompthero: {
    key: "prompthero",
    name: "PromptHero",
    baseUrl: "https://prompthero.com",
    scheduleHour: 6,
    scheduleMinute: 15,
    scheduleTimezone: "Asia/Ho_Chi_Minh",
  },
  "prompts-chat": {
    key: "prompts-chat",
    name: "prompts.chat",
    baseUrl: "https://prompts.chat",
    scheduleHour: 6,
    scheduleMinute: 30,
    scheduleTimezone: "Asia/Ho_Chi_Minh",
  },
  youmind: {
    key: "youmind",
    name: "YouMind",
    baseUrl: "https://youmind.com",
    scheduleHour: 6,
    scheduleMinute: 45,
    scheduleTimezone: "Asia/Ho_Chi_Minh",
  },
}

export type PromptTaxonomyTerm = {
  name: string
  nameNormalized: string
  slug: string
}

export type NormalizedMediaDescriptor = {
  mediaKey: string
  role: MediaRole
  position: number
  remoteUrl: string | null
  rawRemoteUrl: string | null
  cdnOriginalUrl: string | null
  legacyRelativePath: string | null
  stagedRelativePath: string | null
  expectedMime: string | null
  bytes: number | null
  sha256: string | null
  status: MediaAssetStatus
  mappingConfidence: MediaMappingConfidence
  error: string | null
}

export type NormalizedCollectionInfo = {
  packSlug: string
  title: string
  url: string
  childKey: string | null
  childKeySource: PackChildKeySource
  childUrl: string | null
}

export type NormalizedPromptData = {
  sourceKey: PromptSourceKey
  sourceIdentity: string
  identityKind: IdentityKind
  identityReviewStatus: PersistedIdentityReviewStatus
  legacyId: string | null
  canonicalUrl: string
  sourceUrls: string[]
  originalPostUrl: string | null
  slug: string
  collection: NormalizedCollectionInfo | null
  rawTitle: string
  titleGenerated: boolean
  sourceType: string
  autoNormalizedType: NormalizedPromptType
  sourceModel: string | null
  sourceModels: string[]
  autoNormalizedModel: string | null
  categories: PromptTaxonomyTerm[]
  tags: PromptTaxonomyTerm[]
  language: string | null
  authorName: string | null
  authorUrl: string | null
  promptText: string
  promptExcerpt: string
  searchText: string
  description: string | null
  autoContentStatus: ContentStatus
  contentWarnings: string[]
  contentHash: string
  contentHashVersion: 1
  sourceCreatedAt: Date | null
  sourceCreatedAtRaw: string | null
  sourceUpdatedAt: Date | null
  sourceUpdatedAtRaw: string | null
  scrapedAt: Date
  scrapedAtRaw: string | null
  media: NormalizedMediaDescriptor[]
  rawMetadata: Record<string, unknown>
}

export type QuarantinedPromptReason =
  | "AMBIGUOUS_IDENTITY"
  | "INVALID_IDENTITY"
  | "INVALID_URL"
  | "EMPTY_PROMPT_TEXT"
  | "VALIDATION_ERROR"

export type NormalizePromptOutcome =
  | {
      status: "accepted"
      data: NormalizedPromptData
      warnings: string[]
    }
  | {
      status: "quarantined"
      reason: QuarantinedPromptReason
      sourceKey: PromptSourceKey
      legacyId: string | null
      canonicalUrl: string | null
      message: string
      warnings: string[]
      rawMetadata: Record<string, unknown>
    }

export type RawMediaCandidateInput = {
  mediaKey?: string | null
  role?: MediaRole | string | null
  position?: number | null
  remoteUrl?: string | null
  rawRemoteUrl?: string | null
  cdnOriginalUrl?: string | null
  legacyRelativePath?: string | null
  stagedRelativePath?: string | null
  expectedMime?: string | null
  bytes?: number | null
  sha256?: string | null
  status?: MediaAssetStatus | string | null
  mappingConfidence?: MediaMappingConfidence | string | null
  error?: string | null
}

export type RawAuthorInput =
  | string
  | {
      name?: string | null
      username?: string | null
      url?: string | null
    }
  | null
  | undefined

export type RawPromptNormalizationInput = {
  sourceKey: PromptSourceKey
  rawId?: string | null
  legacyId?: string | null
  canonicalUrl: string
  sourceUrls?: readonly string[] | null
  originalPostUrl?: string | null
  packSlug?: string | null
  collectionTitle?: string | null
  collectionUrl?: string | null
  childRouteUrl?: string | null
  childKey?: string | null
  childKeySource?: PackChildKeySource | null
  ambiguous?: boolean
  childSequenceHint?: number | string | null
  title?: string | null
  originalTitle?: string | null
  titleGenerated?: boolean
  sourceType?: string | null
  sourceModel?: string | null
  sourceModels?: readonly (string | null | undefined)[] | null
  categories?: readonly (string | null | undefined)[] | null
  tags?: readonly (string | null | undefined)[] | null
  language?: string | null
  author?: RawAuthorInput
  promptText?: string | null
  description?: string | null
  contentStatus?: ContentStatus | null
  contentWarnings?: readonly string[] | null
  sourceCreatedAtRaw?: string | null
  sourceUpdatedAtRaw?: string | null
  scrapedAtRaw?: string | null
  media?: readonly RawMediaCandidateInput[] | null
  rawMetadata?: Record<string, unknown> | null
}

export type PromptOverrideInput = {
  titleOverride?: string | null
  typeOverride?: NormalizedPromptType | null
  modelOverride?: string | null
  contentStatusOverride?: ContentStatus | null
  reason?: string | null
}

export type PromptOverrideDTO = {
  promptId: string
  titleOverride: string | null
  typeOverride: NormalizedPromptType | null
  modelOverride: string | null
  contentStatusOverride: ContentStatus | null
  reason: string | null
  updatedById: string | null
  updatedAt: string
}

export type PromptUserStateInput = {
  isFavorite?: boolean
  note?: string | null
}

export type PromptUserStateDTO = {
  isFavorite: boolean
  favoritedAt: string | null
  note: string | null
  noteUpdatedAt: string | null
}

export type PromptTaxonomyItemDTO = {
  id: string
  name: string
  slug: string
  isManual: boolean
}

export type PromptMediaDTO = {
  id: string
  mediaKey: string
  role: MediaRole
  position: number
  assetId: string | null
  storageKey: string | null
  mediaUrl: string | null
  remoteUrl: string | null
  rawRemoteUrl: string | null
  cdnOriginalUrl: string | null
  legacyRelativePath: string | null
  expectedMime: string | null
  mimeType: string | null
  byteSize: number | null
  status: MediaAssetStatus
  mappingConfidence: MediaMappingConfidence
  errorMessage: string | null
}

export type PromptRevisionDTO = {
  id: string
  version: number
  promptText: string
  description: string | null
  contentHash: string
  contentHashVersion: number
  sourceCreatedAt: string | null
  sourceCreatedAtRaw: string | null
  sourceUpdatedAt: string | null
  sourceUpdatedAtRaw: string | null
  scrapedAt: string
  batchId: string | null
  createdAt: string
}

export type PromptSummaryDTO = {
  id: string
  sourceId: string
  sourceKey: PromptSourceKey
  sourceName: string
  sourceIdentity: string
  identityKind: IdentityKind
  identityReviewStatus: PersistedIdentityReviewStatus
  legacyId: string | null
  canonicalUrl: string
  slug: string
  displayTitle: string
  rawTitle: string
  titleGenerated: boolean
  sourceType: string
  autoNormalizedType: NormalizedPromptType
  normalizedType: NormalizedPromptType
  sourceModel: string | null
  autoNormalizedModel: string | null
  normalizedModel: string | null
  language: string | null
  authorName: string | null
  promptExcerpt: string
  contentStatus: ContentStatus
  contentWarnings: string[]
  mediaSummaryStatus: PromptMediaSummaryStatus
  hasLocalMedia: boolean
  currentRevisionNumber: number
  currentContentHash: string | null
  sourceCreatedAt: string | null
  firstSeenAt: string
  isBaselineImport: boolean
  lastSeenAt: string
  archivedAt: string | null
  hasOverride: boolean
  categories: PromptTaxonomyItemDTO[]
  tags: PromptTaxonomyItemDTO[]
  thumbnail: PromptMediaDTO | null
  userState: PromptUserStateDTO | null
}

export type PromptDetailDTO = PromptSummaryDTO & {
  sourceUrls: string[]
  originalPostUrl: string | null
  sourceModels: string[]
  authorUrl: string | null
  collection: NormalizedCollectionInfo | null
  currentRevision:
    | (PromptRevisionDTO & {
        rawMetadata: Record<string, unknown>
        media: PromptMediaDTO[]
      })
    | null
  revisions: PromptRevisionDTO[]
  override: PromptOverrideDTO | null
}

export type PromptListQuery = {
  q?: string
  sources?: PromptSourceKey | PromptSourceKey[]
  types?: NormalizedPromptType | NormalizedPromptType[]
  models?: string | string[]
  categories?: string[]
  tags?: string[]
  contentStatuses?: ContentStatus | ContentStatus[]
  identityReviewStatuses?: PersistedIdentityReviewStatus[]
  mediaFilter?: PromptMediaFilter
  archive?: PromptArchiveFilter
  favoritesOnly?: boolean
  hasNoteOnly?: boolean
  firstSeenFrom?: string
  firstSeenTo?: string
  includeBaseline?: boolean
  sort?: PromptSort
  page?: number
  pageSize?: number
  cursor?: string | null
}

export type PromptListResult = {
  items: PromptSummaryDTO[]
  total: number
  page: number
  pageSize: number
  totalPages: number
  hasMore: boolean
  nextCursor: string | null
}

export type PromptCursorPayload = {
  v: 1
  sort: PromptSort
  primaryIso: string | null
  primaryText: string | null
  secondaryIso: string | null
  id: string
}

/**
 * Pure client-safe resolver computing effective catalog metadata by applying
 * persistent admin overrides over crawler-derived values.
 */
export function resolveEffectivePromptFields(input: {
  rawTitle: string
  titleOverride: string | null | undefined
  autoNormalizedType: NormalizedPromptType
  typeOverride: NormalizedPromptType | null | undefined
  autoNormalizedModel: string | null | undefined
  modelOverride: string | null | undefined
  autoContentStatus: ContentStatus
  contentStatusOverride: ContentStatus | null | undefined
}): {
  displayTitle: string
  normalizedType: NormalizedPromptType
  normalizedModel: string | null
  contentStatus: ContentStatus
} {
  const trimmedTitleOverride = input.titleOverride?.trim()
  const trimmedModelOverride = input.modelOverride?.trim()
  return {
    displayTitle:
      trimmedTitleOverride && trimmedTitleOverride.length > 0
        ? trimmedTitleOverride
        : input.rawTitle,
    normalizedType: input.typeOverride ?? input.autoNormalizedType,
    normalizedModel:
      trimmedModelOverride && trimmedModelOverride.length > 0
        ? trimmedModelOverride
        : (input.autoNormalizedModel ?? null),
    contentStatus: input.contentStatusOverride ?? input.autoContentStatus,
  }
}

export function clampPromptPageSize(pageSize?: number): number {
  if (typeof pageSize !== "number" || !Number.isFinite(pageSize)) {
    return PROMPT_LIST_DEFAULT_PAGE_SIZE
  }
  const intVal = Math.trunc(pageSize)
  if (intVal <= 0) return PROMPT_LIST_DEFAULT_PAGE_SIZE
  return Math.min(intVal, PROMPT_LIST_MAX_PAGE_SIZE)
}

export function clampPromptPage(page?: number): number {
  if (typeof page !== "number" || !Number.isFinite(page)) return 1
  const intVal = Math.trunc(page)
  return intVal >= 1 ? intVal : 1
}

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = ""
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]!)
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "")
}

function base64UrlToBytes(encoded: string): Uint8Array | null {
  if (!/^[A-Za-z0-9_-]+$/.test(encoded)) return null
  const padded = encoded.replace(/-/g, "+").replace(/_/g, "/")
  const padLen = (4 - (padded.length % 4)) % 4
  const full = padded + "=".repeat(padLen)
  try {
    const binary = atob(full)
    const out = new Uint8Array(binary.length)
    for (let i = 0; i < binary.length; i++) {
      out[i] = binary.charCodeAt(i)
    }
    return out
  } catch {
    return null
  }
}

export function encodePromptCursor(payload: PromptCursorPayload): string {
  const json = JSON.stringify(payload)
  const bytes = new TextEncoder().encode(json)
  return bytesToBase64Url(bytes)
}

export function decodePromptCursor(
  raw: string | null | undefined,
  expectedSort: PromptSort
): PromptCursorPayload | null {
  if (!raw || typeof raw !== "string") return null
  const trimmed = raw.trim()
  if (!trimmed || trimmed.length > 2048) return null
  const bytes = base64UrlToBytes(trimmed)
  if (!bytes) return null
  try {
    const parsed = JSON.parse(new TextDecoder().decode(bytes)) as unknown
    if (!parsed || typeof parsed !== "object") return null
    const obj = parsed as Record<string, unknown>
    if (obj.v !== 1 || obj.sort !== expectedSort) return null
    if (typeof obj.id !== "string" || !obj.id.trim()) return null
    const primaryIso =
      obj.primaryIso === null || typeof obj.primaryIso === "string"
        ? obj.primaryIso
        : undefined
    const primaryText =
      obj.primaryText === null || typeof obj.primaryText === "string"
        ? obj.primaryText
        : undefined
    const secondaryIso =
      obj.secondaryIso === null || typeof obj.secondaryIso === "string"
        ? obj.secondaryIso
        : undefined
    if (
      primaryIso === undefined ||
      primaryText === undefined ||
      secondaryIso === undefined
    ) {
      return null
    }
    return {
      v: 1,
      sort: expectedSort,
      primaryIso,
      primaryText,
      secondaryIso,
      id: obj.id,
    }
  } catch {
    return null
  }
}
