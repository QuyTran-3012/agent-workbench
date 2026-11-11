import "server-only"

import * as mediaStorage from "../media/storage"
import type { LegacyStorageAdapter } from "./types"

export function getPromptLegacyRoot(): string {
  return mediaStorage.getPromptLegacyRoot()
}

export function getPromptMediaRoot(): string {
  return mediaStorage.getPromptMediaRoot()
}

export function detectMimeTypeFromPath(
  filePath: string,
  hintMime?: string | null
): string {
  if (hintMime && hintMime.trim().length > 0) {
    return mediaStorage.normalizeMimeType(hintMime)
  }
  return mediaStorage.normalizeMimeType(
    filePath.endsWith(".mp4")
      ? "video/mp4"
      : filePath.endsWith(".webm")
        ? "video/webm"
        : filePath.endsWith(".mov")
          ? "video/quicktime"
          : filePath.endsWith(".png")
            ? "image/png"
            : filePath.endsWith(".webp")
              ? "image/webp"
              : filePath.endsWith(".gif")
                ? "image/gif"
                : "image/jpeg"
  )
}

export function resolveLegacyMediaFilePath(
  legacyRootOrRelPath: string,
  maybeRelPath?: string
): string {
  if (maybeRelPath !== undefined) {
    // Signature: (legacyRoot, relPath)
    return mediaStorage.resolveLegacyMediaFilePath(maybeRelPath, legacyRootOrRelPath)
  }
  // Signature: (relPath)
  return mediaStorage.resolveLegacyMediaFilePath(legacyRootOrRelPath)
}

export async function copyMediaToManagedStorage(input: {
  sourceFilePath: string
  storageKey: string
  mediaRoot?: string
  sourceRoot?: string
  expectedMime?: string | null
  expectedSha256?: string | null
  expectedBytes?: number | null
  decoderMode?: mediaStorage.MediaDecoderMode
}): Promise<{ byteSize: number; sha256: string; mimeType: string }> {
  const result = await mediaStorage.copyMediaToManagedStorage({
    sourceFilePath: input.sourceFilePath,
    storageKey: input.storageKey,
    expectedMime: input.expectedMime,
    expectedSha256: input.expectedSha256,
    customRoot: input.mediaRoot,
    sourceRoot: input.sourceRoot,
    decoderMode: input.decoderMode,
  })

  return {
    byteSize: Number(result.byteSize),
    sha256: result.sha256,
    mimeType:
      result.detectedMime ??
      (input.expectedMime
        ? mediaStorage.normalizeMimeType(input.expectedMime)
        : "application/octet-stream"),
  }
}

export const defaultStorageAdapter: LegacyStorageAdapter = {
  getPromptLegacyRoot,
  getPromptMediaRoot,
  resolveLegacyMediaFilePath,
  copyMediaToManagedStorage,
}
