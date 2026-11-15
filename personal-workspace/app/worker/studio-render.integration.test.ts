import { randomUUID } from "node:crypto"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { PgBoss } from "pg-boss"
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest"
import { prisma } from "@/server/db"
import { enqueueJob, requestCancel } from "@/modules/studio/jobs"
import { runDemoRenderJob } from "@/modules/studio/render-job"
import { demoPath, tempRenderPath } from "@/modules/studio/storage"
import { stopJobQueue } from "@/server/job-queue/client"
import { registerStudioQueues } from "@/server/job-queue/registry"
import { STUDIO_RENDER_QUEUE } from "@/server/job-queue/types"
import { startStudioRenderWorker, type StudioRenderWorkerHandle } from "./studio-render"

// Remotion được mock: không dựng Chrome thật. DB, pg-boss và file hệ thống là thật.
const renderState = {
  active: 0,
  maxActive: 0,
  concurrencyArgs: [] as unknown[],
  gate: null as Promise<void> | null,
  releaseGate: null as null | (() => void),
  cancelWaiters: [] as Array<() => void>,
}

function openGate() {
  let release!: () => void
  renderState.gate = new Promise<void>((r) => (release = r))
  renderState.releaseGate = release
}

vi.mock("@remotion/bundler", () => ({ bundle: async () => "bundle-dir" }))
vi.mock("@remotion/renderer", () => ({
  selectComposition: async () => ({ durationInFrames: 30 }),
  makeCancelSignal: () => {
    let cancelled = false
    const waiters: Array<() => void> = []
    renderState.cancelWaiters.push(() => {
      cancelled = true
      waiters.forEach((w) => w())
    })
    return {
      cancelSignal: { isCancelled: () => cancelled, onCancel: (w: () => void) => waiters.push(w) },
      cancel: () => {
        cancelled = true
        waiters.forEach((w) => w())
      },
    }
  },
  renderMedia: async (opts: {
    outputLocation: string
    concurrency?: number
    cancelSignal: { isCancelled: () => boolean; onCancel: (w: () => void) => void }
  }) => {
    renderState.concurrencyArgs.push(opts.concurrency)
    renderState.active++
    renderState.maxActive = Math.max(renderState.maxActive, renderState.active)
    try {
      await fs.promises.mkdir(path.dirname(opts.outputLocation), { recursive: true })
      await fs.promises.writeFile(opts.outputLocation, "partial-render-bytes")
      await new Promise<void>((resolve, reject) => {
        if (opts.cancelSignal.isCancelled()) return reject(new Error("CANCELLED"))
        opts.cancelSignal.onCancel(() => reject(new Error("CANCELLED")))
        if (!renderState.gate) return resolve()
        void renderState.gate.then(resolve)
      })
    } finally {
      renderState.active--
    }
  },
}))

