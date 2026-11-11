import { readFileSync } from "node:fs"
import { fileURLToPath } from "node:url"
import { describe, expect, it } from "vitest"

import {
  AdapterCollectionRefSchema,
  AdapterMediaItemSchema,
  AdapterOutputFrameSchema,
  AdapterPromptItemSchema,
  AdapterRequestSchema,
  ES_TRIM_CODEPOINTS,
  IdentityKindSchema,
  IsoUtcTimestampSchema,
  PROMPT_PROTOCOL_VERSION,
  canonicalJsonStringify,
  compareCodePoints,
  computeContentHash,
  computeContentHashPayload,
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
  type ContentHashInput,
} from "./contracts"

interface HashVectorEntry {
  id: string
  group: string
  input: ContentHashInput & Record<string, unknown>
  expectedSha256: string
}

interface HashVectorsFile {
  version: number
  algorithm: string
  esTrimCodepoints: string[]
  includedFields: string[]
  vectors: HashVectorEntry[]
}

const HASH_VECTORS_PATH = fileURLToPath(
  new URL("../../../../crawlers/hash-vectors.json", import.meta.url)
)

const HASH_VECTORS = JSON.parse(
  readFileSync(HASH_VECTORS_PATH, "utf8")
) as HashVectorsFile

function buildBasePromptItem(
  overrides: Partial<AdapterPromptItem> = {}
): AdapterPromptItem {
  const promptText = overrides.promptText ?? "Minimalist studio lighting shot."
  const title = overrides.title ?? "Studio Shot"
  const normalizedType = overrides.normalizedType ?? "image"
  const contentHash =
    overrides.contentHash ??
    computeContentHash({
      promptText,
      title,
      titleGenerated: overrides.titleGenerated ?? false,
      description: overrides.description ?? null,
      normalizedType,
      normalizedModel: overrides.normalizedModel ?? "nano-banana-pro",
      sourceModels: overrides.sourceModels ?? ["Nano Banana Pro"],
      categories: overrides.categories ?? ["Photography"],
      tags: overrides.tags ?? ["studio"],
      language: overrides.language ?? "en",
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
    slug: "studio-shot",
    title,
    originalTitle: title,
    titleGenerated: false,
    sourceType: "image",
    normalizedType,
    sourceModel: "Nano Banana Pro",
    sourceModels: ["Nano Banana Pro"],
    normalizedModel: "nano-banana-pro",
    categories: ["Photography"],
    tags: ["studio"],
    collection: {
      packSlug: "studio-pack",
      title: "Studio Pack",
      url: "https://youmind.com/prompts-pack/studio-pack",
      childKey: "dom-card-1",
      childKeySource: "site_dom_id",
      childUrl: null,
    },
    promptText,
    description: null,
    language: "en",
    author: {
      id: "author_1",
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

describe("YouMind pack identity & schema", () => {
  it("accepts pack_child_key and rejects pack_child_hash in IdentityKindSchema and AdapterPromptItemSchema", () => {
    expect(IdentityKindSchema.safeParse("pack_child_key").success).toBe(true)
    expect(IdentityKindSchema.safeParse("pack_child_hash").success).toBe(false)

    const validItem = buildBasePromptItem({ identityKind: "pack_child_key" })
    expect(AdapterPromptItemSchema.safeParse(validItem).success).toBe(true)

    const rejectedItem = {
      ...validItem,
      identityKind: "pack_child_hash",
    }
    expect(AdapterPromptItemSchema.safeParse(rejectedItem).success).toBe(false)
  })

  it("enforces childKeySource enum, childUrl URL check, and safe packSlug/childKey segments on AdapterCollectionRefSchema", () => {
    const allowedSources = [
      "child_route_id",
      "site_dom_id",
      "manifest_verified",
      "legacy_manifest",
      "unresolved",
    ] as const

    for (const childKeySource of allowedSources) {
      const parsed = AdapterCollectionRefSchema.safeParse({
        packSlug: "design-pack_01",
        title: "Design Pack",
        url: "https://youmind.com/prompts-pack/design-pack_01",
        childKey: "card-42",
        childKeySource,
        childUrl: "https://youmind.com/prompts/card-42",
      })
      expect(parsed.success).toBe(true)
    }

    expect(
      AdapterCollectionRefSchema.safeParse({
        packSlug: "design-pack_01",
        title: "Design Pack",
        url: "https://youmind.com/prompts-pack/design-pack_01",
        childKey: null,
        childKeySource: "content_hash",
        childUrl: null,
      }).success
    ).toBe(false)

    expect(
      AdapterCollectionRefSchema.safeParse({
        packSlug: "design-pack_01",
        title: "Design Pack",
        url: "https://youmind.com/prompts-pack/design-pack_01",
        childKey: "card-42",
        childKeySource: "site_dom_id",
        childUrl: "/relative/not-a-url",
      }).success
    ).toBe(false)

    for (const unsafeSegment of ["../escape", "pack:ads", "CON", "a/b", ""]) {
      expect(
        AdapterCollectionRefSchema.safeParse({
          packSlug: unsafeSegment,
          title: "Design Pack",
          url: "https://youmind.com/prompts-pack/safe-pack",
          childKey: "card-42",
          childKeySource: "site_dom_id",
          childUrl: null,
        }).success
      ).toBe(false)

      expect(
        AdapterCollectionRefSchema.safeParse({
          packSlug: "safe-pack",
          title: "Design Pack",
          url: "https://youmind.com/prompts-pack/safe-pack",
          childKey: unsafeSegment,
          childKeySource: "site_dom_id",
          childUrl: null,
        }).success
      ).toBe(false)
    }
  })

  it("computes route_site_id and strips locale for childRouteUrl pointing to /vi-VN/prompts/...-123 and /video-prompts/...-99", () => {
    const promptChild = computeSourceIdentity({
      source: "youmind",
      canonicalUrl: "https://youmind.com/vi-VN/prompts-pack/creative-pack",
      childRouteUrl: "https://youmind.com/vi-VN/prompts/neon-cat-123",
    })
    expect(promptChild).toEqual({
      sourceIdentity: "prompt:123",
      identityKind: "route_site_id",
      identityReviewStatus: "ok",
      canonicalUrl: "https://youmind.com/prompts/neon-cat-123",
    })

    const videoChild = computeSourceIdentity({
      source: "youmind",
      canonicalUrl: "https://www.youmind.com/prompts-pack/video-pack",
      childRouteUrl:
        "https://www.youmind.com/en-US/video-prompts/ocean-wave-99/",
    })
    expect(videoChild).toEqual({
      sourceIdentity: "video-prompt:99",
      identityKind: "route_site_id",
      identityReviewStatus: "ok",
      canonicalUrl: "https://youmind.com/video-prompts/ocean-wave-99",
    })
  })

  it("computes pack:<packSlug>:<childKey> with pack_child_key and #child= for site_dom_id and manifest_verified", () => {
    const domChild = computeSourceIdentity({
      source: "youmind",
      canonicalUrl: "https://youmind.com/prompts-pack/my-pack",
      packSlug: "my-pack",
      childKey: "dom-card-42",
      childKeySource: "site_dom_id",
    })
    expect(domChild).toEqual({
      sourceIdentity: "pack:my-pack:dom-card-42",
      identityKind: "pack_child_key",
      identityReviewStatus: "ok",
      canonicalUrl:
        "https://youmind.com/prompts-pack/my-pack#child=dom-card-42",
    })

    const manifestChild = computeSourceIdentity({
      source: "youmind",
      canonicalUrl: "https://youmind.com/vi-VN/prompts-pack/my-pack",
      childKey: "item_abc.1",
      childKeySource: "manifest_verified",
    })
    expect(manifestChild).toEqual({
      sourceIdentity: "pack:my-pack:item_abc.1",
      identityKind: "pack_child_key",
      identityReviewStatus: "ok",
      canonicalUrl: "https://youmind.com/prompts-pack/my-pack#child=item_abc.1",
    })
  })

  it("keeps computeSourceIdentity invariant when promptText/title mutate and contentHash changes", () => {
    const idBefore = computeSourceIdentity({
      source: "youmind",
      canonicalUrl: "https://youmind.com/prompts-pack/editorial-pack",
      packSlug: "editorial-pack",
      childKey: "card_07",
      childKeySource: "manifest_verified",
    })
    const hashBefore = computeContentHash({
      promptText: "Original editorial portrait prompt",
      title: "Original Title",
      normalizedType: "image",
    })

    const idAfter = computeSourceIdentity({
      source: "youmind",
      canonicalUrl: "https://youmind.com/prompts-pack/editorial-pack",
      packSlug: "editorial-pack",
      childKey: "card_07",
      childKeySource: "manifest_verified",
    })
    const hashAfter = computeContentHash({
      promptText: "Updated editorial portrait prompt with dramatic lighting",
      title: "Updated Title",
      normalizedType: "image",
    })

    expect(hashAfter).not.toBe(hashBefore)
    expect(idAfter).toEqual(idBefore)
    expect(idAfter.identityReviewStatus).toBe("ok")
    expect(idAfter.identityKind).toBe("pack_child_key")
  })

  it("returns legacy_fallback and needs_review with #legacy= for childKeySource legacy_manifest", () => {
    const legacy = computeSourceIdentity({
      source: "youmind",
      canonicalUrl: "https://youmind.com/prompts-pack/legacy-pack",
      childKeySource: "legacy_manifest",
      legacyId: "ym_000123",
    })
    expect(legacy).toEqual({
      sourceIdentity: "pack:legacy-pack:legacy:ym_000123",
      identityKind: "legacy_fallback",
      identityReviewStatus: "needs_review",
      canonicalUrl:
        "https://youmind.com/prompts-pack/legacy-pack#legacy=ym_000123",
    })
  })

  it("handles unresolved/ambiguous children without missing-hash and differentiates childSequenceHint 1 vs 2", () => {
    const seq1 = computeSourceIdentity({
      source: "youmind",
      canonicalUrl: "https://youmind.com/prompts-pack/unkeyed-pack",
      childKeySource: "unresolved",
      childSequenceHint: 1,
    })
    const seq2 = computeSourceIdentity({
      source: "youmind",
      canonicalUrl: "https://youmind.com/prompts-pack/unkeyed-pack",
      childKeySource: "unresolved",
      childSequenceHint: 2,
    })

    expect(seq1).toEqual({
      sourceIdentity: "pack:unkeyed-pack:ambiguous:seq-1",
      identityKind: "legacy_fallback",
      identityReviewStatus: "ambiguous",
      canonicalUrl:
        "https://youmind.com/prompts-pack/unkeyed-pack#unresolved=seq-1",
    })
    expect(seq2).toEqual({
      sourceIdentity: "pack:unkeyed-pack:ambiguous:seq-2",
      identityKind: "legacy_fallback",
      identityReviewStatus: "ambiguous",
      canonicalUrl:
        "https://youmind.com/prompts-pack/unkeyed-pack#unresolved=seq-2",
    })
    expect(seq1.sourceIdentity).not.toBe(seq2.sourceIdentity)
    expect(seq1.sourceIdentity).not.toContain("missing-hash")
    expect(seq2.sourceIdentity).not.toContain("missing-hash")

    const flaggedAmbiguous = computeSourceIdentity({
      source: "youmind",
      canonicalUrl: "https://youmind.com/prompts-pack/unkeyed-pack",
      childRouteUrl: "https://youmind.com/prompts/some-item-123",
      childKey: "card-1",
      childKeySource: "site_dom_id",
      ambiguous: true,
    })
    expect(flaggedAmbiguous).toEqual({
      sourceIdentity: "pack:unkeyed-pack:ambiguous:card-1",
      identityKind: "legacy_fallback",
      identityReviewStatus: "ambiguous",
      canonicalUrl:
        "https://youmind.com/prompts-pack/unkeyed-pack#unresolved=card-1",
    })
    expect(flaggedAmbiguous.sourceIdentity).not.toContain("missing-hash")

    const bareAmbiguous = computeSourceIdentity({
      source: "youmind",
      canonicalUrl: "https://youmind.com/prompts-pack/unkeyed-pack",
      ambiguous: true,
    })
    expect(bareAmbiguous.sourceIdentity).toBe(
      "pack:unkeyed-pack:ambiguous:unkeyed"
    )
    expect(bareAmbiguous.identityReviewStatus).toBe("ambiguous")
    expect(bareAmbiguous.canonicalUrl).toContain("#unresolved=unkeyed")
    expect(bareAmbiguous.sourceIdentity).not.toContain("missing-hash")
  })

  it("keeps cross-namespace numeric collisions unique between prompt: and video-prompt:", () => {
    const collidingIds = ["653", "509", "5062", "13460"]
    const seen = new Set<string>()

    for (const id of collidingIds) {
      const promptRes = computeSourceIdentity({
        source: "youmind",
        canonicalUrl: `https://youmind.com/prompts/example-slug-${id}`,
      })
      const videoRes = computeSourceIdentity({
        source: "youmind",
        canonicalUrl: `https://youmind.com/video-prompts/example-slug-${id}`,
      })

      expect(promptRes.sourceIdentity).toBe(`prompt:${id}`)
      expect(videoRes.sourceIdentity).toBe(`video-prompt:${id}`)
      expect(promptRes.sourceIdentity).not.toBe(videoRes.sourceIdentity)
      seen.add(promptRes.sourceIdentity)
      seen.add(videoRes.sourceIdentity)
    }

    expect(seen.size).toBe(8)
  })

  it("computes site_id for non-YouMind sources and throws INVALID_SOURCE_ID on unsafe rawId", () => {
    expect(
      computeSourceIdentity({
        source: "meigen",
        rawId: "mg_1024",
        canonicalUrl: "https://meigen.ai/prompts/mg_1024",
      })
    ).toEqual({
      sourceIdentity: "mg_1024",
      identityKind: "site_id",
      identityReviewStatus: "ok",
      canonicalUrl: "https://meigen.ai/prompts/mg_1024",
    })

    expect(
      computeSourceIdentity({
        source: "prompthero",
        rawId: "ph-9981",
        canonicalUrl: "https://prompthero.com/prompt/ph-9981",
      })
    ).toEqual({
      sourceIdentity: "ph-9981",
      identityKind: "site_id",
      identityReviewStatus: "ok",
      canonicalUrl: "https://prompthero.com/prompt/ph-9981",
    })

    expect(
      computeSourceIdentity({
        source: "prompts-chat",
        rawId: "pc.42",
        canonicalUrl: "https://prompts.chat/prompts/pc.42",
      })
    ).toEqual({
      sourceIdentity: "pc.42",
      identityKind: "site_id",
      identityReviewStatus: "ok",
      canonicalUrl: "https://prompts.chat/prompts/pc.42",
    })

    for (const badId of ["foo:bar", "..", "CON", "a/b", "", null]) {
      expect(() =>
        computeSourceIdentity({
          source: "meigen",
          rawId: badId,
          canonicalUrl: "https://meigen.ai/prompts/x",
        })
      ).toThrow("INVALID_SOURCE_ID")
    }
  })
})

describe("Secret redaction (redactLogMessage & redactUrl)", () => {
  it("masks multi-cookie Cookie and Set-Cookie header lines while preserving subsequent header lines", () => {
    const cookieLog = [
      "Cookie: a=SECRET_ALPHA; other=SECRET_BETA; third=SECRET_GAMMA",
      "Host: youmind.com",
    ].join("\n")
    const redactedCookieLog = redactLogMessage(cookieLog)
    expect(redactedCookieLog).not.toContain("SECRET_ALPHA")
    expect(redactedCookieLog).not.toContain("SECRET_BETA")
    expect(redactedCookieLog).not.toContain("SECRET_GAMMA")
    expect(redactedCookieLog).toContain("Host: youmind.com")

    const setCookieLog = [
      "Set-Cookie: sid=SECRET_SID_1; Expires=Wed, 21 Oct 2026 07:28:00 GMT; Path=/, csrf=SECRET_CSRF_2; HttpOnly",
      "Host: youmind.com",
    ].join("\n")
    const redactedSetCookieLog = redactLogMessage(setCookieLog)
    expect(redactedSetCookieLog).not.toContain("SECRET_SID_1")
    expect(redactedSetCookieLog).not.toContain("SECRET_CSRF_2")
    expect(redactedSetCookieLog).toContain("Host: youmind.com")
  })

  it("redacts Authorization, Proxy-Authorization, X-API-Key, X-Auth-Token, X-CSRF-Token, and X-XSRF-Token case-insensitively", () => {
    const headerLines = [
      "authorization: Bearer SEC_HDR_AUTH",
      "PROXY-AUTHORIZATION: Basic c2VjcmV0OnBhc3M=",
      "x-api-key: SEC_HDR_APIKEY",
      "X-Auth-Token: SEC_HDR_AUTHTOKEN",
      "x-csrf-token: SEC_HDR_CSRF",
      "X-XSRF-TOKEN: SEC_HDR_XSRF",
      "Host: youmind.com",
    ].join("\n")

    const redacted = redactLogMessage(headerLines)
    for (const secret of [
      "SEC_HDR_AUTH",
      "c2VjcmV0OnBhc3M=",
      "SEC_HDR_APIKEY",
      "SEC_HDR_AUTHTOKEN",
      "SEC_HDR_CSRF",
      "SEC_HDR_XSRF",
    ]) {
      expect(redacted).not.toContain(secret)
    }
    expect(redacted).toContain("Host: youmind.com")
  })

  it("masks URL userinfo credentials without false-positiving on email query parameters", () => {
    const withCreds = "https://alice:s3cr3t@youmind.com/prompts?page=2"
    expect(redactUrl(withCreds)).toBe(
      "https://[REDACTED]@youmind.com/prompts?page=2"
    )
    expect(redactLogMessage(`GET ${withCreds}`)).toBe(
      "GET https://[REDACTED]@youmind.com/prompts?page=2"
    )

    const withEmailParam = "https://youmind.com/prompts?email=a@b.com&page=2"
    expect(redactUrl(withEmailParam)).toBe(withEmailParam)
    expect(redactLogMessage(`GET ${withEmailParam}`)).toBe(
      `GET ${withEmailParam}`
    )
  })

  it("masks query, fragment, hash-route, and percent-encoded redirect tokens while preserving keys and benign params", () => {
    const complexUrl =
      "https://youmind.com/auth/callback?token=SEC_Q1&access_token=SEC_Q2&api_key=SEC_Q3&code=SEC_Q4&signature=SEC_Q5&page=2&redirect=https%3A%2F%2Fx%2Fcb%3Ftoken%3DSEC_Q6#id_token=SEC_Q7"

    const redacted = redactUrl(complexUrl)
    for (const secret of [
      "SEC_Q1",
      "SEC_Q2",
      "SEC_Q3",
      "SEC_Q4",
      "SEC_Q5",
      "SEC_Q6",
      "SEC_Q7",
    ]) {
      expect(redacted).not.toContain(secret)
    }
    expect(redacted).toContain("token=[REDACTED]")
    expect(redacted).toContain("access_token=[REDACTED]")
    expect(redacted).toContain("api_key=[REDACTED]")
    expect(redacted).toContain("code=[REDACTED]")
    expect(redacted).toContain("signature=[REDACTED]")
    expect(redacted).toContain("&page=2")
    expect(redacted).toContain("token%3D[REDACTED]")
    expect(redacted).toContain("#id_token=[REDACTED]")

    const redactedLog = redactLogMessage(`Redirecting to ${complexUrl}`)
    for (const secret of [
      "SEC_Q1",
      "SEC_Q2",
      "SEC_Q3",
      "SEC_Q4",
      "SEC_Q5",
      "SEC_Q6",
      "SEC_Q7",
    ]) {
      expect(redactedLog).not.toContain(secret)
    }
    expect(redactedLog).toContain("&page=2")
    expect(redactedLog).toContain("token%3D[REDACTED]")

    const hashRouteUrl = "https://youmind.com/app#/route?access_token=SEC_Q8"
    expect(redactUrl(hashRouteUrl)).toBe(
      "https://youmind.com/app#/route?access_token=[REDACTED]"
    )
    expect(redactLogMessage(hashRouteUrl)).toBe(
      "https://youmind.com/app#/route?access_token=[REDACTED]"
    )
  })

  it("masks quoted JSON and Python dict secrets while keeping non-secret fields like host", () => {
    const jsonLine =
      '{"cookie": "a=SEC_A; other=SEC_B", "token": "SEC_T", "set-cookie": ["s1=SEC_S1", "s2=SEC_S2"], "host": "meigen.ai"}'
    const redactedJson = redactLogMessage(jsonLine)
    for (const secret of ["SEC_A", "SEC_B", "SEC_T", "SEC_S1", "SEC_S2"]) {
      expect(redactedJson).not.toContain(secret)
    }
    expect(redactedJson).toContain('"host": "meigen.ai"')
    expect(redactedJson).toContain('"cookie": "[REDACTED]"')
    expect(redactedJson).toContain('"token": "[REDACTED]"')
    expect(redactedJson).toContain('"set-cookie": ["[REDACTED]"]')

    const pyDictLine = "{'x-csrf-token': 'SEC_C', 'host': 'meigen.ai'}"
    const redactedPyDict = redactLogMessage(pyDictLine)
    expect(redactedPyDict).not.toContain("SEC_C")
    expect(redactedPyDict).toContain("'x-csrf-token': '[REDACTED]'")
    expect(redactedPyDict).toContain("'host': 'meigen.ai'")
  })

  it("redacts Bearer JWT/Base64, Basic base64, and standalone cookies without redacting harmless 'basic check failed'", () => {
    const bearerJwt =
      "Authorization failed with Bearer eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJ1c2VyMSJ9.sig+part/end=="
    expect(redactLogMessage(bearerJwt)).toBe(
      "Authorization failed with Bearer [REDACTED]"
    )

    const bearerBase64 = "bearer dG9rZW4rL3BhcnQ9PQ== sent in header"
    expect(redactLogMessage(bearerBase64)).toBe(
      "Bearer [REDACTED] sent in header"
    )

    const basicAuth = "Upstream rejected Basic dXNlcjpzZWNyZXRwYXNzMTI="
    expect(redactLogMessage(basicAuth)).toBe(
      "Upstream rejected Basic [REDACTED]"
    )

    const harmless = "basic check failed while validating schema"
    expect(redactLogMessage(harmless)).toBe(harmless)

    const standaloneCookies =
      "cookies=[cf_clearance=CF_CLR_991; __cf_bm=CF_BM_882; better-auth.session_token=BA_SESS_773]"
    const redactedCookies = redactLogMessage(standaloneCookies)
    expect(redactedCookies).not.toContain("CF_CLR_991")
    expect(redactedCookies).not.toContain("CF_BM_882")
    expect(redactedCookies).not.toContain("BA_SESS_773")
    expect(redactedCookies).toContain("cf_clearance=[REDACTED]")
    expect(redactedCookies).toContain("__cf_bm=[REDACTED]")
    expect(redactedCookies).toContain("better-auth.session_token=[REDACTED]")
  })

  it("redacts reviewer repro percent-encoded access%5Ftoken symmetrically in redactLogMessage and redactUrl", () => {
    const rawUrl = "https://youmind.com/x?access%5Ftoken=TEST_SECRET_123&page=2"
    const expectedUrl = "https://youmind.com/x?access%5Ftoken=[REDACTED]&page=2"

    const redactedLog = redactLogMessage(`request failed: ${rawUrl}`)
    expect(redactedLog).not.toContain("TEST_SECRET_123")
    expect(redactedLog).toContain("access%5Ftoken=[REDACTED]")
    expect(redactedLog).toContain("&page=2")
    expect(redactedLog).toBe(`request failed: ${expectedUrl}`)
    expect(redactUrl(rawUrl)).toBe(expectedUrl)
  })

  it("masks percent-encoded sensitive key variants (upper/lower hex), fragments, nested encoded callbacks, and non-scheme logs", () => {
    const encodedQueryUrl =
      "https://youmind.com/x?access%5ftoken=SEC_V1&%61ccess_token=SEC_V2&api%2Dkey=SEC_V3&x%2Damz%2Dsecurity%2Dtoken=SEC_V4&sig%6Eature=SEC_V5&%74oken=SEC_V6&refresh%5Ftoken=SEC_V7&page=2"
    const expectedEncodedQueryUrl =
      "https://youmind.com/x?access%5ftoken=[REDACTED]&%61ccess_token=[REDACTED]&api%2Dkey=[REDACTED]&x%2Damz%2Dsecurity%2Dtoken=[REDACTED]&sig%6Eature=[REDACTED]&%74oken=[REDACTED]&refresh%5Ftoken=[REDACTED]&page=2"

    expect(redactUrl(encodedQueryUrl)).toBe(expectedEncodedQueryUrl)
    expect(redactLogMessage(`GET ${encodedQueryUrl}`)).toBe(
      `GET ${expectedEncodedQueryUrl}`
    )

    const fragmentTokenUrl =
      "https://youmind.com/x#id%5Ftoken=SEC_FRAG_1&view=grid"
    const expectedFragmentTokenUrl =
      "https://youmind.com/x#id%5Ftoken=[REDACTED]&view=grid"
    expect(redactUrl(fragmentTokenUrl)).toBe(expectedFragmentTokenUrl)
    expect(redactLogMessage(`Redirect: ${fragmentTokenUrl}`)).toBe(
      `Redirect: ${expectedFragmentTokenUrl}`
    )

    const hashRouteEncodedUrl =
      "https://youmind.com/app#/route?refresh%5Ftoken=SEC_FRAG_2&tab=prompts"
    const expectedHashRouteEncodedUrl =
      "https://youmind.com/app#/route?refresh%5Ftoken=[REDACTED]&tab=prompts"
    expect(redactUrl(hashRouteEncodedUrl)).toBe(expectedHashRouteEncodedUrl)
    expect(redactLogMessage(`Hash route: ${hashRouteEncodedUrl}`)).toBe(
      `Hash route: ${expectedHashRouteEncodedUrl}`
    )

    const nestedCallbackUrl =
      "https://youmind.com/auth/cb?redirect=https%3A%2F%2Fx%2Fcb%3Faccess%255Ftoken%3DSEC_NESTED_1%26page%3D2&next=https%3a%2f%2fx%2fcb%3frefresh%255ftoken%3dSEC_NESTED_2%26sort%3dnew"
    const expectedNestedCallbackUrl =
      "https://youmind.com/auth/cb?redirect=https%3A%2F%2Fx%2Fcb%3Faccess%255Ftoken%3D[REDACTED]%26page%3D2&next=https%3a%2f%2fx%2fcb%3frefresh%255ftoken%3d[REDACTED]%26sort%3dnew"
    expect(redactUrl(nestedCallbackUrl)).toBe(expectedNestedCallbackUrl)

    const nonSchemeLog =
      "GET /x?access%5Ftoken=SEC_NS_1&page=2&redirect=https%3A%2F%2Fx%2Fcb%3Faccess%255Ftoken%3DSEC_NS_2%26page%3D2"
    expect(redactLogMessage(nonSchemeLog)).toBe(
      "GET /x?access%5Ftoken=[REDACTED]&page=2&redirect=https%3A%2F%2Fx%2Fcb%3Faccess%255Ftoken%3D[REDACTED]%26page%3D2"
    )
    expect(redactLogMessage("GET /app#id%5Ftoken=SEC_NS_4")).toBe(
      "GET /app#id%5Ftoken=[REDACTED]"
    )
  })

  it("masks percent-encoded tokens inside non-scheme hash-route logs (#/route?refresh%5Ftoken=...)", () => {
    expect(
      redactLogMessage(
        "GET /x?access%5Ftoken=SEC_NS_1&page=2#/route?refresh%5Ftoken=SEC_NS_3"
      )
    ).toBe(
      "GET /x?access%5Ftoken=[REDACTED]&page=2#/route?refresh%5Ftoken=[REDACTED]"
    )
  })

  it("redacts nested encoded callbacks in redactLogMessage consistently with redactUrl without duplicating closing bracket", () => {
    const nestedCallbackUrl =
      "https://youmind.com/auth/cb?redirect=https%3A%2F%2Fx%2Fcb%3Faccess%255Ftoken%3DSEC_NESTED_1%26page%3D2&next=https%3a%2f%2fx%2fcb%3frefresh%255ftoken%3dSEC_NESTED_2%26sort%3dnew"
    const expectedNestedCallbackUrl =
      "https://youmind.com/auth/cb?redirect=https%3A%2F%2Fx%2Fcb%3Faccess%255Ftoken%3D[REDACTED]%26page%3D2&next=https%3a%2f%2fx%2fcb%3frefresh%255ftoken%3d[REDACTED]%26sort%3dnew"

    expect(redactLogMessage(`Callback ${nestedCallbackUrl}`)).toBe(
      `Callback ${expectedNestedCallbackUrl}`
    )
  })

  it("redacts multiple URLs in one log line (mixed userinfo, encoded keys, normal, malformed, punctuation, and JSON) while preserving benign URLs and punctuation", () => {
    const multiUrlLine =
      "failed requests: (https://alice:s3cr3t@youmind.com/x?access%5Ftoken=SEC_M1&page=2), [https://youmind.com/y?api%2Dkey=SEC_M2&sort=new], https://youmind.com/prompts?page=3&sort=new, (https://[bad/x?refresh%5Ftoken=SEC_M3&page=4)."
    const redactedMultiLine = redactLogMessage(multiUrlLine)

    for (const secret of ["s3cr3t", "SEC_M1", "SEC_M2", "SEC_M3"]) {
      expect(redactedMultiLine).not.toContain(secret)
    }
    expect(redactedMultiLine).toBe(
      "failed requests: (https://[REDACTED]@youmind.com/x?access%5Ftoken=[REDACTED]&page=2), [https://youmind.com/y?api%2Dkey=[REDACTED]&sort=new], https://youmind.com/prompts?page=3&sort=new, (https://[bad/x?refresh%5Ftoken=[REDACTED]&page=4)."
    )

    const jsonMultiUrlLine =
      '{"primaryUrl": "https://alice:s3cr3t@youmind.com/a?access%5Ftoken=SEC_J1&page=2", "publicUrl": "https://youmind.com/prompts?sort=new&email=a@b.com", "brokenUrl": "https://bob:p4ss@youmind.com:abc/b?%74oken=SEC_J2#id%5Ftoken=SEC_J3", "api_key": "SEC_J4"}'
    const redactedJsonMultiLine = redactLogMessage(jsonMultiUrlLine)

    for (const secret of [
      "s3cr3t",
      "p4ss",
      "SEC_J1",
      "SEC_J2",
      "SEC_J3",
      "SEC_J4",
    ]) {
      expect(redactedJsonMultiLine).not.toContain(secret)
    }
    expect(redactedJsonMultiLine).toBe(
      '{"primaryUrl": "https://[REDACTED]@youmind.com/a?access%5Ftoken=[REDACTED]&page=2", "publicUrl": "https://youmind.com/prompts?sort=new&email=a@b.com", "brokenUrl": "https://[REDACTED]@youmind.com:abc/b?%74oken=[REDACTED]#id%5Ftoken=[REDACTED]", "api_key": "[REDACTED]"}'
    )
  })

  it("preserves benign query params including page, sort, email, and percent-encoded user%5Fname", () => {
    const benignUrl =
      "https://youmind.com/prompts?page=2&sort=new&email=a@b.com&user%5Fname=alice"
    expect(redactUrl(benignUrl)).toBe(benignUrl)
    expect(redactLogMessage(`GET ${benignUrl}`)).toBe(`GET ${benignUrl}`)

    const mixedBenignAndSecret =
      "https://youmind.com/prompts?access%5Ftoken=SEC_MIX&page=2&sort=new&email=a@b.com&user%5fname=alice"
    const expectedMixed =
      "https://youmind.com/prompts?access%5Ftoken=[REDACTED]&page=2&sort=new&email=a@b.com&user%5fname=alice"
    expect(redactUrl(mixedBenignAndSecret)).toBe(expectedMixed)
    expect(redactLogMessage(`GET ${mixedBenignAndSecret}`)).toBe(
      `GET ${expectedMixed}`
    )
    expect(
      redactLogMessage(
        "GET /prompts?user%5Fname=alice&email=a@b.com&page=2&sort=new&access%5Ftoken=SEC_NS"
      )
    ).toBe(
      "GET /prompts?user%5Fname=alice&email=a@b.com&page=2&sort=new&access%5Ftoken=[REDACTED]"
    )
  })

  it("handles malformed and edge URLs safely without throwing or infinite recursion", () => {
    const badHostUrl = "https://[bad/x?access%5Ftoken=SEC_BAD_HOST&page=2"
    expect(redactUrl(badHostUrl)).toBe(
      "https://[bad/x?access%5Ftoken=[REDACTED]&page=2"
    )
    expect(redactLogMessage(`request failed: ${badHostUrl}`)).toBe(
      "request failed: https://[bad/x?access%5Ftoken=[REDACTED]&page=2"
    )

    const badPortUrl =
      "https://alice:s3cr3t@youmind.com:abc/x?access%5Ftoken=SEC_BAD_PORT&page=2#refresh%5Ftoken=SEC_BAD_PORT_FRAG"
    const expectedBadPort =
      "https://[REDACTED]@youmind.com:abc/x?access%5Ftoken=[REDACTED]&page=2#refresh%5Ftoken=[REDACTED]"
    expect(redactUrl(badPortUrl)).toBe(expectedBadPort)
    expect(redactLogMessage(`GET ${badPortUrl}`)).toBe(`GET ${expectedBadPort}`)

    const invalidPercentUrl =
      "https://youmind.com/x?bad%ZZkey=ok&access%5Ftoken=SEC_BAD_PCT&badval=%ZZ&page=2"
    const expectedInvalidPercent =
      "https://youmind.com/x?bad%ZZkey=ok&access%5Ftoken=[REDACTED]&badval=%ZZ&page=2"
    expect(redactUrl(invalidPercentUrl)).toBe(expectedInvalidPercent)
    expect(redactLogMessage(`GET ${invalidPercentUrl}`)).toBe(
      `GET ${expectedInvalidPercent}`
    )

    const malformedWithInvalidPercent =
      "https://[bad/x?bad%ZZkey=ok&access%5Ftoken=SEC_BAD_PCT2&badval=%ZZ&page=2"
    expect(redactUrl(malformedWithInvalidPercent)).toBe(
      "https://[bad/x?bad%ZZkey=ok&access%5Ftoken=[REDACTED]&badval=%ZZ&page=2"
    )

    const spaceUrl = "https://bad host/x?access%5Ftoken=SEC_SPACE&page=2"
    expect(redactUrl(spaceUrl)).toBe(
      "https://bad host/x?access%5Ftoken=[REDACTED]&page=2"
    )
    const redactedSpaceLog = redactLogMessage(`request failed: ${spaceUrl}`)
    expect(redactedSpaceLog).not.toContain("SEC_SPACE")
    expect(redactedSpaceLog).toBe(
      "request failed: https://bad/ host/x?access%5Ftoken=[REDACTED]&page=2"
    )

    expect(redactUrl("https://.")).toBe("https://./")
    expect(redactLogMessage("request failed: https://.")).toBe(
      "request failed: https://."
    )
    expect(redactLogMessage("https://.")).toBe("https://.")
    expect(redactUrl("http://")).toBe("http://")
    expect(redactLogMessage("request failed: http://")).toBe(
      "request failed: http://"
    )
  })

  it("is idempotent when redactLogMessage and redactUrl are called twice, including bracketed [REDACTED] and cookies=[...]", () => {
    const bracketedCookies =
      "cookies=[cf_clearance=CF_1; access_token=AT_1; refresh_token=RT_1; better-auth.session_token=BA_1]"
    const cookiesOnce = redactLogMessage(bracketedCookies)
    expect(cookiesOnce).toBe(
      "cookies=[cf_clearance=[REDACTED]; access_token=[REDACTED]; refresh_token=[REDACTED]; better-auth.session_token=[REDACTED]]"
    )
    expect(redactLogMessage(cookiesOnce)).toBe(cookiesOnce)

    const bracketedUrl =
      "[https://youmind.com/x?access%5Ftoken=SEC_IDEM_1&page=2]"
    const bracketedUrlOnce = redactLogMessage(bracketedUrl)
    expect(bracketedUrlOnce).toBe(
      "[https://youmind.com/x?access%5Ftoken=[REDACTED]&page=2]"
    )
    expect(redactLogMessage(bracketedUrlOnce)).toBe(bracketedUrlOnce)

    const complexSamples = [
      "request failed: https://youmind.com/x?access%5Ftoken=TEST_SECRET_123&page=2",
      "https://[bad/x?access%5Ftoken=SEC_BAD_HOST&page=2",
      "https://alice:s3cr3t@youmind.com:abc/x?access%5Ftoken=SEC_BAD_PORT&page=2#refresh%5Ftoken=SEC_FRAG_2",
      '{"url": "https://alice:s3cr3t@youmind.com/x?access%5Ftoken=SEC_1&page=2", "cookies": "cf_clearance=CF_2"}',
      "Authorization: Bearer SEC_BEARER\nHost: youmind.com",
    ]

    for (const sample of complexSamples) {
      const logOnce = redactLogMessage(sample)
      expect(redactLogMessage(logOnce), sample).toBe(logOnce)
    }

    for (const urlSample of [
      "https://youmind.com/x?access%5Ftoken=TEST_SECRET_123&page=2",
      "https://youmind.com/auth/cb?redirect=https%3A%2F%2Fx%2Fcb%3Faccess%255Ftoken%3DSEC_NESTED%26page%3D2#id%5Ftoken=SEC_FRAG",
      "https://[bad/x?access%5Ftoken=SEC_BAD_HOST&page=2",
      "https://alice:s3cr3t@youmind.com:abc/x?access%5Ftoken=SEC_BAD_PORT&page=2#refresh%5Ftoken=SEC_FRAG_2",
    ]) {
      const urlOnce = redactUrl(urlSample)
      expect(redactUrl(urlOnce), urlSample).toBe(urlOnce)
    }
  })

  it("is idempotent when redactLogMessage is called twice on JSON header-array fields like set-cookie", () => {
    const jsonHeaderArrayLog =
      '{"set-cookie": ["s1=SEC_S1"], "url": "https://alice:s3cr3t@youmind.com/x?access%5Ftoken=SEC_1&page=2"}'
    const jsonOnce = redactLogMessage(jsonHeaderArrayLog)
    expect(redactLogMessage(jsonOnce)).toBe(jsonOnce)
  })

  it("is idempotent when redactLogMessage is called twice on nested encoded callback URLs", () => {
    const nestedUrl =
      "https://youmind.com/auth/cb?redirect=https%3A%2F%2Fx%2Fcb%3Faccess%255Ftoken%3DSEC_NESTED%26page%3D2#id%5Ftoken=SEC_FRAG"
    const logOnce = redactLogMessage(nestedUrl)
    expect(redactLogMessage(logOnce)).toBe(logOnce)
  })
})

describe("Path safety (isSafePathSegment, isSafeRelativePath, schemas)", () => {
  it("blocks NTFS ADS, forbidden Windows characters, control/bidi/non-ASCII whitespace, dots, slashes, length limits, and reserved Windows device names", () => {
    const unsafeSegments = [
      "asset:payload",
      "file.jpg:Zone.Identifier",
      "C:secret",
      "bad<name",
      "bad>name",
      'bad"name',
      "bad|name",
      "bad?name",
      "bad*name",
      "bad/name",
      "bad\\name",
      "bidi\u202ename.mp4",
      "zwsp\u200bname",
      "bom\ufeffname",
      "nbsp\u00a0name",
      "ideographic\u3000name",
      " leading",
      "trailing ",
      "trailing.",
      ".",
      "..",
      "",
      "a".repeat(256),
      "ă".repeat(130),
      "CON",
      "con.txt",
      "CON .txt",
      "nul.mp4",
      "PRN",
      "AUX",
      "COM1",
      "LPT9",
      "CONIN$",
      "CONOUT$",
      "CLOCK$",
      "COM\u00b9",
      "lpt\u00b2.log",
      "bad\ud800surrogate",
    ]

    for (const segment of unsafeSegments) {
      expect(isSafePathSegment(segment), `expected unsafe: ${segment}`).toBe(
        false
      )
    }

    // All C0 (0x00..0x1f), DEL (0x7f), and C1 (0x80..0x9f) control characters
    for (let code = 0x00; code <= 0x1f; code += 1) {
      expect(isSafePathSegment(`a${String.fromCharCode(code)}b`)).toBe(false)
    }
    for (let code = 0x7f; code <= 0x9f; code += 1) {
      expect(isSafePathSegment(`a${String.fromCharCode(code)}b`)).toBe(false)
    }
  })

  it("accepts safe filenames including Vietnamese spaces and enforces safe runId/stagedRelativePath in schemas", () => {
    expect(isSafePathSegment("Robot Chim Ruồi Có Thể Tháo Rời.mp4")).toBe(true)
    expect(isSafePathSegment("cm3xyz9876543210abc")).toBe(true)
    expect(isSafePathSegment("a".repeat(255))).toBe(true)
    expect(isSafePathSegment("ă".repeat(127))).toBe(true)

    expect(
      isSafeRelativePath("youmind/run_01/Robot Chim Ruồi Có Thể Tháo Rời.mp4")
    ).toBe(true)
    expect(isSafeRelativePath("../escape.mp4")).toBe(false)
    expect(isSafeRelativePath("youmind\\run_01\\file.mp4")).toBe(false)
    expect(isSafeRelativePath("/leading/slash.mp4")).toBe(false)
    expect(isSafeRelativePath("trailing/slash/")).toBe(false)
    expect(isSafeRelativePath("C:secret.mp4")).toBe(false)
    expect(isSafeRelativePath("dir/file.jpg:Zone.Identifier")).toBe(false)

    const validRequest = {
      protocolVersion: PROMPT_PROTOCOL_VERSION,
      source: "youmind" as const,
      mode: "incremental_sync" as const,
      runId: "cm3run_01.valid",
      batchId: "batch-01",
      leaseToken: "lease_token_12345",
      cursor: null,
      limits: { maxPages: 10 },
      stagingDir: "/tmp/staging",
      timeoutSec: 300,
    }
    expect(AdapterRequestSchema.safeParse(validRequest).success).toBe(true)
    expect(
      AdapterRequestSchema.safeParse({ ...validRequest, runId: "CON" }).success
    ).toBe(false)
    expect(
      AdapterRequestSchema.safeParse({ ...validRequest, runId: "../escape" })
        .success
    ).toBe(false)

    const validMedia = {
      mediaKey: "img_0",
      role: "image" as const,
      position: 0,
      remoteUrl: "https://cms-assets.youmind.com/img.png",
      rawRemoteUrl: "https://cms-assets.youmind.com/img.png",
      cdnOriginalUrl: null,
      legacyRelativePath: null,
      stagedRelativePath: "youmind/run_01/Robot Chim Ruồi Có Thể Tháo Rời.mp4",
      expectedMime: "video/mp4",
      bytes: 1024,
      sha256: "a".repeat(64),
      status: "ready" as const,
      mappingConfidence: "exact" as const,
      error: null,
    }
    expect(AdapterMediaItemSchema.safeParse(validMedia).success).toBe(true)
    expect(
      AdapterMediaItemSchema.safeParse({
        ...validMedia,
        stagedRelativePath: "youmind/run_01/file.jpg:Zone.Identifier",
      }).success
    ).toBe(false)
    expect(
      AdapterMediaItemSchema.safeParse({
        ...validMedia,
        stagedRelativePath: "../outside.mp4",
      }).success
    ).toBe(false)
  })
})

describe("Calendar & timezone validation (IsoUtcTimestampSchema & parseSourceTimestamp)", () => {
  it("rejects impossible dates, clocks, and timezone offsets", () => {
    const invalidIsoDates = [
      "2026-99-99T99:99:99Z",
      "2026-02-30T12:00:00Z",
      "2025-02-29T00:00:00Z",
      "2026-04-31T00:00:00Z",
      "2026-00-01T00:00:00Z",
      "2026-01-01T24:00:00Z",
      "2026-01-01T00:00:00+25:99",
      "2026-01-01T00:00:00+14:01",
      "2026-01-01T00:00:00-14:01",
      "2100-02-29T00:00:00Z",
    ]

    for (const raw of invalidIsoDates) {
      expect(IsoUtcTimestampSchema.safeParse(raw).success, raw).toBe(false)
      expect(parseSourceTimestamp(raw), raw).toEqual({
        utcIso: null,
        warning: "INVALID_CALENDAR_DATE",
      })
    }
  })

  it("accepts real leap day and -14:00 / +14:00 offset boundaries", () => {
    const leap = "2024-02-29T12:00:00+07:00"
    expect(IsoUtcTimestampSchema.safeParse(leap).success).toBe(true)
    expect(parseSourceTimestamp(leap)).toEqual({
      utcIso: "2024-02-29T05:00:00.000Z",
      warning: null,
    })

    const minus14 = "2026-06-15T10:00:00-14:00"
    expect(IsoUtcTimestampSchema.safeParse(minus14).success).toBe(true)
    expect(parseSourceTimestamp(minus14)).toEqual({
      utcIso: "2026-06-16T00:00:00.000Z",
      warning: null,
    })

    const plus14 = "2026-06-15T14:00:00+14:00"
    expect(IsoUtcTimestampSchema.safeParse(plus14).success).toBe(true)
    expect(parseSourceTimestamp(plus14)).toEqual({
      utcIso: "2026-06-15T00:00:00.000Z",
      warning: null,
    })
  })

  it("classifies invalid naive/date-only strings as INVALID_CALENDAR_DATE, unknown months as UNPARSEABLE_TIMESTAMP, and valid naive/vi/en dates", () => {
    const invalidCalendarStrings = [
      "2026-02-30T12:00:00",
      "2026-02-30",
      "31 thg 2, 2026",
      "29 thg 2, 2025",
      "Feb 30, 2026",
      "Apr 31, 2026",
    ]

    for (const raw of invalidCalendarStrings) {
      expect(parseSourceTimestamp(raw), raw).toEqual({
        utcIso: null,
        warning: "INVALID_CALENDAR_DATE",
      })
    }

    expect(parseSourceTimestamp("Foo 10, 2026")).toEqual({
      utcIso: null,
      warning: "UNPARSEABLE_TIMESTAMP",
    })
    expect(parseSourceTimestamp("not-a-date")).toEqual({
      utcIso: null,
      warning: "UNPARSEABLE_TIMESTAMP",
    })
    expect(parseSourceTimestamp("")).toEqual({ utcIso: null, warning: null })
    expect(parseSourceTimestamp(null)).toEqual({ utcIso: null, warning: null })

    expect(parseSourceTimestamp("2026-11-11T09:30:00")).toEqual({
      utcIso: null,
      warning: "NAIVE_DATETIME_NO_TIMEZONE",
    })
    expect(parseSourceTimestamp("2026-11-11")).toEqual({
      utcIso: null,
      warning: "DATE_ONLY_NO_TIMEZONE",
    })
    expect(parseSourceTimestamp("19 thg 8, 2026")).toEqual({
      utcIso: null,
      warning: "DATE_ONLY_NO_TIMEZONE",
    })
    expect(parseSourceTimestamp("May 3, 2026")).toEqual({
      utcIso: null,
      warning: "DATE_ONLY_NO_TIMEZONE",
    })
    expect(parseSourceTimestamp("August 19, 2026")).toEqual({
      utcIso: null,
      warning: "DATE_ONLY_NO_TIMEZONE",
    })
  })
})

describe("Deterministic contentHash & hash-vectors.json parity", () => {
  it("matches expectedSha256 for all 12 vectors in crawlers/hash-vectors.json", () => {
    expect(HASH_VECTORS.vectors).toHaveLength(12)
    expect(ES_TRIM_CODEPOINTS).toHaveLength(
      HASH_VECTORS.esTrimCodepoints.length
    )

    for (const vector of HASH_VECTORS.vectors) {
      expect(computeContentHash(vector.input), vector.id).toBe(
        vector.expectedSha256
      )
    }
  })

  it("satisfies vector equivalence and inequality invariants", () => {
    const byId = new Map(HASH_VECTORS.vectors.map((v) => [v.id, v]))

    const hashOf = (id: string): string => {
      const entry = byId.get(id)
      if (!entry) throw new Error(`Missing test vector: ${id}`)
      return computeContentHash(entry.input)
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
  })

  it("sorts strings by Unicode scalar code point rather than UTF-16 code units", () => {
    // U+FF00 (65280) < U+1F680 (128640), even though UTF-16 puts 0xD83D before 0xFF00
    expect(compareCodePoints("\uff00marker", "\ud83d\ude80launch")).toBe(-1)
    expect(compareCodePoints("\ud83d\ude80launch", "\uff00marker")).toBe(1)

    const vec03 = HASH_VECTORS.vectors.find(
      (v) => v.id === "vec_03_unicode_emoji_astral_sort"
    )
    expect(vec03).toBeDefined()
    const payload = computeContentHashPayload(vec03!.input)
    expect(payload.tags).toEqual([
      "alpha",
      "\u2764\ufe0f",
      "\uff00marker",
      "\ud83d\ude80launch",
    ])
  })

  it("preserves \\u001fFILE:...\\u001e delimiters, leading/trailing promptText spaces, and rejects lone UTF-16 surrogates", () => {
    const vec05 = HASH_VECTORS.vectors.find(
      (v) => v.id === "vec_05_skill_delimiter"
    )
    expect(vec05).toBeDefined()
    const skillPayload = computeContentHashPayload(vec05!.input)
    expect(
      skillPayload.promptText.startsWith("\u001fFILE:SKILL.md\u001e")
    ).toBe(true)

    const withDelims = computeContentHash({
      promptText: "\u001fFILE:SKILL.md\u001ehello\u001f",
      normalizedType: "skill",
    })
    const withoutDelims = computeContentHash({
      promptText: "FILE:SKILL.md\u001ehello",
      normalizedType: "skill",
    })
    expect(withDelims).not.toBe(withoutDelims)

    const withSpaces = computeContentHash({
      promptText: "  hello world \n",
      normalizedType: "text",
    })
    const withoutSpaces = computeContentHash({
      promptText: "hello world",
      normalizedType: "text",
    })
    expect(withSpaces).not.toBe(withoutSpaces)

    expect(() =>
      computeContentHash({
        promptText: "broken \ud800 surrogate",
        normalizedType: "text",
      })
    ).toThrow("LONE_SURROGATE_IN_promptText")

    expect(() =>
      computeContentHash({
        promptText: "valid",
        title: "broken \udfff title",
        normalizedType: "text",
      })
    ).toThrow("LONE_SURROGATE_IN_title")

    expect(() => canonicalJsonStringify("broken \ud800")).toThrow(
      "LONE_SURROGATE_IN_canonicalJsonStringify"
    )
  })
})

describe("Frame & media helpers", () => {
  it("validates all AdapterOutputFrameSchema variants and rejects invalid frames", () => {
    const base = {
      protocolVersion: PROMPT_PROTOCOL_VERSION,
      source: "youmind" as const,
      runId: "run_01",
      emittedAt: "2026-11-11T04:00:00.000Z",
    }

    const itemFrame = {
      ...base,
      type: "item" as const,
      item: buildBasePromptItem(),
    }
    const progressFrame = {
      ...base,
      type: "progress" as const,
      phase: "extraction" as const,
      counters: {
        discovered: 10,
        processed: 8,
        created: 5,
        updated: 2,
        unchanged: 1,
        needsReview: 0,
        mediaReady: 7,
        mediaPending: 1,
        mediaMissing: 0,
        mediaFailed: 0,
        errors: 0,
        restricted: 0,
      },
      message: "Extracted page 1",
    }
    const checkpointFrame = {
      ...base,
      type: "checkpoint" as const,
      phase: "discovery" as const,
      cursor: { page: 2 },
      canAdvanceCursor: true,
      coverageNote: "Completed page 1",
    }
    const errorFrame = {
      ...base,
      type: "error" as const,
      code: "HTTP_429_RATE_LIMITED" as const,
      retryable: true,
      requiresUserAction: false,
      phase: "media" as const,
      targetUrl: "https://cms-assets.youmind.com/item.png",
      httpStatus: 429,
      retryAfterSec: 30,
      message: "Rate limited",
    }

    expect(AdapterOutputFrameSchema.safeParse(itemFrame).success).toBe(true)
    expect(AdapterOutputFrameSchema.safeParse(progressFrame).success).toBe(true)
    expect(AdapterOutputFrameSchema.safeParse(checkpointFrame).success).toBe(
      true
    )
    expect(AdapterOutputFrameSchema.safeParse(errorFrame).success).toBe(true)

    expect(
      AdapterOutputFrameSchema.safeParse({
        ...progressFrame,
        emittedAt: "2026-02-30T00:00:00Z",
      }).success
    ).toBe(false)
    expect(
      AdapterOutputFrameSchema.safeParse({
        ...checkpointFrame,
        type: "unknown_frame",
      }).success
    ).toBe(false)
  })

  it("enforces HTTPS + source host allowlists in isAllowedMediaUrl", () => {
    expect(
      isAllowedMediaUrl("meigen", "https://images.meigen.ai/sample.png")
    ).toBe(true)
    expect(
      isAllowedMediaUrl("prompthero", "https://cdn.prompthero.com/sample.jpg")
    ).toBe(true)
    expect(
      isAllowedMediaUrl(
        "prompts-chat",
        "https://prompts-chat-space.fra1.digitaloceanspaces.com/a.png"
      )
    ).toBe(true)
    expect(
      isAllowedMediaUrl("youmind", "https://cms-assets.youmind.com/a.webp")
    ).toBe(true)

    expect(
      isAllowedMediaUrl("youmind", "http://cms-assets.youmind.com/a.webp")
    ).toBe(false)
    expect(
      isAllowedMediaUrl(
        "youmind",
        "https://user:pass@cms-assets.youmind.com/a.webp"
      )
    ).toBe(false)
    expect(
      isAllowedMediaUrl("meigen", "https://cms-assets.youmind.com/a.webp")
    ).toBe(false)
    expect(isAllowedMediaUrl("youmind", "https://127.0.0.1/a.webp")).toBe(false)
    expect(isAllowedMediaUrl("youmind", "not-a-url")).toBe(false)
  })

  it("resolves YouMind /cdn-cgi/image URLs and extracts allowlisted origin URLs", () => {
    expect(
      resolveYouMindImageUrl(
        "/cdn-cgi/image/width=800,format=auto/https://cms-assets.youmind.com/media/p1.png"
      )
    ).toEqual({
      resolvedUrl:
        "https://youmind.com/cdn-cgi/image/width=800,format=auto/https://cms-assets.youmind.com/media/p1.png",
      cdnOriginalUrl: "https://cms-assets.youmind.com/media/p1.png",
      error: null,
    })

    expect(
      resolveYouMindImageUrl(
        "/cdn-cgi/image/width=800/https%3A%2F%2Fcms-assets.youmind.com%2Fmedia%2Fp2.png"
      )
    ).toEqual({
      resolvedUrl:
        "https://youmind.com/cdn-cgi/image/width=800/https%3A%2F%2Fcms-assets.youmind.com%2Fmedia%2Fp2.png",
      cdnOriginalUrl: "https://cms-assets.youmind.com/media/p2.png",
      error: null,
    })

    expect(
      resolveYouMindImageUrl(
        "/cdn-cgi/image/width=800/https://evil.example/ssrf.png"
      )
    ).toEqual({
      resolvedUrl:
        "https://youmind.com/cdn-cgi/image/width=800/https://evil.example/ssrf.png",
      cdnOriginalUrl: null,
      error: null,
    })

    expect(resolveYouMindImageUrl("http://youmind.com/img.png")).toEqual({
      resolvedUrl: null,
      cdnOriginalUrl: null,
      error: "NON_HTTPS_URL",
    })
    expect(resolveYouMindImageUrl("not a valid url")).toEqual({
      resolvedUrl: null,
      cdnOriginalUrl: null,
      error: "INVALID_URL",
    })
    expect(resolveYouMindImageUrl(null)).toEqual({
      resolvedUrl: null,
      cdnOriginalUrl: null,
      error: null,
    })
  })

  it("normalizes model aliases and prompt types deterministically", () => {
    expect(normalizeModelAlias("Nano Banana Pro")).toBe("nano-banana-pro")
    expect(normalizeModelAlias("  nanobanana ")).toBe("nano-banana")
    expect(normalizeModelAlias("DALL·E")).toBe("dall-e")
    expect(normalizeModelAlias("Seedance 2.0")).toBe("seedance-2.0")
    expect(normalizeModelAlias("Veo 3.1")).toBe("veo-3.1")
    expect(normalizeModelAlias("mistoon_sapphire")).toBe("mistoon-sapphire")
    expect(normalizeModelAlias("other")).toBeNull()
    expect(normalizeModelAlias("unknown")).toBeNull()
    expect(normalizeModelAlias("AI Video")).toBeNull()
    expect(normalizeModelAlias("   ")).toBeNull()
    expect(normalizeModelAlias(null)).toBeNull()
    expect(normalizeModelAlias("unlisted-custom-model")).toBeNull()

    expect(normalizePromptType("image")).toBe("image")
    expect(normalizePromptType(" VIDEO ")).toBe("video")
    expect(normalizePromptType("Skill")).toBe("skill")
    expect(normalizePromptType("Structured")).toBe("structured")
    expect(normalizePromptType("taste")).toBe("taste")
    expect(normalizePromptType("unknown_kind")).toBe("other")
    expect(normalizePromptType(null)).toBe("other")
    expect(normalizePromptType("")).toBe("other")
  })
})
