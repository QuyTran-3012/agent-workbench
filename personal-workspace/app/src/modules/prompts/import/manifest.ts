import "server-only"

import { createHash, randomUUID } from "node:crypto"
import * as fs from "node:fs"
import * as path from "node:path"

import {
  canonicalJsonStringify,
  compareCodePoints,
  computeSourceIdentity,
  isSafePathSegment,
  PromptSourceKeySchema,
  type PromptSourceKey,
} from "../contracts"
import {
  detectMimeTypeFromPath,
  getPromptLegacyRoot,
} from "./storage-interop"
import type {
  ImportDryRunResult,
  LegacyImportItemManifest,
  LegacyImportManifest,
  LegacyImportMediaCandidate,
  LegacyImportPreviewDTO,
} from "./types"

export type { LegacyImportPreviewDTO }

const MEDIA_EXTENSIONS = new Set([
  ".jpg",
  ".jpeg",
  ".png",
  ".webp",
  ".gif",
  ".mp4",
  ".webm",
  ".mov",
])

function isMediaFile(fileName: string): boolean {
  const ext = path.extname(fileName).toLowerCase()
  return MEDIA_EXTENSIONS.has(ext)
}

function normalizePathSlashes(p: string): string {
  return p.replace(/\\/g, "/")
}

function resolveRuntimeDefaultRoot(segments: readonly string[]): string {
  // Join segments via reduce rather than a single path literal so Next.js Turbopack
  // does not statically treat external directories as bundleable DirAssetReferences.
  const combined = segments.reduce((acc, part) => `${acc}/${part}`)
  return path.resolve(/* turbopackIgnore: true */ combined)
}

export function resolvePersistedManifestsRoot(customRoot?: string): string {
  const custom = customRoot?.trim()
  if (custom) {
    return path.resolve(/* turbopackIgnore: true */ custom)
  }
  const envDataRoot = process.env.PROMPT_CRAWL_DATA_ROOT?.trim()
  const baseDataRoot = envDataRoot
    ? path.resolve(/* turbopackIgnore: true */ envDataRoot)
    : resolveRuntimeDefaultRoot([
        process.env.CLAUDE_STORAGE_LOCAL?.trim() || "D:/claude-storage-local",
        "crawling-data",
      ])
  return path.join(/* turbopackIgnore: true */ baseDataRoot, "manifests", "persisted")
}

function walkFilesRecursively(dirAbs: string): string[] {
  const results: string[] = []
  if (!fs.existsSync(/* turbopackIgnore: true */ dirAbs)) return results

  function traverse(current: string) {
    let entries: fs.Dirent[]
    try {
      entries = fs.readdirSync(/* turbopackIgnore: true */ current, {
        withFileTypes: true,
      })
    } catch {
      return
    }
    for (const entry of entries) {
      const full = path.join(/* turbopackIgnore: true */ current, entry.name)
      if (entry.isDirectory()) {
        traverse(full)
      } else if (entry.isFile()) {
        results.push(full)
      }
    }
  }

  traverse(dirAbs)
  return results
}

function findSourceDataFile(
  legacyRoot: string,
  sourceKey: PromptSourceKey
): { jsonPath: string; sourceDir: string } {
  const root = path.resolve(/* turbopackIgnore: true */ legacyRoot)

  let folderName = ""
  let primarySubpath = ""

  switch (sourceKey) {
    case "meigen":
      folderName = "meigen-prompts"
      primarySubpath = path.join("exports", "all_prompts.json")
      break
    case "prompthero":
      folderName = "prompthero-video"
      primarySubpath = path.join("exports", "all_prompts.json")
      break
    case "prompts-chat":
      folderName = "prompts-chat"
      primarySubpath = path.join("exports", "all_prompts.json")
      break
    case "youmind":
      folderName = "youmind-prompts"
      primarySubpath = path.join("data", "all_prompts.json")
      break
  }

  // 1. Check under <legacyRoot>/<folderName>/<primarySubpath>
  const cand1 = path.join(/*turbopackIgnore: true*/ root, folderName, primarySubpath)
  if (fs.existsSync(/*turbopackIgnore: true*/ cand1)) {
    return {
      jsonPath: cand1,
      sourceDir: path.join(/*turbopackIgnore: true*/ root, folderName),
    }
  }

  // 2. Check if legacyRoot IS already <folderName>
  const cand2 = path.join(/*turbopackIgnore: true*/ root, primarySubpath)
  if (fs.existsSync(/*turbopackIgnore: true*/ cand2)) {
    return { jsonPath: cand2, sourceDir: root }
  }

  // 3. Fallbacks
  const baseFolderDir = path.join(/*turbopackIgnore: true*/ root, folderName)
  const fallbacks = [
    path.join(/*turbopackIgnore: true*/ baseFolderDir, "all_prompts.json"),
    path.join(/*turbopackIgnore: true*/ baseFolderDir, "data", "all_prompts.json"),
    path.join(/*turbopackIgnore: true*/ baseFolderDir, "exports", "all_prompts.json"),
    path.join(/*turbopackIgnore: true*/ root, "all_prompts.json"),
  ]
  for (const fb of fallbacks) {
    if (fs.existsSync(/*turbopackIgnore: true*/ fb)) {
      const sDir = fb.startsWith(baseFolderDir) ? baseFolderDir : root
      return { jsonPath: fb, sourceDir: sDir }
    }
  }

  throw new Error(
    `SOURCE_JSON_NOT_FOUND: Could not locate legacy data file for ${sourceKey} in ${legacyRoot}`
  )
}

export function computeManifestSha256(
  items: LegacyImportItemManifest[]
): string {
  const sortedItems = [...items].sort((a, b) =>
    compareCodePoints(a.sourceIdentity, b.sourceIdentity)
  )

  const canonicalItems = sortedItems.map((item) => ({
    sourceKey: item.sourceKey,
    sourceIdentity: item.sourceIdentity,
    legacyId: item.legacyId,
    canonicalUrl: item.canonicalUrl,
    title: item.title,
    promptText: item.promptText,
    sourceType: item.sourceType,
    media: item.media.map((m) => ({
      role: m.role,
      sourceRelativePath: m.sourceRelativePath,
      remoteUrl: m.remoteUrl,
      expectedMime: m.expectedMime,
      bytes: m.bytes,
      status: m.status,
    })),
  }))

  const canonicalJson = canonicalJsonStringify(canonicalItems)
  return createHash("sha256").update(canonicalJson, "utf8").digest("hex").toLowerCase()
}

export function verifyManifestIntegrity(
  manifest: LegacyImportManifest,
  currentSnapshotHash: string
): boolean {
  if (manifest.sourceSnapshotHash.toLowerCase() !== currentSnapshotHash.toLowerCase()) {
    return false
  }
  const computedSha256 = computeManifestSha256(manifest.items)
  return manifest.manifestSha256.toLowerCase() === computedSha256.toLowerCase()
}

// -------------------------------------------------------------------------
// Folder Indexing & Source Specific Parsers (O(N) cached lookups)
// -------------------------------------------------------------------------

interface FolderIndex {
  entriesSet: Set<string>
  bySuffixToken: Map<string, string[]>
  allEntries: string[]
}

