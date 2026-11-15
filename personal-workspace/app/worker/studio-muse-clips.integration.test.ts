import { randomUUID } from "node:crypto"
import fs from "node:fs/promises"
import path from "node:path"
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest"
import { prisma } from "@/server/db"
import {
  enqueueJob,
  getJobStatus,
} from "@/modules/studio/jobs"
import {
  processStudioMuseClipsJob,
  startStudioMuseClipsWorker,
  type StudioMuseClipsWorkerHandle,
} from "./studio-muse-clips"
import { stopJobQueue } from "@/server/job-queue/client"
import { PgBoss } from "pg-boss"
import {
  STUDIO_MUSE_CLIPS_QUEUE,
  STUDIO_MUSE_SESSION_QUEUE,
} from "@/server/job-queue/types"
import { registerStudioQueues } from "@/server/job-queue/registry"
import type { MuseBrowser, MuseSession, GenerateResult } from "@/modules/studio/muse/types"
import { acquireProfile, releaseProfile } from "@/modules/studio/muse/lock"
import { clipPath, videoDir } from "@/modules/studio/storage"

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
  "Studio Muse Clips Worker Integration Tests (personal_workspace_test)",
  () => {
    const prefix = `test-clips-${randomUUID().slice(0, 8)}`
    const workersToClean: StudioMuseClipsWorkerHandle[] = []
    const bossesToClean: PgBoss[] = []
    const createdJobIds: string[] = []
    const createdBossJobIds: string[] = []
    const testSchema = `pgboss_test_${randomUUID().replaceAll("-", "")}`
    let testBoss: PgBoss
    let videoIndex = 1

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
          .deleteJob(STUDIO_MUSE_CLIPS_QUEUE, createdBossJobIds)
          .catch(() => {})
        await testBoss
          .deleteJob(STUDIO_MUSE_SESSION_QUEUE, createdBossJobIds)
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

    async function createFixtureUserWithVideo(tag: string, sceneCount = 1) {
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
      const video = await prisma.studioVideo.create({
        data: {
          id: randomUUID(),
          userId: user.id,
          name: `Video ${tag}`,
          index: videoIndex++,
          pipeline: "muse",
          idea: `Idea ${tag}`,
          style: "Cinematic",
          aspect: "16:9",
          language: "vi",
          status: "awaiting_review",
          museAccountId: account.id,
        },
      })

      for (let i = 0; i < sceneCount; i++) {
        await prisma.studioScene.create({
          data: {
            id: randomUUID(),
            videoId: video.id,
            position: i,
            action: `Action scene ${i + 1}`,
            characterIds: [],
            dialogue: [],
          },
        })
      }

      return { user, account, video }
    }

    it("enforces global maximum of 3 active jobs on studio-muse-clips queue", async () => {
      const fixtures = await Promise.all([
        createFixtureUserWithVideo("max3-1"),
        createFixtureUserWithVideo("max3-2"),
        createFixtureUserWithVideo("max3-3"),
        createFixtureUserWithVideo("max3-4"),
      ])

      let activeCount = 0
      let maxSeenActive = 0

      const fakeSession: MuseSession = {
        generate: async (): Promise<GenerateResult> => ({
          kind: "video",
          bytes: Buffer.from("fake-video-bytes"),
          width: 1920,
          height: 1080,
          genMs: 100,
        }),
        newChat: async () => {},
        reload: async () => ({ freshChat: false }),
        close: async () => {},
      }

      const fakeBrowser: MuseBrowser = {
        open: async () => fakeSession,
        login: async () => {},
        check: async () => "ok",
      }

      const worker = await startStudioMuseClipsWorker({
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

      // Enqueue 4 clip jobs cho 4 video khác nhau
      const jobs = await Promise.all(
        fixtures.map((f) =>
          enqueueJob(
            prisma,
            {
              userId: f.user.id,
              type: "muse_clips",
              videoId: f.video.id,
              payload: {},
            },
            { boss: testBoss }
          )
        )
      )

      for (const j of jobs) {
        createdJobIds.push(j.id)
        if (j.bossJobId) createdBossJobIds.push(j.bossJobId)
      }

      const deadline = Date.now() + 15_000
      while (Date.now() < deadline) {
        const statuses = await Promise.all(
          fixtures.map((f, idx) =>
            getJobStatus(prisma, f.user.id, jobs[idx].id)
          )
        )
        if (statuses.every((s) => s?.status === "succeeded")) {
          break
        }
        await new Promise((resolve) => setTimeout(resolve, 50))
      }

      for (let i = 0; i < fixtures.length; i++) {
        const s = await getJobStatus(prisma, fixtures[i].user.id, jobs[i].id)
        expect(s?.status).toBe("succeeded")
      }

      // Concurrency toàn cục tối đa là 3
      expect(maxSeenActive).toBeLessThanOrEqual(3)
    })

    it("prevents duplicate clip generation on retry when attempt 1 partially completed", async () => {
      const { user, video } = await createFixtureUserWithVideo("no-dup", 2)

      // Giả lập scene 1 đã có clip tạo bởi job này
      const scenes = await prisma.studioScene.findMany({
        where: { videoId: video.id },
        orderBy: { position: "asc" },
      })
      expect(scenes).toHaveLength(2)

      // 1. Tạo worker trước
      const generatedScenePrompts: string[] = []

      const fakeSession: MuseSession = {
        generate: async (opts): Promise<GenerateResult> => {
          generatedScenePrompts.push(opts.prompt)
          return {
            kind: "video",
            bytes: Buffer.from("fake-clip-bytes"),
            width: 1920,
            height: 1080,
            genMs: 100,
          }
        },
        newChat: async () => {},
        reload: async () => ({ freshChat: false }),
        close: async () => {},
      }

      const fakeBrowser: MuseBrowser = {
        open: async () => fakeSession,
        login: async () => {},
        check: async () => "ok",
      }

      const worker = await startStudioMuseClipsWorker({
        boss: testBoss,
        queueSchema: testSchema,
        browser: fakeBrowser,
      })
      workersToClean.push(worker)

      // 2. Tạo job để lấy jobId thật
      const job = await enqueueJob(
        prisma,
        {
          userId: user.id,
          type: "muse_clips",
          videoId: video.id,
          payload: {},
        },
        { boss: testBoss }
      )
      createdJobIds.push(job.id)
      if (job.bossJobId) createdBossJobIds.push(job.bossJobId)

      // 3. Giả lập attempt trước đã tạo clip cho scene 1 (có jobId: job.id và file trên đĩa)
      const targetFilePath1 = clipPath(user.id, video.id, scenes[0].id, 1)
      await fs.mkdir(path.dirname(targetFilePath1), { recursive: true })
      await fs.writeFile(targetFilePath1, Buffer.from("existing-clip-1-bytes"))

      const jobCreationTime = new Date(Date.now() - 5000)
      const existingClip1 = await prisma.studioClip.create({
        data: {
          id: randomUUID(),
          userId: user.id,
          videoId: video.id,
          sceneId: scenes[0].id,
          jobId: job.id, // Đã gắn đúng job hiện tại
          version: 1,
          prompt: "Action scene 1",
          width: 1920,
          height: 1080,
          sizeBytes: 100,
          genMs: 1000,
          attempts: 1,
          orientationWarning: false,
          createdAt: new Date(),
        },
      })
      await prisma.studioScene.update({
        where: { id: scenes[0].id },
        data: { selectedClipId: existingClip1.id },
      })

      // 4. Cập nhật job để mô phỏng lần retry (attempts > 1)
      await prisma.studioJob.update({
        where: { id: job.id },
        data: {
          attempts: 1,
          createdAt: jobCreationTime,
        },
      })

      const deadline = Date.now() + 10_000
      while (Date.now() < deadline) {
        const s = await getJobStatus(prisma, user.id, job.id)
        if (s?.status === "succeeded") {
          break
        }
        await new Promise((resolve) => setTimeout(resolve, 50))
      }

      const finalStatus = await getJobStatus(prisma, user.id, job.id)
      expect(finalStatus?.status).toBe("succeeded")

      // Scene 1 đã có clip nên phải được skip, chỉ generate cho scene 2
      expect(generatedScenePrompts).toHaveLength(1)
      expect(generatedScenePrompts[0]).toContain("Action scene 2")

      // Tổng số clip trong DB cho scene 1 vẫn là 1 (không bị nhân đôi)
      const scene1Clips = await prisma.studioClip.findMany({
        where: { sceneId: scenes[0].id },
      })
      expect(scene1Clips).toHaveLength(1)
    })

    it("cross-queue account contention: clips job waits for session job to release shared account", async () => {
      const { user, account, video } = await createFixtureUserWithVideo("contention-clips")

      // Giả lập account đang bị giữ bởi session login job
      const dummySessionJob = await prisma.studioJob.create({
        data: {
          id: randomUUID(),
          userId: user.id,
          type: "muse_login",
          lane: "login",
          status: "running",
        },
      })
      createdJobIds.push(dummySessionJob.id)

      await acquireProfile(prisma, account.id, dummySessionJob.id)

      const fakeSession: MuseSession = {
        generate: async (): Promise<GenerateResult> => ({
          kind: "video",
          bytes: Buffer.from("fake-video-bytes"),
          width: 1920,
          height: 1080,
          genMs: 100,
        }),
        newChat: async () => {},
        reload: async () => ({ freshChat: false }),
        close: async () => {},
      }

      const fakeBrowser: MuseBrowser = {
        open: async () => fakeSession,
        login: async () => {},
        check: async () => "ok",
      }

      const worker = await startStudioMuseClipsWorker({
        boss: testBoss,
        queueSchema: testSchema,
        browser: fakeBrowser,
        acquireMaxWaitMs: 3_000,
      })
      workersToClean.push(worker)

      // Nhả lock sau 300ms
      setTimeout(async () => {
        await prisma.studioJob.update({
          where: { id: dummySessionJob.id },
          data: { status: "succeeded", finishedAt: new Date() },
        })
        await releaseProfile(prisma, account.id, dummySessionJob.id)
      }, 300)

      const clipJob = await enqueueJob(
        prisma,
        {
          userId: user.id,
          type: "muse_clips",
          videoId: video.id,
          payload: {},
        },
        { boss: testBoss }
      )
      createdJobIds.push(clipJob.id)
      if (clipJob.bossJobId) createdBossJobIds.push(clipJob.bossJobId)

      const deadline = Date.now() + 10_000
      while (Date.now() < deadline) {
        const s = await getJobStatus(prisma, user.id, clipJob.id)
        if (s?.status === "succeeded") {
          break
        }
        await new Promise((resolve) => setTimeout(resolve, 50))
      }

      const endStatus = await getJobStatus(prisma, user.id, clipJob.id)
      expect(endStatus?.status).toBe("succeeded")

      const acc = await prisma.studioMuseAccount.findUniqueOrThrow({
        where: { id: account.id },
      })
      expect(acc.lockedByJobId).toBeNull()
    })

    it(
      "enforces atomic video lock: two clip jobs for the same video never run concurrently",
      async () => {
        // Lưu ý kiểm chứng: Test này chạy trên môi trường isolated test database (personal_workspace_test)
        // với PgBoss teamConcurrency = 3 và các connection độc lập; không phải tách biệt bằng các OS process riêng biệt.
        const { user, video } = await createFixtureUserWithVideo("same-video-mutex", 1)

        let activeCountOnSameVideo = 0
        let maxActiveOnSameVideo = 0
        const processedJobIds = new Set<string>()

        const fakeSession: MuseSession = {
          generate: async (): Promise<GenerateResult> => {
            activeCountOnSameVideo++
            maxActiveOnSameVideo = Math.max(maxActiveOnSameVideo, activeCountOnSameVideo)
            await new Promise((resolve) => setTimeout(resolve, 80))
            activeCountOnSameVideo--
            return {
              kind: "video",
              bytes: Buffer.from("fake-video-bytes"),
              width: 1920,
              height: 1080,
              genMs: 100,
            }
          },
          newChat: async () => {},
          reload: async () => ({ freshChat: false }),
          close: async () => {},
        }

        const fakeBrowser: MuseBrowser = {
          open: async () => fakeSession,
          login: async () => {},
          check: async () => "ok",
        }

        const worker = await startStudioMuseClipsWorker({
          boss: testBoss,
          queueSchema: testSchema,
          browser: fakeBrowser,
          beforeClaimHook: async (job) => {
            if (job.data?.jobId) {
              processedJobIds.add(job.data.jobId)
            }
          },
        })
        workersToClean.push(worker)

        // Tạo job 1 hợp lệ trỏ đúng video và đưa vào pg-boss với retryDelay ngắn để test
        const job1 = await prisma.studioJob.create({
          data: {
            userId: user.id,
            type: "muse_clips",
            lane: "main",
            videoId: video.id,
            status: "queued",
          },
        })
        createdJobIds.push(job1.id)

        const job1BossId = await testBoss.send(
          STUDIO_MUSE_CLIPS_QUEUE,
          {
            payloadVersion: 1,
            jobId: job1.id,
            videoId: video.id,
            userId: user.id,
          },
          { retryLimit: 2, retryBackoff: false, retryDelay: 1 }
        )
        expect(job1BossId).toBeTruthy()
        createdBossJobIds.push(job1BossId!)

        await prisma.studioJob.update({
          where: { id: job1.id },
          data: { bossJobId: job1BossId },
        })

        // Tạo job 2 hợp lệ trên studio_jobs với đúng id và đưa vào queue pg-boss
        const job2 = await prisma.studioJob.create({
          data: {
            userId: user.id,
            type: "muse_clips",
            lane: "main",
            videoId: video.id,
            status: "queued",
          },
        })
        createdJobIds.push(job2.id)

        const job2BossId = await testBoss.send(
          STUDIO_MUSE_CLIPS_QUEUE,
          {
            payloadVersion: 1,
            jobId: job2.id,
            videoId: video.id,
            userId: user.id,
          },
          { retryLimit: 2, retryBackoff: false, retryDelay: 1 }
        )
        expect(job2BossId).toBeTruthy()
        createdBossJobIds.push(job2BossId!)

        await prisma.studioJob.update({
          where: { id: job2.id },
          data: { bossJobId: job2BossId },
        })

        // Chờ cả 2 job hoàn tất
        const deadline = Date.now() + 15_000
        let s1Final: { status: string } | null = null
        let s2Final: { status: string } | null = null

        while (Date.now() < deadline) {
          s1Final = await getJobStatus(prisma, user.id, job1.id)
          s2Final = await getJobStatus(prisma, user.id, job2.id)
          if (
            ["succeeded", "failed", "cancelled"].includes(s1Final?.status ?? "") &&
            ["succeeded", "failed", "cancelled"].includes(s2Final?.status ?? "")
          ) {
            break
          }
          await new Promise((resolve) => setTimeout(resolve, 80))
        }

        // Assert cả 2 job thực sự được đưa vào đường claim của worker
        expect(processedJobIds.has(job1.id)).toBe(true)
        expect(processedJobIds.has(job2.id)).toBe(true)

        // Khóa nguyên tử theo video bảo đảm tối đa một job mutate video tại một thời điểm!
        expect(maxActiveOnSameVideo).toBe(1)

        // Cả 2 job đều đạt trạng thái kết thúc hợp lệ (job thắng succeeded trước, job thua retry sau và cũng succeeded)
        expect(s1Final?.status).toBe("succeeded")
        expect(s2Final?.status).toBe("succeeded")
      },
      30_000
    )

    it("allows clip jobs for different videos to run concurrently without blocking each other", async () => {
      const { user: userA, video: videoA } = await createFixtureUserWithVideo("diff-vid-a", 1)
      const { user: userB, video: videoB } = await createFixtureUserWithVideo("diff-vid-b", 1)

      let concurrentVideoCount = 0
      let maxConcurrentVideos = 0

      const fakeSession: MuseSession = {
        generate: async (): Promise<GenerateResult> => {
          concurrentVideoCount++
          maxConcurrentVideos = Math.max(maxConcurrentVideos, concurrentVideoCount)
          await new Promise((resolve) => setTimeout(resolve, 400))
          concurrentVideoCount--
          return {
            kind: "video",
            bytes: Buffer.from("fake-video-bytes"),
            width: 1920,
            height: 1080,
            genMs: 100,
          }
        },
        newChat: async () => {},
        reload: async () => ({ freshChat: false }),
        close: async () => {},
      }

      const fakeBrowser: MuseBrowser = {
        open: async () => fakeSession,
        login: async () => {},
        check: async () => "ok",
      }

      const worker = await startStudioMuseClipsWorker({
        boss: testBoss,
        queueSchema: testSchema,
        browser: fakeBrowser,
      })
      workersToClean.push(worker)

      const jobA = await enqueueJob(
        prisma,
        {
          userId: userA.id,
          type: "muse_clips",
          videoId: videoA.id,
          payload: {},
        },
        { boss: testBoss }
      )
      createdJobIds.push(jobA.id)
      if (jobA.bossJobId) createdBossJobIds.push(jobA.bossJobId)

      const jobB = await enqueueJob(
        prisma,
        {
          userId: userB.id,
          type: "muse_clips",
          videoId: videoB.id,
          payload: {},
        },
        { boss: testBoss }
      )
      createdJobIds.push(jobB.id)
      if (jobB.bossJobId) createdBossJobIds.push(jobB.bossJobId)

      const deadline = Date.now() + 15_000
      while (Date.now() < deadline) {
        const sA = await getJobStatus(prisma, userA.id, jobA.id)
        const sB = await getJobStatus(prisma, userB.id, jobB.id)
        if (sA?.status === "succeeded" && sB?.status === "succeeded") {
          break
        }
        await new Promise((resolve) => setTimeout(resolve, 50))
      }

      // Hai video khác nhau chạy đồng thời độc lập!
      expect(maxConcurrentVideos).toBeGreaterThanOrEqual(2)
    })
    it("finalizes a running job whose cancel was requested before the retry claimed it", async () => {
      const { user, video } = await createFixtureUserWithVideo("cancel-claim")
      const job = await enqueueJob(
        prisma,
        { userId: user.id, type: "muse_clips", videoId: video.id, payload: {} },
        { boss: testBoss }
      )
      createdJobIds.push(job.id)
      if (job.bossJobId) createdBossJobIds.push(job.bossJobId)
      // Previous attempt crashed mid-run with a stale token; user then asked to cancel.
      await prisma.studioJob.update({
        where: { id: job.id },
        data: {
          status: "running",
          cancelRequested: true,
          executionToken: "stale-token",
          bossRetryCount: 0,
        },
      })
      const result = await processStudioMuseClipsJob(
        { id: job.bossJobId!, retryCount: 1, data: { jobId: job.id } } as never,
        prisma
      )
      expect(result).toBe("completed")
      const after = await prisma.studioJob.findUnique({ where: { id: job.id } })
      expect(after?.status).toBe("cancelled")
    })
  }
)
