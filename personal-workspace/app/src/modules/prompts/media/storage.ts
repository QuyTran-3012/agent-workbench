import { spawn, type ChildProcess } from "node:child_process"
import { createHash, randomUUID } from "node:crypto"
import fs from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"

import { isSafeRelativePath } from "../contracts"

export class MediaStorageError extends Error {
  readonly code: string

  constructor(code: string, message?: string) {
    super(message || code)
    this.name = "MediaStorageError"
    this.code = code
    Object.setPrototypeOf(this, new.target.prototype)
  }
}

export const MediaStorageErrorCode = {
  INVALID_MEDIA_PATH: "INVALID_MEDIA_PATH",
  PATH_TRAVERSAL_DETECTED: "PATH_TRAVERSAL_DETECTED",
  MEDIA_FILE_NOT_FOUND: "MEDIA_FILE_NOT_FOUND",
  SOURCE_FILE_NOT_FOUND: "SOURCE_FILE_NOT_FOUND",
  CHECKSUM_MISMATCH: "CHECKSUM_MISMATCH",
  INVALID_MAGIC_BYTES: "INVALID_MAGIC_BYTES",
  INVALID_MEDIA_STRUCTURE: "INVALID_MEDIA_STRUCTURE",
  MEDIA_TOO_LARGE: "MEDIA_TOO_LARGE",
} as const

export type MediaDecoderMode = "auto" | "required" | "ts-only"

export interface VerifyMediaOptions {
  decoderMode?: MediaDecoderMode
  maxBytes?: number
  pythonBin?: string
}

export interface MediaVerificationResult {
  byteSize: bigint
  sha256: string
  detectedMime: string | null
}

export interface CopyMediaInput {
  sourceFilePath: string
  storageKey: string
  expectedMime?: string | null
  expectedSha256?: string | null
  customRoot?: string
  sourceRoot?: string
  decoderMode?: MediaDecoderMode
}

export interface CopyMediaResult {
  targetPath: string
  byteSize: bigint
  sha256: string
  detectedMime: string | null
  alreadyExisted?: boolean
}

function resolveRuntimeDefaultRoot(segments: readonly string[]): string {
  // Join segments via reduce rather than a single path literal so Next.js Turbopack
  // does not statically treat external media directories as bundleable DirAssetReferences.
  const combined = segments.reduce((acc, part) => `${acc}/${part}`)
  return path.resolve(/* turbopackIgnore: true */ combined)
}

/**
 * Returns the root directory where managed media files are stored.
 * Priority:
 * 1. process.env.PROMPT_MEDIA_ROOT
 * 2. path.join(process.env.PROMPT_CRAWL_DATA_ROOT || "D:/claude-storage-local/crawling-data", "media")
 */
export function getPromptMediaRoot(): string {
  const envMediaRoot = process.env.PROMPT_MEDIA_ROOT?.trim()
  if (envMediaRoot) {
    return path.resolve(/* turbopackIgnore: true */ envMediaRoot)
  }
  const envDataRoot = process.env.PROMPT_CRAWL_DATA_ROOT?.trim()
  if (envDataRoot) {
    return path.resolve(/* turbopackIgnore: true */ envDataRoot, "media")
  }
  return path.resolve(
    /* turbopackIgnore: true */
    resolveRuntimeDefaultRoot([
      process.env.CLAUDE_STORAGE_LOCAL?.trim() || "D:/claude-storage-local",
      "crawling-data",
    ]),
    "media"
  )
}

/**
 * Returns the root directory of the legacy media repository.
 * Priority:
 * 1. process.env.PROMPT_LEGACY_ROOT
 * 2. "D:/claude-data/crawl-prompt"
 */
export function getPromptLegacyRoot(): string {
  const envLegacy = process.env.PROMPT_LEGACY_ROOT?.trim()
  if (envLegacy) {
    return path.resolve(/* turbopackIgnore: true */ envLegacy)
  }
  return resolveRuntimeDefaultRoot(["D:", "claude-data", "crawl-prompt"])
}

function ensureTrailingSeparator(p: string): string {
  return p.endsWith(path.sep) ? p : p + path.sep
}

