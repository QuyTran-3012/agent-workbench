import "server-only"

import { createHash } from "node:crypto"

import {
  ALLOWED_PAGE_HOSTS,
  AdapterPromptItemSchema,
  CONTENT_HASH_VERSION,
  MODEL_ALIAS_MAP,
  SAFE_ID_REGEX,
  SHA256_HEX_REGEX,
  computeContentHash,
  computeSourceIdentity,
  isAllowedMediaUrl,
  isSafePathSegment,
  isSafeRelativePath,
  normalizeModelAlias,
  normalizePromptType,
  parseSourceTimestamp,
  redactLogMessage,
  redactUrl,
  resolveYouMindImageUrl,
  type AdapterPromptItem,
} from "../contracts"
import {
  CONTENT_STATUSES,
  MEDIA_ASSET_STATUSES,
  MEDIA_MAPPING_CONFIDENCES,
  MEDIA_ROLES,
  PROMPT_EXCERPT_MAX_LENGTH,
  PROMPT_SEARCH_TEXT_MAX_LENGTH,
  PROMPT_SOURCE_KEYS,
  type ContentStatus,
  type IdentityKind,
  type MediaAssetStatus,
  type MediaMappingConfidence,
  type MediaRole,
  type NormalizePromptOutcome,
  type NormalizedCollectionInfo,
  type NormalizedMediaDescriptor,
  type NormalizedPromptData,
  type NormalizedPromptType,
  type PackChildKeySource,
  type PersistedIdentityReviewStatus,
  type PromptMediaSummaryStatus,
  type PromptSourceKey,
  type PromptTaxonomyTerm,
  type QuarantinedPromptReason,
  type RawAuthorInput,
  type RawMediaCandidateInput,
  type RawPromptNormalizationInput,
} from "./types"

const ASCII_KEBAB_REGEX = /^[a-z0-9]+(?:-[a-z0-9]+)*$/
const BCP47_SHORT_TAG_REGEX =
  /^[a-z]{2}(?:-[a-z]{4})?(?:-(?:[a-z]{2}|[0-9]{3}))?$/
const CONTROL_SEPARATOR_REGEX = /[\u0000-\u001f\u007f-\u009f]+/g
const MAX_PROMPT_SLUG_LENGTH = 255

const ISO_639_1_CODES: ReadonlySet<string> = new Set(
  (
    "aa ab ae af ak am an ar as av ay az ba be bg bh bi bm bn bo br bs ca ce ch co cr cs cu cv cy " +
    "da de dv dz ee el en eo es et eu fa ff fi fj fo fr fy ga gd gl gn gu gv ha he hi ho hr ht hu " +
    "hy hz ia id ie ig ii ik io is it iu ja jv ka kg ki kj kk kl km kn ko kr ks ku kv kw ky la lb " +
    "lg li ln lo lt lu lv mg mh mi mk ml mn mr ms mt my na nb nd ne ng nl nn no nr nv ny oc oj om " +
    "or os pa pi pl ps pt qu rm rn ro ru rw sa sc sd se sg si sk sl sm sn so sq sr ss st su sv sw " +
    "ta te tg th ti tk tl tn to tr ts tt tw ty ug uk ur uz ve vi vo wa wo xh yi yo za zh zu"
  ).split(" ")
)

const CANONICAL_MODEL_SLUGS: ReadonlySet<string> = new Set(
  Object.values(MODEL_ALIAS_MAP).filter(
    (value): value is string => typeof value === "string" && value.length > 0
  )
)

const MEDIA_ROLE_SET: ReadonlySet<string> = new Set(MEDIA_ROLES)
const MEDIA_STATUS_SET: ReadonlySet<string> = new Set(MEDIA_ASSET_STATUSES)
const MEDIA_CONFIDENCE_SET: ReadonlySet<string> = new Set(
  MEDIA_MAPPING_CONFIDENCES
)
const CONTENT_STATUS_SET: ReadonlySet<string> = new Set(CONTENT_STATUSES)
const PROMPT_SOURCE_SET: ReadonlySet<string> = new Set(PROMPT_SOURCE_KEYS)

const NON_READY_SUMMARY_PRIORITY: readonly PromptMediaSummaryStatus[] = [
  "failed",
  "missing",
  "restricted",
  "pending",
  "not_available",
]

function toWellFormedUnicode(value: string): string {
  const fn = (value as unknown as { toWellFormed?: () => string }).toWellFormed
  if (typeof fn === "function") {
    return value.toWellFormed()
  }
  return value.replace(
    /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g,
    "\uFFFD"
  )
}

function normalizeNfcSafe(value: string): string {
  return toWellFormedUnicode(value.replace(/\r\n|\r/g, "\n")).normalize("NFC")
}

function cleanSingleLine(value: string | null | undefined): string {
  if (!value) return ""
  return normalizeNfcSafe(value)
    .replace(CONTROL_SEPARATOR_REGEX, " ")
    .replace(/\s+/g, " ")
    .trim()
}

function cleanOptionalText(value: string | null | undefined): string | null {
  if (!value) return null
  const normalized = normalizeNfcSafe(value).trim()
  return normalized.length > 0 ? normalized : null
}

function foldAsciiDiacritics(value: string): string {
  return toWellFormedUnicode(value)
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
}

function foldToAsciiKebab(value: string): string {
  return foldAsciiDiacritics(value.replace(/\r\n|\r/g, "\n"))
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
}

function shortSha256Hex(value: string, length = 12): string {
  return createHash("sha256")
    .update(toWellFormedUnicode(value), "utf8")
    .digest("hex")
    .slice(0, length)
}

function safeTruncate(value: string, maxLength: number): string {
  if (maxLength <= 0) return ""
  if (value.length <= maxLength) return value
  let end = maxLength
  const code = value.charCodeAt(end - 1)
  if (code >= 0xd800 && code <= 0xdbff) {
    end -= 1
  }
  return value.slice(0, end)
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}

function dedupeStrings(values: readonly string[]): string[] {
  const seen = new Set<string>()
  const out: string[] = []
  for (const val of values) {
    if (!seen.has(val)) {
      seen.add(val)
      out.push(val)
    }
  }
  return out
}

function isPromptSourceKey(value: unknown): value is PromptSourceKey {
  return typeof value === "string" && PROMPT_SOURCE_SET.has(value)
}

/**
 * Converts any input string into strict ASCII lowercase kebab-case matching
 * `/^[a-z0-9]+(?:-[a-z0-9]+)*$/`, folding diacritics and falling back
 * deterministically when no ASCII alphanumeric characters survive.
 */
