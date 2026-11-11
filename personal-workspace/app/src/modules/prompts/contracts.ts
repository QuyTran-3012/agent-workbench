import { createHash } from "node:crypto"
import { z } from "zod"

export const PROMPT_PROTOCOL_VERSION = "1.0.0" as const

export const PROMPT_SOURCE_KEYS = [
  "meigen",
  "prompthero",
  "prompts-chat",
  "youmind",
] as const

export const PromptSourceKeySchema = z.enum(PROMPT_SOURCE_KEYS)
export type PromptSourceKey = z.infer<typeof PromptSourceKeySchema>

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
] as const

export const NormalizedPromptTypeSchema = z.enum(NORMALIZED_PROMPT_TYPES)
export type NormalizedPromptType = z.infer<typeof NormalizedPromptTypeSchema>

export const CONTENT_STATUSES = ["valid", "incomplete", "needs_review"] as const

export const ContentStatusSchema = z.enum(CONTENT_STATUSES)
export type ContentStatus = z.infer<typeof ContentStatusSchema>

export const MEDIA_ASSET_STATUSES = [
  "pending",
  "downloading",
  "ready",
  "missing",
  "failed",
  "restricted",
  "not_available",
] as const

export const MediaAssetStatusSchema = z.enum(MEDIA_ASSET_STATUSES)
export type MediaAssetStatus = z.infer<typeof MediaAssetStatusSchema>

export const MEDIA_ROLES = [
  "image",
  "video",
  "thumbnail",
  "derived_thumbnail",
] as const

export const MediaRoleSchema = z.enum(MEDIA_ROLES)
export type MediaRole = z.infer<typeof MediaRoleSchema>

export const IDENTITY_REVIEW_STATUSES = [
  "ok",
  "needs_review",
  "ambiguous",
] as const

export const IdentityReviewStatusSchema = z.enum(IDENTITY_REVIEW_STATUSES)
export type IdentityReviewStatus = z.infer<typeof IdentityReviewStatusSchema>

export const CRAWL_MODES = [
  "legacy_import",
  "check_new",
  "incremental_sync",
  "reconcile_scan",
  "retry_media",
] as const

export const CrawlModeSchema = z.enum(CRAWL_MODES)
export type CrawlMode = z.infer<typeof CrawlModeSchema>

export const CRAWL_RUN_STATUSES = [
  "queued",
  "running",
  "succeeded",
  "partial",
  "failed",
  "cancelled",
  "cancelling",
  "waiting_for_user",
] as const

export const CrawlRunStatusSchema = z.enum(CRAWL_RUN_STATUSES)
export type CrawlRunStatus = z.infer<typeof CrawlRunStatusSchema>

export const CRAWL_WORK_ITEM_STATUSES = [
  "queued",
  "running",
  "succeeded",
  "retry_wait",
  "failed",
  "skipped",
  "cancelled",
] as const

export const CrawlWorkItemStatusSchema = z.enum(CRAWL_WORK_ITEM_STATUSES)
export type CrawlWorkItemStatus = z.infer<typeof CrawlWorkItemStatusSchema>

export const CRAWL_PHASES = [
  "discovery",
  "extraction",
  "normalization",
  "media",
  "reconciliation",
] as const

export const CrawlPhaseSchema = z.enum(CRAWL_PHASES)
export type CrawlPhase = z.infer<typeof CrawlPhaseSchema>

export const ADAPTER_ERROR_CODES = [
  "HTTP_403_BLOCKED",
  "HTTP_429_RATE_LIMITED",
  "CLOUDFLARE_CHALLENGE",
  "WAITING_FOR_USER",
  "TIMEOUT",
  "PARSE_ERROR",
  "SSRF_BLOCKED",
  "PATH_TRAVERSAL_BLOCKED",
  "CANCELLED",
  "NETWORK_ERROR",
  "INTERNAL_ERROR",
] as const

export const AdapterErrorCodeSchema = z.enum(ADAPTER_ERROR_CODES)
export type AdapterErrorCode = z.infer<typeof AdapterErrorCodeSchema>

export const SAFE_ID_REGEX = /^[A-Za-z0-9_.-]+$/
export const SHA256_HEX_REGEX = /^[a-f0-9]{64}$/
export const CONTENT_HASH_VERSION = 1 as const

const UTF8_ENCODER = new TextEncoder()
const WINDOWS_FORBIDDEN_PATH_CHAR_REGEX = /[<>:"/\\|?*]/
const CONTROL_CHAR_REGEX = /[\u0000-\u001f\u007f-\u009f]/
const BIDI_AND_FORMAT_REGEX = /[\u200b-\u200f\u202a-\u202e\u2060-\u206f\ufeff]/
const NON_ASCII_SPACE_REGEX =
  /[\u00a0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000]/
const WINDOWS_RESERVED_NAME_REGEX =
  /^(con|prn|aux|nul|com[1-9\u00b9\u00b2\u00b3]|lpt[1-9\u00b9\u00b2\u00b3]|conin\$|conout\$|clock\$)$/i

const STRICT_ISO_TZ_REGEX =
  /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.(\d+))?(Z|[+-](\d{2}):?(\d{2}))$/i
const MAX_IANA_OFFSET_MINUTES = 14 * 60

function isWellFormedUnicode(value: string): boolean {
  const fn = (value as unknown as { isWellFormed?: () => boolean }).isWellFormed
  if (typeof fn === "function") {
    return value.isWellFormed()
  }
  return !/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/.test(
    value
  )
}

function isLeapYear(year: number): boolean {
  return year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0)
}

function daysInMonth(year: number, month: number): number {
  if (month === 2) {
    return isLeapYear(year) ? 29 : 28
  }
  const table = [0, 31, 0, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]
  return table[month] ?? 0
}

export function isValidCalendarDate(
  year: number,
  month: number,
  day: number
): boolean {
  if (!Number.isInteger(year) || year < 1 || year > 9999) return false
  if (!Number.isInteger(month) || month < 1 || month > 12) return false
  if (!Number.isInteger(day) || day < 1) return false
  return day <= daysInMonth(year, month)
}

export function isValidClockTime(
  hour: number,
  minute: number,
  second: number
): boolean {
  return (
    Number.isInteger(hour) &&
    hour >= 0 &&
    hour <= 23 &&
    Number.isInteger(minute) &&
    minute >= 0 &&
    minute <= 59 &&
    Number.isInteger(second) &&
    second >= 0 &&
    second <= 59
  )
}

function buildUtcIsoFromParts(
  year: number,
  month: number,
  day: number,
  hour: number,
  minute: number,
  second: number,
  ms: number,
  offsetMinutes: number
): string | null {
  if (
    !isValidCalendarDate(year, month, day) ||
    !isValidClockTime(hour, minute, second)
  ) {
    return null
  }
  const base = new Date(0)
  base.setUTCFullYear(year, month - 1, day)
  base.setUTCHours(hour, minute, second, ms)
  const utcMs = base.getTime() - offsetMinutes * 60_000
  if (!Number.isFinite(utcMs)) return null
  return new Date(utcMs).toISOString()
}