function buildFolderIndex(dirAbs: string): FolderIndex {
  const entriesSet = new Set<string>()
  const bySuffixToken = new Map<string, string[]>()
  const allEntries: string[] = []

  if (!fs.existsSync(/*turbopackIgnore: true*/ dirAbs)) {
    return { entriesSet, bySuffixToken, allEntries }
  }

  let entries: string[] = []
  try {
    entries = fs.readdirSync(/*turbopackIgnore: true*/ dirAbs)
  } catch {
    return { entriesSet, bySuffixToken, allEntries }
  }

  for (const folder of entries) {
    entriesSet.add(folder)
    allEntries.push(folder)

    // Index trailing token after "-" or "_" for O(1) ID lookup
    const dashIdx = folder.lastIndexOf("-")
    if (dashIdx >= 0 && dashIdx < folder.length - 1) {
      const token = folder.slice(dashIdx + 1).toLowerCase()
      const arr = bySuffixToken.get(token)
      if (arr) {
        arr.push(folder)
      } else {
        bySuffixToken.set(token, [folder])
      }
    }
    const underIdx = folder.lastIndexOf("_")
    if (underIdx >= 0 && underIdx < folder.length - 1) {
      const token = folder.slice(underIdx + 1).toLowerCase()
      if (!folder.includes("-") || underIdx > dashIdx) {
        const arr = bySuffixToken.get(token)
        if (arr && !arr.includes(folder)) {
          arr.push(folder)
        } else if (!arr) {
          bySuffixToken.set(token, [folder])
        }
      }
    }
  }

  return { entriesSet, bySuffixToken, allEntries }
}

function resolveCandidateFolders(
  index: FolderIndex,
  rawId: string,
  extraExactCandidates: (string | null | undefined)[]
): string[] {
  const matched = new Set<string>()

  if (rawId && index.entriesSet.has(rawId)) {
    matched.add(rawId)
  }

  for (const cand of extraExactCandidates) {
    if (cand && index.entriesSet.has(cand)) {
      matched.add(cand)
    }
  }

  if (rawId) {
    const tokenMatches = index.bySuffixToken.get(rawId.toLowerCase())
    if (tokenMatches) {
      for (const f of tokenMatches) {
        if (
          f === rawId ||
          f.endsWith(`-${rawId}`) ||
          f.endsWith(`_${rawId}`) ||
          f.toLowerCase().endsWith(`-${rawId.toLowerCase()}`)
        ) {
          matched.add(f)
        }
      }
    }

    // Community UUID / prefixed ID substring fallback only when nothing matched yet
    if (matched.size === 0 && rawId.includes("community_")) {
      for (const f of index.allEntries) {
        if (f.includes(rawId)) {
          matched.add(f)
        }
      }
    }
  }

  return Array.from(matched)
}

function statExistingFile(
  folderAbs: string,
  fileName: string
): { fullPath: string; size: number } | null {
  if (!fileName || fileName.includes("..") || fileName.includes("/") || fileName.includes("\\")) {
    return null
  }
  const fullPath = path.join(/*turbopackIgnore: true*/ folderAbs, fileName)
  if (!fs.existsSync(/*turbopackIgnore: true*/ fullPath)) {
    return null
  }
  try {
    const stat = fs.statSync(/*turbopackIgnore: true*/ fullPath)
    return stat.isFile() ? { fullPath, size: stat.size } : null
  } catch {
    return null
  }
}

function parseMeigenRecord(
  rec: Record<string, unknown>,
  legacyRoot: string,
  sourceDir: string,
  folderIndices: { image: FolderIndex; video: FolderIndex }
): LegacyImportItemManifest {
  const rawId = String(rec.id ?? "").trim()
  const slug = typeof rec.slug === "string" ? rec.slug : null
  const sourceIdentity = rawId
  const canonicalUrl =
    typeof rec.source_url === "string" && rec.source_url.startsWith("http")
      ? rec.source_url
      : `https://www.meigen.ai/prompt/${rawId}`

  const title = typeof rec.title === "string" ? rec.title : null
  const originalTitle = typeof rec.original_title === "string" ? rec.original_title : null
  const titleGenerated = Boolean(rec.title_generated)
  const promptText = typeof rec.prompt_text === "string" ? rec.prompt_text : ""
  const sourceType = typeof rec.prompt_type === "string" ? rec.prompt_type : "image"
  const isVideo = sourceType.toLowerCase() === "video"

  const mediaCandidates: LegacyImportMediaCandidate[] = []

  const promptDirCategory = isVideo ? "video" : "image"
  const searchDir = path.join(/*turbopackIgnore: true*/ sourceDir, "prompts", promptDirCategory)
  const index = isVideo ? folderIndices.video : folderIndices.image

  // MeiGen crawler truncated folder names as `${slug}-${id}`[:60]
  const trunc60 = slug !== null ? `${slug}-${rawId}`.slice(0, 60) : null
  const matchingFolders = resolveCandidateFolders(index, rawId, [trunc60])

  const isAmbiguous = matchingFolders.length > 1

  if (isAmbiguous) {
    mediaCandidates.push({
      role: isVideo ? "video" : "image",
      sourceRelativePath: null,
      remoteUrl: null,
      expectedMime: isVideo ? "video/mp4" : "image/jpeg",
      bytes: null,
      status: "ambiguous",
      mappingConfidence: "ambiguous",
      reason: `Ambiguous match: multiple directories found (${matchingFolders.join(", ")})`,
    })
  } else if (matchingFolders.length === 1) {
    const matchedFolder = matchingFolders[0]!
    const folderAbs = path.join(/*turbopackIgnore: true*/ searchDir, matchedFolder)
    const remoteImages = Array.isArray(rec.images) ? rec.images.map(String) : []
    const remoteVideos = Array.isArray(rec.videos) ? rec.videos.map(String) : []
    const localImages = Array.isArray(rec.local_images) ? rec.local_images.map(String) : []
    const localVideos = Array.isArray(rec.local_videos) ? rec.local_videos.map(String) : []

    if (isVideo) {
      // 1. Videos (explicit local_videos array -> video.mp4 -> any .mp4/.webm in folder)
      const videoFilesToTry = [...localVideos]
      if (videoFilesToTry.length === 0) {
        videoFilesToTry.push("video.mp4")
        try {
          for (const f of fs.readdirSync(/*turbopackIgnore: true*/ folderAbs)) {
            const lower = f.toLowerCase()
            if ((lower.endsWith(".mp4") || lower.endsWith(".webm")) && f !== "video.mp4") {
              videoFilesToTry.push(f)
            }
          }
        } catch {}
      }

      let vidPos = 0
      for (const vf of videoFilesToTry) {
        const hit = statExistingFile(folderAbs, vf)
        if (hit) {
          const rel = normalizePathSlashes(path.relative(legacyRoot, hit.fullPath))
          mediaCandidates.push({
            role: "video",
            sourceRelativePath: rel,
            remoteUrl: remoteVideos[vidPos] ?? remoteVideos[0] ?? null,
            expectedMime: detectMimeTypeFromPath(vf, "video/mp4"),
            bytes: hit.size,
            status: "found",
            position: vidPos,
            mediaKey: `${sourceIdentity}:video:${vidPos}`,
            mappingConfidence: "exact",
          })
          vidPos++
        }
      }

      // 2. Thumbnails (local_images -> thumbnail.{jpg,jpeg,png,webp})
      const thumbCandidates = localImages.length > 0
        ? localImages
        : ["thumbnail.jpg", "thumbnail.webp", "thumbnail.png", "thumbnail.jpeg"]
      let thumbPos = 0
      for (const tf of thumbCandidates) {
        const hit = statExistingFile(folderAbs, tf)
        if (hit) {
          const rel = normalizePathSlashes(path.relative(legacyRoot, hit.fullPath))
          mediaCandidates.push({
            role: "thumbnail",
            sourceRelativePath: rel,
            remoteUrl: remoteImages[thumbPos] ?? null,
            expectedMime: detectMimeTypeFromPath(tf, "image/jpeg"),
            bytes: hit.size,
            status: "found",
            position: mediaCandidates.length,
            mediaKey: `${sourceIdentity}:thumb:${thumbPos}`,
            mappingConfidence: "exact",
          })
          thumbPos++
        }
      }
    } else {
      // Image prompt
      if (localImages.length > 0) {
        localImages.forEach((fname, idx) => {
          const hit = statExistingFile(folderAbs, fname)
          if (hit) {
            const rel = normalizePathSlashes(path.relative(legacyRoot, hit.fullPath))
            mediaCandidates.push({
              role: "image",
              sourceRelativePath: rel,
              remoteUrl: remoteImages[idx] ?? null,
              expectedMime: detectMimeTypeFromPath(fname, "image/jpeg"),
              bytes: hit.size,
              status: "found",
              position: idx,
              mediaKey: `${sourceIdentity}:image:${idx}`,
              mappingConfidence: "exact",
            })
          }
        })
      } else {
        // Fallback probing image_01..08 across supported extensions
        let pos = 0
        for (let i = 1; i <= 8; i++) {
          const stem = `image_${String(i).padStart(2, "0")}`
          for (const ext of [".jpg", ".jpeg", ".png", ".webp"]) {
            const fname = `${stem}${ext}`
            const hit = statExistingFile(folderAbs, fname)
            if (hit) {
              const rel = normalizePathSlashes(path.relative(legacyRoot, hit.fullPath))
              mediaCandidates.push({
                role: "image",
                sourceRelativePath: rel,
                remoteUrl: remoteImages[pos] ?? null,
                expectedMime: detectMimeTypeFromPath(fname, "image/jpeg"),
                bytes: hit.size,
                status: "found",
                position: pos,
                mediaKey: `${sourceIdentity}:image:${pos}`,
                mappingConfidence: "exact",
              })
              pos++
              break
            }
          }
        }
      }
    }
  }

  // Missing fallback for remote URLs without local files
  if (mediaCandidates.length === 0) {
    if (isVideo) {
      if (Array.isArray(rec.videos) && rec.videos.length > 0) {
        mediaCandidates.push({
          role: "video",
          sourceRelativePath: null,
          remoteUrl: String(rec.videos[0]),
          expectedMime: "video/mp4",
          bytes: null,
          status: "missing",
          position: 0,
          mediaKey: `${sourceIdentity}:video:0`,
          mappingConfidence: "exact",
        })
      }
      if (Array.isArray(rec.images) && rec.images.length > 0) {
        mediaCandidates.push({
          role: "thumbnail",
          sourceRelativePath: null,
          remoteUrl: String(rec.images[0]),
          expectedMime: detectMimeTypeFromPath(String(rec.images[0]), "image/jpeg"),
          bytes: null,
          status: "missing",
          position: mediaCandidates.length,
          mediaKey: `${sourceIdentity}:thumb:0`,
          mappingConfidence: "exact",
        })
      }
    } else if (Array.isArray(rec.images) && rec.images.length > 0) {
      rec.images.forEach((url, idx) => {
        mediaCandidates.push({
          role: "image",
          sourceRelativePath: null,
          remoteUrl: String(url),
          expectedMime: detectMimeTypeFromPath(String(url), "image/jpeg"),
          bytes: null,
          status: "missing",
          position: idx,
          mediaKey: `${sourceIdentity}:image:${idx}`,
          mappingConfidence: "exact",
        })
      })
    }
  }

  return {
    sourceKey: "meigen",
    legacyId: rawId,
    sourceIdentity,
    canonicalUrl,
    title,
    originalTitle,
    titleGenerated,
    promptText,
    sourceType,
    sourceModel: typeof rec.ai_model === "string" ? rec.ai_model : null,
    sourceModels: typeof rec.ai_model === "string" ? [rec.ai_model] : [],
    categories: typeof rec.category === "string" ? [rec.category] : [],
    tags: Array.isArray(rec.tags) ? rec.tags.map(String) : [],
    authorName: typeof rec.creator === "string" ? rec.creator : null,
    authorUrl: typeof rec.creator_url === "string" ? rec.creator_url : null,
    originalPostUrl: typeof rec.original_post_url === "string" ? rec.original_post_url : null,
    scrapedAtRaw: typeof rec.scraped_at === "string" ? rec.scraped_at : null,
    sourceCreatedAtRaw: typeof rec.created_at === "string" ? rec.created_at : null,
    media: mediaCandidates,
    rawMetadata: rec,
  }
}