export function toAsciiKebabSlug(raw: string, fallback?: string): string {
  const primary = foldToAsciiKebab(raw)
  if (primary && ASCII_KEBAB_REGEX.test(primary)) {
    return primary
  }

  if (fallback !== undefined) {
    const foldedFallback = foldToAsciiKebab(fallback)
    if (foldedFallback && ASCII_KEBAB_REGEX.test(foldedFallback)) {
      return foldedFallback
    }
  }

  const normalized = normalizeNfcSafe(raw).trim()
  const digest = shortSha256Hex(normalized || fallback || "empty")
  return `term-${digest}`
}

/**
 * Normalizes a taxonomy category or tag label into display `name`, NFC
 * lowercased `nameNormalized`, and deterministic ASCII kebab-case `slug`.
 */
export function normalizePromptTerm(raw: string): PromptTaxonomyTerm | null {
  const cleaned = cleanSingleLine(raw)
  if (!cleaned) return null
  const nameNormalized = cleaned.toLowerCase()
  const folded = foldToAsciiKebab(cleaned)
  const slug = folded
    ? toAsciiKebabSlug(folded)
    : `term-${shortSha256Hex(nameNormalized)}`

  return {
    name: cleaned,
    nameNormalized,
    slug,
  }
}

/**
 * Validates and normalizes ISO 639-1 / short BCP-47 language tags, rejecting
 * corrupted tokens such as `"endanh"` with `INVALID_LANGUAGE_TAG`.
 */
export function normalizePromptLanguage(raw: string | null | undefined): {
  language: string | null
  warning: string | null
} {
  if (raw === null || raw === undefined) {
    return { language: null, warning: null }
  }
  const cleaned = cleanSingleLine(raw).toLowerCase().replace(/_/g, "-")
  if (!cleaned) {
    return { language: null, warning: null }
  }
  if (!BCP47_SHORT_TAG_REGEX.test(cleaned)) {
    return { language: null, warning: "INVALID_LANGUAGE_TAG" }
  }
  const primary = cleaned.slice(0, 2)
  if (!ISO_639_1_CODES.has(primary)) {
    return { language: null, warning: "INVALID_LANGUAGE_TAG" }
  }
  return { language: cleaned, warning: null }
}

/**
 * Builds a deterministic ASCII lowercase kebab-case slug strictly from durable
 * `sourceKey` and `sourceIdentity`, independent of mutable display titles.
 */
export function buildPromptSlug(
  sourceKey: PromptSourceKey,
  sourceIdentity: string,
  fallbackId?: string
): string {
  const cleanId = cleanSingleLine(sourceIdentity)
  const cleanFallback = cleanSingleLine(fallbackId)
  const seed = cleanId || cleanFallback
  const rawSlug = seed
    ? toAsciiKebabSlug(`${sourceKey}-${seed}`, `${sourceKey}-item`)
    : toAsciiKebabSlug(sourceKey, "prompt")

  if (rawSlug.length <= MAX_PROMPT_SLUG_LENGTH) {
    return rawSlug
  }
  const suffix = shortSha256Hex(`${sourceKey}:${seed}`, 10)
  const prefix = safeTruncate(
    rawSlug,
    MAX_PROMPT_SLUG_LENGTH - suffix.length - 1
  ).replace(/-+$/g, "")
  return prefix ? `${prefix}-${suffix}` : `${sourceKey}-${suffix}`
}

/**
 * Builds clean `promptExcerpt` and searchable `searchText` (including
 * diacritic-stripped ASCII folding for Vietnamese/French queries).
 */
export function buildPromptSearchFields(input: {
  displayTitle: string
  description: string | null
  promptText: string
  categories: readonly string[]
  tags: readonly string[]
  sourceModels: readonly string[]
  normalizedModel: string | null
  authorName: string | null
  legacyId: string | null
  sourceIdentity: string
}): { promptExcerpt: string; searchText: string } {
  const collapsedPrompt = cleanSingleLine(input.promptText)
  let promptExcerpt = collapsedPrompt
  if (collapsedPrompt.length > PROMPT_EXCERPT_MAX_LENGTH) {
    const sliced = safeTruncate(
      collapsedPrompt,
      PROMPT_EXCERPT_MAX_LENGTH - 3
    ).trimEnd()
    promptExcerpt = `${sliced}...`
  }

  const rawParts: Array<string | null | undefined> = [
    input.displayTitle,
    input.description,
    input.promptText,
    ...input.categories,
    ...input.tags,
    ...input.sourceModels,
    input.normalizedModel,
    input.authorName,
    input.legacyId,
    input.sourceIdentity,
  ]

  const primaryParts: string[] = []
  const foldedParts: string[] = []
  for (const part of rawParts) {
    const cleaned = cleanSingleLine(part)
    if (!cleaned) continue
    primaryParts.push(cleaned)
    const folded = foldAsciiDiacritics(cleaned).replace(/\s+/g, " ").trim()
    if (folded && folded !== cleaned) {
      foldedParts.push(folded)
    }
  }

  const primaryText = primaryParts.join(" ")
  const combined =
    foldedParts.length > 0
      ? `${primaryText}\n${foldedParts.join(" ")}`
      : primaryText

  const searchText = safeTruncate(
    combined,
    PROMPT_SEARCH_TEXT_MAX_LENGTH
  ).trim()

  return { promptExcerpt, searchText }
}

/**
 * Computes summary media status and `hasLocalMedia` across all media entries.
 */
export function computeMediaSummaryStatus(
  media: readonly {
    role: MediaRole
    status: MediaAssetStatus
    mappingConfidence: MediaMappingConfidence
  }[]
): { mediaSummaryStatus: PromptMediaSummaryStatus; hasLocalMedia: boolean } {
  const hasLocalMedia = media.some((item) => item.status === "ready")
  if (media.length === 0) {
    return { mediaSummaryStatus: "none", hasLocalMedia: false }
  }
  if (media.some((item) => item.mappingConfidence === "ambiguous")) {
    return { mediaSummaryStatus: "ambiguous", hasLocalMedia }
  }
  if (media.every((item) => item.status === "ready")) {
    return { mediaSummaryStatus: "ready", hasLocalMedia: true }
  }
  if (hasLocalMedia) {
    return { mediaSummaryStatus: "partial", hasLocalMedia: true }
  }
  for (const status of NON_READY_SUMMARY_PRIORITY) {
    const matched =
      status === "pending"
        ? media.some(
            (item) => item.status === "pending" || item.status === "downloading"
          )
        : media.some((item) => item.status === status)
    if (matched) {
      return { mediaSummaryStatus: status, hasLocalMedia: false }
    }
  }
  return { mediaSummaryStatus: "not_available", hasLocalMedia: false }
}

function parseSafeHttpsUrl(rawUrl: string | null | undefined): URL | null {
  if (!rawUrl || typeof rawUrl !== "string") return null
  const trimmed = rawUrl.trim()
  if (!trimmed) return null
  try {
    const parsed = new URL(trimmed)
    if (
      parsed.protocol !== "https:" ||
      parsed.username !== "" ||
      parsed.password !== ""
    ) {
      return null
    }
    return parsed
  } catch {
    return null
  }
}