/**
 * Validates and normalizes an explicit-timezone ISO-8601 timestamp using real
 * Gregorian calendar checks (rejecting rollover dates such as Feb 30 or month 99)
 * and real timezone offset bounds (`-14:00..+14:00`).
 */
export function parseStrictIsoUtcTimestamp(raw: string): string | null {
  const match = STRICT_ISO_TZ_REGEX.exec(raw)
  if (!match) return null

  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  const hour = Number(match[4])
  const minute = Number(match[5])
  const second = Number(match[6])
  const fracRaw = match[7] ?? ""
  const tzWhole = match[8]

  const ms = fracRaw ? Number(fracRaw.slice(0, 3).padEnd(3, "0")) : 0
  let offsetMinutes = 0
  if (tzWhole.toUpperCase() !== "Z") {
    const sign = tzWhole.startsWith("-") ? -1 : 1
    const tzHours = Number(match[9])
    const tzMins = Number(match[10])
    if (tzMins > 59) return null
    const total = tzHours * 60 + tzMins
    if (total > MAX_IANA_OFFSET_MINUTES) return null
    offsetMinutes = sign * total
  }

  return buildUtcIsoFromParts(
    year,
    month,
    day,
    hour,
    minute,
    second,
    ms,
    offsetMinutes
  )
}

/**
 * Lexical validation for a single path segment safe on both Windows NTFS and POSIX:
 * blocks traversal, NTFS ADS (`:`), Windows forbidden chars, C0/C1/DEL control chars,
 * bidi/zero-width format controls, leading/trailing spaces or trailing dots,
 * leading/non-ASCII whitespace, >255 UTF-16 code units or >255 UTF-8 bytes, and
 * reserved Windows device names (including `CON .txt` / `CONIN$` / superscripts).
 */
export function isSafePathSegment(segment: string): boolean {
  if (!segment || segment === "." || segment === "..") return false
  if (!isWellFormedUnicode(segment)) return false
  if (WINDOWS_FORBIDDEN_PATH_CHAR_REGEX.test(segment)) return false
  if (CONTROL_CHAR_REGEX.test(segment)) return false
  if (BIDI_AND_FORMAT_REGEX.test(segment)) return false
  if (NON_ASCII_SPACE_REGEX.test(segment)) return false
  if (
    segment.startsWith(" ") ||
    segment.endsWith(" ") ||
    segment.endsWith(".")
  ) {
    return false
  }
  if (segment.length > 255) return false
  if (UTF8_ENCODER.encode(segment).length > 255) return false

  const firstDot = segment.indexOf(".")
  const stem = (firstDot >= 0 ? segment.slice(0, firstDot) : segment).trimEnd()
  if (!stem || WINDOWS_RESERVED_NAME_REGEX.test(stem)) return false

  return true
}

/**
 * Lexical validation for a forward-slash relative path inside staging/media roots.
 * IO callers MUST pair this with realpath/lstat/isjunction containment checks.
 */
export function isSafeRelativePath(relPath: string): boolean {
  if (!relPath) return false
  if (relPath.includes("\\") || relPath.includes("\0")) return false
  if (relPath.startsWith("/") || relPath.endsWith("/")) return false
  if (/^[A-Za-z]:/.test(relPath)) return false
  const segments = relPath.split("/")
  if (segments.length === 0) return false
  return segments.every((segment) => isSafePathSegment(segment))
}

export const SafePathIdentifierSchema = z
  .string()
  .regex(SAFE_ID_REGEX, "Identifier contains unsafe characters")
  .refine(isSafePathSegment, "Identifier must be a safe path segment")

export const IsoUtcTimestampSchema = z
  .string()
  .refine(
    (value) => parseStrictIsoUtcTimestamp(value) !== null,
    "Timestamp must be a valid Gregorian ISO-8601 date/time with explicit UTC or offset (-14:00..+14:00)"
  )

export const AdapterLimitsSchema = z.object({
  maxPages: z.number().int().positive().max(10_000).optional(),
  maxItems: z.number().int().positive().max(100_000).optional(),
  overlapItems: z.number().int().nonnegative().max(1_000).optional(),
  requestTimeoutSec: z.number().int().positive().max(300).optional(),
  downloadMedia: z.boolean().optional(),
})

export type AdapterLimits = z.infer<typeof AdapterLimitsSchema>

export const AdapterRequestSchema = z.object({
  protocolVersion: z.literal(PROMPT_PROTOCOL_VERSION),
  source: PromptSourceKeySchema,
  mode: CrawlModeSchema,
  runId: SafePathIdentifierSchema,
  batchId: SafePathIdentifierSchema,
  leaseToken: z.string().min(8).max(128),
  cursor: z.record(z.string(), z.unknown()).nullable(),
  limits: AdapterLimitsSchema,
  targetUrls: z.array(z.string().url()).max(500).optional(),
  legacyRoot: z.string().min(1).optional(),
  stagingDir: z.string().min(1),
  browserProfileDir: z.string().min(1).optional(),
  timeoutSec: z.number().int().positive().max(7200),
})

export type AdapterRequest = z.infer<typeof AdapterRequestSchema>

export const AdapterAuthorSchema = z.object({
  id: z.string().nullable(),
  name: z.string().nullable(),
  username: z.string().nullable(),
  profileUrl: z.string().url().nullable(),
  avatarUrl: z.string().url().nullable(),
  verified: z.boolean().nullable(),
})

export type AdapterAuthor = z.infer<typeof AdapterAuthorSchema>

export const PACK_CHILD_KEY_SOURCES = [
  "child_route_id",
  "site_dom_id",
  "manifest_verified",
  "legacy_manifest",
  "unresolved",
] as const

export const PackChildKeySourceSchema = z.enum(PACK_CHILD_KEY_SOURCES)
export type PackChildKeySource = z.infer<typeof PackChildKeySourceSchema>

export const AdapterCollectionRefSchema = z.object({
  packSlug: SafePathIdentifierSchema,
  title: z.string().min(1),
  url: z.string().url(),
  childKey: SafePathIdentifierSchema.nullable(),
  childKeySource: PackChildKeySourceSchema,
  childUrl: z.string().url().nullable(),
})

export type AdapterCollectionRef = z.infer<typeof AdapterCollectionRefSchema>

export const AdapterMediaItemSchema = z.object({
  mediaKey: z.string().min(1).max(200),
  role: MediaRoleSchema,
  position: z.number().int().min(0),
  remoteUrl: z.string().url().nullable(),
  rawRemoteUrl: z.string().nullable(),
  cdnOriginalUrl: z.string().url().nullable(),
  legacyRelativePath: z.string().nullable(),
  stagedRelativePath: z
    .string()
    .refine(
      isSafeRelativePath,
      "stagedRelativePath must be a safe relative path"
    )
    .nullable(),
  expectedMime: z.string().nullable(),
  bytes: z.number().int().nonnegative().nullable(),
  sha256: z.string().regex(SHA256_HEX_REGEX).nullable(),
  status: MediaAssetStatusSchema,
  mappingConfidence: z.enum(["exact", "derived", "ambiguous"]),
  error: z.string().nullable(),
})