function parsePromptheroRecord(
  rec: Record<string, unknown>,
  legacyRoot: string,
  sourceDir: string,
  promptsIndex: FolderIndex
): LegacyImportItemManifest {
  const rawId = String(rec.id ?? "").trim()
  const hexId = rawId.replace(/^ph_/, "").toLowerCase()
  const sourceIdentity = hexId
  const canonicalUrl =
    typeof rec.source_url === "string" && rec.source_url.startsWith("http")
      ? rec.source_url
      : `https://prompthero.com/prompt/${hexId}`

  const title = typeof rec.title === "string" ? rec.title : null
  const originalTitle = typeof rec.original_title === "string" ? rec.original_title : null
  const titleGenerated = Boolean(rec.title_generated)
  const promptText = typeof rec.prompt_text === "string" ? rec.prompt_text : ""
  const sourceType = typeof rec.prompt_type === "string" ? rec.prompt_type : "video"
  const slug = typeof rec.slug === "string" ? rec.slug : null

  const mediaCandidates: LegacyImportMediaCandidate[] = []

  const searchDir = path.join(/*turbopackIgnore: true*/ sourceDir, "prompts")
  const matchingFolders = resolveCandidateFolders(promptsIndex, hexId, [slug, rawId])

  const isAmbiguous = matchingFolders.length > 1

  if (isAmbiguous) {
    mediaCandidates.push({
      role: "video",
      sourceRelativePath: null,
      remoteUrl: null,
      expectedMime: "video/mp4",
      bytes: null,
      status: "ambiguous",
      mappingConfidence: "ambiguous",
      reason: `Ambiguous match: multiple directories found (${matchingFolders.join(", ")})`,
    })
  } else if (matchingFolders.length === 1) {
    const matchedFolder = matchingFolders[0]!
    const folderAbs = path.join(/*turbopackIgnore: true*/ searchDir, matchedFolder)
    const remoteUrls = Array.isArray(rec.video_urls) ? rec.video_urls : []
    const localVideos = Array.isArray(rec.local_videos) ? rec.local_videos.map(String) : []

    if (localVideos.length > 0) {
      localVideos.forEach((vidName, idx) => {
        const hit = statExistingFile(folderAbs, vidName)
        if (hit) {
          const rel = normalizePathSlashes(path.relative(legacyRoot, hit.fullPath))
          const remoteUrl = remoteUrls[idx] ? String(remoteUrls[idx]) : null
          mediaCandidates.push({
            role: "video",
            sourceRelativePath: rel,
            remoteUrl,
            expectedMime: detectMimeTypeFromPath(vidName, "video/mp4"),
            bytes: hit.size,
            status: "found",
            position: idx,
            mediaKey: `${sourceIdentity}:video:${idx}`,
            mappingConfidence: "exact",
          })
        }
      })
    } else {
      for (let i = 1; i <= 10; i++) {
        const vidName = `video_${String(i).padStart(2, "0")}.mp4`
        const hit = statExistingFile(folderAbs, vidName)
        if (hit) {
          const rel = normalizePathSlashes(path.relative(legacyRoot, hit.fullPath))
          const remoteUrl = remoteUrls[i - 1] ? String(remoteUrls[i - 1]) : null
          mediaCandidates.push({
            role: "video",
            sourceRelativePath: rel,
            remoteUrl,
            expectedMime: "video/mp4",
            bytes: hit.size,
            status: "found",
            position: i - 1,
            mediaKey: `${sourceIdentity}:video:${i - 1}`,
            mappingConfidence: "exact",
          })
        }
      }
    }

    // Thumbnail: support explicit local_thumbnail or .jpg/.webp/.png/.jpeg
    const localThumb =
      typeof rec.local_thumbnail === "string" && rec.local_thumbnail.trim().length > 0
        ? rec.local_thumbnail.trim()
        : null
    const thumbCandidates = localThumb
      ? [localThumb]
      : ["thumbnail.jpg", "thumbnail.webp", "thumbnail.jpeg", "thumbnail.png"]

    for (const thumbName of thumbCandidates) {
      const hit = statExistingFile(folderAbs, thumbName)
      if (hit) {
        const rel = normalizePathSlashes(path.relative(legacyRoot, hit.fullPath))
        mediaCandidates.push({
          role: "thumbnail",
          sourceRelativePath: rel,
          remoteUrl: typeof rec.thumbnail_url === "string" ? rec.thumbnail_url : null,
          expectedMime: detectMimeTypeFromPath(thumbName, "image/jpeg"),
          bytes: hit.size,
          status: "found",
          position: mediaCandidates.length,
          mediaKey: `${sourceIdentity}:thumb:0`,
          mappingConfidence: "exact",
        })
        break
      }
    }
  }

  // Missing media if not found locally
  if (mediaCandidates.length === 0) {
    if (Array.isArray(rec.video_urls) && rec.video_urls.length > 0) {
      rec.video_urls.forEach((url, idx) => {
        mediaCandidates.push({
          role: "video",
          sourceRelativePath: null,
          remoteUrl: String(url),
          expectedMime: "video/mp4",
          bytes: null,
          status: "missing",
          position: idx,
          mediaKey: `${sourceIdentity}:video:${idx}`,
          mappingConfidence: "exact",
        })
      })
    }
    if (typeof rec.thumbnail_url === "string" && rec.thumbnail_url.length > 0) {
      mediaCandidates.push({
        role: "thumbnail",
        sourceRelativePath: null,
        remoteUrl: rec.thumbnail_url,
        expectedMime: detectMimeTypeFromPath(rec.thumbnail_url, "image/jpeg"),
        bytes: null,
        status: "missing",
        position: mediaCandidates.length,
        mediaKey: `${sourceIdentity}:thumb:0`,
        mappingConfidence: "exact",
      })
    }
  }

  return {
    sourceKey: "prompthero",
    legacyId: rawId,
    sourceIdentity,
    canonicalUrl,
    title,
    originalTitle,
    titleGenerated,
    promptText,
    sourceType,
    sourceModel: typeof rec.model === "string" ? rec.model : null,
    sourceModels: typeof rec.model === "string" ? [rec.model] : [],
    categories: typeof rec.category === "string" ? [rec.category] : ["Video"],
    tags: Array.isArray(rec.tags) ? rec.tags.map(String) : [],
    scrapedAtRaw: typeof rec.scraped_at === "string" ? rec.scraped_at : null,
    sourceCreatedAtRaw: typeof rec.created_at === "string" ? rec.created_at : null,
    media: mediaCandidates,
    rawMetadata: rec,
  }
}