const testDbUrl = process.env.DATABASE_URL_TEST
const dbName = (() => {
  try {
    return testDbUrl ? new URL(testDbUrl).pathname.replace(/^\//, "") : null
  } catch {
    return null
  }
})()

async function waitFor(check: () => Promise<boolean>, ms = 15_000) {
  const deadline = Date.now() + ms
  while (Date.now() < deadline) {
    if (await check()) return true
    await new Promise((r) => setTimeout(r, 50))
  }
  return false
}

describe.skipIf(dbName !== "personal_workspace_test")(
  "Studio render worker (personal_workspace_test, mock Remotion)",
  () => {
    const prefix = `test-render-${randomUUID().slice(0, 8)}`
    const schema = `pgboss_test_${randomUUID().replaceAll("-", "")}`
    let boss: PgBoss
    let storageDir: string
    let originalStorage: string | undefined
    let videoIndex = 1
    const workers: StudioRenderWorkerHandle[] = []

    beforeAll(async () => {
      boss = new PgBoss({ connectionString: testDbUrl, schema })
      await boss.start()
      await registerStudioQueues(boss)
    })

    beforeEach(() => {
      originalStorage = process.env.STUDIO_STORAGE_DIR
      storageDir = fs.mkdtempSync(path.join(os.tmpdir(), "render-worker-test-"))
      process.env.STUDIO_STORAGE_DIR = storageDir
      renderState.active = 0
      renderState.maxActive = 0
      renderState.concurrencyArgs = []
      renderState.cancelWaiters = []
      renderState.gate = null
      renderState.releaseGate = null
    })

    afterEach(async () => {
      renderState.releaseGate?.()
      while (workers.length) await workers.pop()?.stop().catch(() => {})
      await stopJobQueue().catch(() => {})
      await prisma.user.deleteMany({ where: { email: { startsWith: prefix } } })
      fs.rmSync(storageDir, { recursive: true, force: true })
      if (originalStorage === undefined) delete process.env.STUDIO_STORAGE_DIR
      else process.env.STUDIO_STORAGE_DIR = originalStorage
    })

    afterAll(async () => {
      await boss?.stop().catch(() => {})
      if (!/^pgboss_test_[a-f0-9]{32}$/.test(schema)) throw new Error("Invalid test schema")
      await prisma.$executeRawUnsafe(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`).catch(() => {})
      await prisma.$disconnect().catch(() => {})
    })

    async function createRender(tag: string) {
      const user = await prisma.user.create({
        data: { id: randomUUID(), email: `${prefix}-${tag}@example.test`, name: tag },
      })
      const video = await prisma.studioVideo.create({
        data: {
          id: randomUUID(),
          userId: user.id,
          name: `Video ${tag}`,
          index: videoIndex++,
          pipeline: "muse",
          idea: "idea",
          style: "Cinematic",
          aspect: "16:9",
          language: "vi",
          status: "awaiting_review",
        },
      })
      const snapshot = await prisma.studioVideoSnapshot.create({
        data: {
          id: randomUUID(),
          userId: user.id,
          videoId: video.id,
          version: 1,
          snapshotHash: randomUUID(),
          aspect: "16:9",
          width: 1280,
          height: 720,
          fps: 30,
          totalFrames: 30,
          totalDurationMs: 1000,
          manifest: {
            version: 1,
            aspect: "16:9",
            width: 1280,
            height: 720,
            fps: 30,
            totalFrames: 30,
            totalDurationMs: 1000,
            scenes: [],
          },
        },
      })
      const demo = await prisma.studioDemoRender.create({
        data: { id: randomUUID(), userId: user.id, videoId: video.id, snapshotId: snapshot.id },
      })
      const job = await enqueueJob(
        prisma,
        {
          userId: user.id,
          type: "muse_demo_render",
          videoId: video.id,
          payload: { demoRenderId: demo.id, snapshotId: snapshot.id },
        },
        { boss }
      )
      await prisma.studioDemoRender.update({ where: { id: demo.id }, data: { jobId: job.id } })
      return { user, video, demo, job }
    }

    const jobStatus = async (id: string) =>
      (await prisma.studioJob.findUnique({ where: { id } }))?.status
    const demoStatus = async (id: string) =>
      (await prisma.studioDemoRender.findUnique({ where: { id } }))?.status

    it("enqueues render on studio-render with its own boss job and token", async () => {
      const r = await createRender("enqueue")
      const row = await prisma.studioJob.findUniqueOrThrow({ where: { id: r.job.id } })
      expect(row.bossJobId).toBeTruthy()
      expect(row.executionToken).toBeTruthy()
      const queued = await boss.getJobById(STUDIO_RENDER_QUEUE, row.bossJobId!)
      expect(queued?.data).toMatchObject({ jobId: r.job.id, demoRenderId: r.demo.id })
    })

    it("runs at most 2 renders at once, the third waits, then all publish and clean temp files", async () => {
      openGate()
      const rs = await Promise.all(["a", "b", "c"].map(createRender))
      const worker = await startStudioRenderWorker({ boss, queueSchema: schema })
      workers.push(worker)

      expect(await waitFor(async () => renderState.active === 2)).toBe(true)
      // Cho thêm thời gian để chắc chắn job thứ ba không chen vào.
      await new Promise((r) => setTimeout(r, 1500))
      expect(renderState.active).toBe(2)
      const statuses = await Promise.all(rs.map((r) => jobStatus(r.job.id)))
      expect(statuses.filter((s) => s === "queued")).toHaveLength(1)

      renderState.releaseGate?.()
      expect(
        await waitFor(async () => {
          const all = await Promise.all(rs.map((r) => jobStatus(r.job.id)))
          return all.every((s) => s === "succeeded")
        })
      ).toBe(true)

      expect(renderState.maxActive).toBe(2)
      expect(renderState.concurrencyArgs.every((c) => c === 2)).toBe(true)
      for (const r of rs) {
        expect(await demoStatus(r.demo.id)).toBe("completed")
        expect(fs.existsSync(demoPath(r.user.id, r.video.id, r.demo.id))).toBe(true)
        expect(fs.existsSync(tempRenderPath(r.user.id, r.video.id, r.job.id))).toBe(false)
      }
    })

    it("cancels a running render, stops it, removes temp and final files", async () => {
      openGate()
      const r = await createRender("cancel")
      workers.push(await startStudioRenderWorker({ boss, queueSchema: schema }))
      expect(await waitFor(async () => renderState.active === 1)).toBe(true)

      expect(await requestCancel(prisma, r.user.id, r.job.id, boss)).toBe(true)
      expect(await waitFor(async () => (await jobStatus(r.job.id)) === "cancelled", 20_000)).toBe(true)

      expect(await demoStatus(r.demo.id)).toBe("cancelled")
      expect(renderState.active).toBe(0)
      expect(fs.existsSync(tempRenderPath(r.user.id, r.video.id, r.job.id))).toBe(false)
      expect(fs.existsSync(demoPath(r.user.id, r.video.id, r.demo.id))).toBe(false)
    })

    it("finalizes a queued job cancelled before any attempt claimed it", async () => {
      const r = await createRender("precancel")
      await prisma.studioJob.update({
        where: { id: r.job.id },
        data: { status: "running", cancelRequested: true, executionToken: "stale" },
      })
      const { processStudioRenderJob } = await import("./studio-render")
      const row = await prisma.studioJob.findUniqueOrThrow({ where: { id: r.job.id } })
      const out = await processStudioRenderJob(
        { id: row.bossJobId!, retryCount: 1, data: { jobId: r.job.id } } as never,
        prisma
      )
      expect(out).toBe("completed")
      expect(await jobStatus(r.job.id)).toBe("cancelled")
      expect(await demoStatus(r.demo.id)).toBe("cancelled")
    })

    it("shutdown stops Remotion, frees the slot and a restarted worker retries with a new token", async () => {
      openGate()
      const r = await createRender("shutdown")
      const first = await startStudioRenderWorker({ boss, queueSchema: schema })
      expect(await waitFor(async () => renderState.active === 1)).toBe(true)
      const tokenBefore = (await prisma.studioJob.findUniqueOrThrow({ where: { id: r.job.id } }))
        .executionToken

      await first.stop()
      expect(renderState.active).toBe(0)
      // Job chưa kết thúc, demo quay lại hàng đợi, file tạm đã dọn.
      expect(await jobStatus(r.job.id)).toBe("running")
      expect(await demoStatus(r.demo.id)).toBe("queued")
      expect(fs.existsSync(tempRenderPath(r.user.id, r.video.id, r.job.id))).toBe(false)

      renderState.releaseGate?.()
      renderState.gate = null
      // Ép pg-boss đưa job về retry ngay thay vì chờ retryDelay.
      await prisma.$executeRawUnsafe(
        `UPDATE "${schema}".job SET start_after = now() WHERE name = '${STUDIO_RENDER_QUEUE}' AND id = $1::uuid`,
        (await prisma.studioJob.findUniqueOrThrow({ where: { id: r.job.id } })).bossJobId
      )
      workers.push(await startStudioRenderWorker({ boss, queueSchema: schema }))
      expect(await waitFor(async () => (await jobStatus(r.job.id)) === "succeeded", 40_000)).toBe(true)
      const after = await prisma.studioJob.findUniqueOrThrow({ where: { id: r.job.id } })
      expect(after.executionToken).not.toBe(tokenBefore)
      expect(await demoStatus(r.demo.id)).toBe("completed")
    }, 60_000)

    it("a stale attempt cannot publish a second output once another attempt owns the job", async () => {
      openGate()
      const r = await createRender("stale")
      const job = await prisma.studioJob.update({
        where: { id: r.job.id },
        data: { status: "running", executionToken: "attempt-A", attempts: 1 },
      })
      const run = runDemoRenderJob({ db: prisma, job, attemptToken: "attempt-A" })
      expect(await waitFor(async () => renderState.active === 1)).toBe(true)

      // Attempt B chiếm quyền trước khi A kịp công bố.
      await prisma.studioJob.update({ where: { id: r.job.id }, data: { executionToken: "attempt-B" } })
      renderState.releaseGate?.()
      const out = await run

      expect(out).toMatchObject({ stale: true })
      expect(fs.existsSync(demoPath(r.user.id, r.video.id, r.demo.id))).toBe(false)
      expect(fs.existsSync(tempRenderPath(r.user.id, r.video.id, r.job.id))).toBe(false)
      const row = await prisma.studioJob.findUniqueOrThrow({ where: { id: r.job.id } })
      expect(row.status).toBe("running")
      expect(row.executionToken).toBe("attempt-B")
      expect(await demoStatus(r.demo.id)).not.toBe("completed")
    })
  }
)
