import path from "node:path"
import { fileURLToPath } from "node:url"

const ID_REGEX = /^[A-Za-z0-9_-]+$/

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