function isSameNormalizedPath(a: string, b: string): boolean {
  const normA = path.resolve(/* turbopackIgnore: true */ a)
  const normB = path.resolve(/* turbopackIgnore: true */ b)
  if (process.platform === "win32") {
    return normA.toLowerCase() === normB.toLowerCase()
  }
  return normA === normB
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

function safeLstatSync(targetPath: string): fs.Stats | undefined {
  try {
    return fs.lstatSync(/* turbopackIgnore: true */ targetPath, {
      throwIfNoEntry: false,
    })
  } catch (err: unknown) {
    const code = (err as NodeJS.ErrnoException | undefined)?.code
    if (code === "ENOENT") {
      return undefined
    }
    if (code === "ENOTDIR") {
      throw new MediaStorageError(MediaStorageErrorCode.INVALID_MEDIA_PATH)
    }
    throw new MediaStorageError(MediaStorageErrorCode.PATH_TRAVERSAL_DETECTED)
  }
}

function resolveCanonicalPathWithMissingTail(targetPath: string): string {
  const resolved = path.resolve(/* turbopackIgnore: true */ targetPath)
  let probe = resolved
  const tail: string[] = []

  while (true) {
    const st = safeLstatSync(probe)
    if (st) {
      let realProbe: string
      try {
        realProbe = fs.realpathSync(/* turbopackIgnore: true */ probe)
      } catch {
        throw new MediaStorageError(
          MediaStorageErrorCode.PATH_TRAVERSAL_DETECTED
        )
      }
      return tail.length === 0
        ? realProbe
        : path.resolve(/* turbopackIgnore: true */ realProbe, ...tail.reverse())
    }
    const parent = path.dirname(probe)
    if (parent === probe) {
      return resolved
    }
    tail.push(path.basename(probe))
    probe = parent
  }
}

// =========================================================================
// Path Containment
// =========================================================================

const CONTROL_CHAR_REGEX = /[\u0000-\u001f\u007f-\u009f]/

/**
 * Resolves a safe relative path inside a designated root directory.
 * Enforces:
 *   - `isSafeRelativePath(relPath)`
 *   - Strict containment within `root` (prevents `..` escapes)
 *   - Symlink & Windows junction traversal protection
 *   - Never leaks absolute local file paths into error messages
 */
function resolveContainedFilePath(relPath: string, root: string): string {
  if (!root || typeof root !== "string" || !root.trim()) {
    throw new MediaStorageError(MediaStorageErrorCode.INVALID_MEDIA_PATH)
  }

  if (!relPath || typeof relPath !== "string") {
    throw new MediaStorageError(MediaStorageErrorCode.INVALID_MEDIA_PATH)
  }

  // Reject NTFS Alternate Data Streams (ADS), backslashes, and control characters
  if (
    relPath.includes(":") ||
    relPath.includes("\\") ||
    CONTROL_CHAR_REGEX.test(relPath)
  ) {
    throw new MediaStorageError(MediaStorageErrorCode.INVALID_MEDIA_PATH)
  }

  if (!isSafeRelativePath(relPath)) {
    throw new MediaStorageError(MediaStorageErrorCode.INVALID_MEDIA_PATH)
  }

  const rootResolved = path.resolve(/* turbopackIgnore: true */ root)
  const targetPath = path.resolve(/* turbopackIgnore: true */ rootResolved, relPath)

  if (!isStrictSubpath(rootResolved, targetPath)) {
    throw new MediaStorageError(MediaStorageErrorCode.PATH_TRAVERSAL_DETECTED)
  }

  // Canonicalize root consistently (handles Windows 8.3 short paths and macOS /var -> /private/var)
  const realRoot = resolveCanonicalPathWithMissingTail(rootResolved)

  const targetLstat = safeLstatSync(targetPath)
  if (targetLstat) {
    if (targetLstat.isDirectory()) {
      throw new MediaStorageError(MediaStorageErrorCode.INVALID_MEDIA_PATH)
    }
    let realTarget: string
    try {
      realTarget = fs.realpathSync(/* turbopackIgnore: true */ targetPath)
    } catch {
      throw new MediaStorageError(MediaStorageErrorCode.PATH_TRAVERSAL_DETECTED)
    }
    if (!isStrictSubpath(realRoot, realTarget)) {
      throw new MediaStorageError(MediaStorageErrorCode.PATH_TRAVERSAL_DETECTED)
    }
  } else {
    // Target does not exist yet. Verify existing ancestor directories for junctions/symlinks.
    let currentDir = path.dirname(targetPath)
    while (
      isSameNormalizedPath(rootResolved, currentDir) ||
      isStrictSubpath(rootResolved, currentDir)
    ) {
      const dirLstat = safeLstatSync(currentDir)
      if (dirLstat) {
        if (dirLstat.isFile()) {
          throw new MediaStorageError(MediaStorageErrorCode.INVALID_MEDIA_PATH)
        }
        let realDir: string
        try {
          realDir = fs.realpathSync(/* turbopackIgnore: true */ currentDir)
        } catch {
          throw new MediaStorageError(
            MediaStorageErrorCode.PATH_TRAVERSAL_DETECTED
          )
        }
        if (
          !isSameNormalizedPath(realRoot, realDir) &&
          !isStrictSubpath(realRoot, realDir)
        ) {
          throw new MediaStorageError(
            MediaStorageErrorCode.PATH_TRAVERSAL_DETECTED
          )
        }
        break
      }
      const parentDir = path.dirname(currentDir)
      if (parentDir === currentDir) break
      currentDir = parentDir
    }
  }

  return targetPath
}

/**
 * Resolves a storageKey within the managed media root.
 */
export function resolveManagedMediaFilePath(
  storageKey: string,
  customRoot?: string
): string {
  const root = customRoot ?? getPromptMediaRoot()
  return resolveContainedFilePath(storageKey, root)
}

/**
 * Resolves a legacy relative path within the legacy media root.
 */
export function resolveLegacyMediaFilePath(
  legacyRelativePath: string,
  customLegacyRoot?: string
): string {
  const root = customLegacyRoot ?? getPromptLegacyRoot()
  return resolveContainedFilePath(legacyRelativePath, root)
}

/**
 * Resolves a staged relative path strictly within the staging directory.
 */
export function resolveStagingMediaFilePath(
  stagedRelativePath: string,
  stagingDir: string
): string {
  return resolveContainedFilePath(stagedRelativePath, stagingDir)
}

export function normalizeMimeType(mime: string): string {
  const clean = mime.split(";")[0]?.trim().toLowerCase() || ""
  if (clean === "image/jpg") return "image/jpeg"
  return clean
}

/**
 * Detects common media MIME types using standard magic bytes.
 */
export function detectMagicMime(buffer: Buffer): string | null {
  // JPEG: FF D8 FF
  if (
    buffer.length >= 3 &&
    buffer[0] === 0xff &&
    buffer[1] === 0xd8 &&
    buffer[2] === 0xff
  ) {
    return "image/jpeg"
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer.length >= 8 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return "image/png"
  }

  // WEBP: RIFF....WEBP (12 bytes)
  if (
    buffer.length >= 12 &&
    buffer[0] === 0x52 &&
    buffer[1] === 0x49 &&
    buffer[2] === 0x46 &&
    buffer[3] === 0x46 &&
    buffer[8] === 0x57 &&
    buffer[9] === 0x45 &&
    buffer[10] === 0x42 &&
    buffer[11] === 0x50
  ) {
    return "image/webp"
  }

  // MP4 / QuickTime: ftyp at offset 4..7
  if (
    buffer.length >= 8 &&
    buffer[4] === 0x66 &&
    buffer[5] === 0x74 &&
    buffer[6] === 0x79 &&
    buffer[7] === 0x70
  ) {
    if (
      buffer.length >= 12 &&
      buffer[8] === 0x71 &&
      buffer[9] === 0x74 &&
      buffer[10] === 0x20 &&
      buffer[11] === 0x20
    ) {
      return "video/quicktime"
    }
    return "video/mp4"
  }

  // QuickTime MOV boxes without leading ftyp
  if (buffer.length >= 8) {
    const fourCc = buffer.subarray(4, 8).toString("latin1")
    if (
      fourCc === "moov" ||
      fourCc === "wide" ||
      fourCc === "mdat" ||
      fourCc === "free"
    ) {
      return "video/quicktime"
    }
  }

  // GIF: GIF87a or GIF89a
  if (
    buffer.length >= 6 &&
    buffer[0] === 0x47 &&
    buffer[1] === 0x49 &&
    buffer[2] === 0x46 &&
    buffer[3] === 0x38 &&
    (buffer[4] === 0x37 || buffer[4] === 0x39) &&
    buffer[5] === 0x61
  ) {
    return "image/gif"
  }

  // WebM: 1A 45 DF A3
  if (
    buffer.length >= 4 &&
    buffer[0] === 0x1a &&
    buffer[1] === 0x45 &&
    buffer[2] === 0xdf &&
    buffer[3] === 0xa3
  ) {
    return "video/webm"
  }

  return null
}

/**
 * Checks whether initial payload bytes look like HTML, XML, JSON error body, or plain markup
 * rather than binary image/video media.
 */
export function isHtmlOrTextErrorPayload(header: Buffer): boolean {
  if (!header || header.length === 0) {
    return true
  }
  // If header already starts with recognized binary media magic bytes, do not false-positive
  // on embedded XMP/XML metadata inside valid JPEGs or PNGs.
  if (detectMagicMime(header) !== null) {
    return false
  }

  let offset = 0
  if (
    header.length >= 3 &&
    header[0] === 0xef &&
    header[1] === 0xbb &&
    header[2] === 0xbf
  ) {
    offset = 3
  }
  while (offset < header.length) {
    const b = header[offset]!
    if (
      b === 0x20 ||
      b === 0x09 ||
      b === 0x0a ||
      b === 0x0d ||
      b === 0x0b ||
      b === 0x0c
    ) {
      offset += 1
    } else {
      break
    }
  }
  if (offset >= header.length) {
    return true
  }

  const prefix = header
    .subarray(offset, Math.min(header.length, offset + 512))
    .toString("latin1")
    .toLowerCase()

  const htmlMarkers = [
    "<!doctype",
    "<html",
    "<?xml",
    "<body",
    "<head",
    "<script",
    "<div",
    "<p>",
    "<!--",
    "<title",
    "<svg",
  ]
  for (const marker of htmlMarkers) {
    if (prefix.includes(marker)) {
      return true
    }
  }

  if (prefix.startsWith("{") || prefix.startsWith("[")) {
    const jsonKeys = [
      '"error"',
      '"message"',
      '"detail"',
      '"status"',
      '"code"',
      '"errors"',
    ]
    for (const key of jsonKeys) {
      if (prefix.includes(key)) {
        return true
      }
    }
  }

  return false
}

/**
 * Validates that header buffer conforms to expected MIME magic bytes.
 * Throws MediaStorageError("INVALID_MAGIC_BYTES") if bytes are truncated or corrupt.
 */
export function validateMagicBytes(
  headerBuffer: Buffer,
  expectedMime: string
): void {
  const norm = normalizeMimeType(expectedMime)

  if (norm === "image/jpeg") {
    if (
      headerBuffer.length < 3 ||
      headerBuffer[0] !== 0xff ||
      headerBuffer[1] !== 0xd8 ||
      headerBuffer[2] !== 0xff
    ) {
      throw new MediaStorageError(MediaStorageErrorCode.INVALID_MAGIC_BYTES)
    }
    return
  }

  if (norm === "image/png") {
    if (
      headerBuffer.length < 8 ||
      headerBuffer[0] !== 0x89 ||
      headerBuffer[1] !== 0x50 ||
      headerBuffer[2] !== 0x4e ||
      headerBuffer[3] !== 0x47 ||
      headerBuffer[4] !== 0x0d ||
      headerBuffer[5] !== 0x0a ||
      headerBuffer[6] !== 0x1a ||
      headerBuffer[7] !== 0x0a
    ) {
      throw new MediaStorageError(MediaStorageErrorCode.INVALID_MAGIC_BYTES)
    }
    return
  }

  if (norm === "image/webp") {
    if (
      headerBuffer.length < 12 ||
      headerBuffer[0] !== 0x52 ||
      headerBuffer[1] !== 0x49 ||
      headerBuffer[2] !== 0x46 ||
      headerBuffer[3] !== 0x46 ||
      headerBuffer[8] !== 0x57 ||
      headerBuffer[9] !== 0x45 ||
      headerBuffer[10] !== 0x42 ||
      headerBuffer[11] !== 0x50
    ) {
      throw new MediaStorageError(MediaStorageErrorCode.INVALID_MAGIC_BYTES)
    }
    return
  }

  if (norm === "video/mp4") {
    if (
      headerBuffer.length < 8 ||
      headerBuffer[4] !== 0x66 ||
      headerBuffer[5] !== 0x74 ||
      headerBuffer[6] !== 0x79 ||
      headerBuffer[7] !== 0x70
    ) {
      throw new MediaStorageError(MediaStorageErrorCode.INVALID_MAGIC_BYTES)
    }
    return
  }

  if (norm === "video/quicktime") {
    const fourCc =
      headerBuffer.length >= 8
        ? headerBuffer.subarray(4, 8).toString("latin1")
        : ""
    if (
      fourCc !== "ftyp" &&
      fourCc !== "moov" &&
      fourCc !== "wide" &&
      fourCc !== "mdat" &&
      fourCc !== "free"
    ) {
      throw new MediaStorageError(MediaStorageErrorCode.INVALID_MAGIC_BYTES)
    }
    return
  }

  if (norm === "image/gif") {
    if (
      headerBuffer.length < 6 ||
      headerBuffer[0] !== 0x47 ||
      headerBuffer[1] !== 0x49 ||
      headerBuffer[2] !== 0x46 ||
      headerBuffer[3] !== 0x38 ||
      (headerBuffer[4] !== 0x37 && headerBuffer[4] !== 0x39) ||
      headerBuffer[5] !== 0x61
    ) {
      throw new MediaStorageError(MediaStorageErrorCode.INVALID_MAGIC_BYTES)
    }
    return
  }

  if (norm === "video/webm") {
    if (
      headerBuffer.length < 4 ||
      headerBuffer[0] !== 0x1a ||
      headerBuffer[1] !== 0x45 ||
      headerBuffer[2] !== 0xdf ||
      headerBuffer[3] !== 0xa3
    ) {
      throw new MediaStorageError(MediaStorageErrorCode.INVALID_MAGIC_BYTES)
    }
    return
  }

  if (norm === "image/*" || norm === "image") {
    const detected = detectMagicMime(headerBuffer)
    if (!detected || !detected.startsWith("image/")) {
      throw new MediaStorageError(MediaStorageErrorCode.INVALID_MAGIC_BYTES)
    }
    return
  }

  if (norm === "video/*" || norm === "video") {
    const detected = detectMagicMime(headerBuffer)
    if (!detected || !detected.startsWith("video/")) {
      throw new MediaStorageError(MediaStorageErrorCode.INVALID_MAGIC_BYTES)
    }
    return
  }

  throw new MediaStorageError(MediaStorageErrorCode.INVALID_MAGIC_BYTES)
}

function resolveCompatibleMime(
  expectedMime: string | null | undefined,
  detectedMime: string | null
): string | null {
  if (!expectedMime) {
    return detectedMime
  }
  const normExpected = normalizeMimeType(expectedMime)
  if (!detectedMime) {
    return null
  }
  if (normExpected === detectedMime) {
    return detectedMime
  }
  if (
    (normExpected === "image/*" || normExpected === "image") &&
    detectedMime.startsWith("image/")
  ) {
    return detectedMime
  }
  if (
    (normExpected === "video/*" || normExpected === "video") &&
    detectedMime.startsWith("video/")
  ) {
    return detectedMime
  }
  if (
    (normExpected === "video/quicktime" && detectedMime === "video/mp4") ||
    (normExpected === "video/mp4" && detectedMime === "video/quicktime")
  ) {
    return normExpected
  }
  return null
}

// =========================================================================
// Layer 1: Strict TypeScript Container / Bitstream Structural Validators
// =========================================================================

const CRC32_TABLE = (() => {
  const table = new Uint32Array(256)
  for (let i = 0; i < 256; i += 1) {
    let c = i
    for (let k = 0; k < 8; k += 1) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    }
    table[i] = c >>> 0
  }
  return table
})()

function updateCrc32(crc: number, buf: Buffer): number {
  let c = crc >>> 0
  for (let i = 0; i < buf.length; i += 1) {
    c = CRC32_TABLE[(c ^ buf[i]!) & 0xff]! ^ (c >>> 8)
  }
  return c >>> 0
}