function parsePromptsChatRecord(
  rec: Record<string, unknown>,
  legacyRoot: string,
  sourceDir: string,
  typeIndices: Map<string, FolderIndex>
): LegacyImportItemManifest {
  const rawId = String(rec.id ?? "").trim()
  const sourceIdentity = rawId
  const canonicalUrl =
    typeof rec.source_url === "string" && rec.source_url.startsWith("http")
      ? rec.source_url
      : `https://prompts.chat/prompts/${rawId}`

  const title = typeof rec.title === "string" ? rec.title : null
  const promptText = typeof rec.prompt_text === "string" ? rec.prompt_text : ""
  const sourceType = typeof rec.prompt_type === "string" ? rec.prompt_type : "text"
  const description = typeof rec.description === "string" ? rec.description : null
  const slug = typeof rec.slug === "string" ? rec.slug : null

  const authorObj = typeof rec.author === "object" && rec.author !== null ? rec.author as Record<string, unknown> : null
  const authorName = authorObj ? (typeof authorObj.name === "string" ? authorObj.name : null) : (typeof rec.author === "string" ? rec.author : null)
  const authorUrl = authorObj && typeof authorObj.profileUrl === "string" ? authorObj.profileUrl : null

  const mediaCandidates: LegacyImportMediaCandidate[] = []

  const rawMediaUrl = typeof rec.media_url === "string" && rec.media_url.trim().length > 0 ? rec.media_url.trim() : null
  const rawImages = Array.isArray(rec.images) ? rec.images : []
  const rawVideos = Array.isArray(rec.videos) ? rec.videos : []
  const localImages = Array.isArray(rec.local_images) ? rec.local_images.map(String) : []
  const localVideos = Array.isArray(rec.local_videos) ? rec.local_videos.map(String) : []
  const imageDownloadStatus =
    typeof rec.image_download_status === "string" ? rec.image_download_status : null

  // Resolve folder in prompts-chat/prompts/<prompt_type_lower>/<slug>-<id>
  const typeKey = sourceType.toLowerCase()
  const typeIndex = typeIndices.get(typeKey)
  let folderAbs: string | null = null
  if (typeIndex) {
    const matched = resolveCandidateFolders(typeIndex, rawId, [
      slug ? `${slug}-${rawId}` : null,
      rawId,
    ])
    if (matched.length === 1) {
      folderAbs = path.join(/*turbopackIgnore: true*/ sourceDir, "prompts", typeKey, matched[0]!)
    }
  }

  // 1. Resolve local videos if folder exists
  if (folderAbs && localVideos.length > 0) {
    localVideos.forEach((vf, idx) => {
      const hit = statExistingFile(folderAbs!, vf)
      if (hit) {
        const rel = normalizePathSlashes(path.relative(legacyRoot, hit.fullPath))
        const remote = rawVideos[idx] ? String(rawVideos[idx]) : rawMediaUrl
        mediaCandidates.push({
          role: "video",
          sourceRelativePath: rel,
          remoteUrl: remote,
          expectedMime: detectMimeTypeFromPath(vf, "video/mp4"),
          bytes: hit.size,
          status: "found",
          position: mediaCandidates.length,
          mediaKey: `${sourceIdentity}:video:${idx}`,
          mappingConfidence: "exact",
        })
      }
    })
  }

  // 2. Resolve local images / derived OpenCV video thumbnails if folder exists
  if (folderAbs && localImages.length > 0) {
    localImages.forEach((imf, idx) => {
      const hit = statExistingFile(folderAbs!, imf)
      if (hit) {
        const rel = normalizePathSlashes(path.relative(legacyRoot, hit.fullPath))
        const isDerivedThumb =
          imageDownloadStatus === "not_available" &&
          rawImages.length === 0 &&
          imf.toLowerCase().startsWith("thumbnail.")
        mediaCandidates.push({
          role: isDerivedThumb ? "derived_thumbnail" : "image",
          sourceRelativePath: rel,
          remoteUrl: isDerivedThumb ? null : (rawImages[idx] ? String(rawImages[idx]) : rawMediaUrl),
          expectedMime: detectMimeTypeFromPath(imf, "image/webp"),
          bytes: hit.size,
          status: "found",
          position: mediaCandidates.length,
          mediaKey: isDerivedThumb ? `${sourceIdentity}:derived_thumb:${idx}` : `${sourceIdentity}:image:${idx}`,
          mappingConfidence: isDerivedThumb ? "derived" : "exact",
        })
      }
    })
  }

  // 3. Fallback to missing remote media if no local files matched
  if (mediaCandidates.length === 0 && (rawMediaUrl || rawImages.length > 0 || rawVideos.length > 0)) {
    if (rawMediaUrl && rawImages.length === 0 && rawVideos.length === 0) {
      const isVidUrl = /\.(mp4|webm|mov)(\?|$)/i.test(rawMediaUrl)
      mediaCandidates.push({
        role: isVidUrl ? "video" : "image",
        sourceRelativePath: null,
        remoteUrl: rawMediaUrl,
        expectedMime: detectMimeTypeFromPath(rawMediaUrl, isVidUrl ? "video/mp4" : "image/jpeg"),
        bytes: null,
        status: "missing",
        position: 0,
        mediaKey: `${sourceIdentity}:media:0`,
      })
    }
    rawImages.forEach((url, i) => {
      mediaCandidates.push({
        role: "image",
        sourceRelativePath: null,
        remoteUrl: String(url),
        expectedMime: detectMimeTypeFromPath(String(url), "image/jpeg"),
        bytes: null,
        status: "missing",
        position: mediaCandidates.length,
        mediaKey: `${sourceIdentity}:image:${i}`,
      })
    })
    rawVideos.forEach((url, i) => {
      mediaCandidates.push({
        role: "video",
        sourceRelativePath: null,
        remoteUrl: String(url),
        expectedMime: "video/mp4",
        bytes: null,
        status: "missing",
        position: mediaCandidates.length,
        mediaKey: `${sourceIdentity}:video:${i}`,
      })
    })
  }

  return {
    sourceKey: "prompts-chat",
    legacyId: rawId,
    sourceIdentity,
    canonicalUrl,
    title,
    promptText,
    sourceType,
    categories: typeof rec.category === "string" ? [rec.category] : [],
    tags: Array.isArray(rec.tags) ? rec.tags.map(String) : [],
    authorName,
    authorUrl,
    description,
    scrapedAtRaw: typeof rec.scraped_at === "string" ? rec.scraped_at : null,
    sourceCreatedAtRaw: typeof rec.created_at === "string" ? rec.created_at : null,
    sourceUpdatedAtRaw: typeof rec.updated_at === "string" ? rec.updated_at : null,
    media: mediaCandidates,
    rawMetadata: rec,
  }
}