export type AdapterMediaItem = z.infer<typeof AdapterMediaItemSchema>

export const IDENTITY_KINDS = [
  "site_id",
  "route_site_id",
  "pack_child_key",
  "legacy_fallback",
] as const

export const IdentityKindSchema = z.enum(IDENTITY_KINDS)
export type IdentityKind = z.infer<typeof IdentityKindSchema>

export const AdapterPromptItemSchema = z.object({
  sourceIdentity: z.string().min(1).max(255),
  legacyId: z.string().nullable(),
  identityKind: IdentityKindSchema,
  identityReviewStatus: IdentityReviewStatusSchema,
  canonicalUrl: z.string().url(),
  sourceUrls: z.array(z.string().url()).min(1),
  originalPostUrl: z.string().url().nullable(),
  slug: z.string().min(1).max(255),
  title: z.string(),
  originalTitle: z.string().nullable(),
  titleGenerated: z.boolean(),
  sourceType: z.string().min(1),
  normalizedType: NormalizedPromptTypeSchema,
  sourceModel: z.string().nullable(),
  sourceModels: z.array(z.string()),
  normalizedModel: z.string().nullable(),
  categories: z.array(z.string()),
  tags: z.array(z.string()),
  collection: AdapterCollectionRefSchema.nullable(),
  promptText: z.string(),
  description: z.string().nullable(),
  language: z.string().nullable(),
  author: AdapterAuthorSchema.nullable(),
  contentStatus: ContentStatusSchema,
  contentWarnings: z.array(z.string()),
  contentHash: z.string().regex(SHA256_HEX_REGEX),
  sourceCreatedAt: IsoUtcTimestampSchema.nullable(),
  sourceCreatedAtRaw: z.string().nullable(),
  sourceUpdatedAt: IsoUtcTimestampSchema.nullable(),
  sourceUpdatedAtRaw: z.string().nullable(),
  scrapedAt: IsoUtcTimestampSchema,
  scrapedAtRaw: z.string().nullable(),
  media: z.array(AdapterMediaItemSchema),
  rawMetadata: z.record(z.string(), z.unknown()),
})

export type AdapterPromptItem = z.infer<typeof AdapterPromptItemSchema>

export const AdapterProgressCountersSchema = z.object({
  discovered: z.number().int().nonnegative(),
  processed: z.number().int().nonnegative(),
  created: z.number().int().nonnegative(),
  updated: z.number().int().nonnegative(),
  unchanged: z.number().int().nonnegative(),
  needsReview: z.number().int().nonnegative(),
  mediaReady: z.number().int().nonnegative(),
  mediaPending: z.number().int().nonnegative(),
  mediaMissing: z.number().int().nonnegative(),
  mediaFailed: z.number().int().nonnegative(),
  errors: z.number().int().nonnegative(),
  restricted: z.number().int().nonnegative(),
})

export type AdapterProgressCounters = z.infer<
  typeof AdapterProgressCountersSchema
>

const BaseFrameFields = {
  protocolVersion: z.literal(PROMPT_PROTOCOL_VERSION),
  source: PromptSourceKeySchema,
  runId: SafePathIdentifierSchema,
  emittedAt: IsoUtcTimestampSchema,
}

export const AdapterItemFrameSchema = z.object({
  ...BaseFrameFields,
  type: z.literal("item"),
  item: AdapterPromptItemSchema,
})

export const AdapterProgressFrameSchema = z.object({
  ...BaseFrameFields,
  type: z.literal("progress"),
  phase: CrawlPhaseSchema,
  counters: AdapterProgressCountersSchema,
  message: z.string().max(1000).optional(),
})

export const AdapterCheckpointFrameSchema = z.object({
  ...BaseFrameFields,
  type: z.literal("checkpoint"),
  phase: CrawlPhaseSchema,
  cursor: z.record(z.string(), z.unknown()),
  canAdvanceCursor: z.boolean(),
  coverageNote: z.string().max(500).optional(),
})

export const AdapterErrorFrameSchema = z.object({
  ...BaseFrameFields,
  type: z.literal("error"),
  code: AdapterErrorCodeSchema,
  retryable: z.boolean(),
  requiresUserAction: z.boolean(),
  phase: CrawlPhaseSchema,
  targetUrl: z.string().nullable(),
  httpStatus: z.number().int().min(100).max(599).nullable(),
  retryAfterSec: z.number().int().nonnegative().nullable(),
  message: z.string().max(2000),
})

export const AdapterOutputFrameSchema = z.discriminatedUnion("type", [
  AdapterItemFrameSchema,
  AdapterProgressFrameSchema,
  AdapterCheckpointFrameSchema,
  AdapterErrorFrameSchema,
])

export type AdapterOutputFrame = z.infer<typeof AdapterOutputFrameSchema>

/**
 * Verified HTTPS origins permitted for crawl discovery and detail pages per source.
 */
export const ALLOWED_PAGE_HOSTS: Record<PromptSourceKey, readonly string[]> = {
  meigen: ["www.meigen.ai", "meigen.ai"],
  prompthero: ["prompthero.com", "www.prompthero.com"],
  "prompts-chat": ["prompts.chat", "www.prompts.chat"],
  youmind: ["youmind.com", "www.youmind.com"],
}

/**
 * Verified HTTPS CDN/media hostnames observed across all 16,154 legacy records
 * and source HTML templates. Downloads must enforce HTTPS + host allowlist + redirect re-check.
 */
export const ALLOWED_MEDIA_HOSTS: Record<PromptSourceKey, readonly string[]> = {
  meigen: ["images.meigen.ai"],
  prompthero: ["cdn.prompthero.com", "img.prompthero.com"],
  "prompts-chat": [
    "prompts-chat-space.fra1.digitaloceanspaces.com",
    "cdn1.wiro.ai",
    "v3b.fal.media",
    "i.ibb.co",
    "pbs.twimg.com",
    "ik.imagekit.io",
  ],
  youmind: [
    "youmind.com",
    "www.youmind.com",
    "cms-assets.youmind.com",
    "video.twimg.com",
    "pbs.twimg.com",
  ],
}

/**
 * Controlled alias mapping for all raw model strings observed across the 4 sources.
 * Unknown/generic strings ("other", "unknown", empty) map to null instead of guessing.
 */
