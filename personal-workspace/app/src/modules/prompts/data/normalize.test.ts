import { readFileSync } from "node:fs"
import { fileURLToPath } from "node:url"
import { describe, expect, it } from "vitest"

import {
  computeContentHash,
  type AdapterPromptItem,
  type ContentHashInput,
} from "../contracts"
import {
  buildPromptSearchFields,
  buildPromptSlug,
  computeMediaSummaryStatus,
  normalizeAdapterPromptItem,
  normalizePromptLanguage,
  normalizePromptTerm,
  normalizeRawPromptInput,
  toAsciiKebabSlug,
} from "./normalize"
import {
  PROMPT_EXCERPT_MAX_LENGTH,
  PROMPT_SEARCH_TEXT_MAX_LENGTH,
  resolveEffectivePromptFields,
} from "./types"

interface HashVectorEntry {
  id: string
  group: string
  input: ContentHashInput & Record<string, unknown>
  expectedSha256: string
}

interface HashVectorsFile {
  version: number
  vectors: HashVectorEntry[]
}

const HASH_VECTORS_PATH = fileURLToPath(
  new URL("../../../../../crawlers/hash-vectors.json", import.meta.url)
)
const TYPES_FILE_PATH = fileURLToPath(new URL("./types.ts", import.meta.url))
const NORMALIZE_FILE_PATH = fileURLToPath(
  new URL("./normalize.ts", import.meta.url)
)

const HASH_VECTORS = JSON.parse(
  readFileSync(HASH_VECTORS_PATH, "utf8")
) as HashVectorsFile

const ASCII_KEBAB_REGEX = /^[a-z0-9]+(?:-[a-z0-9]+)*$/

function makeAdapterItem(
  overrides: Partial<AdapterPromptItem> = {}
): AdapterPromptItem {
  const promptText =
    overrides.promptText ?? "Minimalist architectural photography."
  const title = overrides.title ?? "Minimalist Architecture"
  const titleGenerated = overrides.titleGenerated ?? false
  const normalizedType = overrides.normalizedType ?? "image"
  const normalizedModel =
    overrides.normalizedModel !== undefined
      ? overrides.normalizedModel
      : "nano-banana-pro"
  const sourceModels = overrides.sourceModels ?? ["Nano Banana Pro"]
  const categories = overrides.categories ?? ["Photography"]
  const tags = overrides.tags ?? ["architecture"]
  const language = overrides.language !== undefined ? overrides.language : "en"
  const description =
    overrides.description !== undefined ? overrides.description : null

  const contentHash =
    overrides.contentHash ??
    computeContentHash({
      promptText,
      title,
      titleGenerated,
      description,
      normalizedType,
      normalizedModel,
      sourceModels,
      categories,
      tags,
      language,
    })

  return {
    sourceIdentity: "pack:studio-pack:dom-card-1",
    legacyId: null,
    identityKind: "pack_child_key",
    identityReviewStatus: "ok",
    canonicalUrl:
      "https://youmind.com/prompts-pack/studio-pack#child=dom-card-1",
    sourceUrls: ["https://youmind.com/prompts-pack/studio-pack"],
    originalPostUrl: null,
    slug: "ignored-adapter-title-slug",
    title,
    originalTitle: title,
    titleGenerated,
    sourceType: normalizedType,
    normalizedType,
    sourceModel: sourceModels[0] ?? null,
    sourceModels,
    normalizedModel,
    categories,
    tags,
    collection: {
      packSlug: "studio-pack",
      title: "Studio Pack",
      url: "https://youmind.com/prompts-pack/studio-pack",
      childKey: "dom-card-1",
      childKeySource: "site_dom_id",
      childUrl: null,
    },
    promptText,
    description,
    language,
    author: {
      id: "u1",
      name: "Creator",
      username: "creator",
      profileUrl: "https://youmind.com/u/creator",
      avatarUrl: "https://cms-assets.youmind.com/avatar.png",
      verified: true,
    },
    contentStatus: "valid",
    contentWarnings: [],
    contentHash,
    sourceCreatedAt: "2026-08-19T12:00:00.000Z",
    sourceCreatedAtRaw: "2026-08-19T12:00:00Z",
    sourceUpdatedAt: null,
    sourceUpdatedAtRaw: null,
    scrapedAt: "2026-11-11T04:00:00.000Z",
    scrapedAtRaw: "2026-11-11T04:00:00Z",
    media: [],
    rawMetadata: {},
    ...overrides,
  }
}