function parseYoumindRecord(
  rec: Record<string, unknown>,
  legacyRoot: string,
  sourceDir: string
): LegacyImportItemManifest {
  const rawId = String(rec.id ?? "").trim()
  const rawSourceUrl = typeof rec.source_url === "string" ? rec.source_url.trim() : ""

  let computedId: {
    sourceIdentity: string
    identityKind: string
    identityReviewStatus: string
    canonicalUrl: string
  }

  try {
    if (rawSourceUrl.includes("/prompts-pack/")) {
      computedId = computeSourceIdentity({
        source: "youmind",
        rawId,
        canonicalUrl: rawSourceUrl,
        childKeySource: "legacy_manifest",
        legacyId: rawId,
      })
    } else if (rawSourceUrl.startsWith("http")) {
      computedId = computeSourceIdentity({
        source: "youmind",
        rawId,
        canonicalUrl: rawSourceUrl,
        legacyId: rawId,
      })
    } else {
      computedId = {
        sourceIdentity: `legacy:${rawId}`,
        identityKind: "legacy_fallback",
        identityReviewStatus: "needs_review",
        canonicalUrl: `https://youmind.com/prompt/${rawId}`,
      }
    }
  } catch {
    computedId = {
      sourceIdentity: `legacy:${rawId}`,
      identityKind: "legacy_fallback",
      identityReviewStatus: "needs_review",
      canonicalUrl: rawSourceUrl || `https://youmind.com/prompt/${rawId}`,
    }
  }

  const title = typeof rec.title === "string" ? rec.title : null
  const originalTitle = typeof rec.original_title === "string" ? rec.original_title : null
  const titleGenerated = Boolean(rec.title_generated)
  const promptText = typeof rec.prompt_text === "string" ? rec.prompt_text : ""
  const sourceType = typeof rec.prompt_type === "string" ? rec.prompt_type : "video"

  const mediaCandidates: LegacyImportMediaCandidate[] = []

  // 1. Video files
  if (Array.isArray(rec.video_files) && rec.video_files.length > 0) {
    rec.video_files.forEach((vf, idx) => {
      const relPath = String(vf).trim()
      const hasUnsafeSegment = !relPath || relPath.includes(":")
      const cand1 = path.resolve(/*turbopackIgnore: true*/ legacyRoot, relPath)
      const cand2 = path.resolve(/*turbopackIgnore: true*/ sourceDir, relPath)
      const absCand1 =
        !hasUnsafeSegment && isStrictSubpath(legacyRoot, cand1) ? cand1 : null
      const absCand2 =
        !hasUnsafeSegment && isStrictSubpath(sourceDir, cand2) ? cand2 : null

      let resolvedFile: string | null = null
      if (absCand1 && fs.existsSync(/*turbopackIgnore: true*/ absCand1)) {
        resolvedFile = absCand1
      } else if (absCand2 && fs.existsSync(/*turbopackIgnore: true*/ absCand2)) {
        resolvedFile = absCand2
      }

      if (resolvedFile) {
        const stat = fs.statSync(/*turbopackIgnore: true*/ resolvedFile)
        const rel = normalizePathSlashes(path.relative(legacyRoot, resolvedFile))
        mediaCandidates.push({
          role: "video",
          sourceRelativePath: rel,
          remoteUrl: typeof rec.video_url === "string" ? rec.video_url : null,
          expectedMime: "video/mp4",
          bytes: stat.size,
          status: "found",
          position: idx,
          mediaKey: `${computedId.sourceIdentity}:video:${idx}`,
          mappingConfidence: "exact",
        })
      } else {
        mediaCandidates.push({
          role: "video",
          sourceRelativePath: null,
          remoteUrl: typeof rec.video_url === "string" ? rec.video_url : null,
          expectedMime: "video/mp4",
          bytes: null,
          status: "missing",
          position: idx,
          mediaKey: `${computedId.sourceIdentity}:video:${idx}`,
          mappingConfidence: "exact",
        })
      }
    })
  } else if (typeof rec.video_url === "string" && rec.video_url.length > 0) {
    mediaCandidates.push({
      role: "video",
      sourceRelativePath: null,
      remoteUrl: rec.video_url,
      expectedMime: "video/mp4",
      bytes: null,
      status: "missing",
      position: 0,
      mediaKey: `${computedId.sourceIdentity}:video:0`,
      mappingConfidence: "exact",
    })
  }

  // 2. Image url
  if (typeof rec.image_url === "string" && rec.image_url.length > 0) {
    const rawImg = rec.image_url.trim()
    let remoteUrl = rawImg
    if (rawImg.startsWith("/")) {
      remoteUrl = `https://youmind.com${rawImg}`
    }

    mediaCandidates.push({
      role: "image",
      sourceRelativePath: null,
      remoteUrl,
      rawRemoteUrl: rawImg,
      expectedMime: detectMimeTypeFromPath(remoteUrl, "image/jpeg"),
      bytes: null,
      status: "missing",
      position: mediaCandidates.length,
      mediaKey: `${computedId.sourceIdentity}:image:0`,
      mappingConfidence: "derived",
    })
  }

  return {
    sourceKey: "youmind",
    legacyId: rawId,
    sourceIdentity: computedId.sourceIdentity,
    canonicalUrl: computedId.canonicalUrl,
    title,
    originalTitle,
    titleGenerated,
    promptText,
    sourceType,
    sourceModel: typeof rec.ai_model === "string" ? rec.ai_model : null,
    sourceModels: typeof rec.ai_model === "string" ? [rec.ai_model] : [],
    categories: typeof rec.category === "string" ? [rec.category] : [],
    tags: Array.isArray(rec.tags) ? rec.tags.map(String) : [],
    authorName: typeof rec.author === "string" ? rec.author : null,
    collectionTitle: typeof rec.collection_title === "string" ? rec.collection_title : null,
    scrapedAtRaw: typeof rec.scraped_at === "string" ? rec.scraped_at : null,
    sourceCreatedAtRaw: typeof rec.created_at === "string" ? rec.created_at : null,
    media: mediaCandidates,
    rawMetadata: rec,
  }
}