class FileByteReader {
  private buf = Buffer.allocUnsafe(65536)
  private bufStart = 0
  private bufLen = 0
  public pos = 0

  constructor(
    private readonly fh: fs.promises.FileHandle,
    public readonly size: number
  ) {}

  private async ensureBuffered(minBytes = 1): Promise<boolean> {
    if (this.pos >= this.size) return false
    const avail = this.bufLen - (this.pos - this.bufStart)
    if (this.pos >= this.bufStart && avail >= minBytes) {
      return true
    }
    const toRead = Math.min(this.buf.length, this.size - this.pos)
    if (toRead <= 0) return false
    const { bytesRead } = await this.fh.read(this.buf, 0, toRead, this.pos)
    if (bytesRead <= 0) return false
    this.bufStart = this.pos
    this.bufLen = bytesRead
    return bytesRead >= minBytes
  }

  async readByte(): Promise<number | null> {
    if (this.pos >= this.size) return null
    if (!(await this.ensureBuffered(1))) return null
    const val = this.buf[this.pos - this.bufStart]!
    this.pos += 1
    return val
  }

  async readBytes(length: number): Promise<Buffer | null> {
    if (length < 0 || this.pos + length > this.size) return null
    if (length === 0) return Buffer.alloc(0)
    if (length <= this.buf.length && (await this.ensureBuffered(length))) {
      const start = this.pos - this.bufStart
      const out = Buffer.from(this.buf.subarray(start, start + length))
      this.pos += length
      return out
    }
    const out = Buffer.allocUnsafe(length)
    let offset = 0
    while (offset < length) {
      const { bytesRead } = await this.fh.read(
        out,
        offset,
        length - offset,
        this.pos + offset
      )
      if (bytesRead <= 0) return null
      offset += bytesRead
    }
    this.pos += length
    return out
  }

  async computeCrc32(length: number, initialCrc: number): Promise<number | null> {
    if (length < 0 || this.pos + length > this.size) return null
    let crc = initialCrc >>> 0
    let remaining = length
    while (remaining > 0) {
      const step = Math.min(remaining, this.buf.length)
      const chunk = await this.readBytes(step)
      if (!chunk) return null
      crc = updateCrc32(crc, chunk)
      remaining -= step
    }
    return crc >>> 0
  }

  seek(newPos: number): void {
    this.pos = newPos
  }
}

async function validatePngStructure(
  fh: fs.promises.FileHandle,
  fileSize: number
): Promise<void> {
  if (fileSize < 57) {
    throw new MediaStorageError(
      MediaStorageErrorCode.INVALID_MEDIA_STRUCTURE,
      "Truncated PNG file"
    )
  }

  const reader = new FileByteReader(fh, fileSize)
  const sig = await reader.readBytes(8)
  if (
    !sig ||
    sig[0] !== 0x89 ||
    sig[1] !== 0x50 ||
    sig[2] !== 0x4e ||
    sig[3] !== 0x47 ||
    sig[4] !== 0x0d ||
    sig[5] !== 0x0a ||
    sig[6] !== 0x1a ||
    sig[7] !== 0x0a
  ) {
    throw new MediaStorageError(MediaStorageErrorCode.INVALID_MEDIA_STRUCTURE)
  }

  let chunkIdx = 0
  let seenIhdr = false
  let hasIdat = false
  let totalIdatBytes = 0
  let seenIend = false

  while (reader.pos < fileSize) {
    const chunkOffset = reader.pos
    if (chunkOffset + 12 > fileSize) {
      throw new MediaStorageError(
        MediaStorageErrorCode.INVALID_MEDIA_STRUCTURE,
        "Truncated PNG chunk header"
      )
    }

    const header = await reader.readBytes(8)
    if (!header) {
      throw new MediaStorageError(MediaStorageErrorCode.INVALID_MEDIA_STRUCTURE)
    }

    const length = header.readUInt32BE(0)
    if (length > 0x7fffffff) {
      throw new MediaStorageError(
        MediaStorageErrorCode.INVALID_MEDIA_STRUCTURE,
        "Invalid PNG chunk length"
      )
    }

    const typeBytes = header.subarray(4, 8)
    for (let i = 0; i < 4; i += 1) {
      const b = typeBytes[i]!
      const isAlpha = (b >= 0x41 && b <= 0x5a) || (b >= 0x61 && b <= 0x7a)
      if (!isAlpha) {
        throw new MediaStorageError(
          MediaStorageErrorCode.INVALID_MEDIA_STRUCTURE,
          "Invalid PNG chunk type"
        )
      }
    }
    const chunkType = typeBytes.toString("ascii")

    if (chunkOffset + 12 + length > fileSize) {
      throw new MediaStorageError(
        MediaStorageErrorCode.INVALID_MEDIA_STRUCTURE,
        "Truncated PNG chunk payload"
      )
    }

    const isCritical = (typeBytes[0]! & 0x20) === 0
    let crc = updateCrc32(0xffffffff, typeBytes)

    if (chunkIdx === 0) {
      if (chunkType !== "IHDR" || length !== 13) {
        throw new MediaStorageError(
          MediaStorageErrorCode.INVALID_MEDIA_STRUCTURE,
          "PNG must start with valid 13-byte IHDR"
        )
      }
      const ihdrData = await reader.readBytes(13)
      if (!ihdrData) {
        throw new MediaStorageError(
          MediaStorageErrorCode.INVALID_MEDIA_STRUCTURE
        )
      }
      const width = ihdrData.readUInt32BE(0)
      const height = ihdrData.readUInt32BE(4)
      const bitDepth = ihdrData[8]!
      const colorType = ihdrData[9]!
      const compression = ihdrData[10]!
      const filter = ihdrData[11]!
      const interlace = ihdrData[12]!
      if (
        width <= 0 ||
        height <= 0 ||
        width > 0x7fffffff ||
        height > 0x7fffffff ||
        ![1, 2, 4, 8, 16].includes(bitDepth) ||
        ![0, 2, 3, 4, 6].includes(colorType) ||
        compression !== 0 ||
        filter !== 0 ||
        (interlace !== 0 && interlace !== 1)
      ) {
        throw new MediaStorageError(
          MediaStorageErrorCode.INVALID_MEDIA_STRUCTURE,
          "Invalid PNG IHDR dimensions or parameters"
        )
      }
      crc = updateCrc32(crc, ihdrData)
      seenIhdr = true
    } else if (chunkType === "IHDR") {
      throw new MediaStorageError(
        MediaStorageErrorCode.INVALID_MEDIA_STRUCTURE,
        "Duplicate PNG IHDR"
      )
    } else if (isCritical) {
      const updatedCrc = await reader.computeCrc32(length, crc)
      if (updatedCrc === null) {
        throw new MediaStorageError(
          MediaStorageErrorCode.INVALID_MEDIA_STRUCTURE
        )
      }
      crc = updatedCrc
    } else {
      reader.seek(reader.pos + length)
    }

    const crcBuf = await reader.readBytes(4)
    if (!crcBuf) {
      throw new MediaStorageError(MediaStorageErrorCode.INVALID_MEDIA_STRUCTURE)
    }
    if (isCritical) {
      const expectedCrc = (crc ^ 0xffffffff) >>> 0
      const actualCrc = crcBuf.readUInt32BE(0) >>> 0
      if (actualCrc !== expectedCrc) {
        throw new MediaStorageError(
          MediaStorageErrorCode.INVALID_MEDIA_STRUCTURE,
          "PNG critical chunk CRC mismatch"
        )
      }
    }

    if (chunkType === "IDAT") {
      hasIdat = true
      totalIdatBytes += length
    } else if (chunkType === "IEND") {
      if (length !== 0) {
        throw new MediaStorageError(
          MediaStorageErrorCode.INVALID_MEDIA_STRUCTURE,
          "Invalid PNG IEND length"
        )
      }
      seenIend = true
      break
    }

    chunkIdx += 1
  }

  if (!seenIhdr || !hasIdat || totalIdatBytes <= 0 || !seenIend) {
    throw new MediaStorageError(
      MediaStorageErrorCode.INVALID_MEDIA_STRUCTURE,
      "Incomplete PNG structure (missing IHDR, IDAT, or IEND)"
    )
  }
}