export const MODEL_ALIAS_MAP: Readonly<Record<string, string | null>> = {
  "agnes 2.5 flash": "agnes-2.5-flash",
  "agnes video 2.0": "agnes-video-2.0",
  "ai video": null,
  chatgpt: "chatgpt",
  "claude opus 5.5": "claude-opus-5.5",
  "dall·e": "dall-e",
  "dall-e": "dall-e",
  dreamshaper: "dreamshaper",
  epicphotogasm: "epicphotogasm",
  "flux 3 image klein": "flux-3-image-klein",
  "flux video": "flux-video",
  "gemini 3.1 pro": "gemini-3.1-pro",
  "gpt image": "gpt-image",
  "gpt image 2": "gpt-image-2",
  "gpt image 2.5 sunburst": "gpt-image-2.5-sunburst",
  "gpt-6 astra": "gpt-6-astra",
  "grok imagine": "grok-imagine",
  "grok imagine video": "grok-imagine-video",
  "grok video 1.5": "grok-video-1.5",
  hailuo: "hailuo",
  happy: "happy",
  hero: "hero",
  hunyuan: "hunyuan",
  kling: "kling",
  luma: "luma",
  midjourney: "midjourney",
  minimax: "minimax",
  "minimax h3 heygen": "minimax-h3-heygen",
  mistoon_sapphire: "mistoon-sapphire",
  nano: "nano-banana",
  nanobanana: "nano-banana",
  "nano banana pro": "nano-banana-pro",
  openjourney: "openjourney",
  other: null,
  "p-video-replace": "p-video-replace",
  pixverse: "pixverse",
  pony: "pony",
  realistic: "realistic",
  rev: "rev",
  roop: "roop",
  runway: "runway",
  seedance: "seedance",
  "seedance 2.0": "seedance-2.0",
  "seedance 2.5": "seedance-2.5",
  "seedream 4.5": "seedream-4.5",
  "seedream 5.0 lite": "seedream-5.0-lite",
  "seedream 5.0 pro": "seedream-5.0-pro",
  sora: "sora",
  stable: "stable-diffusion",
  topaz: "topaz",
  unknown: null,
  veo: "veo",
  "veo 3.1": "veo-3.1",
  wanx: "wanx",
  "z image turbo": "z-image-turbo",
}

const KNOWN_SOURCE_TYPE_MAP: Readonly<Record<string, NormalizedPromptType>> = {
  image: "image",
  video: "video",
  text: "text",
  audio: "audio",
  website: "website",
  skill: "skill",
  structured: "structured",
  taste: "taste",
}

export function normalizePromptType(
  rawType: string | null | undefined
): NormalizedPromptType {
  if (!rawType) return "other"
  const key = rawType.trim().toLowerCase()
  return KNOWN_SOURCE_TYPE_MAP[key] ?? "other"
}

export function normalizeModelAlias(
  rawModel: string | null | undefined
): string | null {
  if (!rawModel) return null
  const key = rawModel.trim().toLowerCase()
  if (!key) return null
  if (Object.prototype.hasOwnProperty.call(MODEL_ALIAS_MAP, key)) {
    return MODEL_ALIAS_MAP[key]
  }
  return null
}

/**
 * Resolves a relative YouMind `/cdn-cgi/image/...` URL against https://youmind.com
 * and extracts the underlying `cms-assets.youmind.com` origin URL if present.
 */
export function resolveYouMindImageUrl(rawUrl: string | null | undefined): {
  resolvedUrl: string | null
  cdnOriginalUrl: string | null
  error: string | null
} {
  if (!rawUrl || !rawUrl.trim()) {
    return { resolvedUrl: null, cdnOriginalUrl: null, error: null }
  }
  const trimmed = rawUrl.trim()
  let resolvedUrl: string
  if (trimmed.startsWith("/")) {
    resolvedUrl = `https://youmind.com${trimmed}`
  } else {
    resolvedUrl = trimmed
  }

  let parsed: URL
  try {
    parsed = new URL(resolvedUrl)
  } catch {
    return { resolvedUrl: null, cdnOriginalUrl: null, error: "INVALID_URL" }
  }
  if (parsed.protocol !== "https:") {
    return { resolvedUrl: null, cdnOriginalUrl: null, error: "NON_HTTPS_URL" }
  }

  let cdnOriginalUrl: string | null = null
  if (parsed.pathname.startsWith("/cdn-cgi/image/")) {
    const marker = "/https%3A%2F%2F"
    const markerIdx = parsed.pathname.indexOf(marker)
    const plainIdx = parsed.pathname.indexOf("/https://")
    const rawEmbedded =
      markerIdx >= 0
        ? decodeURIComponent(parsed.pathname.slice(markerIdx + 1))
        : plainIdx >= 0
          ? parsed.pathname.slice(plainIdx + 1)
          : null
    if (rawEmbedded) {
      try {
        const inner = new URL(rawEmbedded)
        if (
          inner.protocol === "https:" &&
          ALLOWED_MEDIA_HOSTS.youmind.includes(inner.hostname.toLowerCase())
        ) {
          cdnOriginalUrl = inner.toString()
        }
      } catch {
        cdnOriginalUrl = null
      }
    }
  }

  return { resolvedUrl: parsed.toString(), cdnOriginalUrl, error: null }
}

/**
 * Checks whether a remote URL is HTTPS and its hostname is in the allowlist
 * for the given prompt source. Rejects credentials, IP literals, and unapproved hosts.
 */
export function isAllowedMediaUrl(
  source: PromptSourceKey,
  rawUrl: string
): boolean {
  let parsed: URL
  try {
    parsed = new URL(rawUrl)
  } catch {
    return false
  }
  if (parsed.protocol !== "https:") return false
  if (parsed.username !== "" || parsed.password !== "") return false
  const host = parsed.hostname.toLowerCase()
  return ALLOWED_MEDIA_HOSTS[source].includes(host)
}

const ENGLISH_MONTHS: Readonly<Record<string, number>> = {
  jan: 1,
  january: 1,
  feb: 2,
  february: 2,
  mar: 3,
  march: 3,
  apr: 4,
  april: 4,
  may: 5,
  jun: 6,
  june: 6,
  jul: 7,
  july: 7,
  aug: 8,
  august: 8,
  sep: 9,
  sept: 9,
  september: 9,
  oct: 10,
  october: 10,
  nov: 11,
  november: 11,
  dec: 12,
  december: 12,
}

const ISO_WITH_TZ_SHAPE_REGEX =
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:?\d{2})$/i
const NAIVE_DATETIME_ANCHORED_REGEX =
  /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2}):(\d{2})(?:\.\d+)?$/
const ISO_DATE_ONLY_REGEX = /^(\d{4})-(\d{2})-(\d{2})$/
const VI_DATE_ONLY_REGEX = /^(\d{1,2})\s+thg\s+(\d{1,2}),\s+(\d{4})$/i
const EN_DATE_ONLY_REGEX = /^([A-Za-z]+)\s+(\d{1,2}),\s+(\d{4})$/