function validatePageUrl(
  sourceKey: PromptSourceKey,
  rawUrl: string | null | undefined
): string | null {
  const parsed = parseSafeHttpsUrl(rawUrl)
  if (!parsed) return null
  return ALLOWED_PAGE_HOSTS[sourceKey].includes(parsed.hostname.toLowerCase())
    ? parsed.toString()
    : null
}

function validateExternalHttpsUrl(
  rawUrl: string | null | undefined,
  warnings: string[],
  warningCode: string
): string | null {
  if (!rawUrl || typeof rawUrl !== "string" || !rawUrl.trim()) return null
  const parsed = parseSafeHttpsUrl(rawUrl)
  if (!parsed) {
    warnings.push(warningCode)
    return null
  }
  return parsed.toString()
}

function inferSourceKeyFromUrlString(rawUrl: unknown): PromptSourceKey | null {
  if (typeof rawUrl !== "string" || !rawUrl.trim()) return null
  let parsed: URL
  try {
    parsed = new URL(rawUrl.trim())
  } catch {
    return null
  }
  const host = parsed.hostname.toLowerCase()
  for (const sourceKey of PROMPT_SOURCE_KEYS) {
    if (ALLOWED_PAGE_HOSTS[sourceKey].includes(host)) {
      return sourceKey
    }
  }
  return null
}

function inferSourceKeyFromRecord(
  obj: Record<string, unknown>,
  hint?: PromptSourceKey
): PromptSourceKey {
  if (hint && isPromptSourceKey(hint)) return hint
  if (isPromptSourceKey(obj.sourceKey)) return obj.sourceKey
  if (isPromptSourceKey(obj.source)) return obj.source
  const fromCanonical = inferSourceKeyFromUrlString(obj.canonicalUrl)
  if (fromCanonical) return fromCanonical
  if (Array.isArray(obj.sourceUrls)) {
    for (const candidate of obj.sourceUrls) {
      const found = inferSourceKeyFromUrlString(candidate)
      if (found) return found
    }
  }
  return "meigen"
}

function extractPackSlugFromUrl(rawUrl: string | null | undefined): string {
  if (!rawUrl) return ""
  try {
    const parsed = new URL(rawUrl)
    const stripped = parsed.pathname
      .replace(/\/+$/, "")
      .replace(
        /^\/[a-z]{2}(?:-[a-z]{2})?(?=\/(?:prompts|video-prompts|prompts-pack)(?:\/|$))/i,
        ""
      )
    const parts = stripped.split("/").filter(Boolean)
    if (parts[0] === "prompts-pack" && parts[1]) {
      return parts[1]
    }
  } catch {
    return ""
  }
  return ""
}

function resolveAuthorFields(
  author:
    | RawAuthorInput
    | {
        name?: string | null
        username?: string | null
        profileUrl?: string | null
        url?: string | null
      }
    | null
    | undefined,
  warnings: string[]
): { authorName: string | null; authorUrl: string | null } {
  if (!author) return { authorName: null, authorUrl: null }
  if (typeof author === "string") {
    const cleaned = cleanSingleLine(author)
    return { authorName: cleaned || null, authorUrl: null }
  }
  const name = cleanSingleLine(author.name)
  const username = cleanSingleLine(author.username)
  const rawUrl =
    "profileUrl" in author
      ? (author.profileUrl ?? author.url)
      : (author as { url?: string | null }).url
  const authorUrl = validateExternalHttpsUrl(
    rawUrl,
    warnings,
    "INVALID_AUTHOR_URL"
  )
  return {
    authorName: name || username || null,
    authorUrl,
  }
}

function normalizeTermList(
  rawTerms: readonly (string | null | undefined)[] | null | undefined
): PromptTaxonomyTerm[] {
  if (!rawTerms || rawTerms.length === 0) return []
  const byName = new Map<string, PromptTaxonomyTerm>()
  const usedSlugs = new Set<string>()
  for (const rawTerm of rawTerms) {
    if (typeof rawTerm !== "string") continue
    const term = normalizePromptTerm(rawTerm)
    if (!term || byName.has(term.nameNormalized)) continue
    let slug = term.slug
    if (usedSlugs.has(slug)) {
      slug = `${slug}-${shortSha256Hex(term.nameNormalized, 6)}`
    }
    usedSlugs.add(slug)
    byName.set(term.nameNormalized, { ...term, slug })
  }
  return Array.from(byName.values())
}

function normalizeSourceModels(
  sourceModelRaw: string | null | undefined,
  sourceModelsRaw: readonly (string | null | undefined)[] | null | undefined
): { sourceModel: string | null; sourceModels: string[] } {
  const cleanedPrimary = cleanSingleLine(sourceModelRaw) || null
  const list: string[] = []
  const seen = new Set<string>()
  for (const candidate of [cleanedPrimary, ...(sourceModelsRaw ?? [])]) {
    if (typeof candidate !== "string") continue
    const cleaned = cleanSingleLine(candidate)
    if (!cleaned || seen.has(cleaned)) continue
    seen.add(cleaned)
    list.push(cleaned)
  }
  return {
    sourceModel: cleanedPrimary ?? list[0] ?? null,
    sourceModels: list,
  }
}

function resolveAutoNormalizedModel(
  sourceModel: string | null,
  sourceModels: readonly string[],
  existingNormalizedModel?: string | null,
  warnings?: string[]
): string | null {
  if (existingNormalizedModel) {
    const aliasHit = normalizeModelAlias(existingNormalizedModel)
    if (aliasHit !== null) return aliasHit
    const trimmedLower = cleanSingleLine(existingNormalizedModel).toLowerCase()
    if (CANONICAL_MODEL_SLUGS.has(trimmedLower)) {
      return trimmedLower
    }
    if (
      trimmedLower &&
      !Object.prototype.hasOwnProperty.call(MODEL_ALIAS_MAP, trimmedLower)
    ) {
      warnings?.push("UNLISTED_NORMALIZED_MODEL")
    }
  }

  const distinctAliases = new Set<string>()
  const allCandidates = sourceModel
    ? [sourceModel, ...sourceModels]
    : [...sourceModels]
  for (const candidate of allCandidates) {
    const alias = normalizeModelAlias(candidate)
    if (alias !== null) {
      distinctAliases.add(alias)
    }
  }
  return distinctAliases.size === 1 ? Array.from(distinctAliases)[0]! : null
}

