import { randomUUID } from "node:crypto"
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest"
import { prisma } from "@/server/db"
import { acquireProfile, acquireProfileWithBackoff, reclaimOwnStaleLock, releaseProfile } from "./lock"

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

      // A terminal job status alone does not prove Chrome has closed.
      const acquiredSecondAfterFailed = await acquireProfile(
        prisma,
        account.id,
        job2.id
      )
      expect(acquiredSecondAfterFailed).toBe(false)

      const accountNowJob2 = await prisma.studioMuseAccount.findUniqueOrThrow({
        where: { id: account.id },
      })
      expect(accountNowJob2.lockedByJobId).toBe(job1.id)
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

    it("acquireProfileWithBackoff waits and acquires when lock is released within bounded window", async () => {
      const user = await createUser("l3")
      const account = await prisma.studioMuseAccount.create({
        data: {
          id: randomUUID(),
          userId: user.id,
          name: "profile-backoff-1",
          position: 0,
        },
      })

      const holdingJob = await prisma.studioJob.create({
        data: {
          id: randomUUID(),
          userId: user.id,
          type: "muse_login",
          lane: "login",
          status: "running",
        },
      })

      const waitingJob = await prisma.studioJob.create({
        data: {
          id: randomUUID(),
          userId: user.id,
          type: "muse_clips",
          lane: "main",
          status: "running",
        },
      })

      // Holding job acquires lock
      await acquireProfile(prisma, account.id, holdingJob.id)

      // Release lock after 100ms
      setTimeout(() => {
        releaseProfile(prisma, account.id, holdingJob.id).catch(() => {})
      }, 100)

      // Waiting job waits with bounded backoff (max 2000ms)
      const acquired = await acquireProfileWithBackoff(prisma, account.id, waitingJob.id, {
        maxWaitMs: 2_000,
        baseDelayMs: 50,
        maxDelayMs: 200,
      })

      expect(acquired).toBe(true)

      const accountAfterAcquire = await prisma.studioMuseAccount.findUniqueOrThrow({
        where: { id: account.id },
      })
      expect(accountAfterAcquire.lockedByJobId).toBe(waitingJob.id)
    })

    it("acquireProfileWithBackoff returns false when account remains busy past maxWaitMs", async () => {
      const user = await createUser("l4")
      const account = await prisma.studioMuseAccount.create({
        data: {
          id: randomUUID(),
          userId: user.id,
          name: "profile-backoff-2",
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

      const waitingJob = await prisma.studioJob.create({
        data: {
          id: randomUUID(),
          userId: user.id,
          type: "muse_login",
          lane: "login",
          status: "running",
        },
      })

      // Holding job acquires lock and keeps it
      await acquireProfile(prisma, account.id, holdingJob.id)

      // Waiting job waits with short bounded window (150ms)
      const acquired = await acquireProfileWithBackoff(prisma, account.id, waitingJob.id, {
        maxWaitMs: 150,
        baseDelayMs: 50,
        maxDelayMs: 100,
      })

      expect(acquired).toBe(false)
      const accountStillHeld = await prisma.studioMuseAccount.findUniqueOrThrow({
        where: { id: account.id },
      })
      expect(accountStillHeld.lockedByJobId).toBe(holdingJob.id)
    })

    it("acquireProfileWithBackoff aborts immediately when shouldStop becomes true", async () => {
      const user = await createUser("l5")
      const account = await prisma.studioMuseAccount.create({
        data: {
          id: randomUUID(),
          userId: user.id,
          name: "profile-backoff-3",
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

      await acquireProfile(prisma, account.id, holdingJob.id)

      let stopped = false
      setTimeout(() => {
        stopped = true
      }, 50)

      const start = Date.now()
      const acquired = await acquireProfileWithBackoff(prisma, account.id, randomUUID(), {
        maxWaitMs: 5_000,
        baseDelayMs: 30,
        shouldStop: () => stopped,
      })

      expect(acquired).toBe(false)
      expect(Date.now() - start).toBeLessThan(1000)
    })

    it("reclaimOwnStaleLock frees only an older attempt's lock of the same job", async () => {
      const user = await createUser("reclaim-own")
      const account = await prisma.studioMuseAccount.create({
        data: { id: randomUUID(), userId: user.id, name: "profile-reclaim", position: 0 },
      })
      const job = await prisma.studioJob.create({
        data: { id: randomUUID(), userId: user.id, type: "muse_clips", lane: "main", status: "running", attempts: 2 },
      })
      await acquireProfile(prisma, account.id, job.id, "old-token")

      expect(await reclaimOwnStaleLock(prisma, account.id, "other-job", "new-token")).toBe(false)
      expect(await reclaimOwnStaleLock(prisma, account.id, job.id, "old-token")).toBe(false)
      expect(await reclaimOwnStaleLock(prisma, account.id, job.id, "new-token")).toBe(true)
      expect(await acquireProfile(prisma, account.id, job.id, "new-token")).toBe(true)
    })

    it("two overlapping attempts of the same job: attempt 2 cannot acquire profile while attempt 1 is still holding it", async () => {
      const user = await createUser("overlap")
      const account = await prisma.studioMuseAccount.create({
        data: {
          id: randomUUID(),
          userId: user.id,
          name: "profile-overlap",
          position: 0,
        },
      })

      const attempt1Token = randomUUID()
      const attempt2Token = randomUUID()

      const job = await prisma.studioJob.create({
        data: {
          id: randomUUID(),
          userId: user.id,
          type: "muse_clips",
          lane: "main",
          status: "running",
          attempts: 1,
          executionToken: attempt1Token,
        },
      })

      // Attempt 1 acquires profile lock
      const acquired1 = await acquireProfile(prisma, account.id, job.id, attempt1Token)
      expect(acquired1).toBe(true)

      const accAfter1 = await prisma.studioMuseAccount.findUniqueOrThrow({
        where: { id: account.id },
      })
      expect(accAfter1.lockedByJobId).toBe(job.id)
      expect(accAfter1.lockedByAttemptToken).toBe(attempt1Token)

      // pg-boss schedules attempt 2; executionToken on studioJob is updated to attempt2Token
      await prisma.studioJob.update({
        where: { id: job.id },
        data: { attempts: 2, executionToken: attempt2Token },
      })

      // Attempt 2 tries to acquire profile: MUST RETURN FALSE while attempt 1 still holds it!
      const acquired2While1Holding = await acquireProfile(prisma, account.id, job.id, attempt2Token)
      expect(acquired2While1Holding).toBe(false)

      // Account lock owner remains attempt 1
      const accStillHeldBy1 = await prisma.studioMuseAccount.findUniqueOrThrow({
        where: { id: account.id },
      })
      expect(accStillHeldBy1.lockedByAttemptToken).toBe(attempt1Token)

      // Attempt 1 finishes and releases lock
      await releaseProfile(prisma, account.id, job.id, attempt1Token)

      // Now attempt 2 can acquire lock
      const acquired2AfterRelease = await acquireProfile(prisma, account.id, job.id, attempt2Token)
      expect(acquired2AfterRelease).toBe(true)

      const accNowHeldBy2 = await prisma.studioMuseAccount.findUniqueOrThrow({
        where: { id: account.id },
      })
      expect(accNowHeldBy2.lockedByAttemptToken).toBe(attempt2Token)

      // Stale attempt 1 tries to release -> NO-OP, cannot release attempt 2's lock!
      await releaseProfile(prisma, account.id, job.id, attempt1Token)
      const accStill2 = await prisma.studioMuseAccount.findUniqueOrThrow({
        where: { id: account.id },
      })
      expect(accStill2.lockedByAttemptToken).toBe(attempt2Token)

      // A caller without an attempt token cannot release an attempt-owned lock.
      await releaseProfile(prisma, account.id, job.id)
      const afterUntokenedRelease = await prisma.studioMuseAccount.findUniqueOrThrow({
        where: { id: account.id },
      })
      expect(afterUntokenedRelease.lockedByAttemptToken).toBe(attempt2Token)

      // Clean up with attempt 2 release
      await releaseProfile(prisma, account.id, job.id, attempt2Token)
    })

    it("attempt 1 closes slowly and releases late: attempt 2 waits with backoff and acquires successfully", async () => {
      const user = await createUser("slow-close")
      const account = await prisma.studioMuseAccount.create({
        data: {
          id: randomUUID(),
          userId: user.id,
          name: "profile-slow-close",
          position: 0,
        },
      })

      const attempt1Token = randomUUID()
      const attempt2Token = randomUUID()

      const job = await prisma.studioJob.create({
        data: {
          id: randomUUID(),
          userId: user.id,
          type: "muse_clips",
          lane: "main",
          status: "running",
          attempts: 1,
          executionToken: attempt1Token,
        },
      })

      // Attempt 1 acquires profile
      await acquireProfile(prisma, account.id, job.id, attempt1Token)

      // Attempt 1 simulates slow Chrome close: releases after 150ms
      setTimeout(async () => {
        await releaseProfile(prisma, account.id, job.id, attempt1Token)
      }, 150)

      // Attempt 2 waits with backoff (bounded 2000ms window)
      const acquired2 = await acquireProfileWithBackoff(prisma, account.id, job.id, {
        attemptToken: attempt2Token,
        maxWaitMs: 2_000,
        baseDelayMs: 40,
        maxDelayMs: 150,
      })

      expect(acquired2).toBe(true)

      const accountAfterAcquire = await prisma.studioMuseAccount.findUniqueOrThrow({
        where: { id: account.id },
      })
      expect(accountAfterAcquire.lockedByJobId).toBe(job.id)
      expect(accountAfterAcquire.lockedByAttemptToken).toBe(attempt2Token)

      // Clean up
      await releaseProfile(prisma, account.id, job.id, attempt2Token)
    })

    it("cross-queue exclusivity: studio-muse-session and studio-muse-clips mutually exclude each other on shared account", async () => {
      const user = await createUser("cross-queue")
      const account = await prisma.studioMuseAccount.create({
        data: {
          id: randomUUID(),
          userId: user.id,
          name: "profile-cross-queue",
          position: 0,
        },
      })

      const sessionJob = await prisma.studioJob.create({
        data: {
          id: randomUUID(),
          userId: user.id,
          type: "muse_login",
          lane: "login",
          status: "running",
          attempts: 1,
          executionToken: "token-session-1",
        },
      })

      const clipsJob = await prisma.studioJob.create({
        data: {
          id: randomUUID(),
          userId: user.id,
          type: "muse_clips",
          lane: "main",
          status: "running",
          attempts: 1,
          executionToken: "token-clips-1",
        },
      })

      // 1. Session job acquires account
      const sessionAcquired = await acquireProfile(
        prisma,
        account.id,
        sessionJob.id,
        "token-session-1"
      )
      expect(sessionAcquired).toBe(true)

      // 2. Clips job tries to acquire -> BLOCKED
      const clipsAcquiredWhileSession = await acquireProfile(
        prisma,
        account.id,
        clipsJob.id,
        "token-clips-1"
      )
      expect(clipsAcquiredWhileSession).toBe(false)

      // 3. Session job completes and releases
      await releaseProfile(prisma, account.id, sessionJob.id, "token-session-1")

      // 4. Clips job can now acquire
      const clipsAcquired = await acquireProfile(
        prisma,
        account.id,
        clipsJob.id,
        "token-clips-1"
      )
      expect(clipsAcquired).toBe(true)

      const accHeldByClips = await prisma.studioMuseAccount.findUniqueOrThrow({
        where: { id: account.id },
      })
      expect(accHeldByClips.lockedByJobId).toBe(clipsJob.id)
      expect(accHeldByClips.lockedByAttemptToken).toBe("token-clips-1")

      await releaseProfile(prisma, account.id, clipsJob.id, "token-clips-1")
    })

    it("crash recovery: stale lock can be safely reclaimed after job has stopped running", async () => {
      const user = await createUser("crash-recovery")
      const account = await prisma.studioMuseAccount.create({
        data: {
          id: randomUUID(),
          userId: user.id,
          name: "profile-crash-rec",
          position: 0,
        },
      })

      const crashedJob = await prisma.studioJob.create({
        data: {
          id: randomUUID(),
          userId: user.id,
          type: "muse_clips",
          lane: "main",
          status: "running",
          attempts: 1,
          executionToken: "token-crashed",
        },
      })

      // Crashed job acquired profile
      await acquireProfile(prisma, account.id, crashedJob.id, "token-crashed")

      // Process crashed: job marked failed by supervisor / heartbeat reaper
      await prisma.studioJob.update({
        where: { id: crashedJob.id },
        data: { status: "failed", error: "CRASH_OR_HEARTBEAT_TIMEOUT" },
      })

      // Reclaim stale lock (0ms threshold for test)
      const { reclaimStaleProfileLock } = await import("./lock")
      const reclaimed = await reclaimStaleProfileLock(prisma, account.id, 0)
      expect(reclaimed).toBe(true)

      const accReclaimed = await prisma.studioMuseAccount.findUniqueOrThrow({
        where: { id: account.id },
      })
      expect(accReclaimed.lockedByJobId).toBeNull()
      expect(accReclaimed.lockedByAttemptToken).toBeNull()

      // New job can now acquire cleanly
      const newJob = await prisma.studioJob.create({
        data: {
          id: randomUUID(),
          userId: user.id,
          type: "muse_clips",
          lane: "main",
          status: "running",
          attempts: 1,
          executionToken: "token-new",
        },
      })
      const newAcquired = await acquireProfile(prisma, account.id, newJob.id, "token-new")
      expect(newAcquired).toBe(true)

      await releaseProfile(prisma, account.id, newJob.id, "token-new")
    })
  }
)
