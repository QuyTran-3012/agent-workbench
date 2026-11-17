import { randomUUID } from "node:crypto"
import path from "node:path"
import { fork, type ChildProcess } from "node:child_process"
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest"
import { prisma } from "@/server/db"
import {
  enqueueJob,
  getJobStatus,
  requestCancel,
  migrateLegacyAiJobs,
} from "@/modules/studio/jobs"
import {
  runScriptJob,
  type ScriptJobContext,
} from "@/modules/studio/script-job"
import {
  startStudioAiWorker,
  processStudioAiJob,
  completeStudioAiJob,
  type StudioAiWorkerHandle,
} from "./studio-ai"
import { stopJobQueue } from "@/server/job-queue/client"
import { PgBoss } from "pg-boss"
import { STUDIO_AI_QUEUE } from "@/server/job-queue/types"
import { registerStudioQueues } from "@/server/job-queue/registry"
import type { Job } from "pg-boss"
import type { StudioAiJobPayload } from "@/server/job-queue/types"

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
  "Studio AI Worker Integration Tests (personal_workspace_test)",
  () => {
    const prefix = `test-ai-${randomUUID().slice(0, 8)}`
    const workersToClean: StudioAiWorkerHandle[] = []
    const bossesToClean: PgBoss[] = []
    const childProcessesToClean: ChildProcess[] = []
    const createdJobIds: string[] = []
    const createdBossJobIds: string[] = []
    let videoCounter = 1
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
      // Dừng các tiến trình worker con OS nếu có
      while (childProcessesToClean.length > 0) {
        const cp = childProcessesToClean.pop()
        if (cp && !cp.killed) {
          try {
            cp.kill("SIGKILL")
          } catch {
            // ignore
          }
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

      // Cô lập test: chỉ dọn dẹp các job do test hiện tại tạo ra, không xóa toàn bộ queue chung
      if (createdJobIds.length > 0) {
        const jobs = await prisma.studioJob.findMany({
          where: { id: { in: createdJobIds } },
          select: { bossJobId: true },
        }).catch(() => [])
        for (const j of jobs) {
          if (j.bossJobId && !createdBossJobIds.includes(j.bossJobId)) {
            createdBossJobIds.push(j.bossJobId)
          }
        }
      }

      if (createdBossJobIds.length > 0) {
        await testBoss.deleteJob(STUDIO_AI_QUEUE, createdBossJobIds).catch(() => {})
        createdBossJobIds.length = 0
      }

      if (createdJobIds.length > 0) {
        await prisma.studioJob.deleteMany({
          where: { id: { in: createdJobIds } },
        }).catch(() => {})
        createdJobIds.length = 0
      }

      await prisma.user.deleteMany({
        where: { email: { startsWith: prefix } },
      })
    })

    afterAll(async () => {
      await stopJobQueue().catch(() => {})
      if (testBoss) await testBoss.stop().catch(() => {})
      if (!/^pgboss_test_[a-f0-9]{32}$/.test(testSchema)) throw new Error("Invalid test schema")
      await prisma.$executeRawUnsafe(`DROP SCHEMA IF EXISTS "${testSchema}" CASCADE`)
      await prisma.$disconnect().catch(() => {})
    })

    const createUser = (name: string) =>
      prisma.user.create({
        data: {
          id: randomUUID(),
          email: `${prefix}-${name}@example.test`,
          name,
        },
      })

    const createVideo = (userId: string, title: string) =>
      prisma.studioVideo.create({
        data: {
          userId,
          name: title,
          index: videoCounter++,
          pipeline: "muse",
          idea: "Test Idea",
          style: "Cinematic",
          aspect: "16:9",
          language: "vi",
          status: "draft",
        },
      })

    const trackJob = (res: { id: string; bossJobId?: string }) => {
      createdJobIds.push(res.id)
      if (res.bossJobId) createdBossJobIds.push(res.bossJobId)
      return res
    }
    const enqueueTestJob = (input: Parameters<typeof enqueueJob>[1]) =>
      enqueueJob(prisma, input, { boss: testBoss })

    it("enforces global maximum of 3 active jobs with a fourth job pending in queue via dependency injection", async () => {
      const user = await createUser("concurrency-4")

      // Tạo 4 job qua code production (không có testDelayMs trong payload)
      const res1 = trackJob(await enqueueTestJob({ userId: user.id, type: "ai_check" }))
      const res2 = trackJob(await enqueueTestJob({ userId: user.id, type: "ai_check" }))
      const res3 = trackJob(await enqueueTestJob({ userId: user.id, type: "ai_check" }))
      const res4 = trackJob(await enqueueTestJob({ userId: user.id, type: "ai_check" }))
      const allJobIds = [res1.id, res2.id, res3.id, res4.id]

      // Dùng dependency injection beforeProcessHook để giữ các job active trong 600ms
      const worker = await startStudioAiWorker({
        connectionString: testDbUrl,
        boss: testBoss,
        beforeProcessHook: async () => {
          await new Promise((r) => setTimeout(r, 600))
        },
      })
      workersToClean.push(worker)

      let peakActive = 0
      let sawExactly3ActiveWith1Pending = false
      const pollStart = Date.now()

      while (Date.now() - pollStart < 12_000) {
        const activeCount = await prisma.studioJob.count({
          where: {
            id: { in: allJobIds },
            status: "running",
          },
        })
        const queuedCount = await prisma.studioJob.count({
          where: {
            id: { in: allJobIds },
            status: "queued",
          },
        })

        if (activeCount > peakActive) {
          peakActive = activeCount
        }

        if (activeCount === 3 && queuedCount === 1) {
          sawExactly3ActiveWith1Pending = true
        }

        if (activeCount === 0 && queuedCount === 0 && peakActive > 0) {
          break
        }

        await new Promise((r) => setTimeout(r, 30))
      }

      // Khẳng định: Tối đa đúng 3 job đồng thời, không vượt quá 3, và đã ghi nhận trạng thái đúng 3 active + 1 pending
      expect(peakActive).toBe(3)
      expect(sawExactly3ActiveWith1Pending).toBe(true)

      const completedCount = await prisma.studioJob.count({
        where: {
          id: { in: allJobIds },
          status: { in: ["succeeded", "failed"] },
        },
      })
      expect(completedCount).toBe(4)
    })

    it("respects global concurrency limit across multiple real OS worker processes", async () => {
      const user = await createUser("multi-proc-os")

      const jobs = await Promise.all([
        enqueueTestJob({ userId: user.id, type: "ai_check" }).then(trackJob),
        enqueueTestJob({ userId: user.id, type: "ai_check" }).then(trackJob),
        enqueueTestJob({ userId: user.id, type: "ai_check" }).then(trackJob),
        enqueueTestJob({ userId: user.id, type: "ai_check" }).then(trackJob),
        enqueueTestJob({ userId: user.id, type: "ai_check" }).then(trackJob),
      ])
      const jobIds = jobs.map((j) => j.id)

      // Khởi chạy 2 tiến trình OS thật bằng child_process.fork với flag Next.js react-server
      const workerScriptPath = path.resolve(process.cwd(), "worker/fixtures/studio-ai-worker.ts")
      const env = {
        ...process.env,
        DATABASE_URL: testDbUrl,
        TEST_STUDIO_AI_SCHEMA: testSchema,
      }

      const proc1 = fork(workerScriptPath, [], {
        env,
        execArgv: ["--conditions=react-server", "--import", "tsx"],
        stdio: "pipe",
      })
      const proc2 = fork(workerScriptPath, [], {
        env,
        execArgv: ["--conditions=react-server", "--import", "tsx"],
        stdio: "pipe",
      })
      childProcessesToClean.push(proc1, proc2)

      let peakActiveAcrossOSProcs = 0
      const startWait = Date.now()

      while (Date.now() - startWait < 15_000) {
        const active = await prisma.studioJob.count({
          where: {
            id: { in: jobIds },
            status: "running",
          },
        })
        if (active > peakActiveAcrossOSProcs) {
          peakActiveAcrossOSProcs = active
        }

        const remaining = await prisma.studioJob.count({
          where: {
            id: { in: jobIds },
            status: { in: ["queued", "running"] },
          },
        })
        if (remaining === 0) break
        await new Promise((r) => setTimeout(r, 50))
      }

      // Toàn hệ thống giữa 2 process OS không bao giờ vượt quá giới hạn 3
      expect(peakActiveAcrossOSProcs).toBeLessThanOrEqual(3)

      const done = await prisma.studioJob.count({
        where: {
          id: { in: jobIds },
          status: { in: ["succeeded", "failed"] },
        },
      })
      expect(done).toBe(5)
    })

    it("handles cancellation prior to and during worker execution", async () => {
      const user = await createUser("cancellation")
      const video = await createVideo(user.id, "vid-cancel")

      const jobRes = trackJob(
        await enqueueTestJob({
          userId: user.id,
          type: "ai_script",
          videoId: video.id,
          videoUpdate: {
            allowedStatuses: ["draft"],
            targetStatus: "writing_script",
          },
        })
      )

      // Hủy trước khi worker xử lý
      const cancelled = await requestCancel(prisma, user.id, jobRes.id)
      expect(cancelled).toBe(true)

      const statusBefore = await getJobStatus(prisma, user.id, jobRes.id)
      expect(statusBefore?.status).toBe("cancelled")

      const worker = await startStudioAiWorker({ connectionString: testDbUrl, boss: testBoss })
      workersToClean.push(worker)

      // Chờ worker xử lý
      await new Promise((r) => setTimeout(r, 300))

      const statusAfter = await getJobStatus(prisma, user.id, jobRes.id)
      expect(statusAfter?.status).toBe("cancelled")

      // Đảm bảo không có phân cảnh nào được ghi
      const scenes = await prisma.studioScene.count({
        where: { videoId: video.id },
      })
      expect(scenes).toBe(0)
    })

    it("migrates a legacy queued job once when two migrators race", async () => {
      const user = await createUser("legacy-race")
      const legacy = await prisma.studioJob.create({
        data: { userId: user.id, type: "ai_check", lane: "main", status: "queued", payload: {} },
      })
      createdJobIds.push(legacy.id)
      const results = await Promise.all([
        migrateLegacyAiJobs(prisma, testBoss),
        migrateLegacyAiJobs(prisma, testBoss),
      ])
      expect(results.reduce((a, b) => a + b, 0)).toBe(1)
      const updated = await prisma.studioJob.findUniqueOrThrow({ where: { id: legacy.id } })
      expect(updated.lane).toBe("ai")
      expect(updated.bossJobId).toBeTruthy()
      createdBossJobIds.push(updated.bossJobId!)
      const queueJob = await testBoss.getJobById(STUDIO_AI_QUEUE, updated.bossJobId!)
      expect(queueJob?.groupId).toBe(STUDIO_AI_QUEUE)
      expect((queueJob?.data as { jobId: string }).jobId).toBe(legacy.id)
    })

    it("records cancellation when a running worker receives a cancelled queue signal", async () => {
      const user = await createUser("running-cancel")
      let release!: () => void
      const gate = new Promise<void>((resolve) => { release = resolve })
      const job = trackJob(await enqueueTestJob({ userId: user.id, type: "ai_check" }))
      const worker = await startStudioAiWorker({ connectionString: testDbUrl, boss: testBoss, beforeProcessHook: () => gate })
      workersToClean.push(worker)
      try {
        for (let i = 0; i < 100; i++) {
          if ((await getJobStatus(prisma, user.id, job.id))?.status === "running") break
          await new Promise((resolve) => setTimeout(resolve, 50))
        }
        expect((await getJobStatus(prisma, user.id, job.id))?.status).toBe("running")
        expect(await requestCancel(prisma, user.id, job.id, testBoss)).toBe(true)
      } finally {
        release()
      }
      for (let i = 0; i < 100; i++) {
        if ((await getJobStatus(prisma, user.id, job.id))?.status === "cancelled") break
        await new Promise((resolve) => setTimeout(resolve, 50))
      }
      expect((await getJobStatus(prisma, user.id, job.id))?.status).toBe("cancelled")
    })

    it("settles a permanent business error as failed in both Studio and pg-boss", async () => {
      const user = await createUser("permanent-failure")
      const job = trackJob(await enqueueTestJob({ userId: user.id, type: "ai_check" }))
      const worker = await startStudioAiWorker({ connectionString: testDbUrl, boss: testBoss })
      workersToClean.push(worker)
      let queueState: string | undefined
      for (let i = 0; i < 100; i++) {
        queueState = (await testBoss.getJobById(STUDIO_AI_QUEUE, job.bossJobId!))?.state
        if (queueState === "failed") break
        await new Promise((resolve) => setTimeout(resolve, 50))
      }
      expect(queueState).toBe("failed")
      expect((await getJobStatus(prisma, user.id, job.id))?.status).toBe("failed")
    })

    it("completes a successful worker without a second settlement error", async () => {
      const settings = await import("@/modules/studio/ai-settings")
      const credentials = vi.spyOn(settings, "getAiCredentials").mockResolvedValue({ baseUrl: "https://example.test", apiKey: "test", model: "test-model" })
      try {
        const user = await createUser("successful-worker")
        const business = trackJob(await enqueueTestJob({ userId: user.id, type: "ai_check" }))
        const worker = await startStudioAiWorker({
          connectionString: testDbUrl, boss: testBoss,
          fetchImpl: vi.fn().mockResolvedValue({ ok: true, json: async () => ({ data: [{ id: "test-model" }] }) }) as unknown as typeof fetch,
        })
        workersToClean.push(worker)
        for (let i = 0; i < 100; i++) {
          if ((await getJobStatus(prisma, user.id, business.id))?.status === "succeeded") break
          await new Promise((resolve) => setTimeout(resolve, 50))
        }
        expect((await getJobStatus(prisma, user.id, business.id))?.status).toBe("succeeded")
        expect((await testBoss.getJobById(STUDIO_AI_QUEUE, business.bossJobId!))?.state).toBe("completed")
      } finally {
        credentials.mockRestore()
      }
    })

    it("rolls back legacy mapping when queue insertion fails", async () => {
      const user = await createUser("legacy-rollback")
      const legacy = await prisma.studioJob.create({
        data: { userId: user.id, type: "ai_check", lane: "main", status: "queued", payload: {} },
      })
      createdJobIds.push(legacy.id)
      const failingBoss = { send: vi.fn().mockRejectedValue(new Error("queue unavailable")) } as unknown as PgBoss
      await expect(migrateLegacyAiJobs(prisma, failingBoss)).rejects.toThrow("queue unavailable")
      const unchanged = await prisma.studioJob.findUniqueOrThrow({ where: { id: legacy.id } })
      expect(unchanged.bossJobId).toBeNull()
      expect(unchanged.lane).toBe("main")
    })

    it("only recovers a stale legacy running job after the old worker is declared drained", async () => {
      const user = await createUser("legacy-running")
      const legacy = await prisma.studioJob.create({ data: {
        userId: user.id, type: "ai_check", lane: "main", status: "running",
        heartbeatAt: new Date(Date.now() - 180_000), startedAt: new Date(Date.now() - 180_000),
      } })
      createdJobIds.push(legacy.id)
      expect(await migrateLegacyAiJobs(prisma, testBoss)).toBe(0)
      expect((await prisma.studioJob.findUniqueOrThrow({ where: { id: legacy.id } })).status).toBe("running")
      expect(await migrateLegacyAiJobs(prisma, testBoss, 20, true)).toBe(1)
      const migrated = await prisma.studioJob.findUniqueOrThrow({ where: { id: legacy.id } })
      expect(migrated.status).toBe("queued")
      expect(migrated.lane).toBe("ai")
      expect(migrated.bossJobId).toBeTruthy()
      createdBossJobIds.push(migrated.bossJobId!)
      expect((await testBoss.getJobById(STUDIO_AI_QUEUE, migrated.bossJobId!))?.groupId).toBe(STUDIO_AI_QUEUE)
    })

    it("rejects an older pg-boss attempt arriving after a newer claim", async () => {
      const user = await createUser("stale-retry")
      const bossJobId = randomUUID()
      const record = await prisma.studioJob.create({ data: {
        userId: user.id, type: "ai_check", lane: "ai", status: "running",
        bossJobId, bossRetryCount: 1, executionToken: "new-attempt", attempts: 2,
      } })
      createdJobIds.push(record.id)
      const oldAttempt = {
        id: bossJobId, name: STUDIO_AI_QUEUE, retryCount: 0,
        data: { payloadVersion: 1, jobId: record.id, userId: user.id, task: "check", generationToken: "old", createdAt: new Date().toISOString() },
      } as unknown as Job<StudioAiJobPayload>
      await processStudioAiJob(oldAttempt, prisma)
      const current = await prisma.studioJob.findUniqueOrThrow({ where: { id: record.id } })
      expect(current.executionToken).toBe("new-attempt")
      expect(current.bossRetryCount).toBe(1)
      expect(current.attempts).toBe(2)
    })

    it("commits queue completion and Studio success together", async () => {
      const user = await createUser("atomic-complete")
      const business = trackJob(await enqueueTestJob({ userId: user.id, type: "ai_check" }))
      const claimed = (await testBoss.fetch<StudioAiJobPayload>(STUDIO_AI_QUEUE, { groupConcurrency: 3 }))[0]!
      expect(claimed.id).toBe(business.bossJobId)
      await prisma.studioJob.update({ where: { id: business.id }, data: { status: "running", executionToken: "atomic-attempt" } })
      expect(await completeStudioAiJob(prisma, testBoss, claimed, "atomic-attempt", { modelFound: true })).toEqual({ ok: true })
      expect((await getJobStatus(prisma, user.id, business.id))?.status).toBe("succeeded")
      expect((await testBoss.getJobById(STUDIO_AI_QUEUE, claimed.id))?.state).toBe("completed")
    })

    it("rolls back Studio success when pg-boss rejects the attempt", async () => {
      const user = await createUser("atomic-reject")
      const business = trackJob(await enqueueTestJob({ userId: user.id, type: "ai_check" }))
      const claimed = (await testBoss.fetch<StudioAiJobPayload>(STUDIO_AI_QUEUE, { groupConcurrency: 3 }))[0]!
      expect(claimed.id).toBe(business.bossJobId)
      await prisma.studioJob.update({ where: { id: business.id }, data: { status: "running", executionToken: "atomic-attempt" } })
      await expect(completeStudioAiJob(prisma, testBoss, { ...claimed, retryCount: claimed.retryCount + 1 }, "atomic-attempt", {})).rejects.toThrow("QUEUE_SETTLEMENT_LOST")
      expect((await getJobStatus(prisma, user.id, business.id))?.status).toBe("running")
      expect((await testBoss.getJobById(STUDIO_AI_QUEUE, claimed.id))?.state).toBe("active")
    })

    it("fences stale completion through actual production code runScriptJob", async () => {
      const user = await createUser("stale-fencing-prod")
      const video = await createVideo(user.id, "vid-stale-prod")

      // Tạo cấu hình API Key cho user để runScriptJob không bị dừng sớm ở bước xác thực
      const secretModule = await import("@/modules/studio/secret")
      const apiKeyEnc = secretModule.encryptSecret("sk-test-fake-key-999")
      await prisma.apiProvider.create({
        data: {
          userId: user.id,
          name: "Test AI Provider",
          providerType: "openai_compatible",
          baseUrl: "https://api.openai.com/v1",
          defaultModel: "gpt-5",
          apiKeyEnc,
          isDefaultAi: true,
        },
      })

      // Tạo một job có token ban đầu (attempt 1)
      const initialToken = "token-attempt-1"
      const newerToken = "token-attempt-2-newer"

      const job = await prisma.studioJob.create({
        data: {
          userId: user.id,
          type: "ai_script",
          lane: "ai",
          status: "running",
          videoId: video.id,
          executionToken: newerToken, // DB đã được takeover bởi token mới hơn
        },
      })
      trackJob({ id: job.id })

      await prisma.studioVideo.update({
        where: { id: video.id },
        data: {
          status: "writing_script",
          executionToken: newerToken,
        },
      })

      // Giả lập attempt 1 chạy qua code sản phẩm runScriptJob với initialToken đã stale
      const ctx: ScriptJobContext = {
        db: prisma,
        job: {
          id: job.id,
          userId: user.id,
          videoId: video.id,
        },
        executionToken: initialToken, // Stale token
        log: async () => {},
        cancelled: async () => false,
      }

      // Giả lập AI trả về kịch bản hợp lệ
      const mockFetch = vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          choices: [
            {
              message: {
                content: JSON.stringify({
                  scenes: [
                    {
                      action: "Hành động từ attempt cũ",
                      characters: [],
                      setting: null,
                      duration: 10,
                      dialogue: [],
                    },
                  ],
                }),
              },
            },
          ],
        }),
      })

      // Code sản phẩm runScriptJob PHẢI ném AiError STALE_EXECUTION
      await expect(
        runScriptJob(ctx, mockFetch as unknown as typeof fetch)
      ).rejects.toThrow("Job execution token đã cũ")

      // Đảm bảo không có phân cảnh nào bị ghi đè vào database
      const sceneCount = await prisma.studioScene.count({
        where: { videoId: video.id },
      })
      expect(sceneCount).toBe(0)
    })

    it("recovers and retries job after a real OS process crash (SIGKILL)", async () => {
      const user = await createUser("real-crash")
      const jobRes = trackJob(
        await enqueueTestJob({
          userId: user.id,
          type: "ai_check",
        })
      )

      // Use the public API to shorten only this job's expiry and supervisor interval.
      const fastBoss = new PgBoss({ connectionString: testDbUrl!, schema: testSchema, superviseIntervalSeconds: 1, monitorIntervalSeconds: 1 })
      await fastBoss.start()
      bossesToClean.push(fastBoss)
      await fastBoss.update(STUDIO_AI_QUEUE, undefined, {
        id: jobRes.bossJobId!, expireInSeconds: 2, retryDelay: 0, retryBackoff: false,
      })

      // 1. Khởi động worker trên một tiến trình OS riêng biệt
      const workerScriptPath = path.resolve(process.cwd(), "worker/fixtures/studio-ai-hold.ts")
      const env = {
        ...process.env,
        DATABASE_URL: testDbUrl,
        TEST_STUDIO_AI_SCHEMA: testSchema,
      }

      const child = fork(workerScriptPath, [], {
        env,
        execArgv: ["--conditions=react-server", "--import", "tsx"],
        stdio: "pipe",
      })
      childProcessesToClean.push(child)

      // Chờ tiến trình nhận job và chuyển sang running
      for (let i = 0; i < 30; i++) {
        const cur = await getJobStatus(prisma, user.id, jobRes.id)
        if (cur?.status === "running") break
        await new Promise((r) => setTimeout(r, 50))
      }

      expect((await getJobStatus(prisma, user.id, jobRes.id))?.status).toBe("running")
      // 2. Crash thật: kết thúc tiến trình bằng SIGKILL ngay lập tức (không chạy graceful shutdown)
      child.kill("SIGKILL")
      await new Promise((r) => setTimeout(r, 200))

      // 3. Khởi động worker thay thế (worker mới khởi động sẽ tự động đối soát và thu hồi job treo)
      const replacementWorker = await startStudioAiWorker({
        connectionString: testDbUrl,
        boss: fastBoss,
      })
      workersToClean.push(replacementWorker)

      // Worker mới nhận lại job hoặc đối soát hoàn thành
      for (let i = 0; i < 140; i++) {
        const cur = await getJobStatus(prisma, user.id, jobRes.id)
        if (cur?.status === "succeeded" || cur?.status === "failed") {
          break
        }
        await new Promise((r) => setTimeout(r, 100))
      }

      const finalStatus = await getJobStatus(prisma, user.id, jobRes.id)
      expect(["succeeded", "failed"]).toContain(finalStatus?.status)
      const persisted = await prisma.studioJob.findUniqueOrThrow({ where: { id: jobRes.id } })
      expect(persisted.attempts).toBeGreaterThanOrEqual(2)
      expect(persisted.bossJobId).toBe(jobRes.bossJobId)
      await replacementWorker.stop()
      workersToClean.pop()
      await fastBoss.stop()
      bossesToClean.pop()
    })
  }
)