function resolveRawTitle(
  rawTitleCandidate: string | null | undefined,
  originalTitleCandidate: string | null | undefined,
  titleGeneratedInput: boolean | undefined,
  promptText: string
): { rawTitle: string; titleGenerated: boolean } {
  const cleanedPrimary = cleanSingleLine(rawTitleCandidate)
  if (cleanedPrimary) {
    return {
      rawTitle: cleanedPrimary,
      titleGenerated: Boolean(titleGeneratedInput),
    }
  }
  const cleanedOriginal = cleanSingleLine(originalTitleCandidate)
  if (cleanedOriginal) {
    return {
      rawTitle: cleanedOriginal,
      titleGenerated: Boolean(titleGeneratedInput),
    }
  }
  const promptPreview = cleanSingleLine(promptText)
  if (!promptPreview) {
    return { rawTitle: "Untitled", titleGenerated: true }
  }
  const derived =
    promptPreview.length > 80
      ? `${safeTruncate(promptPreview, 77).trimEnd()}...`
      : promptPreview
  return {
    rawTitle: derived || "Untitled",
    titleGenerated: true,
  }
}

function inferMediaRole(candidate: RawMediaCandidateInput): MediaRole {
  if (candidate.role && MEDIA_ROLE_SET.has(candidate.role)) {
    return candidate.role as MediaRole
  }
  const hint = (
    candidate.expectedMime ??
    candidate.remoteUrl ??
    candidate.legacyRelativePath ??
    candidate.stagedRelativePath ??
    ""
  ).toLowerCase()
  if (
    hint.startsWith("video/") ||
    hint.endsWith(".mp4") ||
    hint.endsWith(".webm")
  ) {
    return "video"
  }
  return "image"
}

function resolveMediaUrls(
  sourceKey: PromptSourceKey,
  candidate: RawMediaCandidateInput,
  warnings: string[]
): {
  remoteUrl: string | null
  rawRemoteUrl: string | null
  cdnOriginalUrl: string | null
  urlError: string | null
} {
  const rawRemoteCandidate =
    typeof candidate.rawRemoteUrl === "string" && candidate.rawRemoteUrl.trim()
      ? candidate.rawRemoteUrl.trim()
      : typeof candidate.remoteUrl === "string" && candidate.remoteUrl.trim()
        ? candidate.remoteUrl.trim()
        : null

  const rawRemoteUrl = rawRemoteCandidate
    ? rawRemoteCandidate.includes("://")
      ? redactUrl(rawRemoteCandidate)
      : rawRemoteCandidate
    : null

  let remoteUrl: string | null = null
  let cdnOriginalUrl: string | null = null
  let urlError: string | null = null

  const explicitCdn =
    typeof candidate.cdnOriginalUrl === "string" &&
    candidate.cdnOriginalUrl.trim()
      ? candidate.cdnOriginalUrl.trim()
      : null

  if (sourceKey === "youmind") {
    const targetToResolve =
      typeof candidate.remoteUrl === "string" && candidate.remoteUrl.trim()
        ? candidate.remoteUrl.trim()
        : rawRemoteCandidate
    if (targetToResolve) {
      const resolved = resolveYouMindImageUrl(targetToResolve)
      if (resolved.error) {
        urlError = resolved.error
        warnings.push("UNALLOWED_MEDIA_URL")
      } else if (resolved.resolvedUrl) {
        if (isAllowedMediaUrl("youmind", resolved.resolvedUrl)) {
          remoteUrl = resolved.resolvedUrl
        } else {
          urlError = "UNALLOWED_MEDIA_URL"
          warnings.push("UNALLOWED_MEDIA_URL")
        }
        if (
          resolved.cdnOriginalUrl &&
          isAllowedMediaUrl("youmind", resolved.cdnOriginalUrl)
        ) {
          cdnOriginalUrl = resolved.cdnOriginalUrl
        }
      }
    }
  } else if (
    typeof candidate.remoteUrl === "string" &&
    candidate.remoteUrl.trim()
  ) {
    const trimmed = candidate.remoteUrl.trim()
    if (isAllowedMediaUrl(sourceKey, trimmed)) {
      remoteUrl = trimmed
    } else {
      urlError = "UNALLOWED_MEDIA_URL"
      warnings.push("UNALLOWED_MEDIA_URL")
    }
  }
  if (
    !cdnOriginalUrl &&
    explicitCdn &&
    isAllowedMediaUrl(sourceKey, explicitCdn)
  ) {
    cdnOriginalUrl = explicitCdn
  }
  return { remoteUrl, rawRemoteUrl, cdnOriginalUrl, urlError }
}

function normalizeMediaList(
  sourceKey: PromptSourceKey,
  rawMedia: readonly RawMediaCandidateInput[] | null | undefined,
  warnings: string[]
): NormalizedMediaDescriptor[] {
  if (!rawMedia || rawMedia.length === 0) return []
  const usedKeys = new Set<string>()
  const out: NormalizedMediaDescriptor[] = []

  for (let index = 0; index < rawMedia.length; index += 1) {
    const candidate = rawMedia[index]!
    const role = inferMediaRole(candidate)
    const position =
      typeof candidate.position === "number" &&
      Number.isInteger(candidate.position) &&
      candidate.position >= 0
        ? candidate.position
        : index

    let mediaKey = cleanSingleLine(candidate.mediaKey)
    if (!mediaKey || mediaKey.length > 200 || usedKeys.has(mediaKey)) {
      let base = `${role}:${position}`
      if (usedKeys.has(base)) {
        base = `${role}:${position}:${index}`
      }
      mediaKey = base
    }
    usedKeys.add(mediaKey)

    const { remoteUrl, rawRemoteUrl, cdnOriginalUrl, urlError } =
      resolveMediaUrls(sourceKey, candidate, warnings)

    let legacyRelativePath: string | null = null
    let stagedRelativePath: string | null = null
    let unsafePathDetected = false

    if (
      typeof candidate.legacyRelativePath === "string" &&
      candidate.legacyRelativePath.length > 0
    ) {
      if (isSafeRelativePath(candidate.legacyRelativePath)) {
        legacyRelativePath = candidate.legacyRelativePath
      } else {
        unsafePathDetected = true
      }
    }

    if (
      typeof candidate.stagedRelativePath === "string" &&
      candidate.stagedRelativePath.length > 0
    ) {
      if (isSafeRelativePath(candidate.stagedRelativePath)) {
        stagedRelativePath = candidate.stagedRelativePath
      } else {
        unsafePathDetected = true
      }
    }

    let status: MediaAssetStatus =
      candidate.status && MEDIA_STATUS_SET.has(candidate.status)
        ? (candidate.status as MediaAssetStatus)
        : remoteUrl || legacyRelativePath || stagedRelativePath
          ? "pending"
          : "not_available"

    let mappingConfidence: MediaMappingConfidence =
      candidate.mappingConfidence &&
      MEDIA_CONFIDENCE_SET.has(candidate.mappingConfidence)
        ? (candidate.mappingConfidence as MediaMappingConfidence)
        : role === "derived_thumbnail"
          ? "derived"
          : "exact"

    let error: string | null =
      typeof candidate.error === "string" && candidate.error.trim()
        ? redactLogMessage(candidate.error.trim())
        : null

    if (unsafePathDetected) {
      status = "failed"
      mappingConfidence = "ambiguous"
      error = "UNSAFE_RELATIVE_PATH"
      warnings.push("UNSAFE_RELATIVE_PATH")
    } else if (urlError && !legacyRelativePath && !stagedRelativePath) {
      status = "failed"
      error = error ?? urlError
    }

    if (mappingConfidence === "ambiguous") {
      warnings.push("AMBIGUOUS_MEDIA_MAPPING")
    }

    const bytes =
      typeof candidate.bytes === "number" &&
      Number.isInteger(candidate.bytes) &&
      candidate.bytes >= 0
        ? candidate.bytes
        : null

    const sha256Raw =
      typeof candidate.sha256 === "string" ? candidate.sha256.trim() : ""
    const sha256 = SHA256_HEX_REGEX.test(sha256Raw) ? sha256Raw : null
    const expectedMime = cleanSingleLine(candidate.expectedMime).toLowerCase()

    out.push({
      mediaKey,
      role,
      position,
      remoteUrl,
      rawRemoteUrl,
      cdnOriginalUrl,
      legacyRelativePath,
      stagedRelativePath,
      expectedMime: expectedMime || null,
      bytes,
      sha256,
      status,
      mappingConfidence,
      error,
    })
  }

  return out
}

