import { randomUUID } from "node:crypto"
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest"
import { prisma } from "@/server/db"
import {
  appendLog,
  claimJob,
  enqueueJob,
  finishJob,
  getJobStatus,
  heartbeat,
  isCancelRequested,
  requeueStale,
  requestCancel,
} from "./jobs"

const enabled = Boolean(process.env.DATABASE_URL_TEST)
const prefix = `studio-job-${randomUUID()}`
const email = (suffix: string) => `${prefix}-${suffix}@example.test`

describe.skipIf(!enabled)(
  "Studio job queue and worker primitives (isolated test database)",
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

    it("claims job atomically when concurrent claimJob calls compete for one queued job", async () => {
      const user = await createUser("c1")
      const { id: jobId } = await enqueueJob(prisma, {
        userId: user.id,
        type: "ai_script",
      })

      const [claim1, claim2] = await Promise.all([
        claimJob(prisma, "main"),
        claimJob(prisma, "main"),
      ])

      const claimed = claim1 ?? claim2
      const missed = claim1 ? claim2 : claim1

      expect(claimed).not.toBeNull()
      expect(claimed!.id).toBe(jobId)
      expect(claimed!.userId).toBe(user.id)
      expect(claimed!.type).toBe("ai_script")
      expect(claimed!.lane).toBe("main")
      expect(claimed!.status).toBe("running")
      expect(claimed!.attempts).toBe(1)
      expect(claimed!.startedAt).toBeInstanceOf(Date)
      expect(claimed!.heartbeatAt).toBeInstanceOf(Date)
      expect(missed).toBeNull()
    })

    it("does not claim jobs from another lane", async () => {
      const user = await createUser("c2")
      const loginJob = await prisma.studioJob.create({
        data: {
          userId: user.id,
          type: "muse_login",
          lane: "login",
          status: "queued",
        },
      })

      const mainClaim = await claimJob(prisma, "main")
      expect(mainClaim).toBeNull()

      const loginClaim = await claimJob(prisma, "login")
      expect(loginClaim).not.toBeNull()
      expect(loginClaim!.id).toBe(loginJob.id)
      expect(loginClaim!.lane).toBe("login")
      expect(loginClaim!.status).toBe("running")
    })

    it("requeues stale running jobs when attempts < 3 and fails them when attempts >= 3", async () => {
      const user = await createUser("c3")
      const threeMinutesAgo = new Date(Date.now() - 180_000)

      const jobUnderLimit = await prisma.studioJob.create({
        data: {
          userId: user.id,
          type: "ai_script",
          lane: "main",
          status: "running",
          attempts: 1,
          startedAt: threeMinutesAgo,
          heartbeatAt: threeMinutesAgo,
        },
      })

      const jobAtLimit = await prisma.studioJob.create({
        data: {
          userId: user.id,
          type: "ai_script",
          lane: "main",
          status: "running",
          attempts: 3,
          startedAt: threeMinutesAgo,
          heartbeatAt: threeMinutesAgo,
        },
      })

      const freshJob = await prisma.studioJob.create({
        data: {
          userId: user.id,
          type: "ai_script",
          lane: "main",
          status: "running",
          attempts: 1,
          startedAt: new Date(),
          heartbeatAt: new Date(),
        },
      })

      const count = await requeueStale(prisma, 120_000)
      expect(count).toBe(2)

      const updatedUnder = await prisma.studioJob.findUniqueOrThrow({
        where: { id: jobUnderLimit.id },
      })
      expect(updatedUnder.status).toBe("queued")
      expect(updatedUnder.heartbeatAt).toBeNull()
      expect(updatedUnder.attempts).toBe(1)

      const updatedAt = await prisma.studioJob.findUniqueOrThrow({
        where: { id: jobAtLimit.id },
      })
      expect(updatedAt.status).toBe("failed")
      expect(updatedAt.error).toBe("STALE")
      expect(updatedAt.finishedAt).toBeInstanceOf(Date)

      const updatedFresh = await prisma.studioJob.findUniqueOrThrow({
        where: { id: freshJob.id },
      })
      expect(updatedFresh.status).toBe("running")
    })

    it("handles cancel requests securely based on ownership and status", async () => {
      const owner = await createUser("c4-owner")
      const stranger = await createUser("c4-stranger")

      const queuedJob = await prisma.studioJob.create({
        data: {
          userId: owner.id,
          type: "ai_script",
          lane: "main",
          status: "queued",
        },
      })

      const runningJob = await prisma.studioJob.create({
        data: {
          userId: owner.id,
          type: "ai_script",
          lane: "main",
          status: "running",
        },
      })

      // Stranger attempts to cancel queued job
      const strangerCancel = await requestCancel(
        prisma,
        stranger.id,
        queuedJob.id
      )
      expect(strangerCancel).toBe(false)
      const untouchedQueued = await prisma.studioJob.findUniqueOrThrow({
        where: { id: queuedJob.id },
      })
      expect(untouchedQueued.status).toBe("queued")
      expect(untouchedQueued.cancelRequested).toBe(false)

      // Owner cancels queued job -> immediately cancelled
      const ownerCancelQueued = await requestCancel(
        prisma,
        owner.id,
        queuedJob.id
      )
      expect(ownerCancelQueued).toBe(true)
      const cancelledJob = await prisma.studioJob.findUniqueOrThrow({
        where: { id: queuedJob.id },
      })
      expect(cancelledJob.status).toBe("cancelled")
      expect(cancelledJob.cancelRequested).toBe(true)
      expect(cancelledJob.finishedAt).toBeInstanceOf(Date)
      expect(await isCancelRequested(prisma, queuedJob.id)).toBe(true)

      // Owner cancels running job -> sets cancelRequested = true
      const ownerCancelRunning = await requestCancel(
        prisma,
        owner.id,
        runningJob.id
      )
      expect(ownerCancelRunning).toBe(true)
      const updatedRunning = await prisma.studioJob.findUniqueOrThrow({
        where: { id: runningJob.id },
      })
      expect(updatedRunning.status).toBe("running")
      expect(updatedRunning.cancelRequested).toBe(true)
      expect(await isCancelRequested(prisma, runningJob.id)).toBe(true)

      // Already finished job cannot be cancelled
      const finishedJob = await prisma.studioJob.create({
        data: {
          userId: owner.id,
          type: "ai_script",
          lane: "main",
          status: "succeeded",
        },
      })
      expect(await requestCancel(prisma, owner.id, finishedJob.id)).toBe(false)
    })

    it("appends log entries and keeps the last 200 entries in order", async () => {
      const user = await createUser("c5")
      const job = await prisma.studioJob.create({
        data: {
          userId: user.id,
          type: "ai_script",
          lane: "main",
          status: "running",
        },
      })

      for (let i = 1; i <= 205; i++) {
        await appendLog(prisma, job.id, `message-${i}`)
      }

      const updatedJob = await prisma.studioJob.findUniqueOrThrow({
        where: { id: job.id },
      })

      const logs = updatedJob.log as Array<{ at: string; msg: string }>
      expect(logs).toHaveLength(200)
      expect(logs[0].msg).toBe("message-6")
      expect(logs[199].msg).toBe("message-205")
      expect(new Date(logs[0].at).getTime()).not.toBeNaN()
    })

    it("handles finishJob, heartbeat, and getJobStatus correctly", async () => {
      const user = await createUser("c6")
      const job = await prisma.studioJob.create({
        data: {
          userId: user.id,
          type: "ai_script",
          lane: "main",
          status: "running",
        },
      })

      // heartbeat
      await heartbeat(prisma, job.id)
      const withHeartbeat = await prisma.studioJob.findUniqueOrThrow({
        where: { id: job.id },
      })
      expect(withHeartbeat.heartbeatAt).toBeInstanceOf(Date)

      // finishJob succeeded
      await finishJob(prisma, job.id, {
        status: "succeeded",
        result: { scenes: 3 },
      })
      const succeeded = await prisma.studioJob.findUniqueOrThrow({
        where: { id: job.id },
      })
      expect(succeeded.status).toBe("succeeded")
      expect(succeeded.result).toEqual({ scenes: 3 })
      expect(succeeded.finishedAt).toBeInstanceOf(Date)

      // getJobStatus
      const statusOwner = await getJobStatus(prisma, user.id, job.id)
      expect(statusOwner).not.toBeNull()
      expect(statusOwner!.status).toBe("succeeded")
      expect(statusOwner!.result).toEqual({ scenes: 3 })

      const statusStranger = await getJobStatus(prisma, "other-user", job.id)
      expect(statusStranger).toBeNull()
    })

    it("routes jobs to correct lanes: claimJob('login') claims muse_login not muse_clips, claimJob('main') claims muse_clips not muse_login", async () => {
      const user = await createUser("c7-lanes")
      const loginJob = await enqueueJob(prisma, {
        userId: user.id,
        type: "muse_login",
      })
      const clipsJob = await enqueueJob(prisma, {
        userId: user.id,
        type: "muse_clips",
      })

      // Login lane claims muse_login, not muse_clips
      const claimedLogin = await claimJob(prisma, "login")
      expect(claimedLogin).not.toBeNull()
      expect(claimedLogin!.id).toBe(loginJob.id)
      expect(claimedLogin!.type).toBe("muse_login")
      expect(claimedLogin!.lane).toBe("login")

      // Login lane should not find any more jobs
      const emptyLogin = await claimJob(prisma, "login")
      expect(emptyLogin).toBeNull()

      // Main lane claims muse_clips, not muse_login
      const claimedMain = await claimJob(prisma, "main")
      expect(claimedMain).not.toBeNull()
      expect(claimedMain!.id).toBe(clipsJob.id)
      expect(claimedMain!.type).toBe("muse_clips")
      expect(claimedMain!.lane).toBe("main")

      const emptyMain = await claimJob(prisma, "main")
      expect(emptyMain).toBeNull()
    })

    it("requeueStale handles muse_login vs other jobs and releases account locks", async () => {
      const user = await createUser("c8-stale")
      const threeMinutesAgo = new Date(Date.now() - 180_000)

      // 1. muse_login stale with attempts < 3 -> must NOT be requeued, must fail with STALE
      const staleLoginJob = await prisma.studioJob.create({
        data: {
          userId: user.id,
          type: "muse_login",
          lane: "login",
          status: "running",
          attempts: 1,
          startedAt: threeMinutesAgo,
          heartbeatAt: threeMinutesAgo,
        },
      })

      // 2. muse_clips stale with attempts < 3 -> should be requeued
      const staleClipsJob = await prisma.studioJob.create({
        data: {
          userId: user.id,
          type: "muse_clips",
          lane: "main",
          status: "running",
          attempts: 1,
          startedAt: threeMinutesAgo,
          heartbeatAt: threeMinutesAgo,
        },
      })

      // 3. muse_clips stale with attempts >= 3 -> should fail with STALE
      const staleClipsMaxJob = await prisma.studioJob.create({
        data: {
          userId: user.id,
          type: "muse_clips",
          lane: "main",
          status: "running",
          attempts: 3,
          startedAt: threeMinutesAgo,
          heartbeatAt: threeMinutesAgo,
        },
      })

      // Account locked by staleLoginJob (which should transition to failed and release the account)
      const accountLockedByLogin = await prisma.studioMuseAccount.create({
        data: {
          userId: user.id,
          name: "profile-login",
          position: 0,
          lockedByJobId: staleLoginJob.id,
          lockedAt: threeMinutesAgo,
        },
      })

      // Account locked by an actively running fresh job -> should remain locked
      const freshJob = await prisma.studioJob.create({
        data: {
          userId: user.id,
          type: "muse_clips",
          lane: "main",
          status: "running",
          attempts: 1,
          startedAt: new Date(),
          heartbeatAt: new Date(),
        },
      })
      const accountLockedByFresh = await prisma.studioMuseAccount.create({
        data: {
          userId: user.id,
          name: "profile-fresh",
          position: 1,
          lockedByJobId: freshJob.id,
          lockedAt: new Date(),
        },
      })

      const count = await requeueStale(prisma, 120_000)
      expect(count).toBe(3)

      // Check staleLoginJob -> failed STALE
      const updatedLogin = await prisma.studioJob.findUniqueOrThrow({
        where: { id: staleLoginJob.id },
      })
      expect(updatedLogin.status).toBe("failed")
      expect(updatedLogin.error).toBe("STALE")
      expect(updatedLogin.finishedAt).toBeInstanceOf(Date)

      // Check staleClipsJob -> queued
      const updatedClips = await prisma.studioJob.findUniqueOrThrow({
        where: { id: staleClipsJob.id },
      })
      expect(updatedClips.status).toBe("queued")
      expect(updatedClips.heartbeatAt).toBeNull()

      // Check staleClipsMaxJob -> failed STALE
      const updatedClipsMax = await prisma.studioJob.findUniqueOrThrow({
        where: { id: staleClipsMaxJob.id },
      })
      expect(updatedClipsMax.status).toBe("failed")
      expect(updatedClipsMax.error).toBe("STALE")

      // Check account locks:
      // Account locked by staleLoginJob should have lockedByJobId released (null)
      const updatedAccountLogin = await prisma.studioMuseAccount.findUniqueOrThrow({
        where: { id: accountLockedByLogin.id },
      })
      expect(updatedAccountLogin.lockedByJobId).toBeNull()
      expect(updatedAccountLogin.lockedAt).toBeNull()

      // Account locked by freshJob should remain locked
      const updatedAccountFresh = await prisma.studioMuseAccount.findUniqueOrThrow({
        where: { id: accountLockedByFresh.id },
      })
      expect(updatedAccountFresh.lockedByJobId).toBe(freshJob.id)
      expect(updatedAccountFresh.lockedAt).not.toBeNull()
    })
  }
)