/**
 * Parses source timestamps safely using real Gregorian calendar validation.
 * Only timestamps carrying an explicit valid timezone (`Z` or `+-HH:MM` within `-14:00..+14:00`)
 * are normalized to UTC ISO-8601. Invalid calendar/clock dates are rejected with
 * `INVALID_CALENDAR_DATE`; date-only or naive datetimes return `utcIso: null` with a warning.
 */
export function parseSourceTimestamp(raw: string | null | undefined): {
  utcIso: string | null
  warning: string | null
} {
  if (!raw || !raw.trim()) {
    return { utcIso: null, warning: null }
  }
  const trimmed = raw.trim()

  const strictIso = parseStrictIsoUtcTimestamp(trimmed)
  if (strictIso !== null) {
    return { utcIso: strictIso, warning: null }
  }
  if (ISO_WITH_TZ_SHAPE_REGEX.test(trimmed)) {
    return { utcIso: null, warning: "INVALID_CALENDAR_DATE" }
  }

  const naiveMatch = NAIVE_DATETIME_ANCHORED_REGEX.exec(trimmed)
  if (naiveMatch) {
    const valid =
      isValidCalendarDate(
        Number(naiveMatch[1]),
        Number(naiveMatch[2]),
        Number(naiveMatch[3])
      ) &&
      isValidClockTime(
        Number(naiveMatch[4]),
        Number(naiveMatch[5]),
        Number(naiveMatch[6])
      )
    return {
      utcIso: null,
      warning: valid ? "NAIVE_DATETIME_NO_TIMEZONE" : "INVALID_CALENDAR_DATE",
    }
  }

  const isoDateMatch = ISO_DATE_ONLY_REGEX.exec(trimmed)
  if (isoDateMatch) {
    const valid = isValidCalendarDate(
      Number(isoDateMatch[1]),
      Number(isoDateMatch[2]),
      Number(isoDateMatch[3])
    )
    return {
      utcIso: null,
      warning: valid ? "DATE_ONLY_NO_TIMEZONE" : "INVALID_CALENDAR_DATE",
    }
  }

  const viDateMatch = VI_DATE_ONLY_REGEX.exec(trimmed)
  if (viDateMatch) {
    const valid = isValidCalendarDate(
      Number(viDateMatch[3]),
      Number(viDateMatch[2]),
      Number(viDateMatch[1])
    )
    return {
      utcIso: null,
      warning: valid ? "DATE_ONLY_NO_TIMEZONE" : "INVALID_CALENDAR_DATE",
    }
  }

  const enDateMatch = EN_DATE_ONLY_REGEX.exec(trimmed)
  if (enDateMatch) {
    const month = ENGLISH_MONTHS[enDateMatch[1].toLowerCase()]
    if (month === undefined) {
      return { utcIso: null, warning: "UNPARSEABLE_TIMESTAMP" }
    }
    const valid = isValidCalendarDate(
      Number(enDateMatch[3]),
      month,
      Number(enDateMatch[2])
    )
    return {
      utcIso: null,
      warning: valid ? "DATE_ONLY_NO_TIMEZONE" : "INVALID_CALENDAR_DATE",
    }
  }

  return { utcIso: null, warning: "UNPARSEABLE_TIMESTAMP" }
}

export interface ComputeSourceIdentityInput {
  source: PromptSourceKey
  rawId?: string | null
  canonicalUrl: string
  packSlug?: string | null
  childRouteUrl?: string | null
  childKey?: string | null
  childKeySource?: PackChildKeySource | null
  legacyId?: string | null
  ambiguous?: boolean
  childSequenceHint?: number | string | null
}

function normalizeYouMindRoute(rawUrl: string): {
  ns: string
  lastSeg: string
  strippedPath: string
  cleanUrl: string
} {
  let parsed: URL
  try {
    parsed = new URL(rawUrl)
  } catch {
    throw new Error("INVALID_YOUMIND_URL")
  }
  if (
    parsed.protocol !== "https:" ||
    parsed.username !== "" ||
    parsed.password !== "" ||
    !ALLOWED_PAGE_HOSTS.youmind.includes(parsed.hostname.toLowerCase())
  ) {
    throw new Error("INVALID_YOUMIND_URL")
  }
  const normalizedPath = parsed.pathname.replace(/\/+$/, "") || "/"
  const strippedPath = normalizedPath.replace(
    /^\/[a-z]{2}(?:-[a-z]{2})?(?=\/(?:prompts|video-prompts|prompts-pack)(?:\/|$))/i,
    ""
  )
  const segments = strippedPath.split("/").filter(Boolean)
  return {
    ns: segments[0] ?? "",
    lastSeg: segments[segments.length - 1] ?? "",
    strippedPath,
    cleanUrl: `https://youmind.com${strippedPath}`,
  }
}

function sanitizeProvisionalToken(
  raw: string | number | null | undefined
): string {
  if (raw === null || raw === undefined) return ""
  const cleaned = String(raw)
    .trim()
    .replace(/[^A-Za-z0-9_.-]+/g, "-")
    .replace(/^-+|-+$/g, "")
  if (!cleaned || !isSafePathSegment(cleaned)) return ""
  return cleaned.slice(0, 64)
}

/**
 * Computes canonical sourceIdentity for each source without relying on content hashes,
 * mutable sequential IDs (`ym_000001`), or positional `#prompt-N` fragments.
 */