function normalizeOptionalTimestamp(
  isoInput: string | null | undefined,
  rawInput: string | null | undefined,
  warnings: string[]
): { date: Date | null; raw: string | null } {
  const cleanRaw = cleanOptionalText(rawInput)
  if (isoInput) {
    const parsedIso = parseSourceTimestamp(isoInput)
    if (parsedIso.utcIso) {
      return { date: new Date(parsedIso.utcIso), raw: cleanRaw ?? isoInput }
    }
    if (parsedIso.warning) {
      warnings.push(parsedIso.warning)
    }
  }
  if (!cleanRaw) {
    return { date: null, raw: null }
  }
  const parsedRaw = parseSourceTimestamp(cleanRaw)
  if (parsedRaw.utcIso) {
    return { date: new Date(parsedRaw.utcIso), raw: cleanRaw }
  }
  if (parsedRaw.warning) {
    warnings.push(parsedRaw.warning)
  }
  return { date: null, raw: cleanRaw }
}

function normalizeScrapedAtTimestamp(
  isoInput: string | null | undefined,
  rawInput: string | null | undefined,
  warnings: string[]
): { date: Date; raw: string | null } {
  const cleanRaw = cleanOptionalText(rawInput)
  const candidate = isoInput ?? cleanRaw
  if (candidate) {
    const parsed = parseSourceTimestamp(candidate)
    if (parsed.utcIso) {
      return { date: new Date(parsed.utcIso), raw: cleanRaw ?? candidate }
    }
    if (parsed.warning) {
      warnings.push(parsed.warning)
    }
  }
  warnings.push("SCRAPED_AT_FALLBACK_NOW")
  return { date: new Date(), raw: cleanRaw }
}

function buildQuarantinedOutcome(params: {
  reason: QuarantinedPromptReason
  sourceKey: PromptSourceKey
  legacyId?: string | null
  canonicalUrl?: string | null
  message: string
  warnings?: readonly string[]
  rawMetadata?: Record<string, unknown>
}): NormalizePromptOutcome {
  const safeUrl = params.canonicalUrl ? redactUrl(params.canonicalUrl) : null
  const warningList = dedupeStrings([...(params.warnings ?? []), params.reason])
  return {
    status: "quarantined",
    reason: params.reason,
    sourceKey: params.sourceKey,
    legacyId: cleanSingleLine(params.legacyId) || null,
    canonicalUrl: safeUrl,
    message: redactLogMessage(params.message),
    warnings: warningList,
    rawMetadata: params.rawMetadata ? { ...params.rawMetadata } : {},
  }
}

function buildSourceUrlsList(
  sourceKey: PromptSourceKey,
  canonicalUrl: string,
  candidates: readonly string[] | null | undefined,
  warnings: string[]
): string[] {
  const valid: string[] = [canonicalUrl]
  if (candidates) {
    for (const candidate of candidates) {
      const checked = validatePageUrl(sourceKey, candidate)
      if (checked) {
        valid.push(checked)
      } else {
        warnings.push("UNALLOWED_SOURCE_URL_DROPPED")
      }
    }
  }
  return dedupeStrings(valid)
}

interface CommonPromptNormalizationInput {
  sourceKey: PromptSourceKey
  sourceIdentity: string
  identityKind: IdentityKind
  identityReviewStatus: PersistedIdentityReviewStatus
  legacyId: string | null
  canonicalUrl: string
  rawSourceUrls: readonly string[] | null | undefined
  rawOriginalPostUrl: string | null | undefined
  collection: NormalizedCollectionInfo | null
  rawTitleCandidate: string | null | undefined
  originalTitleCandidate: string | null | undefined
  titleGeneratedInput: boolean | undefined
  rawSourceType: string | null | undefined
  overrideNormalizedType?: NormalizedPromptType | null
  rawSourceModel: string | null | undefined
  rawSourceModels: readonly (string | null | undefined)[] | null | undefined
  existingNormalizedModel?: string | null
  rawCategories: readonly (string | null | undefined)[] | null | undefined
  rawTags: readonly (string | null | undefined)[] | null | undefined
  rawLanguage: string | null | undefined
  rawAuthor:
    | RawAuthorInput
    | {
        name?: string | null
        username?: string | null
        profileUrl?: string | null
        url?: string | null
      }
    | null
    | undefined
  promptText: string
  rawDescription: string | null | undefined
  autoContentStatus: ContentStatus
  existingContentWarnings: readonly (string | null | undefined)[]
  expectedPrecomputedHash?: string | null
  sourceCreatedAtIso?: string | null
  sourceCreatedAtRaw: string | null | undefined
  sourceUpdatedAtIso?: string | null
  sourceUpdatedAtRaw: string | null | undefined
  scrapedAtIso?: string | null
  scrapedAtRaw: string | null | undefined
  rawMedia: readonly RawMediaCandidateInput[] | null | undefined
  rawMetadata: Record<string, unknown>
}

