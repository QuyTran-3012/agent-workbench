import { randomUUID } from "node:crypto"
import type { ChildProcess } from "node:child_process"
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest"
import { prisma } from "@/server/db"
import {
  enqueueJob,
  getJobStatus,
  requestCancel,
} from "@/modules/studio/jobs"
import {
  processStudioMuseSessionJob,
  startStudioMuseSessionWorker,
  type StudioMuseSessionWorkerHandle,
} from "./studio-muse-session"
import { stopJobQueue } from "@/server/job-queue/client"
import { PgBoss } from "pg-boss"
import {
  STUDIO_MUSE_SESSION_QUEUE,
  STUDIO_MUSE_CLIPS_QUEUE,
} from "@/server/job-queue/types"
import { registerStudioQueues } from "@/server/job-queue/registry"
import type { MuseBrowser } from "@/modules/studio/muse/types"
import { acquireProfile, releaseProfile } from "@/modules/studio/muse/lock"

const testDbUrl = process.env.DATABASE_URL_TEST

function extractDatabaseName(urlString?: string): string | null {
  if (!urlString) return null
  try {
    const parsed = new URL(urlString)
    return parsed.pathname.replace(/^\//, "")
  } catch {
    return null
  }
}

const isTestDb = extractDatabaseName(testDbUrl) === "personal_workspace_test"

describe.skipIf(!isTestDb)(
  "Studio Muse Session Worker Integration Tests (personal_workspace_test)",
  () => {
    const prefix = `test-sess-${randomUUID().slice(0, 8)}`
    const workersToClean: StudioMuseSessionWorkerHandle[] = []
    const bossesToClean: PgBoss[] = []
    const childProcessesToClean: ChildProcess[] = []
    const createdJobIds: string[] = []
    const createdBossJobIds: string[] = []
    const testSchema = `pgboss_test_${randomUUID().replaceAll("-", "")}`
    let testBoss: PgBoss

    beforeAll(async () => {
      const dbName = extractDatabaseName(testDbUrl)
      if (dbName !== "personal_workspace_test") {
        throw new Error(
          `Security check failed: tests must run exclusively on personal_workspace_test, got: ${dbName}`
        )
      }
      testBoss = new PgBoss({ connectionString: testDbUrl, schema: testSchema })
      await testBoss.start()
      await registerStudioQueues(testBoss)
    })

    afterEach(async () => {
      while (childProcessesToClean.length > 0) {
        const cp = childProcessesToClean.pop()
        if (cp && !cp.killed) {
          try {
            cp.kill("SIGKILL")
          } catch {}
        }
      }

      while (workersToClean.length > 0) {
        const w = workersToClean.pop()
        if (w) {
          await w.stop().catch(() => {})
        }
      }
      while (bossesToClean.length > 0) {
        await bossesToClean.pop()?.stop().catch(() => {})
      }
      await stopJobQueue().catch(() => {})

      if (createdJobIds.length > 0) {
        const jobs = await prisma.studioJob
          .findMany({
            where: { id: { in: createdJobIds } },
            select: { bossJobId: true },
          })
          .catch(() => [])
        for (const j of jobs) {
          if (j.bossJobId && !createdBossJobIds.includes(j.bossJobId)) {
            createdBossJobIds.push(j.bossJobId)
          }
        }
      }

      if (createdBossJobIds.length > 0) {
        await testBoss
          .deleteJob(STUDIO_MUSE_SESSION_QUEUE, createdBossJobIds)
          .catch(() => {})
        await testBoss
          .deleteJob(STUDIO_MUSE_CLIPS_QUEUE, createdBossJobIds)
          .catch(() => {})
        createdBossJobIds.length = 0
      }

      if (createdJobIds.length > 0) {
        await prisma.studioJob
          .deleteMany({
            where: { id: { in: createdJobIds } },
          })
          .catch(() => {})
        createdJobIds.length = 0
      }

      await prisma.user.deleteMany({
        where: { email: { startsWith: prefix } },
      })
    })

    afterAll(async () => {
      await testBoss?.stop().catch(() => {})
      if (!/^pgboss_test_[a-f0-9]{32}$/.test(testSchema)) throw new Error("Invalid test schema")
      await prisma.$executeRawUnsafe(`DROP SCHEMA IF EXISTS "${testSchema}" CASCADE`).catch(() => {})
      await prisma.$disconnect().catch(() => {})
    })

    async function createFixtureUser(tag: string) {
      const user = await prisma.user.create({
        data: {
          id: randomUUID(),
          email: `${prefix}-${tag}@example.test`,
          name: `User ${tag}`,
        },
      })
      const account = await prisma.studioMuseAccount.create({
        data: {
          id: randomUUID(),
          userId: user.id,
          name: `MuseAccount ${tag}`,
          position: 0,
          sessionState: "valid",
        },
      })
      return { user, account }
    }

    it("enforces global maximum of 1 active job on studio-muse-session queue", async () => {
      const { user, account } = await createFixtureUser("concurrency-1")

      let activeCount = 0
      let maxSeenActive = 0

      const fakeBrowser: MuseBrowser = {
        open: async () => ({
          generate: async () => ({ kind: "video" as const, bytes: Buffer.from(""), width: 1, height: 1, genMs: 0 }),
          newChat: async () => {},
          reload: async () => ({ freshChat: false }),
          close: async () => {},
        }),
        login: async () => {},
        check: async () => "ok",
      }

      const worker = await startStudioMuseSessionWorker({
        boss: testBoss,
        queueSchema: testSchema,
        browser: fakeBrowser,
        beforeProcessHook: async () => {
          activeCount++
          maxSeenActive = Math.max(maxSeenActive, activeCount)
          await new Promise((resolve) => setTimeout(resolve, 300))
          activeCount--
        },
      })
      workersToClean.push(worker)

      const j1 = await enqueueJob(
        prisma,
        {
          userId: user.id,
          type: "muse_check",
          payload: { accountId: account.id },
        },
        { boss: testBoss }
      )
      createdJobIds.push(j1.id)
      if (j1.bossJobId) createdBossJobIds.push(j1.bossJobId)

      const j2 = await enqueueJob(
        prisma,
        {
          userId: user.id,
          type: "muse_check",
          payload: { accountId: account.id },
        },
        { boss: testBoss }
      )
      createdJobIds.push(j2.id)
      if (j2.bossJobId) createdBossJobIds.push(j2.bossJobId)

      const deadline = Date.now() + 10_000
      while (Date.now() < deadline) {
        const s1 = await getJobStatus(prisma, user.id, j1.id)
        const s2 = await getJobStatus(prisma, user.id, j2.id)
        if (s1?.status === "succeeded" && s2?.status === "succeeded") {
          break
        }
        await new Promise((resolve) => setTimeout(resolve, 50))
      }

      const endStatus1 = await getJobStatus(prisma, user.id, j1.id)
      const endStatus2 = await getJobStatus(prisma, user.id, j2.id)
      expect(endStatus1?.status).toBe("succeeded")
      expect(endStatus2?.status).toBe("succeeded")
      expect(maxSeenActive).toBe(1)
    })

    it("cross-queue account contention: job waits with bounded backoff and succeeds once holding job releases account", async () => {
      const { user, account } = await createFixtureUser("cross-queue-lock")

      // Giả lập account đang bị giữ bởi một job clips đang chạy
      const dummyHoldingJob = await prisma.studioJob.create({
        data: {
          id: randomUUID(),
          userId: user.id,
          type: "muse_clips",
          lane: "main",
          status: "running",
        },
      })
      createdJobIds.push(dummyHoldingJob.id)

      await acquireProfile(prisma, account.id, dummyHoldingJob.id)

      const fakeBrowser: MuseBrowser = {
        open: async () => ({
          generate: async () => ({ kind: "video" as const, bytes: Buffer.from(""), width: 1, height: 1, genMs: 0 }),
          newChat: async () => {},
          reload: async () => ({ freshChat: false }),
          close: async () => {},
        }),
        login: async () => {},
        check: async () => "ok",
      }

      const worker = await startStudioMuseSessionWorker({
        boss: testBoss,
        queueSchema: testSchema,
        browser: fakeBrowser,
        acquireMaxWaitMs: 3_000,
      })
      workersToClean.push(worker)

      // Sau 300ms, dummyHoldingJob hoàn tất và nhả profile
      setTimeout(async () => {
        await prisma.studioJob.update({
          where: { id: dummyHoldingJob.id },
          data: { status: "succeeded", finishedAt: new Date() },
        })
        await releaseProfile(prisma, account.id, dummyHoldingJob.id)
      }, 300)

      const sessionJob = await enqueueJob(
        prisma,
        {
          userId: user.id,
          type: "muse_check",
          payload: { accountId: account.id },
        },
        { boss: testBoss }
      )
      createdJobIds.push(sessionJob.id)
      if (sessionJob.bossJobId) createdBossJobIds.push(sessionJob.bossJobId)

      const deadline = Date.now() + 10_000
      while (Date.now() < deadline) {
        const s = await getJobStatus(prisma, user.id, sessionJob.id)
        if (s?.status === "succeeded") {
          break
        }
        await new Promise((resolve) => setTimeout(resolve, 50))
      }

      const endStatus = await getJobStatus(prisma, user.id, sessionJob.id)
      expect(endStatus?.status).toBe("succeeded")

      const accountRecord = await prisma.studioMuseAccount.findUniqueOrThrow({
        where: { id: account.id },
      })
      expect(accountRecord.lockedByJobId).toBeNull()
    })

    it("handles cancellation gracefully during execution", async () => {
      const { user, account } = await createFixtureUser("cancel-session")

      let hookEntered = false
      const fakeBrowser: MuseBrowser = {
        open: async () => ({
          generate: async () => ({ kind: "video" as const, bytes: Buffer.from(""), width: 1, height: 1, genMs: 0 }),
          newChat: async () => {},
          reload: async () => ({ freshChat: false }),
          close: async () => {},
        }),
        login: async (_dir, opts) => {
          while (true) {
            if (await opts?.shouldStop?.()) {
              break
            }
            await new Promise((r) => setTimeout(r, 50))
          }
        },
        check: async () => "ok",
      }

      const worker = await startStudioMuseSessionWorker({
        boss: testBoss,
        queueSchema: testSchema,
        browser: fakeBrowser,
        beforeProcessHook: async () => {
          hookEntered = true
        },
      })
      workersToClean.push(worker)

      const job = await enqueueJob(
        prisma,
        {
          userId: user.id,
          type: "muse_login",
          payload: { accountId: account.id },
        },
        { boss: testBoss }
      )
      createdJobIds.push(job.id)
      if (job.bossJobId) createdBossJobIds.push(job.bossJobId)

      // Chờ worker claim và vào hook
      const deadline = Date.now() + 5_000
      while (Date.now() < deadline && !hookEntered) {
        await new Promise((r) => setTimeout(r, 50))
      }

      // Gửi yêu cầu cancel
      await requestCancel(prisma, user.id, job.id, testBoss)

      const cancelDeadline = Date.now() + 5_000
      while (Date.now() < cancelDeadline) {
        const s = await getJobStatus(prisma, user.id, job.id)
        if (s?.status === "cancelled") {
          break
        }
        await new Promise((r) => setTimeout(r, 50))
      }

      const finalStatus = await getJobStatus(prisma, user.id, job.id)
      expect(finalStatus?.status).toBe("cancelled")

      // Khóa tài khoản phải được giải phóng
      const acc = await prisma.studioMuseAccount.findUniqueOrThrow({
        where: { id: account.id },
      })
      expect(acc.lockedByJobId).toBeNull()
    })
    it("finalizes a running job whose cancel was requested before the retry claimed it", async () => {
      const { user, account } = await createFixtureUser("cancel-claim")
      const job = await enqueueJob(
        prisma,
        { userId: user.id, type: "muse_check", payload: { accountId: account.id } },
        { boss: testBoss }
      )
      createdJobIds.push(job.id)
      if (job.bossJobId) createdBossJobIds.push(job.bossJobId)
      await prisma.studioJob.update({
        where: { id: job.id },
        data: {
          status: "running",
          cancelRequested: true,
          executionToken: "stale-token",
          bossRetryCount: 0,
        },
      })
      const result = await processStudioMuseSessionJob(
        { id: job.bossJobId!, retryCount: 1, data: { jobId: job.id } } as never,
        prisma
      )
      expect(result).toBe("completed")
      const after = await prisma.studioJob.findUnique({ where: { id: job.id } })
      expect(after?.status).toBe("cancelled")
    })
  }
)
