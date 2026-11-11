import path from "node:path"
import { fileURLToPath } from "node:url"

export const ID_REGEX = /^[A-Za-z0-9_-]+$/

/**
 * Returns the root directory for heavy studio storage outside git.
 * Reads `process.env.STUDIO_STORAGE_DIR` on every call.
 */
export function storageRoot(): string {
  const custom = process.env.STUDIO_STORAGE_DIR
  if (custom && custom.trim() !== "") {
    return custom
  }
  const moduleDir = path.dirname(fileURLToPath(import.meta.url))
  const appDir = path.resolve(moduleDir, "../../..")
  return path.resolve(appDir, "../../../claude-storage-local")
}

/**
 * Returns the absolute or configured filesystem path for a library asset:
 * `<storageRoot>/studio/<userId>/library/<assetId>`
 *
 * Rejects invalid userId or assetId with INVALID_ID to prevent directory traversal.
 */
export function assetPath(userId: string, assetId: string): string {
  if (!ID_REGEX.test(userId) || !ID_REGEX.test(assetId)) {
    throw new Error("INVALID_ID")
  }
  return path.join(storageRoot(), "studio", userId, "library", assetId)
}

export function museProfilesRoot(): string {
  return path.join(storageRoot(), "muse-profiles")
}

/**
 * Returns the directory storing the Chrome/Puppeteer profile for a Muse account:
 * `<storageRoot>/muse-profiles/<userId>/<accountId>`
 *
 * Rejects invalid userId or accountId with INVALID_ID to prevent directory traversal.
 */
export function museProfileDir(userId: string, accountId: string): string {
  if (!ID_REGEX.test(userId) || !ID_REGEX.test(accountId)) {
    throw new Error("INVALID_ID")
  }
  return path.join(museProfilesRoot(), userId, accountId)
}

/**
 * Returns the absolute filesystem path for a generated scene clip:
 * `<storageRoot>/studio/<userId>/videos/<videoId>/clips/<sceneId>/<version>.mp4`
 *
 * Rejects invalid userId, videoId, sceneId or non-positive-integer version with INVALID_ID.
 */
export function clipPath(
  userId: string,
  videoId: string,
  sceneId: string,
  version: number,
): string {
  if (
    !ID_REGEX.test(userId) ||
    !ID_REGEX.test(videoId) ||
    !ID_REGEX.test(sceneId) ||
    !Number.isInteger(version) ||
    version < 1
  ) {
    throw new Error("INVALID_ID")
  }
  return path.join(
    storageRoot(),
    "studio",
    userId,
    "videos",
    videoId,
    "clips",
    sceneId,
    `${version}.mp4`,
  )
}

/**
 * Returns the root directory for a video's studio artifacts:
 * `<storageRoot>/studio/<userId>/videos/<videoId>`
 *
 * Rejects invalid userId or videoId with INVALID_ID to prevent directory traversal.
 */
export function videoDir(userId: string, videoId: string): string {
  if (!ID_REGEX.test(userId) || !ID_REGEX.test(videoId)) {
    throw new Error("INVALID_ID")
  }
  return path.join(storageRoot(), "studio", userId, "videos", videoId)
}