// -------------------------------------------------------------------------
// Snapshot Hashing & Persisted Immutable Manifest Store
// -------------------------------------------------------------------------

type LegacyMediaSnapshotEntry = {
  normalizedRelPath: string
  size: number
  mtimeMs: number
}

function getCandidateMediaDirs(
  sourceKey: PromptSourceKey,
  sourceDir: string
): string[] {
  switch (sourceKey) {
    case "meigen":
      return [
        path.join(/* turbopackIgnore: true */ sourceDir, "prompts", "image"),
        path.join(/* turbopackIgnore: true */ sourceDir, "prompts", "video"),
      ]
    case "prompthero":
      return [path.join(/* turbopackIgnore: true */ sourceDir, "prompts")]
    case "prompts-chat":
      return [
        path.join(/* turbopackIgnore: true */ sourceDir, "media"),
        path.join(/* turbopackIgnore: true */ sourceDir, "prompts"),
      ]
    case "youmind":
      return [path.join(/* turbopackIgnore: true */ sourceDir, "videos")]
  }
}

function collectSourceMediaFiles(
  legacyRoot: string,
  sourceKey: PromptSourceKey,
  sourceDir: string
): LegacyMediaSnapshotEntry[] {
  const byRelPath = new Map<string, LegacyMediaSnapshotEntry>()
  const candidateMediaDirs = getCandidateMediaDirs(sourceKey, sourceDir)

  for (const cDir of candidateMediaDirs) {
    if (!fs.existsSync(/* turbopackIgnore: true */ cDir)) continue
    const allFiles = walkFilesRecursively(cDir)
    for (const f of allFiles) {
      if (!isMediaFile(f)) continue
      try {
        const stat = fs.statSync(/* turbopackIgnore: true */ f)
        if (!stat.isFile()) continue
        const normalizedRelPath = normalizePathSlashes(
          path.relative(/* turbopackIgnore: true */ legacyRoot, f)
        )
        const key = normalizedRelPath.toLowerCase()
        if (!byRelPath.has(key)) {
          byRelPath.set(key, {
            normalizedRelPath,
            size: stat.size,
            mtimeMs: stat.mtimeMs,
          })
        }
      } catch {
        // Ignore entries removed concurrently during scan
      }
    }
  }

  return Array.from(byRelPath.values()).sort((a, b) =>
    compareCodePoints(a.normalizedRelPath, b.normalizedRelPath)
  )
}

function computeSourceSnapshotHashFromParts(
  sourceKey: PromptSourceKey,
  jsonBuffer: Buffer,
  mediaEntries: readonly LegacyMediaSnapshotEntry[]
): string {
  const jsonSha256 = createHash("sha256")
    .update(jsonBuffer)
    .digest("hex")
    .toLowerCase()

  const hasher = createHash("sha256")
  hasher.update(`sourceKey:${sourceKey}\njsonSha256:${jsonSha256}\n`, "utf8")
  for (const entry of mediaEntries) {
    hasher.update(
      `${entry.normalizedRelPath}\0${entry.size}\0${entry.mtimeMs}\n`,
      "utf8"
    )
  }
  return hasher.digest("hex").toLowerCase()
}

export function computeLegacySourceSnapshotHash(
  sourceKey: PromptSourceKey,
  legacyRoot?: string
): string {
  const validatedSourceKey = PromptSourceKeySchema.parse(sourceKey)
  const resolvedLegacyRoot = path.resolve(
    /* turbopackIgnore: true */ legacyRoot || getPromptLegacyRoot()
  )
  const { jsonPath, sourceDir } = findSourceDataFile(
    resolvedLegacyRoot,
    validatedSourceKey
  )
  const rawBuffer = fs.readFileSync(/* turbopackIgnore: true */ jsonPath)
  const mediaEntries = collectSourceMediaFiles(
    resolvedLegacyRoot,
    validatedSourceKey,
    sourceDir
  )
  return computeSourceSnapshotHashFromParts(
    validatedSourceKey,
    rawBuffer,
    mediaEntries
  )
}

function ensureTrailingSeparator(p: string): string {
  return p.endsWith(path.sep) ? p : p + path.sep
}

function isStrictSubpath(parent: string, child: string): boolean {
  const parentNorm = path.resolve(/* turbopackIgnore: true */ parent)
  const childNorm = path.resolve(/* turbopackIgnore: true */ child)
  const rel = path.relative(parentNorm, childNorm)
  if (!rel || rel.startsWith("..") || path.isAbsolute(rel) || rel === ".") {
    return false
  }
  const parentPrefix = ensureTrailingSeparator(parentNorm)
  if (process.platform === "win32") {
    return childNorm.toLowerCase().startsWith(parentPrefix.toLowerCase())
  }
  return childNorm.startsWith(parentPrefix)
}

function validatePersistedManifestCoords(
  sourceKey: PromptSourceKey,
  manifestId: string
): PromptSourceKey {
  const validatedSourceKey = PromptSourceKeySchema.parse(sourceKey)
  if (
    !isSafePathSegment(validatedSourceKey) ||
    !manifestId ||
    !isSafePathSegment(manifestId) ||
    !isSafePathSegment(`${manifestId}.json`)
  ) {
    throw new Error("PATH_TRAVERSAL_DETECTED: Invalid manifest identifier")
  }
  return validatedSourceKey
}

async function resolvePersistedManifestWritePath(
  sourceKey: PromptSourceKey,
  manifestId: string,
  customRoot?: string
): Promise<string> {
  const validatedSourceKey = validatePersistedManifestCoords(
    sourceKey,
    manifestId
  )
  const rootResolved = resolvePersistedManifestsRoot(customRoot)

  const rootLstat = fs.lstatSync(/* turbopackIgnore: true */ rootResolved, {
    throwIfNoEntry: false,
  })
  if (rootLstat) {
    if (rootLstat.isSymbolicLink() || !rootLstat.isDirectory()) {
      throw new Error("PATH_TRAVERSAL_DETECTED: Invalid manifests root")
    }
  } else {
    await fs.promises.mkdir(/* turbopackIgnore: true */ rootResolved, {
      recursive: true,
    })
  }
  const realRoot = fs.realpathSync(/* turbopackIgnore: true */ rootResolved)

  const sourceDir = path.join(
    /* turbopackIgnore: true */ rootResolved,
    validatedSourceKey
  )
  if (!isStrictSubpath(rootResolved, sourceDir)) {
    throw new Error("PATH_TRAVERSAL_DETECTED: Source directory escapes root")
  }

  const sourceLstat = fs.lstatSync(/* turbopackIgnore: true */ sourceDir, {
    throwIfNoEntry: false,
  })
  if (sourceLstat) {
    if (sourceLstat.isSymbolicLink() || !sourceLstat.isDirectory()) {
      throw new Error(
        "PATH_TRAVERSAL_DETECTED: Symlink or invalid source manifest directory"
      )
    }
  } else {
    await fs.promises.mkdir(/* turbopackIgnore: true */ sourceDir, {
      recursive: true,
    })
  }

  const realSourceDir = fs.realpathSync(/* turbopackIgnore: true */ sourceDir)
  if (!isStrictSubpath(realRoot, realSourceDir)) {
    throw new Error("PATH_TRAVERSAL_DETECTED: Resolved source dir escapes root")
  }

  const targetPath = path.join(
    /* turbopackIgnore: true */ realSourceDir,
    `${manifestId}.json`
  )
  if (!isStrictSubpath(realSourceDir, targetPath)) {
    throw new Error("PATH_TRAVERSAL_DETECTED: Target file escapes source dir")
  }

  const targetLstat = fs.lstatSync(/* turbopackIgnore: true */ targetPath, {
    throwIfNoEntry: false,
  })
  if (targetLstat && (targetLstat.isSymbolicLink() || targetLstat.isDirectory())) {
    throw new Error(
      "PATH_TRAVERSAL_DETECTED: Target manifest path is a symlink or directory"
    )
  }

  return targetPath
}

