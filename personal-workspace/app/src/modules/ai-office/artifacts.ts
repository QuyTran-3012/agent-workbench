import "server-only"

import * as fs from "node:fs"
import * as path from "node:path"
import { createHash, randomUUID } from "node:crypto"
import type { Prisma } from "@/generated/prisma/client"

export const MAX_ARTIFACT_SIZE_BYTES = 10 * 1024 * 1024 // 10 MB limit
export const DEFAULT_ARTIFACTS_ROOT =
  process.env.AI_OFFICE_DATA_DIR ??
  (process.env.CLAUDE_STORAGE_LOCAL
    ? path.join(process.env.CLAUDE_STORAGE_LOCAL, "ai-office")
    : process.platform === "win32"
      ? "D:\\claude-storage-local\\ai-office"
      : "/tmp/claude-storage-local/ai-office")

export class ArtifactPathTraversalError extends Error {
  constructor(public readonly requestedPath: string) {
    super(`Path traversal rejected for artifact path: '${requestedPath}'`)
    this.name = "ArtifactPathTraversalError"
  }
}

export class ArtifactSymlinkError extends Error {
  constructor(public readonly resolvedPath: string) {
    super(`Symlinks are forbidden for artifact path: '${resolvedPath}'`)
    this.name = "ArtifactSymlinkError"
  }
}

export class ArtifactHashMismatchError extends Error {
  constructor(
    public readonly expectedSha256: string,
    public readonly actualSha256: string,
    public readonly filePath: string
  ) {
    super(
      `Artifact SHA256 mismatch for '${filePath}': expected '${expectedSha256}', got '${actualSha256}'`
    )
    this.name = "ArtifactHashMismatchError"
  }
}

export class ArtifactSizeLimitError extends Error {
  constructor(public readonly sizeBytes: number, public readonly maxBytes: number) {
    super(`Artifact size ${sizeBytes} bytes exceeds maximum allowed ${maxBytes} bytes`)
    this.name = "ArtifactSizeLimitError"
  }
}

/**
 * Validate that a relative path stays strictly inside baseDir and contains no traversal sequences.
 */
export function assertSafeArtifactPath(baseDir: string, relativePath: string): string {
  if (!relativePath || typeof relativePath !== "string") {
    throw new ArtifactPathTraversalError(String(relativePath))
  }

  // Reject null bytes and obvious traversal patterns
  if (
    relativePath.includes("\0") ||
    relativePath.includes("..") ||
    path.isAbsolute(relativePath) ||
    /^[a-zA-Z]:/.test(relativePath)
  ) {
    throw new ArtifactPathTraversalError(relativePath)
  }

  const normalizedBase = path.resolve(baseDir)
  const resolvedTarget = path.resolve(normalizedBase, relativePath)

  // Ensure resolvedTarget is within normalizedBase
  const relativeFromBase = path.relative(normalizedBase, resolvedTarget)
  if (
    relativeFromBase.startsWith("..") ||
    path.isAbsolute(relativeFromBase) ||
    resolvedTarget === normalizedBase
  ) {
    throw new ArtifactPathTraversalError(relativePath)
  }

  return resolvedTarget
}

/**
 * Check if any path segment or the target itself is a symlink.
 */
export async function assertNoSymlinks(targetPath: string, rootDir: string): Promise<void> {
  const normalizedRoot = path.resolve(rootDir)
  let current = path.resolve(targetPath)

  while (current.length >= normalizedRoot.length) {
    try {
      const stats = await fs.promises.lstat(current)
      if (stats.isSymbolicLink()) {
        throw new ArtifactSymlinkError(current)
      }
    } catch (err: unknown) {
      if ((err as NodeJS.ErrnoException).code !== "ENOENT") {
        throw err
      }
    }
    const parent = path.dirname(current)
    if (parent === current) break
    current = parent
  }
}

export function computeSha256(content: string | Buffer): string {
  return createHash("sha256").update(content).digest("hex")
}