export function computeSourceIdentity(input: ComputeSourceIdentityInput): {
  sourceIdentity: string
  identityKind: AdapterPromptItem["identityKind"]
  identityReviewStatus: IdentityReviewStatus
  canonicalUrl: string
} {
  if (input.source === "youmind") {
    const route = normalizeYouMindRoute(input.canonicalUrl)

    if (route.ns === "prompts" || route.ns === "video-prompts") {
      const trailingMatch = /(?:^|-)(\d+)$/.exec(route.lastSeg)
      const prefix = route.ns === "prompts" ? "prompt" : "video-prompt"
      if (trailingMatch) {
        return {
          sourceIdentity: `${prefix}:${trailingMatch[1]}`,
          identityKind: "route_site_id",
          identityReviewStatus: "ok",
          canonicalUrl: route.cleanUrl,
        }
      }
      return {
        sourceIdentity: `${prefix}:slug:${route.lastSeg}`,
        identityKind: "legacy_fallback",
        identityReviewStatus: "needs_review",
        canonicalUrl: route.cleanUrl,
      }
    }

    if (route.ns === "prompts-pack") {
      const packSlug = (input.packSlug ?? route.lastSeg).trim()
      if (
        !packSlug ||
        !SAFE_ID_REGEX.test(packSlug) ||
        !isSafePathSegment(packSlug)
      ) {
        throw new Error("INVALID_PACK_SLUG")
      }
      const cleanPackUrl = `https://youmind.com/prompts-pack/${packSlug}`

      if (!input.ambiguous && input.childRouteUrl) {
        const childRoute = normalizeYouMindRoute(input.childRouteUrl)
        if (childRoute.ns === "prompts" || childRoute.ns === "video-prompts") {
          const childMatch = /(?:^|-)(\d+)$/.exec(childRoute.lastSeg)
          const prefix = childRoute.ns === "prompts" ? "prompt" : "video-prompt"
          if (childMatch) {
            return {
              sourceIdentity: `${prefix}:${childMatch[1]}`,
              identityKind: "route_site_id",
              identityReviewStatus: "ok",
              canonicalUrl: childRoute.cleanUrl,
            }
          }
        }
      }

      const cleanChildKey = (input.childKey ?? "").trim()
      const hasDurableKeySource =
        input.childKeySource === "site_dom_id" ||
        input.childKeySource === "manifest_verified"
      if (
        !input.ambiguous &&
        hasDurableKeySource &&
        cleanChildKey &&
        SAFE_ID_REGEX.test(cleanChildKey) &&
        isSafePathSegment(cleanChildKey)
      ) {
        return {
          sourceIdentity: `pack:${packSlug}:${cleanChildKey}`,
          identityKind: "pack_child_key",
          identityReviewStatus: "ok",
          canonicalUrl: `${cleanPackUrl}#child=${encodeURIComponent(cleanChildKey)}`,
        }
      }

      const cleanLegacyId = (input.legacyId ?? "").trim()
      if (
        !input.ambiguous &&
        input.childKeySource === "legacy_manifest" &&
        cleanLegacyId &&
        SAFE_ID_REGEX.test(cleanLegacyId) &&
        isSafePathSegment(cleanLegacyId)
      ) {
        return {
          sourceIdentity: `pack:${packSlug}:legacy:${cleanLegacyId}`,
          identityKind: "legacy_fallback",
          identityReviewStatus: "needs_review",
          canonicalUrl: `${cleanPackUrl}#legacy=${encodeURIComponent(cleanLegacyId)}`,
        }
      }

      const provisional =
        sanitizeProvisionalToken(cleanChildKey) ||
        sanitizeProvisionalToken(cleanLegacyId) ||
        (input.childSequenceHint !== null &&
        input.childSequenceHint !== undefined
          ? `seq-${sanitizeProvisionalToken(input.childSequenceHint) || "item"}`
          : "unkeyed")

      return {
        sourceIdentity: `pack:${packSlug}:ambiguous:${provisional}`,
        identityKind: "legacy_fallback",
        identityReviewStatus: "ambiguous",
        canonicalUrl: `${cleanPackUrl}#unresolved=${encodeURIComponent(provisional)}`,
      }
    }

    return {
      sourceIdentity: `url:${route.strippedPath}`,
      identityKind: "legacy_fallback",
      identityReviewStatus: "needs_review",
      canonicalUrl: route.cleanUrl,
    }
  }

  const cleanId = (input.rawId ?? "").trim()
  if (!cleanId || !SAFE_ID_REGEX.test(cleanId) || !isSafePathSegment(cleanId)) {
    throw new Error("INVALID_SOURCE_ID")
  }
  return {
    sourceIdentity: cleanId,
    identityKind: "site_id",
    identityReviewStatus: "ok",
    canonicalUrl: input.canonicalUrl,
  }
}

const SENSITIVE_QUERY_KEYS_PATTERN =
  "access_token|refresh_token|id_token|auth_token|session_token|session_id|session|api_key|apikey|api-key|client_secret|secret_key|private_key|csrf_token|xsrf_token|x-amz-signature|x-amz-security-token|x-amz-credential|signature|sig|secret|token|code|auth|password|passwd|jwt"

const SENSITIVE_QUERY_KEY_REGEX = new RegExp(
  `^(?:${SENSITIVE_QUERY_KEYS_PATTERN})$`,
  "i"
)

const SENSITIVE_JSON_KEYS_PATTERN =
  "proxy-authorization|authorization|set-cookie|cookies|cookie|x-api-key|x-auth-token|x-csrf-token|x-xsrf-token|x-session-token|x-access-token|x-amz-security-token|cf_clearance|__cf_bm|_cfuvid|access_token|refresh_token|id_token|auth_token|session_token|session_id|api_key|apikey|api-key|client_secret|secret_key|private_key|csrf_token|xsrf_token|signature|secret|token|password|passwd|jwt"

const HEADER_ARRAY_JSON_REGEX =
  /(["'])(cookie|cookies|set-cookie|authorization|proxy-authorization|x-api-key|x-auth-token|x-csrf-token|x-xsrf-token|x-session-token|x-access-token|x-amz-security-token)\1\s*:\s*\[(?:\[REDACTED\]|"(?:\\.|[^"\\\r\n])*"|'(?:\\.|[^'\\\r\n])*'|[^"'\[\]\r\n])*\]/gi

const SENSITIVE_JSON_DQ_REGEX = new RegExp(
  `(["'])(${SENSITIVE_JSON_KEYS_PATTERN})\\1\\s*:\\s*"(?:\\\\.|[^"\\\\\\r\\n])*"`,
  "gi"
)

const SENSITIVE_JSON_SQ_REGEX = new RegExp(
  `(["'])(${SENSITIVE_JSON_KEYS_PATTERN})\\1\\s*:\\s*'(?:\\\\.|[^'\\\\\\r\\n])*'`,
  "gi"
)

