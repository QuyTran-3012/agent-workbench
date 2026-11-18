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

export function tiktokProfilesRoot(): string {
  return path.join(storageRoot(), "tiktok-profiles")
}

/** Returns the isolated Chromium profile for one TikTok account. */
export function tiktokProfileDir(userId: string, accountId: string): string {
  if (!ID_REGEX.test(userId) || !ID_REGEX.test(accountId)) {
    throw new Error("INVALID_ID")
  }
  return path.join(tiktokProfilesRoot(), userId, accountId)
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

/**
 * Returns the directory storing rendered demo videos for a project:
 * `<storageRoot>/studio/<userId>/videos/<videoId>/demos`
 */
export function demoDir(userId: string, videoId: string): string {
  return path.join(videoDir(userId, videoId), "demos")
}

/**
 * Returns the filesystem path for a completed rendered demo file:
 * `<storageRoot>/studio/<userId>/videos/<videoId>/demos/<demoId>.mp4`
 */
export function demoPath(
  userId: string,
  videoId: string,
  demoId: string
): string {
  if (!ID_REGEX.test(demoId)) {
    throw new Error("INVALID_ID")
  }
  return path.join(demoDir(userId, videoId), `${demoId}.mp4`)
}

/**
 * Returns the temporary filesystem path for an ongoing render job:
 * `<storageRoot>/studio/<userId>/videos/<videoId>/temp/<jobId>.mp4`
 */
export function tempRenderPath(
  userId: string,
  videoId: string,
  jobId: string
): string {
  if (!ID_REGEX.test(jobId)) {
    throw new Error("INVALID_ID")
  }
  return path.join(videoDir(userId, videoId), "temp", `${jobId}.mp4`)
}