function resolvePersistedManifestReadPath(
  sourceKey: PromptSourceKey,
  manifestId: string,
  customRoot?: string
): string {
  const validatedSourceKey = validatePersistedManifestCoords(
    sourceKey,
    manifestId
  )
  const rootResolved = resolvePersistedManifestsRoot(customRoot)

  const rootLstat = fs.lstatSync(/* turbopackIgnore: true */ rootResolved, {
    throwIfNoEntry: false,
  })
  if (!rootLstat) {
    throw new Error("LEGACY_MANIFEST_NOT_FOUND")
  }
  if (rootLstat.isSymbolicLink() || !rootLstat.isDirectory()) {
    throw new Error("PATH_TRAVERSAL_DETECTED: Invalid manifests root")
  }
  const realRoot = fs.realpathSync(/* turbopackIgnore: true */ rootResolved)

  const sourceDir = path.join(
    /* turbopackIgnore: true */ rootResolved,
    validatedSourceKey
  )
  if (!isStrictSubpath(rootResolved, sourceDir)) {
    throw new Error("PATH_TRAVERSAL_DETECTED: Source directory escapes root")
  }

  const sourceLstat = fs.lstatSync(/* turbopackIgnore: true */ sourceDir, {
    throwIfNoEntry: false,
  })
  if (!sourceLstat) {
    throw new Error("LEGACY_MANIFEST_NOT_FOUND")
  }
  if (sourceLstat.isSymbolicLink() || !sourceLstat.isDirectory()) {
    throw new Error(
      "PATH_TRAVERSAL_DETECTED: Symlink or invalid source manifest directory"
    )
  }
  const realSourceDir = fs.realpathSync(/* turbopackIgnore: true */ sourceDir)
  if (!isStrictSubpath(realRoot, realSourceDir)) {
    throw new Error("PATH_TRAVERSAL_DETECTED: Resolved source dir escapes root")
  }

  const targetPath = path.join(
    /* turbopackIgnore: true */ sourceDir,
    `${manifestId}.json`
  )
  if (!isStrictSubpath(sourceDir, targetPath)) {
    throw new Error("PATH_TRAVERSAL_DETECTED: Target file escapes source dir")
  }

  const targetLstat = fs.lstatSync(/* turbopackIgnore: true */ targetPath, {
    throwIfNoEntry: false,
  })
  if (!targetLstat) {
    throw new Error("LEGACY_MANIFEST_NOT_FOUND")
  }
  if (targetLstat.isSymbolicLink() || !targetLstat.isFile()) {
    throw new Error(
      "PATH_TRAVERSAL_DETECTED: Symlink or non-file manifest target"
    )
  }
  const realTargetPath = fs.realpathSync(/* turbopackIgnore: true */ targetPath)
  if (
    !isStrictSubpath(realSourceDir, realTargetPath) ||
    !isStrictSubpath(realRoot, realTargetPath)
  ) {
    throw new Error(
      "PATH_TRAVERSAL_DETECTED: Resolved manifest file escapes root"
    )
  }

  return realTargetPath
}

export function toLegacyImportPreviewDTO(
  dryRun: ImportDryRunResult
): LegacyImportPreviewDTO {
  const { manifest, summary } = dryRun

  let validItems = 0
  let needsReview = 0
  let ambiguousItems = 0
  let missingMediaItems = 0

  for (const item of manifest.items) {
    const hasAmbiguous =
      Boolean(item.ambiguous) ||
      item.media.some((m) => m.status === "ambiguous")
    const hasMissing = item.media.some((m) => m.status === "missing")

    if (hasAmbiguous) {
      ambiguousItems++
      needsReview++
    } else if (hasMissing) {
      missingMediaItems++
    } else {
      validItems++
    }
  }

  return {
    manifestId: manifest.manifestId,
    sourceKey: manifest.sourceKey,
    manifestSha256: manifest.manifestSha256,
    sourceSnapshotHash: manifest.sourceSnapshotHash,
    generatedAt: manifest.generatedAt,
    totalItems: manifest.totalItems,
    estimatedBytesToCopy: manifest.estimatedBytesToCopy,
    mediaFoundCount: manifest.mediaFoundCount,
    mediaMissingCount: manifest.mediaMissingCount,
    unreferencedMediaCount: manifest.unreferencedMediaCount,
    summary: {
      totalPrompts: summary.totalPrompts,
      estimatedBytes: summary.estimatedBytes,
      mediaGroups: {
        noMediaNeeded: summary.mediaGroups.noMediaNeeded,
        mediaMissing: summary.mediaGroups.mediaMissing,
        mediaFound: summary.mediaGroups.mediaFound,
        orphanFiles: summary.mediaGroups.orphanFiles,
      },
      reviewBreakdown: {
        validItems,
        needsReview,
        ambiguousItems,
        missingMediaItems,
      },
    },
    sampleUnreferencedFiles: manifest.unreferencedFiles.slice(0, 20),
  }
}

export async function persistLegacyImportManifest(
  dryRun: ImportDryRunResult,
  options?: { manifestsRoot?: string }
): Promise<LegacyImportPreviewDTO> {
  const { manifest } = dryRun
  const targetPath = await resolvePersistedManifestWritePath(
    manifest.sourceKey,
    manifest.manifestId,
    options?.manifestsRoot
  )
  const partPath = `${targetPath}.${randomUUID()}.part`

  try {
    await fs.promises.writeFile(
      /* turbopackIgnore: true */ partPath,
      JSON.stringify(manifest),
      "utf8"
    )
    await fs.promises.rename(
      /* turbopackIgnore: true */ partPath,
      /* turbopackIgnore: true */ targetPath
    )
  } catch (err) {
    try {
      await fs.promises.unlink(/* turbopackIgnore: true */ partPath)
    } catch {
      // Ignore cleanup failure for temporary part file
    }
    throw err
  }

  return toLegacyImportPreviewDTO(dryRun)
}

export async function generateAndPersistLegacyImportPreview(
  sourceKey: PromptSourceKey,
  options?: { legacyRoot?: string; manifestsRoot?: string; sampleLimit?: number }
): Promise<LegacyImportPreviewDTO> {
  const dryRun = await generateLegacyImportManifest(sourceKey, {
    legacyRoot: options?.legacyRoot,
    sampleLimit: options?.sampleLimit,
  })
  return persistLegacyImportManifest(dryRun, {
    manifestsRoot: options?.manifestsRoot,
  })
}