describe("boundary safety checks", () => {
  it("ensures data/types.ts remains 100% client-safe with no server or crypto runtime imports", () => {
    const source = readFileSync(TYPES_FILE_PATH, "utf8")
    expect(source).not.toMatch(/["']node:crypto["']/)
    expect(source).not.toMatch(/["']server-only["']/)
    expect(source).not.toMatch(/["']@\/server\/db["']/)
    expect(source).not.toMatch(
      /^\s*import\s+(?!type\b)[^;]*\bfrom\s+["']\.\.\/contracts["']/m
    )
    expect(source).toMatch(
      /^\s*import\s+type\s+\{[\s\S]*\}\s+from\s+["']\.\.\/contracts["']/m
    )
  })

  it("ensures normalize.ts imports server-only at line 1", () => {
    const source = readFileSync(NORMALIZE_FILE_PATH, "utf8")
    const firstLine = source.split(/\r?\n/)[0]?.trim()
    expect(firstLine).toBe('import "server-only"')
  })
})

describe("taxonomy, slug, and language helpers", () => {
  it("normalizes taxonomy terms to NFC nameNormalized and ASCII kebab-case slugs", () => {
    const vnTerm = normalizePromptTerm("  Phô\u0301   cô\u0309  Đô\u0300ng  ")
    expect(vnTerm).toEqual({
      name: "Phố cổ Đồng",
      nameNormalized: "phố cổ đồng",
      slug: "pho-co-dong",
    })
    expect(vnTerm!.slug).toMatch(ASCII_KEBAB_REGEX)

    expect(normalizePromptTerm("  \r\n \t  ")).toBeNull()

    const cjkA = normalizePromptTerm("明暗")
    const cjkB = normalizePromptTerm("日本語")
    expect(cjkA).not.toBeNull()
    expect(cjkB).not.toBeNull()
    expect(cjkA!.slug).toMatch(ASCII_KEBAB_REGEX)
    expect(cjkB!.slug).toMatch(ASCII_KEBAB_REGEX)
    expect(cjkA!.slug).not.toBe(cjkB!.slug)
  })

  it("enforces strict ASCII lowercase kebab-case in toAsciiKebabSlug", () => {
    expect(toAsciiKebabSlug("Đường Độc Lập & Café 2026!")).toBe(
      "duong-doc-lap-cafe-2026"
    )
    expect(toAsciiKebabSlug("   ---   ", "Default Fallback")).toBe(
      "default-fallback"
    )
    const nonAsciiSlug = toAsciiKebabSlug("🚀✨")
    expect(nonAsciiSlug).toMatch(ASCII_KEBAB_REGEX)
    expect(toAsciiKebabSlug("Phố cổ Hội An")).toMatch(ASCII_KEBAB_REGEX)
  })

  it("builds deterministic title-independent prompt slugs from sourceIdentity", () => {
    expect(buildPromptSlug("youmind", "prompt:123")).toBe("youmind-prompt-123")
    expect(buildPromptSlug("youmind", "video-prompt:123")).toBe(
      "youmind-video-prompt-123"
    )
    expect(buildPromptSlug("meigen", "123")).toBe("meigen-123")
    expect(buildPromptSlug("prompts-chat", "abc")).toBe("prompts-chat-abc")
    expect(buildPromptSlug("meigen", "   ", "fallback_99")).toBe(
      "meigen-fallback-99"
    )

    const longId = "a".repeat(300)
    const longSlug = buildPromptSlug("prompts-chat", longId)
    expect(longSlug.length).toBeLessThanOrEqual(255)
    expect(longSlug).toMatch(ASCII_KEBAB_REGEX)
  })

  it("normalizes valid ISO-639-1 / BCP-47 tags and rejects corrupt tokens", () => {
    expect(normalizePromptLanguage(null)).toEqual({
      language: null,
      warning: null,
    })
    expect(normalizePromptLanguage("   \t  ")).toEqual({
      language: null,
      warning: null,
    })
    expect(normalizePromptLanguage(" VI ")).toEqual({
      language: "vi",
      warning: null,
    })
    expect(normalizePromptLanguage("en_US")).toEqual({
      language: "en-us",
      warning: null,
    })
    expect(normalizePromptLanguage("zh-CN")).toEqual({
      language: "zh-cn",
      warning: null,
    })
    expect(normalizePromptLanguage("zh-Hant-TW")).toEqual({
      language: "zh-hant-tw",
      warning: null,
    })

    for (const bad of [
      "endanh",
      "zhdanh",
      "jadanh",
      "encategoriesposter",
      "xx",
    ]) {
      expect(normalizePromptLanguage(bad)).toEqual({
        language: null,
        warning: "INVALID_LANGUAGE_TAG",
      })
    }
  })
})

describe("buildPromptSearchFields and computeMediaSummaryStatus", () => {
  it("builds bounded excerpts and ASCII-folded searchText without splitting surrogates", () => {
    const longPrompt = `${"🚀".repeat(250)} Phố cổ Hội An đường Độc Lập`
    const fields = buildPromptSearchFields({
      displayTitle: "Phố cổ Hội An",
      description: "Ánh nắng nhẹ café crème",
      promptText: longPrompt,
      categories: ["Nhiếp ảnh"],
      tags: ["hội an"],
      sourceModels: ["Nano Banana Pro"],
      normalizedModel: "nano-banana-pro",
      authorName: "Nguyễn Văn Đạt",
      legacyId: "ym_000042",
      sourceIdentity: "prompt:42",
    })

    expect(fields.promptExcerpt.length).toBeLessThanOrEqual(
      PROMPT_EXCERPT_MAX_LENGTH
    )
    expect(fields.promptExcerpt.isWellFormed()).toBe(true)
    expect(fields.searchText.length).toBeLessThanOrEqual(
      PROMPT_SEARCH_TEXT_MAX_LENGTH
    )
    expect(fields.searchText).toContain("Phố cổ Hội An")
    expect(fields.searchText).toContain("Pho co Hoi An")
    expect(fields.searchText).toContain("Nguyen Van Dat")
    expect(fields.searchText).toContain("cafe creme")
    expect(fields.searchText).toContain("ym_000042")
    expect(fields.searchText).toContain("prompt:42")
  })

  it("handles SKILL delimiters cleanly in excerpt and truncates searchText within max bounds", () => {
    const huge = "x".repeat(PROMPT_SEARCH_TEXT_MAX_LENGTH + 500)
    const fields = buildPromptSearchFields({
      displayTitle: "Skill Title",
      description: null,
      promptText: `\u001fFILE:SKILL.md\u001e# Skill\n${huge}`,
      categories: [],
      tags: [],
      sourceModels: [],
      normalizedModel: null,
      authorName: null,
      legacyId: null,
      sourceIdentity: "cm123",
    })

    expect(fields.promptExcerpt.startsWith("FILE:SKILL.md # Skill")).toBe(true)
    expect(fields.searchText.length).toBeLessThanOrEqual(
      PROMPT_SEARCH_TEXT_MAX_LENGTH
    )
    expect(fields.searchText.isWellFormed()).toBe(true)
  })

  it("computes all mediaSummaryStatus transitions accurately", () => {
    expect(computeMediaSummaryStatus([])).toEqual({
      mediaSummaryStatus: "none",
      hasLocalMedia: false,
    })

    expect(
      computeMediaSummaryStatus([
        { role: "image", status: "ready", mappingConfidence: "exact" },
        { role: "video", status: "ready", mappingConfidence: "ambiguous" },
      ])
    ).toEqual({
      mediaSummaryStatus: "ambiguous",
      hasLocalMedia: true,
    })

    expect(
      computeMediaSummaryStatus([
        { role: "image", status: "ready", mappingConfidence: "exact" },
        {
          role: "derived_thumbnail",
          status: "ready",
          mappingConfidence: "derived",
        },
      ])
    ).toEqual({
      mediaSummaryStatus: "ready",
      hasLocalMedia: true,
    })

    expect(
      computeMediaSummaryStatus([
        { role: "image", status: "ready", mappingConfidence: "exact" },
        { role: "video", status: "pending", mappingConfidence: "exact" },
      ])
    ).toEqual({
      mediaSummaryStatus: "partial",
      hasLocalMedia: true,
    })

    expect(
      computeMediaSummaryStatus([
        { role: "image", status: "pending", mappingConfidence: "exact" },
        { role: "video", status: "failed", mappingConfidence: "exact" },
      ])
    ).toEqual({
      mediaSummaryStatus: "failed",
      hasLocalMedia: false,
    })

    expect(
      computeMediaSummaryStatus([
        { role: "image", status: "restricted", mappingConfidence: "exact" },
        { role: "video", status: "missing", mappingConfidence: "exact" },
      ])
    ).toEqual({
      mediaSummaryStatus: "missing",
      hasLocalMedia: false,
    })

    expect(
      computeMediaSummaryStatus([
        { role: "image", status: "downloading", mappingConfidence: "exact" },
        { role: "video", status: "restricted", mappingConfidence: "exact" },
      ])
    ).toEqual({
      mediaSummaryStatus: "restricted",
      hasLocalMedia: false,
    })

    expect(
      computeMediaSummaryStatus([
        { role: "image", status: "not_available", mappingConfidence: "exact" },
        { role: "video", status: "downloading", mappingConfidence: "exact" },
      ])
    ).toEqual({
      mediaSummaryStatus: "pending",
      hasLocalMedia: false,
    })

    expect(
      computeMediaSummaryStatus([
        { role: "image", status: "not_available", mappingConfidence: "exact" },
        { role: "video", status: "pending", mappingConfidence: "exact" },
      ])
    ).toEqual({
      mediaSummaryStatus: "pending",
      hasLocalMedia: false,
    })

    expect(
      computeMediaSummaryStatus([
        { role: "image", status: "not_available", mappingConfidence: "exact" },
      ])
    ).toEqual({
      mediaSummaryStatus: "not_available",
      hasLocalMedia: false,
    })
  })
})

describe("source normalization across all 4 prompt sources", () => {
  it("normalizes MeiGen short valid prompt and images.meigen.ai media", () => {
    const outcome = normalizeRawPromptInput({
      sourceKey: "meigen",
      rawId: "2011823507932659844",
      canonicalUrl: "https://www.meigen.ai/prompts/2011823507932659844",
      originalPostUrl: "https://x.com/artist/status/2011823507932659844",
      title: "Paris",
      sourceType: "image",
      sourceModel: "Nano",
      categories: ["Travel"],
      tags: ["paris", "street"],
      author: "@meigen_creator",
      promptText: "Paris",
      scrapedAtRaw: "2026-11-11T04:00:00+00:00",
      media: [
        {
          role: "image",
          remoteUrl: "https://images.meigen.ai/sample/01.jpg",
          legacyRelativePath: "prompts/paris-2011823507932659844/image_01.jpg",
          status: "ready",
        },
      ],
    })

    expect(outcome.status).toBe("accepted")
    if (outcome.status !== "accepted") return
    expect(outcome.data.sourceIdentity).toBe("2011823507932659844")
    expect(outcome.data.identityKind).toBe("site_id")
    expect(outcome.data.slug).toBe("meigen-2011823507932659844")
    expect(outcome.data.autoNormalizedModel).toBe("nano-banana")
    expect(outcome.data.autoContentStatus).toBe("valid")
    expect(outcome.data.authorName).toBe("@meigen_creator")
    expect(outcome.data.media[0]).toMatchObject({
      remoteUrl: "https://images.meigen.ai/sample/01.jpg",
      legacyRelativePath: "prompts/paris-2011823507932659844/image_01.jpg",
      status: "ready",
      mappingConfidence: "exact",
    })
  })

  it("normalizes PromptHero with naive scrapedAt warning and ambiguous <video> preserving promptText", () => {
    const outcome = normalizeRawPromptInput({
      sourceKey: "prompthero",
      rawId: "ph_df66e1cae3a",
      canonicalUrl: "https://prompthero.com/prompt/df66e1cae3a-cyberpunk-city",
      title: "Cyberpunk City",
      sourceType: "video",
      sourceModel: "Veo 3.1",
      promptText: "Neon rain in Tokyo cyber alley, 35mm cinematic pan.",
      sourceCreatedAtRaw: "2026-10-15T08:30:00Z",
      scrapedAtRaw: "2026-11-11T00:31:12.109417",
      media: [
        {
          role: "thumbnail",
          remoteUrl: "https://img.prompthero.com/thumb.jpg",
          legacyRelativePath: "prompts/df66e1cae3a/thumbnail.jpg",
          status: "ready",
          mappingConfidence: "exact",
        },
        {
          role: "video",
          remoteUrl: "https://cdn.prompthero.com/video_02.mp4",
          legacyRelativePath: "prompts/df66e1cae3a/video_02.mp4",
          status: "ready",
          mappingConfidence: "ambiguous",
        },
      ],
    })

    expect(outcome.status).toBe("accepted")
    if (outcome.status !== "accepted") return
    expect(outcome.data.sourceIdentity).toBe("ph_df66e1cae3a")
    expect(outcome.data.slug).toBe("prompthero-ph-df66e1cae3a")
    expect(outcome.data.promptText).toBe(
      "Neon rain in Tokyo cyber alley, 35mm cinematic pan."
    )
    expect(outcome.data.sourceCreatedAt?.toISOString()).toBe(
      "2026-10-15T08:30:00.000Z"
    )
    expect(outcome.data.scrapedAt).toBeInstanceOf(Date)
    expect(outcome.warnings).toContain("NAIVE_DATETIME_NO_TIMEZONE")
    expect(outcome.warnings).toContain("SCRAPED_AT_FALLBACK_NOW")
    expect(outcome.warnings).toContain("AMBIGUOUS_MEDIA_MAPPING")
    expect(computeMediaSummaryStatus(outcome.data.media)).toEqual({
      mediaSummaryStatus: "ambiguous",
      hasLocalMedia: true,
    })
  })

  it("normalizes prompts.chat uppercase SKILL preserving delimiters, whitespace, templates, and derived_thumbnail", () => {
    const skillPrompt =
      "  \u001fFILE:SKILL.md\u001e# Audit Skill\nUse {{var}} and ${env}.\n\u001fFILE:run.py\u001eprint('ok')  "

    const outcome = normalizeRawPromptInput({
      sourceKey: "prompts-chat",
      rawId: "cmwats8qb0001if084qtdl162",
      canonicalUrl:
        "https://prompts.chat/prompts/cmwats8qb0001if084qtdl162_audit-skill",
      title: "Audit Skill",
      sourceType: "SKILL",
      sourceModels: ["Claude 4.5 Sonnet", "GPT-4o", "Claude 4.5 Sonnet"],
      categories: ["Coding"],
      tags: ["skill", "automation"],
      language: "EN",
      author: {
        name: "Alice Dev",
        username: "alicedev",
        url: "https://prompts.chat/@alicedev",
      },
      promptText: skillPrompt,
      sourceCreatedAtRaw: "2026-09-01T12:00:00Z",
      sourceUpdatedAtRaw: "2026-10-01T12:00:00Z",
      scrapedAtRaw: "2026-11-11T04:00:00+00:00",
      media: [
        {
          role: "derived_thumbnail",
          legacyRelativePath:
            "prompts/cmwats8qb0001if084qtdl162/thumbnail.webp",
          status: "ready",
          mappingConfidence: "derived",
        },
      ],
    })

    expect(outcome.status).toBe("accepted")
    if (outcome.status !== "accepted") return
    expect(outcome.data.sourceType).toBe("SKILL")
    expect(outcome.data.autoNormalizedType).toBe("skill")
    expect(outcome.data.promptText).toBe(skillPrompt)
    expect(outcome.data.sourceModels).toEqual(["Claude 4.5 Sonnet", "GPT-4o"])
    expect(outcome.data.autoNormalizedModel).toBeNull()
    expect(outcome.data.language).toBe("en")
    expect(outcome.data.slug).toBe("prompts-chat-cmwats8qb0001if084qtdl162")
    expect(outcome.data.media[0]).toMatchObject({
      role: "derived_thumbnail",
      mappingConfidence: "derived",
      status: "ready",
    })
  })

  it("normalizes YouMind /prompts/, /video-prompts/, preserves ym_ legacyId, and resolves /cdn-cgi/image/", () => {
    const imgRaw =
      "/cdn-cgi/image/format=auto,width=800/https%3A%2F%2Fcms-assets.youmind.com%2Fposter.png"
    const promptOutcome = normalizeRawPromptInput({
      sourceKey: "youmind",
      legacyId: "ym_000259",
      canonicalUrl: "https://youmind.com/vi-VN/prompts/neon-cat-653",
      title: "Neon Cat",
      sourceType: "image",
      sourceModel: "Nano Banana Pro",
      promptText: "Glowing neon cat portrait",
      sourceCreatedAtRaw: "19 thg 8, 2026",
      scrapedAtRaw: "2026-11-11T04:00:00Z",
      media: [
        {
          role: "image",
          remoteUrl: imgRaw,
        },
      ],
    })

    const videoOutcome = normalizeRawPromptInput({
      sourceKey: "youmind",
      legacyId: "ym_001153",
      canonicalUrl:
        "https://www.youmind.com/en-US/video-prompts/ocean-wave-653",
      title: "Ocean Wave",
      sourceType: "video",
      sourceModel: "Seedance 2.0",
      promptText: "Slow motion ocean wave breaking at sunset",
      sourceCreatedAtRaw: "May 3, 2026",
      scrapedAtRaw: "2026-11-11T04:00:00Z",
    })

    expect(promptOutcome.status).toBe("accepted")
    expect(videoOutcome.status).toBe("accepted")
    if (
      promptOutcome.status !== "accepted" ||
      videoOutcome.status !== "accepted"
    )
      return

    expect(promptOutcome.data.sourceIdentity).toBe("prompt:653")
    expect(videoOutcome.data.sourceIdentity).toBe("video-prompt:653")
    expect(promptOutcome.data.slug).toBe("youmind-prompt-653")
    expect(videoOutcome.data.slug).toBe("youmind-video-prompt-653")
    expect(promptOutcome.data.legacyId).toBe("ym_000259")
    expect(promptOutcome.data.canonicalUrl).toBe(
      "https://youmind.com/prompts/neon-cat-653"
    )
    expect(promptOutcome.data.sourceCreatedAt).toBeNull()
    expect(promptOutcome.data.sourceCreatedAtRaw).toBe("19 thg 8, 2026")
    expect(promptOutcome.warnings).toContain("DATE_ONLY_NO_TIMEZONE")
    expect(promptOutcome.data.media[0]).toMatchObject({
      rawRemoteUrl: imgRaw,
      remoteUrl: `https://youmind.com${imgRaw}`,
      cdnOriginalUrl: "https://cms-assets.youmind.com/poster.png",
      status: "pending",
    })
  })
})

describe("YouMind pack identity, adapter normalization, and quarantine rules", () => {
  it("accepts pack_child_key (ok) and legacy_fallback (needs_review), and quarantines ambiguous or missing keys", () => {
    const packKeyOk = normalizeRawPromptInput({
      sourceKey: "youmind",
      canonicalUrl: "https://youmind.com/prompts-pack/design-pack",
      packSlug: "design-pack",
      collectionTitle: "Design Pack",
      childKey: "dom-card-42",
      childKeySource: "site_dom_id",
      title: "Card 42",
      sourceType: "image",
      promptText: "Minimalist studio lighting shot.",
      scrapedAtRaw: "2026-11-11T04:00:00Z",
    })
    expect(packKeyOk.status).toBe("accepted")
    if (packKeyOk.status === "accepted") {
      expect(packKeyOk.data.identityKind).toBe("pack_child_key")
      expect(packKeyOk.data.identityReviewStatus).toBe("ok")
      expect(packKeyOk.data.sourceIdentity).toBe("pack:design-pack:dom-card-42")
    }

    const legacyNeedsReview = normalizeRawPromptInput({
      sourceKey: "youmind",
      legacyId: "ym_000001",
      canonicalUrl: "https://youmind.com/prompts-pack/design-pack",
      packSlug: "design-pack",
      childKeySource: "legacy_manifest",
      title: "Legacy Card",
      sourceType: "image",
      promptText: "Legacy pack child prompt.",
      scrapedAtRaw: "2026-11-11T04:00:00Z",
    })
    expect(legacyNeedsReview.status).toBe("accepted")
    if (legacyNeedsReview.status === "accepted") {
      expect(legacyNeedsReview.data.identityKind).toBe("legacy_fallback")
      expect(legacyNeedsReview.data.identityReviewStatus).toBe("needs_review")
      expect(legacyNeedsReview.data.sourceIdentity).toBe(
        "pack:design-pack:legacy:ym_000001"
      )
    }

    const ambiguousFlag = normalizeRawPromptInput({
      sourceKey: "youmind",
      canonicalUrl: "https://youmind.com/prompts-pack/design-pack",
      packSlug: "design-pack",
      childKey: "dom-card-42",
      childKeySource: "site_dom_id",
      ambiguous: true,
      promptText: "Ambiguous prompt",
      scrapedAtRaw: "2026-11-11T04:00:00Z",
    })
    expect(ambiguousFlag.status).toBe("quarantined")
    if (ambiguousFlag.status === "quarantined") {
      expect(ambiguousFlag.reason).toBe("AMBIGUOUS_IDENTITY")
    }

    const missingKey = normalizeRawPromptInput({
      sourceKey: "youmind",
      canonicalUrl: "https://youmind.com/prompts-pack/design-pack",
      packSlug: "design-pack",
      promptText: "Unkeyed inline pack prompt",
      scrapedAtRaw: "2026-11-11T04:00:00Z",
    })
    expect(missingKey.status).toBe("quarantined")
    if (missingKey.status === "quarantined") {
      expect(missingKey.reason).toBe("AMBIGUOUS_IDENTITY")
    }
  })

  it("quarantines adapter items with ambiguous identity, missing pack childKey, missing legacy sourceIdentity, contentHash-as-ID, or invalid URL", () => {
    const ambiguousAdapter = normalizeAdapterPromptItem(
      makeAdapterItem({
        identityReviewStatus: "ambiguous",
      })
    )
    expect(ambiguousAdapter.status).toBe("quarantined")
    if (ambiguousAdapter.status === "quarantined") {
      expect(ambiguousAdapter.reason).toBe("AMBIGUOUS_IDENTITY")
    }

    const missingChildKey = normalizeAdapterPromptItem(
      makeAdapterItem({
        identityKind: "pack_child_key",
        collection: {
          packSlug: "studio-pack",
          title: "Studio Pack",
          url: "https://youmind.com/prompts-pack/studio-pack",
          childKey: null,
          childKeySource: "unresolved",
          childUrl: null,
        },
      })
    )
    expect(missingChildKey.status).toBe("quarantined")
    if (missingChildKey.status === "quarantined") {
      expect(missingChildKey.reason).toBe("AMBIGUOUS_IDENTITY")
    }

    const missingLegacyId = normalizeAdapterPromptItem(
      makeAdapterItem({
        identityKind: "legacy_fallback",
        identityReviewStatus: "needs_review",
        sourceIdentity: "   ",
        collection: null,
      })
    )
    expect(missingLegacyId.status).toBe("quarantined")
    if (missingLegacyId.status === "quarantined") {
      expect(missingLegacyId.reason).toBe("AMBIGUOUS_IDENTITY")
    }

    const base = makeAdapterItem()
    const hashAsIdentity = normalizeAdapterPromptItem({
      ...base,
      identityKind: "site_id",
      collection: null,
      sourceIdentity: base.contentHash,
    })
    expect(hashAsIdentity.status).toBe("quarantined")
    if (hashAsIdentity.status === "quarantined") {
      expect(hashAsIdentity.reason).toBe("INVALID_IDENTITY")
    }

    const badUrl = normalizeAdapterPromptItem(
      makeAdapterItem({
        canonicalUrl: "https://user:secret@evil.example.com/prompts/1",
      }),
      "youmind"
    )
    expect(badUrl.status).toBe("quarantined")
    if (badUrl.status === "quarantined") {
      expect(badUrl.reason).toBe("INVALID_URL")
      expect(badUrl.canonicalUrl).not.toContain("secret")
    }

    const noCollectionPack = normalizeAdapterPromptItem(
      makeAdapterItem({
        identityKind: "pack_child_key",
        collection: null,
      })
    )
    expect(noCollectionPack.status).toBe("quarantined")
    if (noCollectionPack.status === "quarantined") {
      expect(noCollectionPack.reason).toBe("AMBIGUOUS_IDENTITY")
    }

    const emptyPrompt = normalizeAdapterPromptItem(
      makeAdapterItem({ promptText: "  \n\t " })
    )
    expect(emptyPrompt.status).toBe("quarantined")
    if (emptyPrompt.status === "quarantined") {
      expect(emptyPrompt.reason).toBe("EMPTY_PROMPT_TEXT")
    }

    const unsafeStaged = normalizeAdapterPromptItem(
      makeAdapterItem({
        media: [
          {
            mediaKey: "m1",
            role: "video",
            position: 0,
            remoteUrl: null,
            rawRemoteUrl: null,
            cdnOriginalUrl: null,
            legacyRelativePath: null,
            stagedRelativePath: "../x.mp4",
            expectedMime: null,
            bytes: null,
            sha256: null,
            status: "ready",
            mappingConfidence: "exact",
            error: null,
          },
        ],
      })
    )
    expect(unsafeStaged.status).toBe("quarantined")

    const unsafeLegacy = normalizeAdapterPromptItem(
      makeAdapterItem({
        media: [
          {
            mediaKey: "m1",
            role: "image",
            position: 0,
            remoteUrl: null,
            rawRemoteUrl: null,
            cdnOriginalUrl: null,
            legacyRelativePath: "a.jpg:zone",
            stagedRelativePath: null,
            expectedMime: null,
            bytes: null,
            sha256: null,
            status: "ready",
            mappingConfidence: "exact",
            error: null,
          },
        ],
      })
    )
    expect(unsafeLegacy.status).toBe("accepted")
    if (unsafeLegacy.status === "accepted") {
      expect(unsafeLegacy.data.media[0]).toMatchObject({
        legacyRelativePath: null,
        status: "failed",
        mappingConfidence: "ambiguous",
        error: "UNSAFE_RELATIVE_PATH",
      })
    }
  })

  it("quarantines lone UTF-16 surrogates cleanly without throwing", () => {
    const badText = "Bad \ud800 surrogate"
    const rawOutcome = normalizeRawPromptInput({
      sourceKey: "meigen",
      rawId: "12345",
      canonicalUrl: "https://www.meigen.ai/prompts/12345",
      promptText: badText,
      scrapedAtRaw: "2026-11-11T04:00:00Z",
    })
    expect(rawOutcome.status).toBe("quarantined")
    if (rawOutcome.status === "quarantined") {
      expect(rawOutcome.reason).toBe("VALIDATION_ERROR")
    }
  })

  it("recomputes and warns when adapter item has mismatched precomputed contentHash", () => {
    const outcome = normalizeAdapterPromptItem(
      makeAdapterItem({
        contentHash: "0".repeat(64),
      })
    )
    expect(outcome.status).toBe("accepted")
    if (outcome.status === "accepted") {
      expect(outcome.warnings).toContain("CONTENT_HASH_RECOMPUTED")
      expect(outcome.data.contentHash).not.toBe("0".repeat(64))
    }
  })
})

describe("corrupt language, timestamps, media path traversal, and slug immutability", () => {
  it("maps corrupt language 'endanh' to null with warning and preserves raw in rawMetadata", () => {
    const rawOutcome = normalizeRawPromptInput({
      sourceKey: "youmind",
      canonicalUrl: "https://youmind.com/prompts/neon-cat-999",
      title: "Neon Cat",
      language: "endanh",
      promptText: "Glowing cat",
      scrapedAtRaw: "2026-11-11T04:00:00Z",
      rawMetadata: { scrapedLabel: "endanh" },
    })

    expect(rawOutcome.status).toBe("accepted")
    if (rawOutcome.status === "accepted") {
      expect(rawOutcome.data.language).toBeNull()
      expect(rawOutcome.warnings).toContain("INVALID_LANGUAGE_TAG")
      expect(rawOutcome.data.contentWarnings).toContain("INVALID_LANGUAGE_TAG")
      expect(rawOutcome.data.rawMetadata.language).toBe("endanh")
      expect(rawOutcome.data.rawMetadata.rawLanguage).toBe("endanh")
    }

    const adapterOutcome = normalizeAdapterPromptItem(
      makeAdapterItem({
        language: "endanh",
        rawMetadata: { origin: "legacy" },
      })
    )
    expect(adapterOutcome.status).toBe("accepted")
    if (adapterOutcome.status === "accepted") {
      expect(adapterOutcome.data.language).toBeNull()
      expect(adapterOutcome.warnings).toContain("INVALID_LANGUAGE_TAG")
      expect(adapterOutcome.data.rawMetadata.language).toBe("endanh")
    }
  })

  it("rejects date-only, naive datetimes, and impossible Gregorian dates without inventing UTC", () => {
    const dateOnly = normalizeRawPromptInput({
      sourceKey: "youmind",
      canonicalUrl: "https://youmind.com/prompts/date-only-1",
      promptText: "Date only prompt",
      sourceCreatedAtRaw: "2026-11-11",
      sourceUpdatedAtRaw: "2026-11-11 10:00:00",
      scrapedAtRaw: "2026-11-11T04:00:00Z",
    })
    expect(dateOnly.status).toBe("accepted")
    if (dateOnly.status === "accepted") {
      expect(dateOnly.data.sourceCreatedAt).toBeNull()
      expect(dateOnly.data.sourceCreatedAtRaw).toBe("2026-11-11")
      expect(dateOnly.data.sourceUpdatedAt).toBeNull()
      expect(dateOnly.data.sourceUpdatedAtRaw).toBe("2026-11-11 10:00:00")
      expect(dateOnly.warnings).toContain("DATE_ONLY_NO_TIMEZONE")
      expect(dateOnly.warnings).toContain("NAIVE_DATETIME_NO_TIMEZONE")
    }

    const badLeap = normalizeRawPromptInput({
      sourceKey: "youmind",
      canonicalUrl: "https://youmind.com/prompts/bad-leap-2",
      promptText: "Impossible leap date",
      sourceCreatedAtRaw: "2026-02-29",
      sourceUpdatedAtRaw: "not-a-timestamp",
      scrapedAtRaw: "2026-11-11T04:00:00Z",
    })
    expect(badLeap.status).toBe("accepted")
    if (badLeap.status === "accepted") {
      expect(badLeap.data.sourceCreatedAt).toBeNull()
      expect(badLeap.data.sourceUpdatedAt).toBeNull()
      expect(badLeap.warnings).toContain("INVALID_CALENDAR_DATE")
      expect(badLeap.warnings).toContain("UNPARSEABLE_TIMESTAMP")
    }
  })

  it("never guesses autoNormalizedModel from categories and fills empty title safely", () => {
    const outcome = normalizeRawPromptInput({
      sourceKey: "meigen",
      rawId: "998877",
      canonicalUrl: "https://www.meigen.ai/prompts/998877",
      title: "   ",
      sourceType: "image",
      sourceModel: "other",
      categories: ["Midjourney", "Seedance 2.0"],
      author: {
        name: null,
        username: "creator_x",
        url: "http://insecure.example.com/creator_x",
      },
      promptText: "Minimalist studio lighting on glass sculpture",
      scrapedAtRaw: "2026-11-11T04:00:00Z",
    })

    expect(outcome.status).toBe("accepted")
    if (outcome.status !== "accepted") return
    expect(outcome.data.autoNormalizedModel).toBeNull()
    expect(outcome.data.titleGenerated).toBe(true)
    expect(outcome.data.rawTitle).toBe(
      "Minimalist studio lighting on glass sculpture"
    )
    expect(outcome.data.authorName).toBe("creator_x")
    expect(outcome.data.authorUrl).toBeNull()
    expect(outcome.warnings).toContain("INVALID_AUTHOR_URL")
  })

  it("rejects path traversal and NTFS ADS paths safely without writing unsafe paths", () => {
    const outcome = normalizeRawPromptInput({
      sourceKey: "prompthero",
      rawId: "ph_abc123",
      canonicalUrl: "https://prompthero.com/prompt/abc123",
      promptText: "Valid prompt with unsafe media paths",
      scrapedAtRaw: "2026-11-11T04:00:00Z",
      media: [
        {
          role: "video",
          legacyRelativePath: "../x.mp4",
          status: "ready",
        },
        {
          role: "image",
          stagedRelativePath: "a.jpg:zone",
          status: "ready",
        },
        {
          role: "thumbnail",
          remoteUrl: "https://evil.example.com/steal.jpg?token=secret123",
          status: "pending",
        },
      ],
    })

    expect(outcome.status).toBe("accepted")
    if (outcome.status !== "accepted") return
    expect(outcome.warnings).toContain("UNSAFE_RELATIVE_PATH")
    expect(outcome.warnings).toContain("UNALLOWED_MEDIA_URL")

    expect(outcome.data.media[0]).toMatchObject({
      legacyRelativePath: null,
      status: "failed",
      mappingConfidence: "ambiguous",
      error: "UNSAFE_RELATIVE_PATH",
    })
    expect(outcome.data.media[1]).toMatchObject({
      stagedRelativePath: null,
      status: "failed",
      mappingConfidence: "ambiguous",
      error: "UNSAFE_RELATIVE_PATH",
    })
    expect(outcome.data.media[2]).toMatchObject({
      remoteUrl: null,
      rawRemoteUrl: "https://evil.example.com/steal.jpg?token=[REDACTED]",
      status: "failed",
      error: "UNALLOWED_MEDIA_URL",
    })
  })

  it("keeps entry slug independent of title edits and admin title overrides", () => {
    const first = normalizeRawPromptInput({
      sourceKey: "youmind",
      canonicalUrl: "https://youmind.com/prompts/original-slug-777",
      title: "Original Title",
      promptText: "A calm alpine lake at sunrise.",
      scrapedAtRaw: "2026-11-11T04:00:00Z",
    })
    const edited = normalizeRawPromptInput({
      sourceKey: "youmind",
      canonicalUrl: "https://youmind.com/prompts/completely-renamed-slug-777",
      title: "Completely Edited Display Title",
      promptText: "A calm alpine lake at sunrise.",
      scrapedAtRaw: "2026-11-11T04:00:00Z",
    })

    expect(first.status).toBe("accepted")
    expect(edited.status).toBe("accepted")
    if (first.status !== "accepted" || edited.status !== "accepted") return

    expect(first.data.slug).toBe("youmind-prompt-777")
    expect(edited.data.slug).toBe("youmind-prompt-777")
    expect(first.data.slug).toMatch(ASCII_KEBAB_REGEX)

    const effective = resolveEffectivePromptFields({
      rawTitle: first.data.rawTitle,
      titleOverride: "Admin Custom Title",
      autoNormalizedType: first.data.autoNormalizedType,
      typeOverride: null,
      autoNormalizedModel: first.data.autoNormalizedModel,
      modelOverride: null,
      autoContentStatus: first.data.autoContentStatus,
      contentStatusOverride: null,
    })
    expect(effective.displayTitle).toBe("Admin Custom Title")
    expect(first.data.slug).toBe("youmind-prompt-777")
  })
})

describe("parity with crawlers/hash-vectors.json", () => {
  it("matches expectedSha256 across all 12 vectors in hash-vectors.json", () => {
    expect(HASH_VECTORS.vectors).toHaveLength(12)

    for (const vec of HASH_VECTORS.vectors) {
      const actual = computeContentHash(vec.input)
      expect(actual, `vector ${vec.id}`).toBe(vec.expectedSha256)
    }
  })

  it("preserves hash equivalence and divergence through normalizeRawPromptInput", () => {
    const toRaw = (
      vec: HashVectorEntry,
      idx: number
    ): ReturnType<typeof normalizeRawPromptInput> =>
      normalizeRawPromptInput({
        sourceKey: "prompts-chat",
        rawId: `vec_${idx}`,
        canonicalUrl: `https://prompts.chat/prompts/vec_${idx}`,
        title: vec.input.title ?? null,
        titleGenerated: Boolean(vec.input.titleGenerated),
        sourceType: vec.input.normalizedType,
        sourceModel: vec.input.normalizedModel ?? null,
        sourceModels: vec.input.sourceModels ?? [],
        categories: vec.input.categories ?? [],
        tags: vec.input.tags ?? [],
        language: vec.input.language ?? null,
        promptText: vec.input.promptText,
        description: vec.input.description ?? null,
        scrapedAtRaw: "2026-11-11T04:00:00Z",
      })

    const byId = new Map(
      HASH_VECTORS.vectors.map((v, i) => [
        v.id,
        { vec: v, outcome: toRaw(v, i) },
      ])
    )

    for (const [id, entry] of byId) {
      expect(entry.outcome.status, id).toBe("accepted")
    }

    const hashOf = (id: string): string => {
      const out = byId.get(id)!.outcome
      if (out.status !== "accepted") throw new Error(`unexpected ${id}`)
      return out.data.contentHash
    }

    expect(hashOf("vec_01a_vn_nfc")).toBe(hashOf("vec_01b_vn_nfd_reordered"))
    expect(hashOf("vec_02a_crlf_generated_title")).toBe(
      hashOf("vec_02b_lf_regenerated_title")
    )
    expect(hashOf("vec_04a_null_vs_empty")).toBe(
      hashOf("vec_04b_null_vs_empty_equiv")
    )
    expect(hashOf("vec_06a_same_text_meta_image")).not.toBe(
      hashOf("vec_06b_same_text_meta_video")
    )
    expect(hashOf("vec_07a_same_meta_text_a")).not.toBe(
      hashOf("vec_07b_same_meta_text_b")
    )

    for (const exactId of [
      "vec_03_unicode_emoji_astral_sort",
      "vec_04a_null_vs_empty",
      "vec_04b_null_vs_empty_equiv",
      "vec_05_skill_delimiter",
    ]) {
      expect(hashOf(exactId), exactId).toBe(
        byId.get(exactId)!.vec.expectedSha256
      )
    }

    for (const vec of HASH_VECTORS.vectors) {
      const adapterOutcome = normalizeAdapterPromptItem(
        makeAdapterItem({
          sourceIdentity: `vec_${vec.id}`,
          identityKind: "site_id",
          collection: null,
          canonicalUrl: `https://prompts.chat/prompts/vec_${vec.id}`,
          sourceUrls: [`https://prompts.chat/prompts/vec_${vec.id}`],
          title: vec.input.title ?? "",
          titleGenerated: Boolean(vec.input.titleGenerated),
          description: vec.input.description ?? null,
          sourceType: vec.input.normalizedType.trim() || "other",
          normalizedType: vec.input.normalizedType
            .trim()
            .toLowerCase() as AdapterPromptItem["normalizedType"],
          sourceModel: vec.input.sourceModels?.[0] ?? null,
          sourceModels: (vec.input.sourceModels ?? []).filter(
            (x): x is string => typeof x === "string"
          ),
          normalizedModel: vec.input.normalizedModel ?? null,
          categories: (vec.input.categories ?? []).filter(
            (x): x is string => typeof x === "string"
          ),
          tags: (vec.input.tags ?? []).filter(
            (x): x is string => typeof x === "string"
          ),
          language: vec.input.language ?? null,
          promptText: vec.input.promptText,
          contentHash: vec.expectedSha256,
        }),
        "prompts-chat"
      )
      expect(adapterOutcome.status, `adapter ${vec.id}`).toBe("accepted")
    }
  })
})