const RAW_URL_USERINFO_REGEX =
  /([a-z][a-z0-9+.-]*:\/\/)([^\s/?#"<>'@]+(?::[^\s/?#"<>'@]*)?)@/gi

const ENCODED_URL_KV_REGEX =
  /(%3f|%26|%23)((?:(?!%3f|%26|%23|%3d)[A-Za-z0-9_.~%-])+)(%3d)(\[REDACTED\]|(?:(?!%26|%23|[&#\s"'<>)\]}]).)*)/gi

const DECODED_URL_PARAM_REGEX =
  /([?&#])([^?=&#\s"'<>)\]}]+)=((?:\[REDACTED\]|[^&#\s"'<>)\]}])*)/gi

const URL_IN_LOG_REGEX = /\b[a-z][a-z0-9+.-]*:\/\/[^\s"'<>`]+/gi

const HTTP_HEADER_LINE_REGEX =
  /(^|[\r\n,;{\s])((?:proxy-)?authorization|set-cookie|cookie|x-api-key|x-auth-token|x-csrf-token|x-xsrf-token|x-session-token|x-access-token|x-amz-security-token)\s*[:=]\s*[^\r\n]+/gi

const STANDALONE_COOKIE_KV_REGEX =
  /(^|[\s;,&"'({[])(cf_clearance|__cf_bm|_cfuvid|session_token|session_id|sessionid|connect\.sid|better-auth\.session_token|__secure-next-auth\.session-token|csrftoken|csrf_token|xsrf-token|auth_token|access_token|refresh_token|id_token|api_key|apikey|client_secret|password|passwd)\s*=\s*(\[REDACTED\]|[^\s;&"',}\]]+)/gi

function safeDecodeURIComponent(value: string): string {
  try {
    return decodeURIComponent(value)
  } catch {
    return value
  }
}

function isSensitiveQueryKey(
  rawKey: string,
  allowDoubleDecode = false
): boolean {
  const decodedOnce = safeDecodeURIComponent(rawKey)
  if (SENSITIVE_QUERY_KEY_REGEX.test(decodedOnce)) {
    return true
  }
  if (!allowDoubleDecode) {
    return false
  }
  return SENSITIVE_QUERY_KEY_REGEX.test(safeDecodeURIComponent(decodedOnce))
}

function redactEncodedQuerySegments(value: string): string {
  return value.replace(
    ENCODED_URL_KV_REGEX,
    (match, sep: string, rawKey: string, eq: string, rawVal: string) => {
      if (rawVal === "[REDACTED]" || !isSensitiveQueryKey(rawKey, true)) {
        return match
      }
      return `${sep}${rawKey}${eq}[REDACTED]`
    }
  )
}

function redactParamList(rawSegment: string): string {
  if (!rawSegment) return rawSegment
  return rawSegment
    .split("&")
    .map((part) => {
      const eqIdx = part.indexOf("=")
      if (eqIdx < 0) return part
      const rawKey = part.slice(0, eqIdx)
      const rawVal = part.slice(eqIdx + 1)
      if (isSensitiveQueryKey(rawKey)) {
        return `${rawKey}=[REDACTED]`
      }
      return `${rawKey}=${redactEncodedQuerySegments(rawVal)}`
    })
    .join("&")
}

function redactHashSegment(rawHash: string): string {
  if (!rawHash.startsWith("#")) return rawHash
  const qIdx = rawHash.indexOf("?")
  if (qIdx >= 0) {
    return `${rawHash.slice(0, qIdx + 1)}${redactParamList(rawHash.slice(qIdx + 1))}`
  }
  if (rawHash.includes("=")) {
    return `#${redactParamList(rawHash.slice(1))}`
  }
  return rawHash
}

function tryRedactParsedUrl(rawUrl: string): string | null {
  if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(rawUrl)) {
    return null
  }
  let parsed: URL
  try {
    parsed = new URL(rawUrl)
  } catch {
    return null
  }
  const authPrefix =
    parsed.username !== "" || parsed.password !== "" ? "[REDACTED]@" : ""
  const search = parsed.search
    ? `?${redactParamList(parsed.search.slice(1))}`
    : ""
  const hash = redactHashSegment(parsed.hash)
  return `${parsed.protocol}//${authPrefix}${parsed.host}${parsed.pathname}${search}${hash}`
}

function redactMalformedUrlCore(rawUrl: string): string {
  const withoutUserinfo = rawUrl.replace(
    RAW_URL_USERINFO_REGEX,
    "$1[REDACTED]@"
  )
  const hashIdx = withoutUserinfo.indexOf("#")
  const beforeHash =
    hashIdx >= 0 ? withoutUserinfo.slice(0, hashIdx) : withoutUserinfo
  const hashPart =
    hashIdx >= 0 ? redactHashSegment(withoutUserinfo.slice(hashIdx)) : ""
  const queryIdx = beforeHash.indexOf("?")
  if (queryIdx < 0) {
    return `${beforeHash}${hashPart}`
  }
  const head = beforeHash.slice(0, queryIdx + 1)
  const query = redactParamList(beforeHash.slice(queryIdx + 1))
  return `${head}${query}${hashPart}`
}

function redactUrlCore(rawUrl: string): string {
  if (!rawUrl || !rawUrl.trim()) return rawUrl
  return tryRedactParsedUrl(rawUrl) ?? redactMalformedUrlCore(rawUrl)
}

function countChar(text: string, targetChar: string): number {
  let count = 0
  for (let i = 0; i < text.length; i += 1) {
    if (text[i] === targetChar) count += 1
  }
  return count
}

function splitTrailingUrlPunctuation(candidate: string): {
  url: string
  suffix: string
} {
  let end = candidate.length
  while (end > 0) {
    const ch = candidate[end - 1]
    const slice = candidate.slice(0, end)
    if (
      ch === "." ||
      ch === "," ||
      ch === ";" ||
      ch === ":" ||
      ch === "!" ||
      ch === "?"
    ) {
      end -= 1
      continue
    }
    if (ch === ")" && countChar(slice, ")") > countChar(slice, "(")) {
      end -= 1
      continue
    }
    if (ch === "]" && countChar(slice, "]") > countChar(slice, "[")) {
      end -= 1
      continue
    }
    if (ch === "}" && countChar(slice, "}") > countChar(slice, "{")) {
      end -= 1
      continue
    }
    break
  }
  return {
    url: candidate.slice(0, end),
    suffix: candidate.slice(end),
  }
}

function redactLogNonUrlPrimitives(input: string): string {
  return redactEncodedQuerySegments(
    input
      .replace(RAW_URL_USERINFO_REGEX, "$1[REDACTED]@")
      .replace(
        DECODED_URL_PARAM_REGEX,
        (match, sep: string, rawKey: string, rawVal: string) => {
          if (rawVal === "[REDACTED]") return match
          if (isSensitiveQueryKey(rawKey)) {
            return `${sep}${rawKey}=[REDACTED]`
          }
          const maskedVal = redactEncodedQuerySegments(rawVal)
          return maskedVal === rawVal ? match : `${sep}${rawKey}=${maskedVal}`
        }
      )
  )
    .replace(HEADER_ARRAY_JSON_REGEX, '$1$2$1: ["[REDACTED]"]')
    .replace(SENSITIVE_JSON_DQ_REGEX, '$1$2$1: "[REDACTED]"')
    .replace(SENSITIVE_JSON_SQ_REGEX, "$1$2$1: '[REDACTED]'")
    .replace(HTTP_HEADER_LINE_REGEX, "$1$2=[REDACTED]")
    .replace(/\bbearer\s+[^\s"',;}\]]+/gi, "Bearer [REDACTED]")
    .replace(
      /\bbasic\s+[A-Za-z0-9+/]{8,}={0,2}(?=$|[\s"',;}\]])/gi,
      "Basic [REDACTED]"
    )
    .replace(STANDALONE_COOKIE_KV_REGEX, "$1$2=[REDACTED]")
}

/**
 * Redacts userinfo credentials, sensitive query/fragment tokens (including
 * percent-encoded parameter names), and nested encoded callback tokens from a URL
 * while preserving host, pathname, and benign params. Falls back non-recursively on malformed URLs.
 */
export function redactUrl(rawUrl: string): string {
  if (!rawUrl || !rawUrl.trim()) return rawUrl
  const parsed = tryRedactParsedUrl(rawUrl)
  if (parsed !== null) {
    return parsed
  }
  return redactLogNonUrlPrimitives(redactMalformedUrlCore(rawUrl))
}

/**
 * Redacts embedded URLs consistently with `redactUrl` (including percent-encoded
 * parameter names across multiple URLs and malformed URLs without recursion), plus
 * cookies (multi-cookie header lines past `;` and `,`), authorization headers,
 * Bearer/Basic credentials, JSON/dict quoted secret pairs, and standalone cookies.
 */
export function redactLogMessage(input: string): string {
  if (!input) return input
  const withRedactedUrls = input.replace(URL_IN_LOG_REGEX, (candidate) => {
    const { url, suffix } = splitTrailingUrlPunctuation(candidate)
    if (!url) return candidate
    return `${redactUrlCore(url)}${suffix}`
  })
  return redactLogNonUrlPrimitives(withRedactedUrls)
}

/**
 * Explicit 25 ECMAScript WhiteSpace + LineTerminator code points (`ES2024`).
 * Python adapters MUST use `.strip(ES_TRIM_CHARS)` rather than bare `.strip()`
 * because Python `.strip()` also strips ASCII separators `0x1C..0x1F` (`SKILL` delimiters).
 */
export const ES_TRIM_CODEPOINTS =
  " \t\n\r\x0b\x0c\xa0\u1680\u2000\u2001\u2002\u2003\u2004\u2005\u2006\u2007\u2008\u2009\u200a\u2028\u2029\u202f\u205f\u3000\ufeff"

export interface ContentHashInput {
  promptText: string
  title?: string | null
  titleGenerated?: boolean
  description?: string | null
  normalizedType: string
  normalizedModel?: string | null
  sourceModels?: readonly (string | null | undefined)[] | null
  categories?: readonly (string | null | undefined)[] | null
  tags?: readonly (string | null | undefined)[] | null
  language?: string | null
}

export interface NormalizedContentHashPayload {
  v: typeof CONTENT_HASH_VERSION
  categories: string[]
  description: string | null
  language: string | null
  normalizedModel: string | null
  normalizedType: string
  promptText: string
  sourceModels: string[]
  tags: string[]
  title: string | null
}

function assertWellFormedUnicode(value: string, fieldName: string): void {
  if (!isWellFormedUnicode(value)) {
    throw new Error(`LONE_SURROGATE_IN_${fieldName}`)
  }
}

function normalizeTextPreserveWhitespace(
  value: string,
  fieldName: string
): string {
  assertWellFormedUnicode(value, fieldName)
  return value.replace(/\r\n|\r/g, "\n").normalize("NFC")
}

function normalizeOptionalTrimmedText(
  value: string | null | undefined,
  fieldName: string
): string | null {
  if (value === null || value === undefined) return null
  const normalized = normalizeTextPreserveWhitespace(value, fieldName).trim()
  return normalized.length > 0 ? normalized : null
}

/**
 * Lexicographic comparison by Unicode scalar code point (matches Python string sorting,
 * unlike JS UTF-16 `.sort()` or locale-dependent `.localeCompare()`).
 */
export function compareCodePoints(a: string, b: string): number {
  let ia = 0
  let ib = 0
  while (ia < a.length && ib < b.length) {
    const cpa = a.codePointAt(ia)!
    const cpb = b.codePointAt(ib)!
    if (cpa !== cpb) return cpa < cpb ? -1 : 1
    ia += cpa > 0xffff ? 2 : 1
    ib += cpb > 0xffff ? 2 : 1
  }
  if (ia < a.length) return 1
  if (ib < b.length) return -1
  return 0
}

function normalizeSortedStringList(
  values: readonly (string | null | undefined)[] | null | undefined,
  fieldName: string
): string[] {
  if (!values || values.length === 0) return []
  const unique = new Set<string>()
  for (const item of values) {
    const norm = normalizeOptionalTrimmedText(item, fieldName)
    if (norm !== null) {
      unique.add(norm)
    }
  }
  return Array.from(unique).sort(compareCodePoints)
}

/**
 * Builds the deterministic v1 payload excluded from volatile fields
 * (`scrapedAt`, `sourceIdentity`, `canonicalUrl`, `titleGenerated` titles, `media`, `rawMetadata`).
 */
export function computeContentHashPayload(
  input: ContentHashInput
): NormalizedContentHashPayload {
  const promptText = normalizeTextPreserveWhitespace(
    input.promptText,
    "promptText"
  )
  const normalizedTypeRaw = normalizeOptionalTrimmedText(
    input.normalizedType,
    "normalizedType"
  )
  if (!normalizedTypeRaw) {
    throw new Error("EMPTY_NORMALIZED_TYPE")
  }
  const languageRaw = normalizeOptionalTrimmedText(input.language, "language")

  return {
    v: CONTENT_HASH_VERSION,
    categories: normalizeSortedStringList(input.categories, "categories"),
    description: normalizeOptionalTrimmedText(input.description, "description"),
    language: languageRaw !== null ? languageRaw.toLowerCase() : null,
    normalizedModel: normalizeOptionalTrimmedText(
      input.normalizedModel,
      "normalizedModel"
    ),
    normalizedType: normalizedTypeRaw.toLowerCase(),
    promptText,
    sourceModels: normalizeSortedStringList(input.sourceModels, "sourceModels"),
    tags: normalizeSortedStringList(input.tags, "tags"),
    title: input.titleGenerated
      ? null
      : normalizeOptionalTrimmedText(input.title, "title"),
  }
}

/**
 * Deterministic compact JSON serializer (`separators=(",", ":")`, `ensure_ascii=False`,
 * object keys sorted by Unicode code point) matching Python `json.dumps(..., sort_keys=True)`.
 */
export function canonicalJsonStringify(value: unknown): string {
  if (value === null) return "null"
  if (typeof value === "boolean") return value ? "true" : "false"
  if (typeof value === "number") {
    if (!Number.isFinite(value)) {
      throw new Error("NON_FINITE_NUMBER_IN_CANONICAL_JSON")
    }
    return JSON.stringify(value)
  }
  if (typeof value === "string") {
    assertWellFormedUnicode(value, "canonicalJsonStringify")
    return JSON.stringify(value)
  }
  if (Array.isArray(value)) {
    const items = value.map((item) =>
      item === undefined ? "null" : canonicalJsonStringify(item)
    )
    return `[${items.join(",")}]`
  }
  if (typeof value === "object") {
    const obj = value as Record<string, unknown>
    const keys = Object.keys(obj)
      .filter((key) => obj[key] !== undefined)
      .sort(compareCodePoints)
    const entries = keys.map(
      (key) =>
        `${canonicalJsonStringify(key)}:${canonicalJsonStringify(obj[key])}`
    )
    return `{${entries.join(",")}}`
  }
  throw new Error(`UNSUPPORTED_VALUE_IN_CANONICAL_JSON:${typeof value}`)
}

/**
 * Computes the deterministic SHA-256 hex digest (`v1`) shared byte-for-byte with Python adapters.
 */
export function computeContentHash(input: ContentHashInput): string {
  const payload = computeContentHashPayload(input)
  const canonicalJson = canonicalJsonStringify(payload)
  return createHash("sha256").update(canonicalJson, "utf8").digest("hex")
}