async function validateJpegStructure(
  fh: fs.promises.FileHandle,
  fileSize: number
): Promise<void> {
  if (fileSize < 16) {
    throw new MediaStorageError(
      MediaStorageErrorCode.INVALID_MEDIA_STRUCTURE,
      "Truncated JPEG file"
    )
  }

  const reader = new FileByteReader(fh, fileSize)
  const soi = await reader.readBytes(2)
  if (!soi || soi[0] !== 0xff || soi[1] !== 0xd8) {
    throw new MediaStorageError(MediaStorageErrorCode.INVALID_MEDIA_STRUCTURE)
  }

  let seenSof = false
  let seenSos = false
  let seenEoi = false

  while (reader.pos < fileSize) {
    const first = await reader.readByte()
    if (first !== 0xff) {
      throw new MediaStorageError(
        MediaStorageErrorCode.INVALID_MEDIA_STRUCTURE,
        "Invalid JPEG marker alignment"
      )
    }

    let marker = await reader.readByte()
    while (marker === 0xff) {
      marker = await reader.readByte()
    }
    if (marker === null || marker === 0x00) {
      throw new MediaStorageError(
        MediaStorageErrorCode.INVALID_MEDIA_STRUCTURE,
        "Truncated or invalid JPEG marker"
      )
    }

    if (marker === 0xd9) {
      // EOI marker
      seenEoi = true
      break
    }

    if (marker === 0xd8) {
      throw new MediaStorageError(
        MediaStorageErrorCode.INVALID_MEDIA_STRUCTURE,
        "Unexpected SOI inside JPEG stream"
      )
    }

    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
      // Standalone markers without payload length (TEM, RST0..RST7)
      continue
    }

    const lenBuf = await reader.readBytes(2)
    if (!lenBuf) {
      throw new MediaStorageError(
        MediaStorageErrorCode.INVALID_MEDIA_STRUCTURE,
        "Truncated JPEG segment length"
      )
    }
    const segLen = lenBuf.readUInt16BE(0)
    if (segLen < 2 || reader.pos - 2 + segLen > fileSize) {
      throw new MediaStorageError(
        MediaStorageErrorCode.INVALID_MEDIA_STRUCTURE,
        "Truncated JPEG marker segment"
      )
    }

    const payloadLen = segLen - 2

    if (
      marker >= 0xc0 &&
      marker <= 0xcf &&
      marker !== 0xc4 &&
      marker !== 0xc8 &&
      marker !== 0xcc
    ) {
      // SOF frame header
      if (payloadLen < 6) {
        throw new MediaStorageError(
          MediaStorageErrorCode.INVALID_MEDIA_STRUCTURE,
          "Truncated JPEG SOF header"
        )
      }
      const sofData = await reader.readBytes(6)
      if (!sofData) {
        throw new MediaStorageError(
          MediaStorageErrorCode.INVALID_MEDIA_STRUCTURE
        )
      }
      const height = sofData.readUInt16BE(1)
      const width = sofData.readUInt16BE(3)
      const components = sofData[5]!
      if (width <= 0 || height <= 0 || components <= 0) {
        throw new MediaStorageError(
          MediaStorageErrorCode.INVALID_MEDIA_STRUCTURE,
          "Invalid JPEG SOF dimensions"
        )
      }
      seenSof = true
      reader.seek(reader.pos + (payloadLen - 6))
      continue
    }

    if (marker === 0xda) {
      // SOS (Start of Scan)
      if (!seenSof || payloadLen < 4) {
        throw new MediaStorageError(
          MediaStorageErrorCode.INVALID_MEDIA_STRUCTURE,
          "JPEG SOS without valid SOF header"
        )
      }
      seenSos = true
      reader.seek(reader.pos + payloadLen)

      // Scan entropy-coded data until next non-stuffed/non-RST marker
      while (true) {
        const b = await reader.readByte()
        if (b === null) {
          throw new MediaStorageError(
            MediaStorageErrorCode.INVALID_MEDIA_STRUCTURE,
            "Truncated JPEG entropy scan before EOI"
          )
        }
        if (b !== 0xff) {
          continue
        }
        let next = await reader.readByte()
        while (next === 0xff) {
          next = await reader.readByte()
        }
        if (next === null) {
          throw new MediaStorageError(
            MediaStorageErrorCode.INVALID_MEDIA_STRUCTURE,
            "Truncated JPEG marker inside scan"
          )
        }
        if (next === 0x00 || (next >= 0xd0 && next <= 0xd7)) {
          // Byte-stuffed 0xFF or RSTn inside entropy stream
          continue
        }
        // Rewind to the 0xFF marker prefix so the outer loop processes `next`
        reader.seek(reader.pos - 2)
        break
      }
      continue
    }

    // Other segments (APPn, DQT, DHT, DRI, COM, etc.)
    reader.seek(reader.pos + payloadLen)
  }

  if (!seenSof || !seenSos || !seenEoi || reader.pos !== fileSize) {
    throw new MediaStorageError(
      MediaStorageErrorCode.INVALID_MEDIA_STRUCTURE,
      "Incomplete JPEG structure (missing SOF, SOS, or trailing EOI FF D9)"
    )
  }
}

async function validateWebpStructure(
  fh: fs.promises.FileHandle,
  fileSize: number
): Promise<void> {
  if (fileSize < 20) {
    throw new MediaStorageError(
      MediaStorageErrorCode.INVALID_MEDIA_STRUCTURE,
      "Truncated WebP file"
    )
  }

  const reader = new FileByteReader(fh, fileSize)
  const riffHeader = await reader.readBytes(12)
  if (
    !riffHeader ||
    riffHeader.subarray(0, 4).toString("ascii") !== "RIFF" ||
    riffHeader.subarray(8, 12).toString("ascii") !== "WEBP"
  ) {
    throw new MediaStorageError(MediaStorageErrorCode.INVALID_MEDIA_STRUCTURE)
  }

  const riffSize = riffHeader.readUInt32LE(4)
  if (riffSize < 12 || 8 + riffSize > fileSize) {
    throw new MediaStorageError(
      MediaStorageErrorCode.INVALID_MEDIA_STRUCTURE,
      "WebP RIFF size truncated or invalid"
    )
  }

  const riffEnd = 8 + riffSize
  const firstChunkHeader = await reader.readBytes(8)
  if (!firstChunkHeader) {
    throw new MediaStorageError(MediaStorageErrorCode.INVALID_MEDIA_STRUCTURE)
  }

  const firstFourCc = firstChunkHeader.subarray(0, 4).toString("ascii")
  const firstChunkSize = firstChunkHeader.readUInt32LE(4)
  if (
    (firstFourCc !== "VP8 " &&
      firstFourCc !== "VP8L" &&
      firstFourCc !== "VP8X") ||
    firstChunkSize <= 0 ||
    20 + firstChunkSize > riffEnd
  ) {
    throw new MediaStorageError(
      MediaStorageErrorCode.INVALID_MEDIA_STRUCTURE,
      "Invalid or truncated first WebP chunk"
    )
  }

  if (firstFourCc === "VP8 " && firstChunkSize >= 10) {
    const vp8Head = await reader.readBytes(10)
    if (
      !vp8Head ||
      vp8Head[3] !== 0x9d ||
      vp8Head[4] !== 0x01 ||
      vp8Head[5] !== 0x2a
    ) {
      throw new MediaStorageError(
        MediaStorageErrorCode.INVALID_MEDIA_STRUCTURE,
        "Invalid WebP VP8 keyframe header"
      )
    }
    const width = vp8Head.readUInt16LE(6) & 0x3fff
    const height = vp8Head.readUInt16LE(8) & 0x3fff
    if (width <= 0 || height <= 0) {
      throw new MediaStorageError(MediaStorageErrorCode.INVALID_MEDIA_STRUCTURE)
    }
    reader.seek(20 + firstChunkSize + (firstChunkSize & 1))
  } else if (firstFourCc === "VP8L" && firstChunkSize >= 5) {
    const vp8lHead = await reader.readBytes(5)
    if (!vp8lHead || vp8lHead[0] !== 0x2f) {
      throw new MediaStorageError(
        MediaStorageErrorCode.INVALID_MEDIA_STRUCTURE,
        "Invalid WebP VP8L signature"
      )
    }
    reader.seek(20 + firstChunkSize + (firstChunkSize & 1))
  } else if (firstFourCc === "VP8X" && firstChunkSize >= 10) {
    const vp8xHead = await reader.readBytes(10)
    if (!vp8xHead) {
      throw new MediaStorageError(MediaStorageErrorCode.INVALID_MEDIA_STRUCTURE)
    }
    const wMinus1 = vp8xHead[4]! | (vp8xHead[5]! << 8) | (vp8xHead[6]! << 16)
    const hMinus1 = vp8xHead[7]! | (vp8xHead[8]! << 8) | (vp8xHead[9]! << 16)
    if (wMinus1 + 1 <= 0 || hMinus1 + 1 <= 0) {
      throw new MediaStorageError(MediaStorageErrorCode.INVALID_MEDIA_STRUCTURE)
    }
    reader.seek(20 + firstChunkSize + (firstChunkSize & 1))
  } else {
    throw new MediaStorageError(MediaStorageErrorCode.INVALID_MEDIA_STRUCTURE)
  }

  let hasImageFrame = firstFourCc === "VP8 " || firstFourCc === "VP8L"
  while (reader.pos < riffEnd) {
    if (reader.pos + 8 > riffEnd) {
      throw new MediaStorageError(
        MediaStorageErrorCode.INVALID_MEDIA_STRUCTURE,
        "Truncated trailing WebP chunk header"
      )
    }
    const ch = await reader.readBytes(8)
    if (!ch) {
      throw new MediaStorageError(MediaStorageErrorCode.INVALID_MEDIA_STRUCTURE)
    }
    const fourCc = ch.subarray(0, 4).toString("ascii")
    const sz = ch.readUInt32LE(4)
    if (reader.pos + sz > riffEnd) {
      throw new MediaStorageError(
        MediaStorageErrorCode.INVALID_MEDIA_STRUCTURE,
        "Truncated WebP chunk payload"
      )
    }
    if (fourCc === "VP8 " || fourCc === "VP8L" || fourCc === "ANMF") {
      hasImageFrame = true
    }
    const nextPos = reader.pos + sz + (sz & 1)
    reader.seek(Math.min(nextPos, riffEnd))
  }

  if (!hasImageFrame) {
    throw new MediaStorageError(
      MediaStorageErrorCode.INVALID_MEDIA_STRUCTURE,
      "WebP missing image frame chunk"
    )
  }
}