function normalizeCommonPromptFields(
  params: CommonPromptNormalizationInput
): NormalizePromptOutcome {
  const warnings: string[] = []
  const metadataOut: Record<string, unknown> = { ...params.rawMetadata }

  const langResult = normalizePromptLanguage(params.rawLanguage)
  if (langResult.warning) {
    warnings.push(langResult.warning)
    if (metadataOut.language === undefined) {
      metadataOut.language = params.rawLanguage
    }
    metadataOut.rawLanguage = params.rawLanguage
  }

  const sourceUrls = buildSourceUrlsList(
    params.sourceKey,
    params.canonicalUrl,
    params.rawSourceUrls,
    warnings
  )
  const originalPostUrl = validateExternalHttpsUrl(
    params.rawOriginalPostUrl,
    warnings,
    "INVALID_ORIGINAL_POST_URL"
  )

  const { rawTitle, titleGenerated } = resolveRawTitle(
    params.rawTitleCandidate,
    params.originalTitleCandidate,
    params.titleGeneratedInput,
    params.promptText
  )

  const sourceType = cleanSingleLine(params.rawSourceType) || "other"
  const autoNormalizedType = params.overrideNormalizedType
    ? normalizePromptType(params.overrideNormalizedType)
    : normalizePromptType(sourceType)

  const { sourceModel, sourceModels } = normalizeSourceModels(
    params.rawSourceModel,
    params.rawSourceModels
  )
  const autoNormalizedModel = resolveAutoNormalizedModel(
    sourceModel,
    sourceModels,
    params.existingNormalizedModel,
    warnings
  )

  const categories = normalizeTermList(params.rawCategories)
  const tags = normalizeTermList(params.rawTags)
  const { authorName, authorUrl } = resolveAuthorFields(
    params.rawAuthor,
    warnings
  )
  const description = cleanOptionalText(params.rawDescription)

  const created = normalizeOptionalTimestamp(
    params.sourceCreatedAtIso,
    params.sourceCreatedAtRaw,
    warnings
  )
  const updated = normalizeOptionalTimestamp(
    params.sourceUpdatedAtIso,
    params.sourceUpdatedAtRaw,
    warnings
  )
  const scraped = normalizeScrapedAtTimestamp(
    params.scrapedAtIso,
    params.scrapedAtRaw,
    warnings
  )

  const media = normalizeMediaList(params.sourceKey, params.rawMedia, warnings)

  let contentHash: string
  try {
    contentHash = computeContentHash({
      promptText: params.promptText,
      title: rawTitle,
      titleGenerated,
      description,
      normalizedType: autoNormalizedType,
      normalizedModel: autoNormalizedModel,
      sourceModels,
      categories: categories.map((c) => c.name),
      tags: tags.map((t) => t.name),
      language: langResult.language,
    })
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "CONTENT_HASH_COMPUTATION_FAILED"
    return buildQuarantinedOutcome({
      reason: "VALIDATION_ERROR",
      sourceKey: params.sourceKey,
      legacyId: params.legacyId,
      canonicalUrl: params.canonicalUrl,
      message,
      warnings,
      rawMetadata: metadataOut,
    })
  }

  if (
    params.expectedPrecomputedHash &&
    params.expectedPrecomputedHash !== contentHash
  ) {
    warnings.push("CONTENT_HASH_RECOMPUTED")
  }

  const slug = buildPromptSlug(
    params.sourceKey,
    params.sourceIdentity,
    params.legacyId ?? undefined
  )

  const { promptExcerpt, searchText } = buildPromptSearchFields({
    displayTitle: rawTitle,
    description,
    promptText: params.promptText,
    categories: categories.map((c) => c.name),
    tags: tags.map((t) => t.name),
    sourceModels,
    normalizedModel: autoNormalizedModel,
    authorName,
    legacyId: params.legacyId,
    sourceIdentity: params.sourceIdentity,
  })

  const allWarnings = dedupeStrings([
    ...params.existingContentWarnings.map(cleanSingleLine).filter(Boolean),
    ...warnings,
  ])

  const data: NormalizedPromptData = {
    sourceKey: params.sourceKey,
    sourceIdentity: params.sourceIdentity,
    identityKind: params.identityKind,
    identityReviewStatus: params.identityReviewStatus,
    legacyId: params.legacyId,
    canonicalUrl: params.canonicalUrl,
    sourceUrls,
    originalPostUrl,
    slug,
    collection: params.collection,
    rawTitle,
    titleGenerated,
    sourceType,
    autoNormalizedType,
    sourceModel,
    sourceModels,
    autoNormalizedModel,
    categories,
    tags,
    language: langResult.language,
    authorName,
    authorUrl,
    promptText: params.promptText,
    promptExcerpt,
    searchText,
    description,
    autoContentStatus: params.autoContentStatus,
    contentWarnings: allWarnings,
    contentHash,
    contentHashVersion: CONTENT_HASH_VERSION,
    sourceCreatedAt: created.date,
    sourceCreatedAtRaw: created.raw,
    sourceUpdatedAt: updated.date,
    sourceUpdatedAtRaw: updated.raw,
    scrapedAt: scraped.date,
    scrapedAtRaw: scraped.raw,
    media,
    rawMetadata: metadataOut,
  }

  return {
    status: "accepted",
    data,
    warnings: allWarnings,
  }
}

function hasValidPackCollectionIdentity(item: AdapterPromptItem): boolean {
  if (item.identityKind !== "pack_child_key") return true
  if (!item.collection || !item.collection.childKey) return false
  if (
    item.collection.childKeySource !== "site_dom_id" &&
    item.collection.childKeySource !== "manifest_verified"
  ) {
    return false
  }
  return (
    item.sourceIdentity ===
    `pack:${item.collection.packSlug}:${item.collection.childKey}`
  )
}

function classifyPreSchemaQuarantineReason(
  rawObj: Record<string, unknown>,
  sourceKey: PromptSourceKey,
  firstIssuePath: string
): QuarantinedPromptReason {
  if (rawObj.identityReviewStatus === "ambiguous") {
    return "AMBIGUOUS_IDENTITY"
  }
  if (
    typeof rawObj.sourceIdentity === "string" &&
    rawObj.sourceIdentity.includes(":ambiguous:")
  ) {
    return "AMBIGUOUS_IDENTITY"
  }
  if (
    rawObj.identityKind === "legacy_fallback" &&
    (typeof rawObj.sourceIdentity !== "string" ||
      rawObj.sourceIdentity.trim().length === 0)
  ) {
    return "AMBIGUOUS_IDENTITY"
  }
  if (rawObj.identityKind === "pack_child_key") {
    const col = isPlainRecord(rawObj.collection) ? rawObj.collection : null
    if (!col || !col.childKey || col.childKeySource === "unresolved") {
      return "AMBIGUOUS_IDENTITY"
    }
  }
  if (
    rawObj.identityKind === "pack_child_hash" ||
    firstIssuePath.startsWith("sourceIdentity") ||
    firstIssuePath.startsWith("identityKind")
  ) {
    return "INVALID_IDENTITY"
  }
  if (
    firstIssuePath.startsWith("canonicalUrl") ||
    firstIssuePath.startsWith("sourceUrls") ||
    validatePageUrl(
      sourceKey,
      typeof rawObj.canonicalUrl === "string" ? rawObj.canonicalUrl : null
    ) === null
  ) {
    return "INVALID_URL"
  }
  if (
    typeof rawObj.promptText !== "string" ||
    rawObj.promptText.trim().length === 0
  ) {
    return "EMPTY_PROMPT_TEXT"
  }
  return "VALIDATION_ERROR"
}

