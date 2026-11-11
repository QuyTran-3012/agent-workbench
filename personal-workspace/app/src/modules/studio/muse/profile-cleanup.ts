import fs from "node:fs/promises"
import path from "node:path"
import type { PrismaClient } from "@/generated/prisma/client"
import { ID_REGEX, museProfilesRoot } from "@/modules/studio/storage"

export type CleanupOrphanProfilesOptions = {
  rootDir?: string
  log?: (msg: string) => void
  warn?: (msg: string, err?: unknown) => void
}

async function isRealDirectoryDirectChild(
  entryPath: string,
  expectedParentReal: string,
  expectedName: string
): Promise<string | null> {
  try {
    const stat = await fs.lstat(entryPath)
    if (stat.isSymbolicLink() || !stat.isDirectory()) {
      return null
    }
    const realEntry = await fs.realpath(entryPath)
    if (
      path.dirname(realEntry) !== expectedParentReal ||
      path.basename(realEntry) !== expectedName
    ) {
      return null
    }
    return realEntry
  } catch {
    return null
  }
}

/**
 * Quét thư mục gốc profile Muse (`<storageRoot>/muse-profiles/<userId>/<accountId>`)
 * và xóa các thư mục con mồ côi không còn trong bảng `StudioMuseAccount`.
 * Chỉ xóa thư mục có tên khớp `ID_REGEX`, không theo symlink/junction, và bỏ qua lỗi `rm`.
 */
export async function cleanupOrphanMuseProfiles(
  db: PrismaClient,
  opts?: CleanupOrphanProfilesOptions
): Promise<string[]> {
  const rootDir = opts?.rootDir ?? museProfilesRoot()

  let realRoot: string
  try {
    const rootStat = await fs.lstat(rootDir)
    if (rootStat.isSymbolicLink() || !rootStat.isDirectory()) {
      return []
    }
    realRoot = await fs.realpath(rootDir)
  } catch {
    return []
  }

  const accounts = await db.studioMuseAccount.findMany({
    select: { id: true, userId: true },
  })
  const activeKeys = new Set(accounts.map((a) => `${a.userId}/${a.id}`))
  const removed: string[] = []

  let userEntries
  try {
    userEntries = await fs.readdir(rootDir, { withFileTypes: true })
  } catch {
    return []
  }

  for (const userEntry of userEntries) {
    if (!ID_REGEX.test(userEntry.name) || userEntry.isSymbolicLink()) {
      continue
    }
    const userPath = path.join(rootDir, userEntry.name)
    const realUserPath = await isRealDirectoryDirectChild(
      userPath,
      realRoot,
      userEntry.name
    )
    if (!realUserPath) {
      continue
    }

    let accountEntries
    try {
      accountEntries = await fs.readdir(userPath, { withFileTypes: true })
    } catch {
      continue
    }

    for (const accEntry of accountEntries) {
      if (!ID_REGEX.test(accEntry.name) || accEntry.isSymbolicLink()) {
        continue
      }
      if (activeKeys.has(`${userEntry.name}/${accEntry.name}`)) {
        continue
      }
      const accPath = path.join(userPath, accEntry.name)
      const realAccPath = await isRealDirectoryDirectChild(
        accPath,
        realUserPath,
        accEntry.name
      )
      if (!realAccPath) {
        continue
      }

      try {
        await fs.rm(accPath, { recursive: true, force: true })
        removed.push(accEntry.name)
        opts?.log?.(`[worker] Removed orphan muse profile: ${accEntry.name}`)
      } catch (err) {
        opts?.warn?.(
          `[worker] Failed to remove orphan muse profile ${accEntry.name}:`,
          err
        )
      }
    }
  }

  return removed
}