async function validateGifStructure(
  fh: fs.promises.FileHandle,
  fileSize: number
): Promise<void> {
  if (fileSize < 20) {
    throw new MediaStorageError(
      MediaStorageErrorCode.INVALID_MEDIA_STRUCTURE,
      "Truncated GIF file"
    )
  }

  const reader = new FileByteReader(fh, fileSize)
  const header = await reader.readBytes(13)
  if (!header) {
    throw new MediaStorageError(MediaStorageErrorCode.INVALID_MEDIA_STRUCTURE)
  }

  const sig = header.subarray(0, 6).toString("ascii")
  if (sig !== "GIF87a" && sig !== "GIF89a") {
    throw new MediaStorageError(MediaStorageErrorCode.INVALID_MEDIA_STRUCTURE)
  }

  const width = header.readUInt16LE(6)
  const height = header.readUInt16LE(8)
  if (width <= 0 || height <= 0) {
    throw new MediaStorageError(
      MediaStorageErrorCode.INVALID_MEDIA_STRUCTURE,
      "Invalid GIF dimensions"
    )
  }

  const packed = header[10]!
  const hasGct = (packed & 0x80) !== 0
  const gctSize = hasGct ? 3 * (1 << ((packed & 0x07) + 1)) : 0
  if (13 + gctSize >= fileSize) {
    throw new MediaStorageError(
      MediaStorageErrorCode.INVALID_MEDIA_STRUCTURE,
      "Truncated GIF global color table"
    )
  }
  reader.seek(13 + gctSize)

  let hasImageDescriptor = false
  let seenTrailer = false

  while (reader.pos < fileSize) {
    const introducer = await reader.readByte()
    if (introducer === null) break
    if (introducer === 0x3b) {
      seenTrailer = true
      break
    }
    if (introducer === 0x21) {
      // Extension block
      const label = await reader.readByte()
      if (label === null) {
        throw new MediaStorageError(
          MediaStorageErrorCode.INVALID_MEDIA_STRUCTURE
        )
      }
      while (true) {
        const subLen = await reader.readByte()
        if (subLen === null) {
          throw new MediaStorageError(
            MediaStorageErrorCode.INVALID_MEDIA_STRUCTURE
          )
        }
        if (subLen === 0) break
        if (reader.pos + subLen > fileSize) {
          throw new MediaStorageError(
            MediaStorageErrorCode.INVALID_MEDIA_STRUCTURE
          )
        }
        reader.seek(reader.pos + subLen)
      }
      continue
    }
    if (introducer === 0x2c) {
      // Image Descriptor
      const imgDesc = await reader.readBytes(9)
      if (!imgDesc) {
        throw new MediaStorageError(
          MediaStorageErrorCode.INVALID_MEDIA_STRUCTURE
        )
      }
      const imgW = imgDesc.readUInt16LE(4)
      const imgH = imgDesc.readUInt16LE(6)
      if (imgW <= 0 || imgH <= 0) {
        throw new MediaStorageError(
          MediaStorageErrorCode.INVALID_MEDIA_STRUCTURE
        )
      }
      const imgPacked = imgDesc[8]!
      const hasLct = (imgPacked & 0x80) !== 0
      const lctSize = hasLct ? 3 * (1 << ((imgPacked & 0x07) + 1)) : 0
      if (reader.pos + lctSize + 1 > fileSize) {
        throw new MediaStorageError(
          MediaStorageErrorCode.INVALID_MEDIA_STRUCTURE
        )
      }
      reader.seek(reader.pos + lctSize)
      const lzwMinCodeSize = await reader.readByte()
      if (lzwMinCodeSize === null || lzwMinCodeSize > 12) {
        throw new MediaStorageError(
          MediaStorageErrorCode.INVALID_MEDIA_STRUCTURE
        )
      }
      while (true) {
        const subLen = await reader.readByte()
        if (subLen === null) {
          throw new MediaStorageError(
            MediaStorageErrorCode.INVALID_MEDIA_STRUCTURE
          )
        }
        if (subLen === 0) break
        if (reader.pos + subLen > fileSize) {
          throw new MediaStorageError(
            MediaStorageErrorCode.INVALID_MEDIA_STRUCTURE
          )
        }
        reader.seek(reader.pos + subLen)
      }
      hasImageDescriptor = true
      continue
    }
    throw new MediaStorageError(
      MediaStorageErrorCode.INVALID_MEDIA_STRUCTURE,
      "Corrupt GIF block marker"
    )
  }

  // Last byte must be GIF trailer 0x3B
  const lastByteBuf = Buffer.allocUnsafe(1)
  const { bytesRead } = await fh.read(lastByteBuf, 0, 1, fileSize - 1)
  if (
    bytesRead !== 1 ||
    lastByteBuf[0] !== 0x3b ||
    !hasImageDescriptor ||
    !seenTrailer
  ) {
    throw new MediaStorageError(
      MediaStorageErrorCode.INVALID_MEDIA_STRUCTURE,
      "Invalid or truncated GIF structure"
    )
  }
}

async function validateIsoBmffStructure(
  fh: fs.promises.FileHandle,
  fileSize: number,
  expectedMime: string
): Promise<void> {
  if (fileSize < 16) {
    throw new MediaStorageError(
      MediaStorageErrorCode.INVALID_MEDIA_STRUCTURE,
      "Truncated MP4/MOV file"
    )
  }

  const ZERO = BigInt(0)
  const ONE = BigInt(1)
  const EIGHT = BigInt(8)
  const SIXTEEN = BigInt(16)

  const fileSizeBig = BigInt(fileSize)
  let offset = ZERO
  let hasFtyp = false
  let hasMoov = false
  let hasQuicktimeTopLevel = false
  const headerBuf = Buffer.allocUnsafe(16)

  while (offset < fileSizeBig) {
    if (offset + EIGHT > fileSizeBig) {
      throw new MediaStorageError(
        MediaStorageErrorCode.INVALID_MEDIA_STRUCTURE,
        "Truncated ISO BMFF box header"
      )
    }

    const { bytesRead } = await fh.read(headerBuf, 0, 8, Number(offset))
    if (bytesRead < 8) {
      throw new MediaStorageError(MediaStorageErrorCode.INVALID_MEDIA_STRUCTURE)
    }

    const size32 = BigInt(headerBuf.readUInt32BE(0))
    const boxType = headerBuf.subarray(4, 8).toString("latin1")
    for (let i = 0; i < 4; i += 1) {
      const code = headerBuf[4 + i]!
      if (code < 0x20 || code > 0x7e) {
        throw new MediaStorageError(
          MediaStorageErrorCode.INVALID_MEDIA_STRUCTURE,
          "Invalid ISO BMFF box type"
        )
      }
    }

    let boxSize: bigint
    let headerSize = EIGHT
    if (size32 === ONE) {
      if (offset + SIXTEEN > fileSizeBig) {
        throw new MediaStorageError(
          MediaStorageErrorCode.INVALID_MEDIA_STRUCTURE,
          "Truncated 64-bit ISO BMFF box header"
        )
      }
      const extRead = await fh.read(headerBuf, 8, 8, Number(offset + EIGHT))
      if (extRead.bytesRead < 8) {
        throw new MediaStorageError(
          MediaStorageErrorCode.INVALID_MEDIA_STRUCTURE
        )
      }
      boxSize = headerBuf.readBigUInt64BE(8)
      headerSize = SIXTEEN
      if (boxSize < SIXTEEN) {
        throw new MediaStorageError(
          MediaStorageErrorCode.INVALID_MEDIA_STRUCTURE,
          "Invalid 64-bit ISO BMFF box size"
        )
      }
    } else if (size32 === ZERO) {
      boxSize = fileSizeBig - offset
    } else {
      if (size32 < EIGHT) {
        throw new MediaStorageError(
          MediaStorageErrorCode.INVALID_MEDIA_STRUCTURE,
          "Invalid ISO BMFF box size"
        )
      }
      boxSize = size32
    }

    if (offset + boxSize > fileSizeBig) {
      throw new MediaStorageError(
        MediaStorageErrorCode.INVALID_MEDIA_STRUCTURE,
        "Truncated ISO BMFF box payload"
      )
    }

    if (boxType === "ftyp") {
      if (boxSize < headerSize + EIGHT) {
        throw new MediaStorageError(
          MediaStorageErrorCode.INVALID_MEDIA_STRUCTURE,
          "Truncated ISO BMFF ftyp box"
        )
      }
      hasFtyp = true
    } else if (
      boxType === "wide" ||
      boxType === "mdat" ||
      boxType === "free"
    ) {
      hasQuicktimeTopLevel = true
    } else if (boxType === "moov") {
      if (boxSize <= headerSize) {
        throw new MediaStorageError(
          MediaStorageErrorCode.INVALID_MEDIA_STRUCTURE,
          "Empty ISO BMFF moov box"
        )
      }
      // Verify at least the first child box inside moov fits within moov bounds
      let moovCursor = offset + headerSize
      const moovEnd = offset + boxSize
      let sawMoovChild = false
      while (moovCursor < moovEnd) {
        if (moovCursor + EIGHT > moovEnd) {
          throw new MediaStorageError(
            MediaStorageErrorCode.INVALID_MEDIA_STRUCTURE,
            "Truncated child box inside moov"
          )
        }
        const childRead = await fh.read(headerBuf, 0, 8, Number(moovCursor))
        if (childRead.bytesRead < 8) {
          throw new MediaStorageError(
            MediaStorageErrorCode.INVALID_MEDIA_STRUCTURE
          )
        }
        const childSize32 = BigInt(headerBuf.readUInt32BE(0))
        let childSize: bigint
        if (childSize32 === ONE) {
          if (moovCursor + SIXTEEN > moovEnd) {
            throw new MediaStorageError(
              MediaStorageErrorCode.INVALID_MEDIA_STRUCTURE
            )
          }
          const cExt = await fh.read(
            headerBuf,
            8,
            8,
            Number(moovCursor + EIGHT)
          )
          if (cExt.bytesRead < 8) {
            throw new MediaStorageError(
              MediaStorageErrorCode.INVALID_MEDIA_STRUCTURE
            )
          }
          childSize = headerBuf.readBigUInt64BE(8)
          if (childSize < SIXTEEN) {
            throw new MediaStorageError(
              MediaStorageErrorCode.INVALID_MEDIA_STRUCTURE
            )
          }
        } else if (childSize32 === ZERO) {
          childSize = moovEnd - moovCursor
        } else {
          if (childSize32 < EIGHT) {
            throw new MediaStorageError(
              MediaStorageErrorCode.INVALID_MEDIA_STRUCTURE
            )
          }
          childSize = childSize32
        }
        if (moovCursor + childSize > moovEnd) {
          throw new MediaStorageError(
            MediaStorageErrorCode.INVALID_MEDIA_STRUCTURE,
            "Truncated child box inside moov"
          )
        }
        sawMoovChild = true
        moovCursor += childSize
      }
      if (!sawMoovChild) {
        throw new MediaStorageError(
          MediaStorageErrorCode.INVALID_MEDIA_STRUCTURE
        )
      }
      hasMoov = true
    }

    offset += boxSize
  }

  const validPrefix =
    hasFtyp || (expectedMime === "video/quicktime" && hasQuicktimeTopLevel)
  if (!validPrefix || !hasMoov || offset !== fileSizeBig) {
    throw new MediaStorageError(
      MediaStorageErrorCode.INVALID_MEDIA_STRUCTURE,
      "Invalid ISO BMFF container (missing ftyp or moov)"
    )
  }
}

function readEbmlVint(
  buf: Buffer,
  offset: number
): { value: number; length: number; isUnknown: boolean } | null {
  if (offset >= buf.length) return null
  const first = buf[offset]!
  if (first === 0) return null

  let length = 1
  let mask = 0x80
  while ((first & mask) === 0) {
    mask >>= 1
    length += 1
    if (length > 8) return null
  }
  if (offset + length > buf.length) return null

  let value = first & (mask - 1)
  let allOnes = value === mask - 1
  for (let i = 1; i < length; i += 1) {
    const b = buf[offset + i]!
    if (b !== 0xff) allOnes = false
    value = value * 256 + b
  }
  return { value, length, isUnknown: allOnes }
}