/**
 * Validates and normalizes an `AdapterPromptItem` emitted by a Python crawler
 * adapter, enforcing T1 identity, URL, path, language, and hash guarantees.
 */
export function normalizeAdapterPromptItem(
  item: unknown,
  sourceKeyHint?: PromptSourceKey
): NormalizePromptOutcome {
  if (!isPlainRecord(item)) {
    return buildQuarantinedOutcome({
      reason: "VALIDATION_ERROR",
      sourceKey: sourceKeyHint ?? "meigen",
      message: "Adapter item must be a non-null plain object",
    })
  }

  const sourceKey = inferSourceKeyFromRecord(item, sourceKeyHint)
  const rawMeta = isPlainRecord(item.rawMetadata) ? { ...item.rawMetadata } : {}
  const rawLegacyId = typeof item.legacyId === "string" ? item.legacyId : null
  const rawCanonicalUrl =
    typeof item.canonicalUrl === "string" ? item.canonicalUrl : null

  if (item.identityReviewStatus === "ambiguous") {
    return buildQuarantinedOutcome({
      reason: "AMBIGUOUS_IDENTITY",
      sourceKey,
      legacyId: rawLegacyId,
      canonicalUrl: rawCanonicalUrl,
      message: "Adapter item has ambiguous identityReviewStatus",
      rawMetadata: rawMeta,
    })
  }

  const parsed = AdapterPromptItemSchema.safeParse(item)
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0]
    const issuePath = firstIssue ? firstIssue.path.join(".") : ""
    const reason = classifyPreSchemaQuarantineReason(item, sourceKey, issuePath)
    const msg = firstIssue
      ? `${issuePath || "item"}: ${firstIssue.message}`
      : "AdapterPromptItem schema validation failed"
    return buildQuarantinedOutcome({
      reason,
      sourceKey,
      legacyId: rawLegacyId,
      canonicalUrl: rawCanonicalUrl,
      message: msg,
      rawMetadata: rawMeta,
    })
  }

  const validItem = parsed.data
  const canonicalUrl = validatePageUrl(sourceKey, validItem.canonicalUrl)
  if (!canonicalUrl) {
    return buildQuarantinedOutcome({
      reason: "INVALID_URL",
      sourceKey,
      legacyId: validItem.legacyId,
      canonicalUrl: validItem.canonicalUrl,
      message: `canonicalUrl is not an approved HTTPS host for ${sourceKey}`,
      rawMetadata: validItem.rawMetadata,
    })
  }

  const cleanIdentity = validItem.sourceIdentity.trim()
  if (validItem.identityKind === "legacy_fallback" && !cleanIdentity) {
    return buildQuarantinedOutcome({
      reason: "AMBIGUOUS_IDENTITY",
      sourceKey,
      legacyId: validItem.legacyId,
      canonicalUrl,
      message: "legacy_fallback item is missing a valid sourceIdentity",
      rawMetadata: validItem.rawMetadata,
    })
  }
  if (
    !cleanIdentity ||
    cleanIdentity === validItem.contentHash ||
    SHA256_HEX_REGEX.test(cleanIdentity) ||
    (validItem.identityKind === "site_id" &&
      (!SAFE_ID_REGEX.test(cleanIdentity) || !isSafePathSegment(cleanIdentity)))
  ) {
    return buildQuarantinedOutcome({
      reason: "INVALID_IDENTITY",
      sourceKey,
      legacyId: validItem.legacyId,
      canonicalUrl,
      message: "sourceIdentity must be durable and cannot be a content hash",
      rawMetadata: validItem.rawMetadata,
    })
  }

  if (
    validItem.identityReviewStatus === "ambiguous" ||
    cleanIdentity.includes(":ambiguous:") ||
    !hasValidPackCollectionIdentity(validItem) ||
    (validItem.collection?.childKeySource === "unresolved" &&
      validItem.identityKind !== "route_site_id")
  ) {
    return buildQuarantinedOutcome({
      reason: "AMBIGUOUS_IDENTITY",
      sourceKey,
      legacyId: validItem.legacyId,
      canonicalUrl,
      message: "Adapter item identity is ambiguous or missing pack childKey",
      rawMetadata: validItem.rawMetadata,
    })
  }

  if (validItem.promptText.trim().length === 0) {
    return buildQuarantinedOutcome({
      reason: "EMPTY_PROMPT_TEXT",
      sourceKey,
      legacyId: validItem.legacyId,
      canonicalUrl,
      message: "promptText cannot be empty",
      rawMetadata: validItem.rawMetadata,
    })
  }

  let collection: NormalizedCollectionInfo | null = null
  if (validItem.collection) {
    const colUrl = validatePageUrl("youmind", validItem.collection.url)
    if (!colUrl) {
      return buildQuarantinedOutcome({
        reason: "INVALID_URL",
        sourceKey,
        legacyId: validItem.legacyId,
        canonicalUrl,
        message: "collection.url is not an approved YouMind HTTPS host",
        rawMetadata: validItem.rawMetadata,
      })
    }
    collection = {
      packSlug: validItem.collection.packSlug,
      title:
        cleanSingleLine(validItem.collection.title) ||
        validItem.collection.packSlug,
      url: colUrl,
      childKey: validItem.collection.childKey,
      childKeySource: validItem.collection.childKeySource,
      childUrl: validItem.collection.childUrl
        ? validatePageUrl("youmind", validItem.collection.childUrl)
        : null,
    }
  }

  return normalizeCommonPromptFields({
    sourceKey,
    sourceIdentity: cleanIdentity,
    identityKind: validItem.identityKind,
    identityReviewStatus: validItem.identityReviewStatus,
    legacyId: cleanSingleLine(validItem.legacyId) || null,
    canonicalUrl,
    rawSourceUrls: validItem.sourceUrls,
    rawOriginalPostUrl: validItem.originalPostUrl,
    collection,
    rawTitleCandidate: validItem.title,
    originalTitleCandidate: validItem.originalTitle,
    titleGeneratedInput: validItem.titleGenerated,
    rawSourceType: validItem.sourceType,
    overrideNormalizedType: validItem.normalizedType,
    rawSourceModel: validItem.sourceModel,
    rawSourceModels: validItem.sourceModels,
    existingNormalizedModel: validItem.normalizedModel,
    rawCategories: validItem.categories,
    rawTags: validItem.tags,
    rawLanguage: validItem.language,
    rawAuthor: validItem.author,
    promptText: validItem.promptText,
    rawDescription: validItem.description,
    autoContentStatus: validItem.contentStatus,
    existingContentWarnings: validItem.contentWarnings,
    expectedPrecomputedHash: validItem.contentHash,
    sourceCreatedAtIso: validItem.sourceCreatedAt,
    sourceCreatedAtRaw: validItem.sourceCreatedAtRaw,
    sourceUpdatedAtIso: validItem.sourceUpdatedAt,
    sourceUpdatedAtRaw: validItem.sourceUpdatedAtRaw,
    scrapedAtIso: validItem.scrapedAt,
    scrapedAtRaw: validItem.scrapedAtRaw,
    rawMedia: validItem.media,
    rawMetadata: validItem.rawMetadata,
  })
}

