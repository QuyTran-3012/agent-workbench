import { randomUUID } from "node:crypto"
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest"
import { prisma } from "@/server/db"
import { acquireProfile, releaseProfile } from "./lock"

const enabled = Boolean(process.env.DATABASE_URL_TEST)
const prefix = `studio-lock-${randomUUID()}`
const email = (suffix: string) => `${prefix}-${suffix}@example.test`

describe.skipIf(!enabled)(
  "Studio Muse Profile Locking (isolated test database)",
  () => {
    beforeAll(() => {
      if (
        new URL(process.env.DATABASE_URL!).pathname !==
        "/personal_workspace_test"
      ) {
        throw new Error("TEST_DATABASE_REQUIRED")
      }
    })

    afterEach(async () => {
      await prisma.user.deleteMany({
        where: { email: { startsWith: prefix } },
      })
    })

    afterAll(async () => {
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

    it("handles acquireProfile correctly across multiple jobs and statuses", async () => {
      const user = await createUser("l1")
      const account = await prisma.studioMuseAccount.create({
        data: {
          id: randomUUID(),
          userId: user.id,
          name: "profile-1",
          position: 0,
        },
      })

      const job1 = await prisma.studioJob.create({
        data: {
          id: randomUUID(),
          userId: user.id,
          type: "muse_login",
          lane: "login",
          status: "running",
        },
      })

      const job2 = await prisma.studioJob.create({
        data: {
          id: randomUUID(),
          userId: user.id,
          type: "muse_login",
          lane: "login",
          status: "running",
        },
      })

      // First acquire: job1 acquires the profile successfully
      const acquiredFirst = await acquireProfile(prisma, account.id, job1.id)
      expect(acquiredFirst).toBe(true)

      const accountAfterFirst = await prisma.studioMuseAccount.findUniqueOrThrow({
        where: { id: account.id },
      })
      expect(accountAfterFirst.lockedByJobId).toBe(job1.id)
      expect(accountAfterFirst.lockedAt).toBeInstanceOf(Date)

      // Re-acquiring by the same job succeeds
      const acquiredSame = await acquireProfile(prisma, account.id, job1.id)
      expect(acquiredSame).toBe(true)

      // Second acquire: job2 attempts while job1 is still running -> returns false
      const acquiredSecondWhileRunning = await acquireProfile(
        prisma,
        account.id,
        job2.id
      )
      expect(acquiredSecondWhileRunning).toBe(false)

      const accountStillJob1 = await prisma.studioMuseAccount.findUniqueOrThrow({
        where: { id: account.id },
      })
      expect(accountStillJob1.lockedByJobId).toBe(job1.id)

      // Job 1 transitions to failed
      await prisma.studioJob.update({
        where: { id: job1.id },
        data: { status: "failed" },
      })

      // Now job2 attempts acquire again -> returns true (steals lock from non-running job)
      const acquiredSecondAfterFailed = await acquireProfile(
        prisma,
        account.id,
        job2.id
      )
      expect(acquiredSecondAfterFailed).toBe(true)

      const accountNowJob2 = await prisma.studioMuseAccount.findUniqueOrThrow({
        where: { id: account.id },
      })
      expect(accountNowJob2.lockedByJobId).toBe(job2.id)
      expect(accountNowJob2.lockedAt).toBeInstanceOf(Date)
    })

    it("handles releaseProfile only when called by the holding job", async () => {
      const user = await createUser("l2")
      const account = await prisma.studioMuseAccount.create({
        data: {
          id: randomUUID(),
          userId: user.id,
          name: "profile-2",
          position: 0,
        },
      })

      const holdingJob = await prisma.studioJob.create({
        data: {
          id: randomUUID(),
          userId: user.id,
          type: "muse_clips",
          lane: "main",
          status: "running",
        },
      })

      const otherJob = await prisma.studioJob.create({
        data: {
          id: randomUUID(),
          userId: user.id,
          type: "muse_clips",
          lane: "main",
          status: "running",
        },
      })

      // Lock account with holdingJob
      const locked = await acquireProfile(prisma, account.id, holdingJob.id)
      expect(locked).toBe(true)

      // Try releasing with otherJob -> lock is NOT released
      await releaseProfile(prisma, account.id, otherJob.id)
      const accountStillLocked = await prisma.studioMuseAccount.findUniqueOrThrow({
        where: { id: account.id },
      })
      expect(accountStillLocked.lockedByJobId).toBe(holdingJob.id)
      expect(accountStillLocked.lockedAt).not.toBeNull()

      // Release with holdingJob -> lock IS released
      await releaseProfile(prisma, account.id, holdingJob.id)
      const accountReleased = await prisma.studioMuseAccount.findUniqueOrThrow({
        where: { id: account.id },
      })
      expect(accountReleased.lockedByJobId).toBeNull()
      expect(accountReleased.lockedAt).toBeNull()
    })
  }
)