async function validateWebmStructure(
  fh: fs.promises.FileHandle,
  fileSize: number
): Promise<void> {
  if (fileSize < 16) {
    throw new MediaStorageError(
      MediaStorageErrorCode.INVALID_MEDIA_STRUCTURE,
      "Truncated WebM file"
    )
  }

  const probeLen = Math.min(fileSize, 4096)
  const buf = Buffer.allocUnsafe(probeLen)
  const { bytesRead } = await fh.read(buf, 0, probeLen, 0)
  if (bytesRead < 16) {
    throw new MediaStorageError(MediaStorageErrorCode.INVALID_MEDIA_STRUCTURE)
  }

  // EBML Header ID: 1A 45 DF A3
  if (
    buf[0] !== 0x1a ||
    buf[1] !== 0x45 ||
    buf[2] !== 0xdf ||
    buf[3] !== 0xa3
  ) {
    throw new MediaStorageError(MediaStorageErrorCode.INVALID_MEDIA_STRUCTURE)
  }

  const ebmlSize = readEbmlVint(buf, 4)
  if (!ebmlSize || ebmlSize.isUnknown || ebmlSize.value <= 0) {
    throw new MediaStorageError(
      MediaStorageErrorCode.INVALID_MEDIA_STRUCTURE,
      "Invalid WebM EBML header size"
    )
  }

  let cursor = 4 + ebmlSize.length + ebmlSize.value
  if (cursor >= fileSize) {
    throw new MediaStorageError(
      MediaStorageErrorCode.INVALID_MEDIA_STRUCTURE,
      "WebM contains no payload after EBML header"
    )
  }

  // Skip optional Void (EC) elements if present before Segment
  while (cursor < bytesRead && buf[cursor] === 0xec) {
    const voidSize = readEbmlVint(buf, cursor + 1)
    if (!voidSize || voidSize.isUnknown) break
    cursor = cursor + 1 + voidSize.length + voidSize.value
  }

  if (cursor + 5 > bytesRead) {
    throw new MediaStorageError(
      MediaStorageErrorCode.INVALID_MEDIA_STRUCTURE,
      "WebM missing Segment header"
    )
  }

  // Segment ID: 18 53 80 67
  if (
    buf[cursor] !== 0x18 ||
    buf[cursor + 1] !== 0x53 ||
    buf[cursor + 2] !== 0x80 ||
    buf[cursor + 3] !== 0x67
  ) {
    throw new MediaStorageError(
      MediaStorageErrorCode.INVALID_MEDIA_STRUCTURE,
      "WebM missing Segment marker 18 53 80 67"
    )
  }

  const segSize = readEbmlVint(buf, cursor + 4)
  if (!segSize) {
    throw new MediaStorageError(
      MediaStorageErrorCode.INVALID_MEDIA_STRUCTURE,
      "Truncated WebM Segment size"
    )
  }

  const segDataStart = cursor + 4 + segSize.length
  if (segDataStart >= fileSize) {
    throw new MediaStorageError(
      MediaStorageErrorCode.INVALID_MEDIA_STRUCTURE,
      "WebM Segment has no content"
    )
  }

  if (!segSize.isUnknown) {
    if (segSize.value <= 0 || segDataStart + segSize.value > fileSize) {
      throw new MediaStorageError(
        MediaStorageErrorCode.INVALID_MEDIA_STRUCTURE,
        "Truncated WebM Segment payload"
      )
    }
  }
}

async function runLayer1StructureCheck(
  filePath: string,
  mimeType: string
): Promise<void> {
  let stat: fs.Stats
  try {
    stat = await fs.promises.stat(/* turbopackIgnore: true */ filePath)
  } catch (err: unknown) {
    if ((err as NodeJS.ErrnoException).code === "ENOENT") {
      throw new MediaStorageError(MediaStorageErrorCode.MEDIA_FILE_NOT_FOUND)
    }
    throw err
  }

  if (!stat.isFile()) {
    throw new MediaStorageError(MediaStorageErrorCode.MEDIA_FILE_NOT_FOUND)
  }
  if (stat.size <= 0) {
    throw new MediaStorageError(
      MediaStorageErrorCode.INVALID_MEDIA_STRUCTURE,
      "Empty media file (0 bytes)"
    )
  }

  const fh = await fs.promises.open(/* turbopackIgnore: true */ filePath, "r")
  try {
    const probeBuf = Buffer.allocUnsafe(Math.min(512, stat.size))
    const { bytesRead } = await fh.read(probeBuf, 0, probeBuf.length, 0)
    const headerSlice = probeBuf.subarray(0, bytesRead)

    if (isHtmlOrTextErrorPayload(headerSlice)) {
      throw new MediaStorageError(
        MediaStorageErrorCode.INVALID_MEDIA_STRUCTURE,
        "HTML, XML, or JSON error payload rejected"
      )
    }

    if (mimeType === "image/png") {
      await validatePngStructure(fh, stat.size)
    } else if (mimeType === "image/jpeg") {
      await validateJpegStructure(fh, stat.size)
    } else if (mimeType === "image/webp") {
      await validateWebpStructure(fh, stat.size)
    } else if (mimeType === "image/gif") {
      await validateGifStructure(fh, stat.size)
    } else if (mimeType === "video/mp4" || mimeType === "video/quicktime") {
      await validateIsoBmffStructure(fh, stat.size, mimeType)
    } else if (mimeType === "video/webm") {
      await validateWebmStructure(fh, stat.size)
    } else {
      throw new MediaStorageError(
        MediaStorageErrorCode.INVALID_MEDIA_STRUCTURE,
        `Unsupported media MIME type: ${mimeType}`
      )
    }
  } finally {
    await fh.close().catch(() => {})
  }
}

// =========================================================================
// Layer 2: Python Pillow / OpenCV Decoder Pool (crawlers.common.http)
// =========================================================================

const PYTHON_VERIFIER_SCRIPT = [
  "import json, sys",
  "try:",
  "    from crawlers.common.http import verify_media_structure",
  "    _IMPORT_ERR = None",
  "except Exception as exc:",
  "    verify_media_structure = None",
  "    _IMPORT_ERR = f'{type(exc).__name__}: {exc}'",
  "",
  "for raw_line in sys.stdin:",
  "    line = raw_line.strip()",
  "    if not line:",
  "        continue",
  "    try:",
  "        req = json.loads(line)",
  "    except Exception as exc:",
  "        sys.stdout.write(json.dumps({'id': None, 'ok': False, 'kind': 'protocol_error', 'error': str(exc)}) + '\\n')",
  "        sys.stdout.flush()",
  "        continue",
  "    req_id = req.get('id')",
  "    if req.get('cmd') == 'quit':",
  "        sys.stdout.write(json.dumps({'id': req_id, 'ok': True}) + '\\n')",
  "        sys.stdout.flush()",
  "        break",
  "    if verify_media_structure is None:",
  "        sys.stdout.write(json.dumps({'id': req_id, 'ok': False, 'kind': 'verifier_unavailable', 'error': _IMPORT_ERR}) + '\\n')",
  "        sys.stdout.flush()",
  "        continue",
  "    try:",
  "        verify_media_structure(req['filePath'], req['mimeType'])",
  "        sys.stdout.write(json.dumps({'id': req_id, 'ok': True}) + '\\n')",
  "    except Exception as exc:",
  "        sys.stdout.write(json.dumps({'id': req_id, 'ok': False, 'kind': 'invalid_media', 'error': f'{type(exc).__name__}: {exc}'}) + '\\n')",
  "    sys.stdout.flush()",
].join("\n")

function findWorkspaceRootWithCrawlers(): string | null {
  const candidates: string[] = []
  const envRoot = process.env.PROMPT_CRAWLERS_ROOT?.trim()
  if (envRoot) {
    candidates.push(path.resolve(/* turbopackIgnore: true */ envRoot))
  }

  let cursor = path.resolve(/* turbopackIgnore: true */ process.cwd())
  for (let i = 0; i < 6; i += 1) {
    candidates.push(cursor)
    const parent = path.dirname(cursor)
    if (parent === cursor) break
    cursor = parent
  }

  try {
    const currentFile = fileURLToPath(import.meta.url)
    let modCursor = path.dirname(currentFile)
    for (let i = 0; i < 7; i += 1) {
      candidates.push(modCursor)
      const parent = path.dirname(modCursor)
      if (parent === modCursor) break
      modCursor = parent
    }
  } catch {
    // Ignore when bundled into an environment without file: import.meta.url
  }

  for (const dir of candidates) {
    const httpPy = path.join(
      /* turbopackIgnore: true */ dir,
      "crawlers",
      "common",
      "http.py"
    )
    if (fs.existsSync(/* turbopackIgnore: true */ httpPy)) {
      return dir
    }
  }

  return null
}

function resolveMediaVerifierPythonVenv(
  workspaceRoot: string | null,
  explicitPythonBin?: string
): string | null {
  if (explicitPythonBin) {
    return explicitPythonBin
  }

  const envVars = [
    process.env.PROMPT_PYTHON_BIN,
    process.env.PROMPT_CRAWLER_PYTHON,
    process.env.PROMPT_PYTHON_EXECUTABLE,
  ]
  for (const rawEnv of envVars) {
    const trimmed = rawEnv?.trim()
    if (trimmed) {
      const resolved = path.resolve(/* turbopackIgnore: true */ trimmed)
      if (fs.existsSync(/* turbopackIgnore: true */ resolved)) {
        return resolved
      }
    }
  }

  const isWin = process.platform === "win32"
  const binParts = isWin ? ["Scripts", "python.exe"] : ["bin", "python"]
  const candidatePaths: string[] = []

  if (workspaceRoot) {
    candidatePaths.push(
      path.resolve(
        /* turbopackIgnore: true */ workspaceRoot,
        "..",
        "claude-storage-local",
        "prompt-crawler",
        ".venv",
        ...binParts
      ),
      path.resolve(
        /* turbopackIgnore: true */ workspaceRoot,
        "..",
        "..",
        "claude-storage-local",
        "prompt-crawler",
        ".venv",
        ...binParts
      ),
      path.resolve(
        /* turbopackIgnore: true */ workspaceRoot,
        "crawlers",
        ".venv",
        ...binParts
      ),
      path.resolve(
        /* turbopackIgnore: true */ workspaceRoot,
        ".venv",
        ...binParts
      ),
      path.resolve(
        /* turbopackIgnore: true */ workspaceRoot,
        "app",
        ".venv",
        ...binParts
      )
    )
  }

  candidatePaths.push(
    path.resolve(
      /* turbopackIgnore: true */ process.cwd(),
      ".venv",
      ...binParts
    )
  )

  if (isWin) {
    candidatePaths.push(
      resolveRuntimeDefaultRoot([
        "D:",
        "claude-storage-local",
        "prompt-crawler",
        ".venv",
        "Scripts",
        "python.exe",
      ])
    )
  }

  for (const cand of candidatePaths) {
    if (fs.existsSync(/* turbopackIgnore: true */ cand)) {
      return cand
    }
  }

  return null
}