export interface WriteArtifactResult {
  path: string
  sha256: string
  sizeBytes: number
}

/**
 * Atomically writes an artifact file: writes to a unique temporary file then renames.
 */
export async function writeArtifactAtomic(
  baseDir: string,
  relativePath: string,
  content: string | Buffer
): Promise<WriteArtifactResult> {
  const targetPath = assertSafeArtifactPath(baseDir, relativePath)
  const normalizedRoot = path.resolve(baseDir)
  await assertNoSymlinks(targetPath, normalizedRoot)

  const contentBuffer = Buffer.isBuffer(content) ? content : Buffer.from(content, "utf8")
  if (contentBuffer.length > MAX_ARTIFACT_SIZE_BYTES) {
    throw new ArtifactSizeLimitError(contentBuffer.length, MAX_ARTIFACT_SIZE_BYTES)
  }

  const sha256 = computeSha256(contentBuffer)
  const targetDir = path.dirname(targetPath)
  await fs.promises.mkdir(targetDir, { recursive: true })

  const tempFileName = `.tmp-${randomUUID()}-${Date.now()}`
  const tempFilePath = path.join(targetDir, tempFileName)

  try {
    await fs.promises.writeFile(tempFilePath, contentBuffer)
    await fs.promises.rename(tempFilePath, targetPath)
  } catch (err) {
    try {
      if (fs.existsSync(tempFilePath)) {
        await fs.promises.unlink(tempFilePath)
      }
    } catch {
      // ignore cleanup errors
    }
    throw err
  }

  return {
    path: targetPath,
    sha256,
    sizeBytes: contentBuffer.length,
  }
}

export interface ReadArtifactResult {
  content: string
  sha256: string
  sizeBytes: number
}

/**
 * Reads an artifact file and optionally verifies its SHA-256 checksum.
 */
export async function readArtifact(
  baseDir: string,
  relativePath: string,
  expectedSha256?: string
): Promise<ReadArtifactResult> {
  const targetPath = assertSafeArtifactPath(baseDir, relativePath)
  const normalizedRoot = path.resolve(baseDir)
  await assertNoSymlinks(targetPath, normalizedRoot)

  const stat = await fs.promises.stat(targetPath)
  if (stat.size > MAX_ARTIFACT_SIZE_BYTES) {
    throw new ArtifactSizeLimitError(stat.size, MAX_ARTIFACT_SIZE_BYTES)
  }
  const contentBuffer = await fs.promises.readFile(targetPath)
  const sha256 = computeSha256(contentBuffer)

  if (expectedSha256 && sha256.toLowerCase() !== expectedSha256.toLowerCase()) {
    throw new ArtifactHashMismatchError(expectedSha256, sha256, targetPath)
  }

  return {
    content: contentBuffer.toString("utf8"),
    sha256,
    sizeBytes: contentBuffer.length,
  }
}

/**
 * Get standard plan artifact directory.
 */
export function getPlanArtifactDir(
  projectKey: string,
  planVersion: number,
  baseDir: string = DEFAULT_ARTIFACTS_ROOT
): string {
  const planFolderName = `PLAN-${String(planVersion).padStart(3, "0")}`
  return path.join(baseDir, "projects", projectKey, "plans", planFolderName)
}

/**
 * Persist an artifact entry into Prisma db.
 */
export async function recordArtifactInDb(
  tx: Prisma.TransactionClient,
  params: {
    path: string
    type: string
    sha256: string
    planId?: string | null
    taskId?: string | null
    producedByRunId?: string | null
    version?: number
  }
) {
  return tx.aiOfficeArtifact.create({
    data: {
      path: params.path,
      type: params.type,
      sha256: params.sha256,
      planId: params.planId ?? null,
      taskId: params.taskId ?? null,
      producedByRunId: params.producedByRunId ?? null,
      version: params.version ?? 1,
    },
  })
}