/**
 * Normalizes a raw pre-adapter prompt record across MeiGen, PromptHero,
 * prompts.chat, and YouMind into a validated `NormalizedPromptData` payload
 * or quarantines malformed/ambiguous records safely.
 */
export function normalizeRawPromptInput(
  input: RawPromptNormalizationInput
): NormalizePromptOutcome {
  if (!isPlainRecord(input) || !isPromptSourceKey(input.sourceKey)) {
    return buildQuarantinedOutcome({
      reason: "VALIDATION_ERROR",
      sourceKey: "meigen",
      message: "Invalid RawPromptNormalizationInput or sourceKey",
    })
  }

  const sourceKey = input.sourceKey
  const legacyId = cleanSingleLine(input.legacyId) || null
  const rawMetadata: Record<string, unknown> = isPlainRecord(input.rawMetadata)
    ? { ...input.rawMetadata }
    : {}

  const validCanonical = validatePageUrl(sourceKey, input.canonicalUrl)
  if (!validCanonical) {
    return buildQuarantinedOutcome({
      reason: "INVALID_URL",
      sourceKey,
      legacyId,
      canonicalUrl: input.canonicalUrl ?? null,
      message: `canonicalUrl is not an approved HTTPS host for ${sourceKey}`,
      rawMetadata,
    })
  }

  if (input.ambiguous) {
    return buildQuarantinedOutcome({
      reason: "AMBIGUOUS_IDENTITY",
      sourceKey,
      legacyId,
      canonicalUrl: validCanonical,
      message: "Prompt identity is ambiguous and cannot be safely merged",
      rawMetadata,
    })
  }

  let computedIdentity: ReturnType<typeof computeSourceIdentity>
  try {
    computedIdentity = computeSourceIdentity({
      source: sourceKey,
      rawId: input.rawId,
      canonicalUrl: validCanonical,
      packSlug: input.packSlug,
      childRouteUrl: input.childRouteUrl,
      childKey: input.childKey,
      childKeySource: input.childKeySource,
      legacyId,
      ambiguous: input.ambiguous,
      childSequenceHint: input.childSequenceHint,
    })
  } catch (err) {
    const code = err instanceof Error ? err.message : "INVALID_IDENTITY"
    const reason: QuarantinedPromptReason =
      code === "INVALID_YOUMIND_URL" ? "INVALID_URL" : "INVALID_IDENTITY"
    return buildQuarantinedOutcome({
      reason,
      sourceKey,
      legacyId,
      canonicalUrl: validCanonical,
      message: code,
      rawMetadata,
    })
  }

  if (computedIdentity.identityReviewStatus === "ambiguous") {
    return buildQuarantinedOutcome({
      reason: "AMBIGUOUS_IDENTITY",
      sourceKey,
      legacyId,
      canonicalUrl: computedIdentity.canonicalUrl,
      message: "Prompt identity is ambiguous and cannot be safely merged",
      rawMetadata,
    })
  }

  if (
    typeof input.promptText !== "string" ||
    input.promptText.trim().length === 0
  ) {
    return buildQuarantinedOutcome({
      reason: "EMPTY_PROMPT_TEXT",
      sourceKey,
      legacyId,
      canonicalUrl: computedIdentity.canonicalUrl,
      message: "promptText cannot be empty",
      rawMetadata,
    })
  }

  if (input.collectionUrl && !validatePageUrl("youmind", input.collectionUrl)) {
    return buildQuarantinedOutcome({
      reason: "INVALID_URL",
      sourceKey,
      legacyId,
      canonicalUrl: computedIdentity.canonicalUrl,
      message: "collectionUrl is not an approved YouMind HTTPS host",
      rawMetadata,
    })
  }

  let collection: NormalizedCollectionInfo | null = null
  const inferredPackSlug =
    cleanSingleLine(input.packSlug) ||
    extractPackSlugFromUrl(input.collectionUrl) ||
    extractPackSlugFromUrl(validCanonical)

  if (
    inferredPackSlug &&
    (sourceKey === "youmind" ||
      input.collectionUrl ||
      input.collectionTitle ||
      computedIdentity.identityKind === "pack_child_key")
  ) {
    const cleanCollectionUrl =
      validatePageUrl("youmind", input.collectionUrl) ??
      `https://youmind.com/prompts-pack/${inferredPackSlug}`
    const cleanChildUrl = input.childRouteUrl
      ? validatePageUrl("youmind", input.childRouteUrl)
      : null
    const cleanChildKey = cleanSingleLine(input.childKey) || null
    const resolvedChildKeySource: PackChildKeySource =
      input.childKeySource ?? (cleanChildUrl ? "child_route_id" : "unresolved")
    collection = {
      packSlug: inferredPackSlug,
      title: cleanSingleLine(input.collectionTitle) || inferredPackSlug,
      url: cleanCollectionUrl,
      childKey: cleanChildKey,
      childKeySource: resolvedChildKeySource,
      childUrl: cleanChildUrl,
    }
  }

  const autoContentStatus: ContentStatus =
    input.contentStatus && CONTENT_STATUS_SET.has(input.contentStatus)
      ? input.contentStatus
      : "valid"

  return normalizeCommonPromptFields({
    sourceKey,
    sourceIdentity: computedIdentity.sourceIdentity,
    identityKind: computedIdentity.identityKind,
    identityReviewStatus: computedIdentity.identityReviewStatus,
    legacyId,
    canonicalUrl: computedIdentity.canonicalUrl,
    rawSourceUrls: input.sourceUrls,
    rawOriginalPostUrl: input.originalPostUrl,
    collection,
    rawTitleCandidate: input.title,
    originalTitleCandidate: input.originalTitle,
    titleGeneratedInput: input.titleGenerated,
    rawSourceType: input.sourceType,
    rawSourceModel: input.sourceModel,
    rawSourceModels: input.sourceModels,
    rawCategories: input.categories,
    rawTags: input.tags,
    rawLanguage: input.language,
    rawAuthor: input.author,
    promptText: input.promptText,
    rawDescription: input.description,
    autoContentStatus,
    existingContentWarnings: input.contentWarnings ?? [],
    sourceCreatedAtRaw: input.sourceCreatedAtRaw,
    sourceUpdatedAtRaw: input.sourceUpdatedAtRaw,
    scrapedAtRaw: input.scrapedAtRaw,
    rawMedia: input.media,
    rawMetadata,
  })
}
