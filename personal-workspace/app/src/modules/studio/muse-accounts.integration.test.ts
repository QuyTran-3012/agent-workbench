import { randomUUID } from "node:crypto"
import fs from "node:fs/promises"
import os from "node:os"
import path from "node:path"
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest"

const mocks = vi.hoisted(() => ({
  getStudioUser: vi.fn(),
  revalidatePath: vi.fn(),
}))

vi.mock("@/modules/studio/access", () => ({
  getStudioUser: mocks.getStudioUser,
}))

vi.mock("next/cache", () => ({
  revalidatePath: mocks.revalidatePath,
}))

import {
  addMuseAccount,
  checkMuseAccount,
  deleteMuseAccount,
  reloginMuseAccount,
  setDefaultMuseAccount,
} from "@/modules/studio/muse-account-actions"
import { listMuseAccounts } from "@/modules/studio/muse-accounts"
import { museProfileDir } from "@/modules/studio/storage"
import { prisma } from "@/server/db"

const enabled = Boolean(process.env.DATABASE_URL_TEST)
const prefix = `studio-acc-${randomUUID()}`
const email = (suffix: string) => `${prefix}-${suffix}@example.test`

describe.skipIf(!enabled)(
  "Studio Muse Accounts and Actions (isolated test database)",
  () => {
    let originalStorageDir: string | undefined
    let tempStorageDir: string

    beforeAll(async () => {
      if (
        new URL(process.env.DATABASE_URL!).pathname !==
        "/personal_workspace_test"
      ) {
        throw new Error("TEST_DATABASE_REQUIRED")
      }
      originalStorageDir = process.env.STUDIO_STORAGE_DIR
      tempStorageDir = path.join(os.tmpdir(), `studio-test-${randomUUID()}`)
      await fs.mkdir(tempStorageDir, { recursive: true })
      process.env.STUDIO_STORAGE_DIR = tempStorageDir
    })

    afterEach(async () => {
      await prisma.studioJob.deleteMany({
        where: { user: { email: { startsWith: prefix } } },
      })
      await prisma.studioClip.deleteMany({
        where: { user: { email: { startsWith: prefix } } },
      })
      await prisma.studioVideo.deleteMany({
        where: { user: { email: { startsWith: prefix } } },
      })
      await prisma.studioMuseAccount.deleteMany({
        where: { user: { email: { startsWith: prefix } } },
      })
      await prisma.user.deleteMany({
        where: { email: { startsWith: prefix } },
      })
    })

    afterAll(async () => {
      if (originalStorageDir !== undefined) {
        process.env.STUDIO_STORAGE_DIR = originalStorageDir
      } else {
        delete process.env.STUDIO_STORAGE_DIR
      }
      await fs.rm(tempStorageDir, { recursive: true, force: true }).catch(() => {})
      await prisma.$disconnect()
    })

    const createUser = (suffix: string) =>
      prisma.user.create({
        data: {
          id: randomUUID(),
          email: email(suffix),
          name: `User ${suffix}`,
        },
      })

    it("User A adds 'Acc 1': isDefault=true, position=0, enqueues muse_login in lane login", async () => {
      const userA = await createUser("a1")
      mocks.getStudioUser.mockResolvedValue(userA)

      const result = await addMuseAccount({ name: "Acc 1" })
      expect(result.ok).toBe(true)
      if (!result.ok) return

      const account = await prisma.studioMuseAccount.findUnique({
        where: { id: result.id },
      })
      expect(account).not.toBeNull()
      expect(account!.name).toBe("Acc 1")
      expect(account!.position).toBe(0)
      expect(account!.isDefault).toBe(true)
      expect(account!.sessionState).toBe("unknown")

      const job = await prisma.studioJob.findFirst({
        where: { userId: userA.id, type: "muse_login" },
      })
      expect(job).not.toBeNull()
      expect(job!.lane).toBe("login")
      expect(job!.status).toBe("queued")
      expect((job!.payload as { accountId?: string })?.accountId).toBe(result.id)
    })

    it("Adding 'Acc 1' a second time is rejected with DUPLICATE (case-insensitive)", async () => {
      const userA = await createUser("a2")
      mocks.getStudioUser.mockResolvedValue(userA)

      const first = await addMuseAccount({ name: "Acc 1" })
      expect(first.ok).toBe(true)

      const duplicateExact = await addMuseAccount({ name: "Acc 1" })
      expect(duplicateExact).toEqual({ ok: false, code: "DUPLICATE" })

      const duplicateCase = await addMuseAccount({ name: "acc 1" })
      expect(duplicateCase).toEqual({ ok: false, code: "DUPLICATE" })
    })

    it("Rejects invalid names with INVALID", async () => {
      const userA = await createUser("a3")
      mocks.getStudioUser.mockResolvedValue(userA)

      const empty = await addMuseAccount({ name: "   " })
      expect(empty).toEqual({ ok: false, code: "INVALID" })

      const tooLong = await addMuseAccount({ name: "a".repeat(41) })
      expect(tooLong).toEqual({ ok: false, code: "INVALID" })
    })

    it("User B cannot list, delete, or setDefault User A's account", async () => {
      const userA = await createUser("a4")
      const userB = await createUser("b4")

      mocks.getStudioUser.mockResolvedValue(userA)
      const resA = await addMuseAccount({ name: "Acc A" })
      expect(resA.ok).toBe(true)
      if (!resA.ok) return

      // User B lists accounts -> should not see user A's account
      const listB = await listMuseAccounts(userB.id, prisma)
      expect(listB).toEqual([])

      // User B attempts to setDefault user A's account
      mocks.getStudioUser.mockResolvedValue(userB)
      const defRes = await setDefaultMuseAccount(resA.id)
      expect(defRes).toEqual({ ok: false, code: "NOT_FOUND" })

      // User B attempts to delete user A's account
      const delRes = await deleteMuseAccount(resA.id)
      expect(delRes).toEqual({ ok: false, code: "NOT_FOUND" })

      // User B attempts to relogin or check user A's account
      expect(await reloginMuseAccount(resA.id)).toEqual({ ok: false, code: "NOT_FOUND" })
      expect(await checkMuseAccount(resA.id)).toEqual({ ok: false, code: "NOT_FOUND" })
    })

    it("Delete is rejected with BUSY when account is locked by a running job", async () => {
      const userA = await createUser("a5")
      mocks.getStudioUser.mockResolvedValue(userA)

      const res = await addMuseAccount({ name: "Acc Lock" })
      expect(res.ok).toBe(true)
      if (!res.ok) return

      const runningJob = await prisma.studioJob.create({
        data: {
          id: randomUUID(),
          userId: userA.id,
          type: "muse_clips",
          lane: "main",
          status: "running",
        },
      })

      await prisma.studioMuseAccount.update({
        where: { id: res.id },
        data: { lockedByJobId: runningJob.id },
      })

      const delRes = await deleteMuseAccount(res.id)
      expect(delRes).toEqual({ ok: false, code: "BUSY" })
    })

    it("Delete is rejected with BUSY when video has queued or running muse_clips job", async () => {
      const userA = await createUser("a6")
      mocks.getStudioUser.mockResolvedValue(userA)

      const res = await addMuseAccount({ name: "Acc Clips" })
      expect(res.ok).toBe(true)
      if (!res.ok) return

      // Clean up queued login job from addMuseAccount so it doesn't trigger BUSY from login
      await prisma.studioJob.deleteMany({ where: { userId: userA.id } })

      const video = await prisma.studioVideo.create({
        data: {
          id: randomUUID(),
          userId: userA.id,
          index: 1,
          name: "Video 1",
          pipeline: "default",
          idea: "idea",
          style: "style",
          aspect: "16:9",
          language: "vi",
          museAccountId: res.id,
        },
      })

      await prisma.studioJob.create({
        data: {
          id: randomUUID(),
          userId: userA.id,
          videoId: video.id,
          type: "muse_clips",
          lane: "main",
          status: "queued",
        },
      })

      const delRes = await deleteMuseAccount(res.id)
      expect(delRes).toEqual({ ok: false, code: "BUSY" })
    })

    it("Deleting default account sets remaining account with smallest position as default", async () => {
      const userA = await createUser("a7")
      mocks.getStudioUser.mockResolvedValue(userA)

      const acc1 = await addMuseAccount({ name: "Acc 1" })
      const acc2 = await addMuseAccount({ name: "Acc 2" })
      const acc3 = await addMuseAccount({ name: "Acc 3" })
      expect(acc1.ok && acc2.ok && acc3.ok).toBe(true)
      if (!acc1.ok || !acc2.ok || !acc3.ok) return

      // Clear pending login jobs
      await prisma.studioJob.deleteMany({ where: { userId: userA.id } })

      // acc1 is default (position 0). Delete acc1.
      const delRes = await deleteMuseAccount(acc1.id)
      expect(delRes).toEqual({ ok: true })

      const remainingAcc2 = await prisma.studioMuseAccount.findUnique({
        where: { id: acc2.id },
      })
      const remainingAcc3 = await prisma.studioMuseAccount.findUnique({
        where: { id: acc3.id },
      })

      expect(remainingAcc2!.isDefault).toBe(true)
      expect(remainingAcc3!.isDefault).toBe(false)
    })

    it("Deletes profile directory from filesystem when account is deleted", async () => {
      const userA = await createUser("a8")
      mocks.getStudioUser.mockResolvedValue(userA)

      const acc = await addMuseAccount({ name: "Acc Dir" })
      expect(acc.ok).toBe(true)
      if (!acc.ok) return

      await prisma.studioJob.deleteMany({ where: { userId: userA.id } })

      const dir = museProfileDir(userA.id, acc.id)
      await fs.mkdir(dir, { recursive: true })
      await fs.writeFile(path.join(dir, "session.lock"), "mock data")

      expect(await fs.stat(dir).catch(() => null)).not.toBeNull()

      const delRes = await deleteMuseAccount(acc.id)
      expect(delRes).toEqual({ ok: true })

      expect(await fs.stat(dir).catch(() => null)).toBeNull()
    })

    it("deleteMuseAccount succeeds with ok: true even if fs.rm fails (e.g. EBUSY)", async () => {
      const userA = await createUser("a8-ebusy")
      mocks.getStudioUser.mockResolvedValue(userA)

      const acc = await addMuseAccount({ name: "Acc Ebusy" })
      expect(acc.ok).toBe(true)
      if (!acc.ok) return

      await prisma.studioJob.deleteMany({ where: { userId: userA.id } })

      const rmSpy = vi.spyOn(fs, "rm").mockRejectedValueOnce(new Error("EBUSY: resource locked"))

      try {
        const delRes = await deleteMuseAccount(acc.id)
        expect(delRes).toEqual({ ok: true })

        const inDb = await prisma.studioMuseAccount.findUnique({
          where: { id: acc.id },
        })
        expect(inDb).toBeNull()
      } finally {
        rmSpy.mockRestore()
      }
    })

    it("listMuseAccounts returns correct view fields without leaking storage paths", async () => {
      const userA = await createUser("a9")
      mocks.getStudioUser.mockResolvedValue(userA)

      const acc = await addMuseAccount({ name: "Acc View" })
      expect(acc.ok).toBe(true)
      if (!acc.ok) return

      const accounts = await listMuseAccounts(userA.id, prisma)
      expect(accounts).toHaveLength(1)
      expect(accounts[0]).toMatchObject({
        id: acc.id,
        name: "Acc View",
        position: 0,
        isDefault: true,
        sessionState: "unknown",
        busy: false,
        pendingJob: "login",
      })

      const serialized = JSON.stringify(accounts)
      expect(serialized).not.toContain("muse-profiles")
      expect(serialized).not.toContain("claude-storage-local")
      expect(serialized).not.toContain(tempStorageDir)
    })

    it("reloginMuseAccount and checkMuseAccount reject BUSY when pending job exists", async () => {
      const userA = await createUser("a10")
      mocks.getStudioUser.mockResolvedValue(userA)

      const acc = await addMuseAccount({ name: "Acc Jobs" })
      expect(acc.ok).toBe(true)
      if (!acc.ok) return

      // Since addMuseAccount already enqueued muse_login, relogin and check should return BUSY
      const reloginRes = await reloginMuseAccount(acc.id)
      expect(reloginRes).toEqual({ ok: false, code: "BUSY" })

      const checkRes = await checkMuseAccount(acc.id)
      expect(checkRes).toEqual({ ok: false, code: "BUSY" })

      // Complete or remove the queued job
      await prisma.studioJob.deleteMany({ where: { userId: userA.id } })

      // Now relogin should succeed
      const reloginOk = await reloginMuseAccount(acc.id)
      expect(reloginOk.ok).toBe(true)

      // Now check should be BUSY because relogin is queued
      const checkBusyAgain = await checkMuseAccount(acc.id)
      expect(checkBusyAgain).toEqual({ ok: false, code: "BUSY" })
    })

    it("setDefaultMuseAccount sets only specified account as default", async () => {
      const userA = await createUser("a11")
      mocks.getStudioUser.mockResolvedValue(userA)

      const acc1 = await addMuseAccount({ name: "Acc 1" })
      const acc2 = await addMuseAccount({ name: "Acc 2" })
      expect(acc1.ok && acc2.ok).toBe(true)
      if (!acc1.ok || !acc2.ok) return

      const setRes = await setDefaultMuseAccount(acc2.id)
      expect(setRes).toEqual({ ok: true })

      const u1 = await prisma.studioMuseAccount.findUnique({ where: { id: acc1.id } })
      const u2 = await prisma.studioMuseAccount.findUnique({ where: { id: acc2.id } })

      expect(u1!.isDefault).toBe(false)
      expect(u2!.isDefault).toBe(true)
    })
  }
)