export async function loadVerifiedPersistedLegacyManifest(input: {
  manifestId: string
  sourceKey: PromptSourceKey
  expectedManifestSha256?: string
  expectedSourceSnapshotHash?: string
  legacyRoot?: string
  manifestsRoot?: string
}): Promise<LegacyImportManifest> {
  const targetPath = resolvePersistedManifestReadPath(
    input.sourceKey,
    input.manifestId,
    input.manifestsRoot
  )

  let rawText: string
  try {
    rawText = await fs.promises.readFile(
      /* turbopackIgnore: true */ targetPath,
      "utf8"
    )
  } catch (err: unknown) {
    if ((err as NodeJS.ErrnoException).code === "ENOENT") {
      throw new Error("LEGACY_MANIFEST_NOT_FOUND")
    }
    throw err
  }

  let parsed: unknown
  try {
    parsed = JSON.parse(rawText)
  } catch {
    throw new Error("MANIFEST_TAMPERED_OR_INVALID")
  }

  if (!parsed || typeof parsed !== "object") {
    throw new Error("MANIFEST_TAMPERED_OR_INVALID")
  }

  const loaded = parsed as LegacyImportManifest
  if (
    loaded.manifestId !== input.manifestId ||
    loaded.sourceKey !== input.sourceKey ||
    !Array.isArray(loaded.items) ||
    typeof loaded.manifestSha256 !== "string" ||
    typeof loaded.sourceSnapshotHash !== "string" ||
    typeof loaded.totalItems !== "number" ||
    loaded.totalItems !== loaded.items.length
  ) {
    throw new Error("MANIFEST_TAMPERED_OR_INVALID")
  }

  const computedSha256 = computeManifestSha256(loaded.items)
  if (computedSha256.toLowerCase() !== loaded.manifestSha256.toLowerCase()) {
    throw new Error("MANIFEST_TAMPERED_OR_INVALID")
  }

  if (
    input.expectedManifestSha256 !== undefined &&
    input.expectedManifestSha256.toLowerCase() !==
      loaded.manifestSha256.toLowerCase()
  ) {
    throw new Error("MANIFEST_OUTDATED_PREVIEW_REQUIRED")
  }

  const currentSnapshotHash = computeLegacySourceSnapshotHash(
    input.sourceKey,
    input.legacyRoot
  )
  if (
    currentSnapshotHash.toLowerCase() !==
      loaded.sourceSnapshotHash.toLowerCase() ||
    (input.expectedSourceSnapshotHash !== undefined &&
      input.expectedSourceSnapshotHash.toLowerCase() !==
        loaded.sourceSnapshotHash.toLowerCase())
  ) {
    throw new Error("SOURCE_CHANGED_PREVIEW_REQUIRED")
  }

  return loaded
}

// -------------------------------------------------------------------------
// Main Generator
// -------------------------------------------------------------------------

export async function generateLegacyImportManifest(
  sourceKey: PromptSourceKey,
  options?: { legacyRoot?: string; sampleLimit?: number }
): Promise<ImportDryRunResult> {
  const validatedSourceKey = PromptSourceKeySchema.parse(sourceKey)
  const legacyRoot = path.resolve(
    /* turbopackIgnore: true */ options?.legacyRoot || getPromptLegacyRoot()
  )

  const { jsonPath, sourceDir } = findSourceDataFile(
    legacyRoot,
    validatedSourceKey
  )
  const rawBuffer = fs.readFileSync(/* turbopackIgnore: true */ jsonPath)
  const mediaFileEntries = collectSourceMediaFiles(
    legacyRoot,
    validatedSourceKey,
    sourceDir
  )
  const sourceSnapshotHash = computeSourceSnapshotHashFromParts(
    validatedSourceKey,
    rawBuffer,
    mediaFileEntries
  )

  let rawList: unknown
  try {
    rawList = JSON.parse(rawBuffer.toString("utf8"))
  } catch (err) {
    throw new Error(`INVALID_SOURCE_JSON: Failed to parse ${jsonPath}: ${err}`)
  }

  if (!Array.isArray(rawList)) {
    throw new Error(`INVALID_SOURCE_JSON_STRUCTURE: Expected array in ${jsonPath}`)
  }

  let records = rawList as Record<string, unknown>[]
  if (typeof options?.sampleLimit === "number" && options.sampleLimit > 0) {
    records = records.slice(0, options.sampleLimit)
  }

  // Pre-build O(1) directory indices once per run
  const meigenIndices =
    validatedSourceKey === "meigen"
      ? {
          image: buildFolderIndex(path.join(/*turbopackIgnore: true*/ sourceDir, "prompts", "image")),
          video: buildFolderIndex(path.join(/*turbopackIgnore: true*/ sourceDir, "prompts", "video")),
        }
      : null

  const promptheroIndex =
    validatedSourceKey === "prompthero"
      ? buildFolderIndex(path.join(/*turbopackIgnore: true*/ sourceDir, "prompts"))
      : null

  const chatTypeIndices = new Map<string, FolderIndex>()
  if (validatedSourceKey === "prompts-chat") {
    const promptsBase = path.join(/*turbopackIgnore: true*/ sourceDir, "prompts")
    if (fs.existsSync(/*turbopackIgnore: true*/ promptsBase)) {
      try {
        for (const entry of fs.readdirSync(/*turbopackIgnore: true*/ promptsBase, { withFileTypes: true })) {
          if (entry.isDirectory()) {
            chatTypeIndices.set(
              entry.name.toLowerCase(),
              buildFolderIndex(path.join(/*turbopackIgnore: true*/ promptsBase, entry.name))
            )
          }
        }
      } catch {}
    }
  }

  const items: LegacyImportItemManifest[] = []
  const referencedPathsSet = new Set<string>()

  for (const rec of records) {
    let item: LegacyImportItemManifest
    switch (validatedSourceKey) {
      case "meigen":
        item = parseMeigenRecord(rec, legacyRoot, sourceDir, meigenIndices!)
        break
      case "prompthero":
        item = parsePromptheroRecord(rec, legacyRoot, sourceDir, promptheroIndex!)
        break
      case "prompts-chat":
        item = parsePromptsChatRecord(rec, legacyRoot, sourceDir, chatTypeIndices)
        break
      case "youmind":
        item = parseYoumindRecord(rec, legacyRoot, sourceDir)
        break
    }

    items.push(item)

    for (const m of item.media) {
      if (m.sourceRelativePath) {
        referencedPathsSet.add(normalizePathSlashes(m.sourceRelativePath).toLowerCase())
      }
    }
  }

  const unreferencedFiles: string[] = []
  for (const entry of mediaFileEntries) {
    if (!referencedPathsSet.has(entry.normalizedRelPath.toLowerCase())) {
      unreferencedFiles.push(entry.normalizedRelPath)
    }
  }

  // Counts & Calculations
  let estimatedBytesToCopy = 0
  let mediaFoundCount = 0
  let mediaMissingCount = 0

  let noMediaNeeded = 0
  let mediaMissing = 0
  let mediaFound = 0

  for (const item of items) {
    if (item.media.length === 0) {
      noMediaNeeded++
      continue
    }

    let hasMissing = false
    let allFound = true

    for (const m of item.media) {
      if (m.status === "found") {
        mediaFoundCount++
        estimatedBytesToCopy += m.bytes ?? 0
      } else if (m.status === "missing") {
        mediaMissingCount++
        hasMissing = true
        allFound = false
      } else {
        allFound = false
      }
    }

    if (hasMissing) {
      mediaMissing++
    } else if (allFound) {
      mediaFound++
    }
  }

  const manifestSha256 = computeManifestSha256(items)

  const manifest: LegacyImportManifest = {
    manifestId: randomUUID(),
    sourceKey: validatedSourceKey,
    manifestSha256,
    sourceSnapshotHash,
    generatedAt: new Date().toISOString(),
    totalItems: items.length,
    estimatedBytesToCopy,
    mediaFoundCount,
    mediaMissingCount,
    unreferencedMediaCount: unreferencedFiles.length,
    items,
    unreferencedFiles,
  }

  const summary: ImportDryRunResult["summary"] = {
    totalPrompts: items.length,
    estimatedBytes: estimatedBytesToCopy,
    mediaGroups: {
      noMediaNeeded,
      mediaMissing,
      mediaFound,
      orphanFiles: unreferencedFiles.length,
    },
  }

  return {
    manifest,
    summary,
  }
}