interface PendingVerification {
  resolve: (result: { ok: boolean; kind?: string; error?: string }) => void
  reject: (err: Error) => void
  timer: NodeJS.Timeout
}

interface VerifierWorkerState {
  proc: ChildProcess
  pythonBin: string
  workspaceRoot: string
  nextId: number
  lineBuffer: string
  pending: Map<number, PendingVerification>
  closed: boolean
}

let activeWorker: VerifierWorkerState | null = null

function rejectAllPending(
  worker: VerifierWorkerState,
  reason: string
): void {
  for (const [, entry] of worker.pending) {
    clearTimeout(entry.timer)
    entry.reject(new Error(reason))
  }
  worker.pending.clear()
}

function getOrSpawnVerifierWorker(
  pythonBin: string,
  workspaceRoot: string
): VerifierWorkerState {
  if (
    activeWorker &&
    !activeWorker.closed &&
    activeWorker.pythonBin === pythonBin &&
    activeWorker.workspaceRoot === workspaceRoot &&
    activeWorker.proc.exitCode === null &&
    !activeWorker.proc.killed
  ) {
    return activeWorker
  }

  if (activeWorker) {
    const stale = activeWorker
    activeWorker = null
    stale.closed = true
    rejectAllPending(stale, "Python media verifier worker replaced")
    try {
      stale.proc.kill("SIGKILL")
    } catch {
      // ignore
    }
  }

  const proc = spawn(pythonBin, ["-u", "-c", PYTHON_VERIFIER_SCRIPT], {
    cwd: /* turbopackIgnore: true */ workspaceRoot,
    env: {
      NODE_ENV: process.env.NODE_ENV ?? "development",
      PATH: process.env.PATH,
      SYSTEMROOT: process.env.SYSTEMROOT,
      TEMP: process.env.TEMP,
      TMP: process.env.TMP,
      HOME: process.env.HOME,
      USERPROFILE: process.env.USERPROFILE,
      APPDATA: process.env.APPDATA,
      LOCALAPPDATA: process.env.LOCALAPPDATA,
      PYTHONPATH: workspaceRoot,
      PYTHONSAFEPATH: "1",
      PYTHONNOUSERSITE: "1",
      PYTHONUTF8: "1",
      PYTHONIOENCODING: "utf-8",
      OPENCV_LOG_LEVEL: "OFF",
      OPENCV_FFMPEG_LOGLEVEL: "-8",
    },
    stdio: ["pipe", "pipe", "pipe"],
  })

  // Unref process and stdio handles so an idle pool never keeps Node alive unexpectedly
  proc.unref()

  const state: VerifierWorkerState = {
    proc,
    pythonBin,
    workspaceRoot,
    nextId: 1,
    lineBuffer: "",
    pending: new Map(),
    closed: false,
  }

  proc.stdout?.on("data", (chunk: Buffer) => {
    state.lineBuffer += chunk.toString("utf-8")
    const lines = state.lineBuffer.split("\n")
    state.lineBuffer = lines.pop() ?? ""
    for (const rawLine of lines) {
      const trimmed = rawLine.trim()
      if (!trimmed) continue
      try {
        const parsed = JSON.parse(trimmed) as {
          id: number | null
          ok: boolean
          kind?: string
          error?: string
        }
        if (typeof parsed.id === "number") {
          const entry = state.pending.get(parsed.id)
          if (entry) {
            state.pending.delete(parsed.id)
            clearTimeout(entry.timer)
            entry.resolve(parsed)
          }
        }
      } catch {
        // Ignore unparseable stdout line
      }
    }
  })

  // Drain stderr so OpenCV / FFmpeg logs cannot fill pipe buffer
  proc.stderr?.on("data", () => {})

  proc.on("error", (err) => {
    state.closed = true
    if (activeWorker === state) {
      activeWorker = null
    }
    rejectAllPending(state, `Python verifier process error: ${err.message}`)
  })

  proc.on("close", (code, sig) => {
    state.closed = true
    if (activeWorker === state) {
      activeWorker = null
    }
    rejectAllPending(
      state,
      `Python verifier exited unexpectedly (code=${code ?? "null"}, signal=${sig ?? "null"})`
    )
  })

  activeWorker = state
  return state
}

/**
 * Cleanly terminates the persistent Python Pillow/OpenCV media verifier pool.
 */
export async function closeMediaVerifierPool(): Promise<void> {
  const worker = activeWorker
  activeWorker = null
  if (!worker) return

  worker.closed = true
  rejectAllPending(worker, "Media verifier pool closed")

  const proc = worker.proc
  if (proc.exitCode !== null || proc.signalCode !== null) {
    return
  }

  await new Promise<void>((resolve) => {
    let settled = false
    const finish = () => {
      if (settled) return
      settled = true
      clearTimeout(forceKillTimer)
      resolve()
    }

    const forceKillTimer = setTimeout(() => {
      try {
        proc.kill("SIGKILL")
      } catch {
        // ignore
      }
      finish()
    }, 1500)
    forceKillTimer.unref()

    proc.once("close", finish)
    proc.once("exit", finish)

    try {
      proc.stdin?.end(JSON.stringify({ id: 0, cmd: "quit" }) + "\n")
    } catch {
      try {
        proc.kill("SIGTERM")
      } catch {
        finish()
      }
    }
  })
}

async function runLayer2PythonDecode(
  filePath: string,
  mimeType: string,
  decoderMode: MediaDecoderMode,
  explicitPythonBin?: string
): Promise<void> {
  const workspaceRoot = findWorkspaceRootWithCrawlers()
  const pythonBin = resolveMediaVerifierPythonVenv(
    workspaceRoot,
    explicitPythonBin
  )

  if (!workspaceRoot || !pythonBin) {
    if (decoderMode === "required") {
      throw new MediaStorageError(
        MediaStorageErrorCode.INVALID_MEDIA_STRUCTURE,
        "Python media verifier is required but unavailable"
      )
    }
    return
  }

  // If explicitPythonBin was provided and doesn't exist (unless bare binary name), fail cleanly
  if (
    explicitPythonBin &&
    (explicitPythonBin.includes("/") || explicitPythonBin.includes("\\")) &&
    !fs.existsSync(/* turbopackIgnore: true */ explicitPythonBin)
  ) {
    if (decoderMode === "required") {
      throw new MediaStorageError(
        MediaStorageErrorCode.INVALID_MEDIA_STRUCTURE,
        "Configured Python media verifier binary was not found"
      )
    }
    return
  }

  let response: { ok: boolean; kind?: string; error?: string }
  try {
    const worker = getOrSpawnVerifierWorker(pythonBin, workspaceRoot)
    const id = worker.nextId
    worker.nextId += 1

    response = await new Promise<{
      ok: boolean
      kind?: string
      error?: string
    }>((resolve, reject) => {
      const timer = setTimeout(() => {
        worker.pending.delete(id)
        reject(new Error("Python media verifier timed out"))
      }, 15_000)
      timer.unref()

      worker.pending.set(id, { resolve, reject, timer })

      const payload = JSON.stringify({ id, filePath, mimeType }) + "\n"
      try {
        worker.proc.stdin?.write(payload, "utf-8", (writeErr) => {
          if (writeErr) {
            const pendingEntry = worker.pending.get(id)
            if (pendingEntry) {
              worker.pending.delete(id)
              clearTimeout(pendingEntry.timer)
              pendingEntry.reject(writeErr)
            }
          }
        })
      } catch (err) {
        worker.pending.delete(id)
        clearTimeout(timer)
        reject(err instanceof Error ? err : new Error(String(err)))
      }
    })
  } catch (err) {
    if (decoderMode === "required") {
      throw new MediaStorageError(
        MediaStorageErrorCode.INVALID_MEDIA_STRUCTURE,
        `Python media verifier failed: ${err instanceof Error ? err.message : String(err)}`
      )
    }
    // In auto mode, only skip if verifier process itself could not run
    return
  }

  if (response.ok) {
    return
  }

  if (response.kind === "verifier_unavailable") {
    if (decoderMode === "required") {
      throw new MediaStorageError(
        MediaStorageErrorCode.INVALID_MEDIA_STRUCTURE,
        "Python Pillow/OpenCV verifier dependencies are unavailable"
      )
    }
    return
  }

  throw new MediaStorageError(
    MediaStorageErrorCode.INVALID_MEDIA_STRUCTURE,
    "Media verification failed: file is corrupt or truncated"
  )
}

/**
 * Verifies the structural integrity of a media file on disk using:
 *   - Layer 1: Strict TypeScript container & bitstream parser
 *   - Layer 2: Python Pillow / OpenCV decoder pool (`crawlers.common.http.verify_media_structure`)
 */
