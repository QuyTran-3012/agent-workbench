import fs from "node:fs/promises"
import os from "node:os"
import path from "node:path"
import { afterEach, describe, expect, it, vi } from "vitest"
import type { PrismaClient } from "@/generated/prisma/client"
import { cleanupOrphanMuseProfiles } from "./profile-cleanup"

describe("cleanupOrphanMuseProfiles", () => {
  const tempDirs: string[] = []

  async function makeTempDir(prefix: string): Promise<string> {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), prefix))
    tempDirs.push(dir)
    return dir
  }

  afterEach(async () => {
    vi.restoreAllMocks()
    while (tempDirs.length > 0) {
      const dir = tempDirs.pop()!
      await fs.rm(dir, { recursive: true, force: true }).catch(() => {})
    }
  })

  it("keeps accounts present in DB, deletes orphan ID_REGEX dirs, and ignores weird names", async () => {
    const root = await makeTempDir("muse-profiles-")
    const userDir = path.join(root, "user-1")
    const keptDir = path.join(userDir, "acc_kept-1")
    const orphanDir = path.join(userDir, "acc_orphan-2")
    const weirdAccountDir = path.join(userDir, "weird.folder name")
    const weirdUserDir = path.join(root, "not valid user!")
    const weirdUserChild = path.join(weirdUserDir, "acc_inside_weird")
    const strayFile = path.join(userDir, "notes-file")

    await fs.mkdir(keptDir, { recursive: true })
    await fs.mkdir(orphanDir, { recursive: true })
    await fs.mkdir(weirdAccountDir, { recursive: true })
    await fs.mkdir(weirdUserChild, { recursive: true })
    await fs.writeFile(strayFile, "hello")

    const mockDb = {
      studioMuseAccount: {
        findMany: vi.fn().mockResolvedValue([
          { id: "acc_kept-1", userId: "user-1" },
        ]),
      },
    } as unknown as PrismaClient

    const logs: string[] = []
    const removed = await cleanupOrphanMuseProfiles(mockDb, {
      rootDir: root,
      log: (m) => logs.push(m),
    })

    expect(removed).toEqual(["acc_orphan-2"])
    expect(logs.some((l) => l.includes("acc_orphan-2"))).toBe(true)

    await expect(fs.stat(keptDir)).resolves.toBeDefined()
    await expect(fs.stat(orphanDir)).rejects.toMatchObject({ code: "ENOENT" })
    await expect(fs.stat(weirdAccountDir)).resolves.toBeDefined()
    await expect(fs.stat(weirdUserChild)).resolves.toBeDefined()
    await expect(fs.stat(strayFile)).resolves.toBeDefined()
  })

  it("never follows or deletes targets through symlinks or junctions", async () => {
    const root = await makeTempDir("muse-profiles-")
    const outsideTarget = await makeTempDir("outside-secret-")
    await fs.writeFile(path.join(outsideTarget, "important.txt"), "keep me")

    const userDir = path.join(root, "user-1")
    await fs.mkdir(userDir, { recursive: true })
    const linkPath = path.join(userDir, "acc_link-1")

    const linkType = process.platform === "win32" ? "junction" : "dir"
    await fs.symlink(outsideTarget, linkPath, linkType)

    const mockDb = {
      studioMuseAccount: {
        findMany: vi.fn().mockResolvedValue([]),
      },
    } as unknown as PrismaClient

    const removed = await cleanupOrphanMuseProfiles(mockDb, { rootDir: root })

    expect(removed).toEqual([])
    await expect(
      fs.readFile(path.join(outsideTarget, "important.txt"), "utf8")
    ).resolves.toBe("keep me")
  })

  it("ignores fs.rm errors without crashing and returns empty array when root does not exist", async () => {
    const missingRoot = path.join(os.tmpdir(), "does-not-exist-muse-profiles-xyz")
    const mockDb = {
      studioMuseAccount: {
        findMany: vi.fn().mockResolvedValue([]),
      },
    } as unknown as PrismaClient

    await expect(
      cleanupOrphanMuseProfiles(mockDb, { rootDir: missingRoot })
    ).resolves.toEqual([])
    expect(mockDb.studioMuseAccount.findMany).not.toHaveBeenCalled()

    const root = await makeTempDir("muse-profiles-")
    const orphanA = path.join(root, "user-1", "acc_ebusy")
    const orphanB = path.join(root, "user-1", "acc_ok")
    await fs.mkdir(orphanA, { recursive: true })
    await fs.mkdir(orphanB, { recursive: true })

    const origRm = fs.rm.bind(fs)
    vi.spyOn(fs, "rm").mockImplementation(async (target, opts) => {
      if (String(target).endsWith("acc_ebusy")) {
        throw Object.assign(new Error("EBUSY: resource busy"), { code: "EBUSY" })
      }
      return origRm(target, opts)
    })

    const warnings: string[] = []
    const removed = await cleanupOrphanMuseProfiles(mockDb, {
      rootDir: root,
      warn: (m) => warnings.push(m),
    })

    expect(removed).toEqual(["acc_ok"])
    expect(warnings.some((w) => w.includes("acc_ebusy"))).toBe(true)
    await expect(fs.stat(orphanA)).resolves.toBeDefined()
    await expect(fs.stat(orphanB)).rejects.toMatchObject({ code: "ENOENT" })
  })
})