export async function verifyMediaStructure(
  filePath: string,
  expectedOrDetectedMime?: string | null,
  options: VerifyMediaOptions = {}
): Promise<{ detectedMime: string; byteSize: bigint }> {
  let stat: fs.Stats
  try {
    stat = await fs.promises.stat(/* turbopackIgnore: true */ filePath)
  } catch (err: unknown) {
    if ((err as NodeJS.ErrnoException).code === "ENOENT") {
      throw new MediaStorageError(MediaStorageErrorCode.MEDIA_FILE_NOT_FOUND)
    }
    throw err
  }

  if (!stat.isFile()) {
    throw new MediaStorageError(MediaStorageErrorCode.MEDIA_FILE_NOT_FOUND)
  }

  if (stat.size <= 0) {
    throw new MediaStorageError(
      MediaStorageErrorCode.INVALID_MEDIA_STRUCTURE,
      "Empty media file (0 bytes)"
    )
  }

  if (options.maxBytes !== undefined && stat.size > options.maxBytes) {
    throw new MediaStorageError(
      MediaStorageErrorCode.MEDIA_TOO_LARGE,
      `Media file exceeds maxBytes (${options.maxBytes})`
    )
  }

  const fh = await fs.promises.open(/* turbopackIgnore: true */ filePath, "r")
  let headerBuffer: Buffer
  try {
    const probeLen = Math.min(512, stat.size)
    headerBuffer = Buffer.allocUnsafe(probeLen)
    const { bytesRead } = await fh.read(headerBuffer, 0, probeLen, 0)
    headerBuffer = headerBuffer.subarray(0, bytesRead)
  } finally {
    await fh.close().catch(() => {})
  }

  if (isHtmlOrTextErrorPayload(headerBuffer)) {
    throw new MediaStorageError(
      MediaStorageErrorCode.INVALID_MEDIA_STRUCTURE,
      "HTML, XML, or JSON error payload rejected"
    )
  }

  const detectedMime = detectMagicMime(headerBuffer)
  if (!detectedMime) {
    throw new MediaStorageError(MediaStorageErrorCode.INVALID_MAGIC_BYTES)
  }

  let effectiveMime = detectedMime
  if (expectedOrDetectedMime) {
    validateMagicBytes(headerBuffer, expectedOrDetectedMime)
    const compat = resolveCompatibleMime(expectedOrDetectedMime, detectedMime)
    if (!compat) {
      throw new MediaStorageError(MediaStorageErrorCode.INVALID_MAGIC_BYTES)
    }
    effectiveMime = compat
  }

  // Layer 1: Strict TypeScript container / bitstream structural check
  await runLayer1StructureCheck(filePath, effectiveMime)

  // Layer 2: Python Pillow / OpenCV decoder pool
  const decoderMode: MediaDecoderMode = options.decoderMode ?? "auto"
  if (decoderMode !== "ts-only") {
    await runLayer2PythonDecode(
      filePath,
      effectiveMime,
      decoderMode,
      options.pythonBin
    )
  }

  return {
    detectedMime: effectiveMime,
    byteSize: BigInt(stat.size),
  }
}

/**
 * Computes SHA-256 and byteSize of a media file via stream,
 * verifies magic bytes, structural integrity (TS + Pillow/OpenCV), and checksum.
 */
export async function verifyFileMimeAndChecksum(
  filePath: string,
  expectedMime?: string | null,
  expectedSha256?: string | null,
  options: VerifyMediaOptions = {}
): Promise<MediaVerificationResult> {
  let stat: fs.Stats
  try {
    stat = await fs.promises.stat(/* turbopackIgnore: true */ filePath)
  } catch (err: unknown) {
    if ((err as NodeJS.ErrnoException).code === "ENOENT") {
      throw new MediaStorageError(MediaStorageErrorCode.MEDIA_FILE_NOT_FOUND)
    }
    throw err
  }

  if (!stat.isFile()) {
    throw new MediaStorageError(MediaStorageErrorCode.MEDIA_FILE_NOT_FOUND)
  }

  if (stat.size <= 0) {
    throw new MediaStorageError(
      MediaStorageErrorCode.INVALID_MEDIA_STRUCTURE,
      "Empty media file (0 bytes)"
    )
  }

  if (options.maxBytes !== undefined && stat.size > options.maxBytes) {
    throw new MediaStorageError(
      MediaStorageErrorCode.MEDIA_TOO_LARGE,
      `Media file exceeds maxBytes (${options.maxBytes})`
    )
  }

  const byteSize = BigInt(stat.size)

  const hash = createHash("sha256")
  let headerBuffer: Buffer = Buffer.alloc(0)
  const MAX_HEADER_BYTES = 512

  await new Promise<void>((resolve, reject) => {
    const stream = fs.createReadStream(/* turbopackIgnore: true */ filePath)
    stream.on("data", (chunk: string | Buffer) => {
      const buf = typeof chunk === "string" ? Buffer.from(chunk) : chunk
      hash.update(buf)
      if (headerBuffer.length < MAX_HEADER_BYTES) {
        const needed = MAX_HEADER_BYTES - headerBuffer.length
        const slice = buf.subarray(0, needed)
        headerBuffer = Buffer.concat([headerBuffer, slice])
      }
    })
    stream.on("error", (err) => reject(err))
    stream.on("end", () => resolve())
  })

  const sha256 = hash.digest("hex").toLowerCase()

  if (isHtmlOrTextErrorPayload(headerBuffer)) {
    throw new MediaStorageError(
      MediaStorageErrorCode.INVALID_MEDIA_STRUCTURE,
      "HTML, XML, or JSON error payload rejected"
    )
  }

  const detectedMime = detectMagicMime(headerBuffer)

  if (expectedMime) {
    validateMagicBytes(headerBuffer, expectedMime)
  } else if (!detectedMime) {
    throw new MediaStorageError(MediaStorageErrorCode.INVALID_MAGIC_BYTES)
  }

  const effectiveMime = resolveCompatibleMime(expectedMime, detectedMime)
  if (!effectiveMime) {
    throw new MediaStorageError(MediaStorageErrorCode.INVALID_MAGIC_BYTES)
  }

  if (expectedSha256) {
    const cleanExpected = expectedSha256.trim().toLowerCase()
    if (sha256 !== cleanExpected) {
      throw new MediaStorageError(MediaStorageErrorCode.CHECKSUM_MISMATCH)
    }
  }

  // Structural verification (always runs even when expectedMime was not provided)
  await verifyMediaStructure(filePath, effectiveMime, options)

  return {
    byteSize,
    sha256,
    detectedMime: effectiveMime,
  }
}

/**
 * Atomically copies a source media file to the managed storage destination.
 * Workflow:
 *   1. Resolves target path safely via `resolveManagedMediaFilePath`.
 *   2. If `sourceRoot` is specified, enforces symlink/junction/directory containment on `sourceFilePath`.
 *   3. Idempotent check: if destination already exists and passes structural & SHA-256 verification, returns immediately.
 *   4. Writes to temporary file: `${targetPath}.${randomUUID()}.part`.
 *   5. Verifies magic bytes, structure, checksum, and byteSize on the `.part` file.
 *   6. Atomically renames `.part` to `targetPath`.
 *   7. Cleans up `.part` file on any failure.
 */
export async function copyMediaToManagedStorage(
  input: CopyMediaInput
): Promise<CopyMediaResult> {
  const targetPath = resolveManagedMediaFilePath(
    input.storageKey,
    input.customRoot
  )

  if (
    !input.sourceFilePath ||
    typeof input.sourceFilePath !== "string" ||
    CONTROL_CHAR_REGEX.test(input.sourceFilePath)
  ) {
    throw new MediaStorageError(MediaStorageErrorCode.INVALID_MEDIA_PATH)
  }

  let resolvedSourcePath = input.sourceFilePath
  if (input.sourceRoot !== undefined) {
    if (
      typeof input.sourceRoot !== "string" ||
      !input.sourceRoot.trim()
    ) {
      throw new MediaStorageError(MediaStorageErrorCode.INVALID_MEDIA_PATH)
    }
    const sourceRootResolved = path.resolve(
      /* turbopackIgnore: true */ input.sourceRoot
    )
    let realSourceRoot: string
    try {
      realSourceRoot = fs.realpathSync(
        /* turbopackIgnore: true */ sourceRootResolved
      )
    } catch {
      throw new MediaStorageError(MediaStorageErrorCode.PATH_TRAVERSAL_DETECTED)
    }

    const srcLstat = safeLstatSync(input.sourceFilePath)
    if (!srcLstat) {
      throw new MediaStorageError(MediaStorageErrorCode.SOURCE_FILE_NOT_FOUND)
    }

    let realSource: string
    try {
      realSource = fs.realpathSync(
        /* turbopackIgnore: true */ input.sourceFilePath
      )
    } catch {
      throw new MediaStorageError(MediaStorageErrorCode.PATH_TRAVERSAL_DETECTED)
    }

    if (!isStrictSubpath(realSourceRoot, realSource)) {
      throw new MediaStorageError(MediaStorageErrorCode.PATH_TRAVERSAL_DETECTED)
    }

    if (srcLstat.isDirectory()) {
      throw new MediaStorageError(MediaStorageErrorCode.SOURCE_FILE_NOT_FOUND)
    }

    resolvedSourcePath = realSource
  }

  // Idempotent recovery check
  if (input.expectedSha256) {
    try {
      const stat = await fs.promises.stat(
        /* turbopackIgnore: true */ targetPath
      )
      if (stat.isFile()) {
        try {
          const existing = await verifyFileMimeAndChecksum(
            targetPath,
            input.expectedMime,
            input.expectedSha256,
            { decoderMode: input.decoderMode }
          )
          return {
            targetPath,
            byteSize: existing.byteSize,
            sha256: existing.sha256,
            detectedMime: existing.detectedMime,
            alreadyExisted: true,
          }
        } catch {
          // File exists but is corrupt or hash mismatched; proceed with atomic replacement
        }
      }
    } catch {
      // File does not exist yet; continue
    }
  }

  let sourceStat: fs.Stats
  try {
    sourceStat = await fs.promises.stat(
      /* turbopackIgnore: true */ resolvedSourcePath
    )
  } catch {
    throw new MediaStorageError(MediaStorageErrorCode.SOURCE_FILE_NOT_FOUND)
  }

  if (!sourceStat.isFile()) {
    throw new MediaStorageError(MediaStorageErrorCode.SOURCE_FILE_NOT_FOUND)
  }

  const targetDir = path.dirname(targetPath)
  await fs.promises.mkdir(/* turbopackIgnore: true */ targetDir, {
    recursive: true,
  })

  // Re-verify target containment after mkdir in case an intermediate symlink was raced
  const rootForCheck = input.customRoot ?? getPromptMediaRoot()
  resolveManagedMediaFilePath(input.storageKey, rootForCheck)

  const partPath = `${targetPath}.${randomUUID()}.part`

  try {
    await fs.promises.copyFile(
      /* turbopackIgnore: true */ resolvedSourcePath,
      /* turbopackIgnore: true */ partPath
    )

    const verified = await verifyFileMimeAndChecksum(
      partPath,
      input.expectedMime,
      input.expectedSha256,
      { decoderMode: input.decoderMode }
    )

    await fs.promises.rename(
      /* turbopackIgnore: true */ partPath,
      /* turbopackIgnore: true */ targetPath
    )

    return {
      targetPath,
      byteSize: verified.byteSize,
      sha256: verified.sha256,
      detectedMime: verified.detectedMime,
      alreadyExisted: false,
    }
  } catch (error) {
    try {
      await fs.promises.unlink(/* turbopackIgnore: true */ partPath)
    } catch {
      // Ignore cleanup error if part file does not exist
    }
    throw error
  }
}
