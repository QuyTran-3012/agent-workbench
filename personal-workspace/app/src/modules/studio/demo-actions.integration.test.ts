import { randomUUID } from "node:crypto"
import fs from "node:fs/promises"
import path from "node:path"
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest"
import { prisma } from "@/server/db"
import {
  cancelDemoRender,
  getVideoPlayerData,
  requestDemoRender,
} from "./demo-actions"
import { clipPath } from "./storage"

const mocks = vi.hoisted(() => ({
  getStudioUser: vi.fn(),
  revalidatePath: vi.fn(),
}))

vi.mock("next/cache", () => ({
  revalidatePath: mocks.revalidatePath,
}))

vi.mock("@/modules/studio/access", () => ({
  getStudioUser: mocks.getStudioUser,
}))

const enabled = Boolean(process.env.DATABASE_URL_TEST)
const prefix = `demo-act-test-${randomUUID()}`
const email = (suffix: string) => `${prefix}-${suffix}@example.test`

describe.skipIf(!enabled)(
  "Studio Demo Actions & Video Lock Integration (isolated test database)",
  () => {
    beforeAll(() => {
      if (
        new URL(process.env.DATABASE_URL!).pathname !==
        "/personal_workspace_test"
      ) {
        throw new Error("TEST_DATABASE_REQUIRED")
      }
    })

    const sampleClip1 = path.resolve(
      process.cwd(),
      "../../youtube-channel/remotion/public/hide-and-seek-by-log/clips/vi/c01.mp4"
    )
    const sampleClip2 = path.resolve(
      process.cwd(),
      "../../youtube-channel/remotion/public/hide-and-seek-by-log/clips/vi/c02.mp4"
    )

    const createdDirs: string[] = []

    afterEach(async () => {
      await prisma.user.deleteMany({
        where: { email: { startsWith: prefix } },
      })
      for (const dir of createdDirs) {
        await fs.rm(dir, { recursive: true, force: true }).catch(() => {})
      }
      createdDirs.length = 0
      vi.clearAllMocks()
    })

    afterAll(async () => {
      await prisma.$disconnect()
    })

    async function setupTestVideo() {
      const user = await prisma.user.create({
        data: {
          id: randomUUID(),
          email: email("u1"),
          name: "User Demo Actions",
        },
      })

      const video = await prisma.studioVideo.create({
        data: {
          userId: user.id,
          index: 1,
          name: "video-muse-ai-actions",
          pipeline: "ai_muse",
          idea: "Hai bạn nhỏ chơi trốn tìm bên khúc gỗ",
          style: "Hoạt hình 3D màu ấm",
          aspect: "16:9",
          language: "vi",
        },
      })

      const scene1 = await prisma.studioScene.create({
        data: {
          videoId: video.id,
          position: 1,
          duration: 10,
          action: "Mèo con chạy ra khúc gỗ tìm chỗ trốn",
          characterIds: [],
          dialogue: [],
        },
      })

      const scene2 = await prisma.studioScene.create({
        data: {
          videoId: video.id,
          position: 2,
          duration: 10,
          action: "Thỏ con nhắm mắt đếm một hai ba",
          characterIds: [],
          dialogue: [],
        },
      })

      const { getVideoForUser } = await import("./videos")
      const vDetail = await getVideoForUser(prisma, user.id, video.id)
      const p1 = vDetail!.scenes[0].prompt
      const p2 = vDetail!.scenes[1].prompt

      const clip1Dest = clipPath(user.id, video.id, scene1.id, 1)
      const clip2Dest = clipPath(user.id, video.id, scene2.id, 1)

      await fs.mkdir(path.dirname(clip1Dest), { recursive: true })
      await fs.mkdir(path.dirname(clip2Dest), { recursive: true })
      createdDirs.push(path.dirname(clip1Dest))

      await fs.copyFile(sampleClip1, clip1Dest)
      await fs.copyFile(sampleClip2, clip2Dest)

      const clip1 = await prisma.studioClip.create({
        data: {
          userId: user.id,
          videoId: video.id,
          sceneId: scene1.id,
          version: 1,
          prompt: p1,
          width: 1120,
          height: 704,
          sizeBytes: (await fs.stat(clip1Dest)).size,
          genMs: 3500,
          attempts: 1,
          orientationWarning: false,
        },
      })

      const clip2 = await prisma.studioClip.create({
        data: {
          userId: user.id,
          videoId: video.id,
          sceneId: scene2.id,
          version: 1,
          prompt: p2,
          width: 1280,
          height: 720,
          sizeBytes: (await fs.stat(clip2Dest)).size,
          genMs: 3800,
          attempts: 1,
          orientationWarning: false,
        },
      })

      await prisma.studioScene.update({
        where: { id: scene1.id },
        data: { selectedClipId: clip1.id },
      })
      await prisma.studioScene.update({
        where: { id: scene2.id },
        data: { selectedClipId: clip2.id },
      })

      return { user, video, scene1, scene2, clip1, clip2 }
    }

    it("requestDemoRender runs in single atomic transaction and creates snapshot, demo, and queued job", async () => {
      const { user, video } = await setupTestVideo()
      mocks.getStudioUser.mockResolvedValue(user)

      // 1. Call requestDemoRender directly as a server action
      const res = await requestDemoRender(video.id)
      expect(res.ok).toBe(true)
      if (!res.ok) throw new Error("Expected ok")

      expect(res.jobId).toBeDefined()
      expect(res.demoRenderId).toBeDefined()
      expect(res.snapshotVersion).toBe(1)

      // 2. Verify in database: demoRender and studioJob exist and reference each other
      const demoRender = await prisma.studioDemoRender.findUnique({
        where: { id: res.demoRenderId },
      })
      expect(demoRender).not.toBeNull()
      expect(demoRender!.status).toBe("queued")
      expect(demoRender!.jobId).toBe(res.jobId)
      expect(demoRender!.videoId).toBe(video.id)

      const job = await prisma.studioJob.findUnique({
        where: { id: res.jobId },
      })
      expect(job).not.toBeNull()
      expect(job!.type).toBe("muse_demo_render")
      expect(job!.status).toBe("queued")
      expect(job!.videoId).toBe(video.id)
      expect((job!.payload as Record<string, unknown>).demoRenderId).toBe(res.demoRenderId)

      // 3. Verify snapshot was created atomically
      const snapshot = await prisma.studioVideoSnapshot.findFirst({
        where: { videoId: video.id, version: 1 },
      })
      expect(snapshot).not.toBeNull()
      expect(demoRender!.snapshotId).toBe(snapshot!.id)

      // 4. Calling again while job is queued returns BUSY
      const busyRes = await requestDemoRender(video.id)
      expect(busyRes.ok).toBe(false)
      if (!busyRes.ok) {
        expect(busyRes.error.code).toBe("BUSY")
      }
    })

    it("cancelDemoRender cancels queued job and updates demoRender status to cancelled", async () => {
      const { user, video } = await setupTestVideo()
      mocks.getStudioUser.mockResolvedValue(user)

      const res = await requestDemoRender(video.id)
      expect(res.ok).toBe(true)
      if (!res.ok) throw new Error("Expected ok")

      // Cancel using jobId
      const cancelRes = await cancelDemoRender(video.id, res.jobId)
      expect(cancelRes.ok).toBe(true)

      // Verify both job and demoRender are marked as cancelled
      const job = await prisma.studioJob.findUnique({
        where: { id: res.jobId },
      })
      expect(job!.status).toBe("cancelled")
      expect(job!.finishedAt).not.toBeNull()

      const demo = await prisma.studioDemoRender.findUnique({
        where: { id: res.demoRenderId },
      })
      expect(demo!.status).toBe("cancelled")
      expect(demo!.finishedAt).not.toBeNull()
    })

    it("cancelDemoRender also accepts demoRenderId and synchronizes cancellation", async () => {
      const { user, video } = await setupTestVideo()
      mocks.getStudioUser.mockResolvedValue(user)

      const res = await requestDemoRender(video.id)
      expect(res.ok).toBe(true)
      if (!res.ok) throw new Error("Expected ok")

      // Cancel using demoRenderId (UI fallback)
      const cancelRes = await cancelDemoRender(video.id, res.demoRenderId)
      expect(cancelRes.ok).toBe(true)

      const job = await prisma.studioJob.findUnique({
        where: { id: res.jobId },
      })
      expect(job!.status).toBe("cancelled")

      const demo = await prisma.studioDemoRender.findUnique({
        where: { id: res.demoRenderId },
      })
      expect(demo!.status).toBe("cancelled")
    })

    it("cancelDemoRender sets cancelRequested when job is running", async () => {
      const { user, video } = await setupTestVideo()
      mocks.getStudioUser.mockResolvedValue(user)

      const res = await requestDemoRender(video.id)
      if (!res.ok) throw new Error("Expected ok")

      // Simulate worker picking up job into 'running'
      await prisma.studioJob.update({
        where: { id: res.jobId },
        data: { status: "running" },
      })
      await prisma.studioDemoRender.update({
        where: { id: res.demoRenderId },
        data: { status: "rendering" },
      })

      const cancelRes = await cancelDemoRender(video.id, res.jobId)
      expect(cancelRes.ok).toBe(true)

      const job = await prisma.studioJob.findUnique({
        where: { id: res.jobId },
      })
      expect(job!.status).toBe("running")
      expect(job!.cancelRequested).toBe(true)
    })

    it("prevents foreign user from cancelling job or demo render", async () => {
      const { video } = await setupTestVideo()
      const foreignUser = await prisma.user.create({
        data: {
          id: randomUUID(),
          email: email("foreign"),
          name: "Foreign User",
        },
      })
      mocks.getStudioUser.mockResolvedValue(foreignUser)

      const cancelRes = await cancelDemoRender(video.id, "non-existent-or-foreign")
      expect(cancelRes.ok).toBe(false)
      if (!cancelRes.ok) {
        expect(cancelRes.code).toBe("NOT_FOUND")
      }
    })

    it("getVideoPlayerData marks demo as isStale when current build is invalid vs when hash mismatches", async () => {
      const { user, video, scene2, clip2 } = await setupTestVideo()
      mocks.getStudioUser.mockResolvedValue(user)

      // 1. Create a completed demo render with snapshot v1
      const renderRes = await requestDemoRender(video.id)
      if (!renderRes.ok) throw new Error("Expected ok")

      await prisma.studioDemoRender.update({
        where: { id: renderRes.demoRenderId },
        data: { status: "completed", progress: 100 },
      })
      await prisma.studioJob.update({
        where: { id: renderRes.jobId },
        data: { status: "succeeded" },
      })

      // Check player data: should be up to date (isStale === false)
      const dataFresh = await getVideoPlayerData(video.id)
      expect(dataFresh).not.toBeNull()
      expect(dataFresh!.eligibility.ok).toBe(true)
      expect(dataFresh!.latestDemo!.isStale).toBe(false)
      expect(dataFresh!.latestDemo!.jobId).toBe(renderRes.jobId)

      // 2. Now invalidate current build by setting selectedClipId to null on scene2
      await prisma.studioScene.update({
        where: { id: scene2.id },
        data: { selectedClipId: null },
      })

      const dataInvalid = await getVideoPlayerData(video.id)
      expect(dataInvalid).not.toBeNull()
      expect(dataInvalid!.eligibility.ok).toBe(false)
      // When eligibility is NOT ok, existing demo MUST be marked isStale === true and staleReason === "invalid_build"
      expect(dataInvalid!.latestDemo!.isStale).toBe(true)
      expect(dataInvalid!.latestDemo!.staleReason).toBe("invalid_build")

      // 3. Restore clip but change scene action (prompt changes -> STALE_CLIP)
      await prisma.studioScene.update({
        where: { id: scene2.id },
        data: {
          selectedClipId: clip2.id,
          action: "Hành động kịch bản đã bị thay đổi mới hoàn toàn",
        },
      })

      const dataStaleClip = await getVideoPlayerData(video.id)
      expect(dataStaleClip!.eligibility.ok).toBe(false)
      if (!dataStaleClip!.eligibility.ok) {
        expect(dataStaleClip!.eligibility.error.code).toBe("STALE_CLIP")
      }
      expect(dataStaleClip!.latestDemo!.isStale).toBe(true)
      expect(dataStaleClip!.latestDemo!.staleReason).toBe("invalid_build")
    })

    it("concurrent claim and cancel synchronization: claim-then-cancel vs cancel-then-claim", async () => {
      const { user, video } = await setupTestVideo()
      mocks.getStudioUser.mockResolvedValue(user)

      // Sub-case 1: Claim then Cancel
      // When worker claims job first (queued -> running), a subsequent cancel MUST set cancelRequested: true
      // and NOT overwrite status to cancelled while worker is active
      const render1 = await requestDemoRender(video.id)
      if (!render1.ok) throw new Error("Expected ok")

      // Simulate worker claim on "render" lane:
      const { claimJob } = await import("./jobs")
      // Mô phỏng hàng legacy: render mới chạy qua pg-boss nên claimJob bỏ qua hàng có boss_job_id.
      await prisma.studioJob.update({ where: { id: render1.jobId }, data: { bossJobId: null } })
      const claimedJob = await claimJob(prisma, "render")
      expect(claimedJob).not.toBeNull()
      expect(claimedJob!.id).toBe(render1.jobId)
      expect(claimedJob!.status).toBe("running")

      // Now user cancels while job is running
      const cancelWhileRunning = await cancelDemoRender(video.id, render1.jobId)
      expect(cancelWhileRunning.ok).toBe(true)

      // Verify job status remains 'running' but cancelRequested is true
      const jobAfterCancel = await prisma.studioJob.findUnique({
        where: { id: render1.jobId },
      })
      expect(jobAfterCancel!.status).toBe("running")
      expect(jobAfterCancel!.cancelRequested).toBe(true)

      // Finish render1 so video is no longer BUSY
      const { finishJob } = await import("./jobs")
      await finishJob(prisma, render1.jobId, { status: "cancelled" })

      // Sub-case 2: Cancel then Claim
      // When cancel occurs while job is still queued, job and demo are atomically marked cancelled,
      // and worker's claimJob MUST skip it
      const render2 = await requestDemoRender(video.id)
      if (!render2.ok) throw new Error("Expected ok")

      const cancelWhileQueued = await cancelDemoRender(video.id, render2.jobId)
      expect(cancelWhileQueued.ok).toBe(true)

      const jobCancelled = await prisma.studioJob.findUnique({
        where: { id: render2.jobId },
      })
      expect(jobCancelled!.status).toBe("cancelled")
      expect(jobCancelled!.cancelRequested).toBe(true)

      const demoCancelled = await prisma.studioDemoRender.findUnique({
        where: { id: render2.demoRenderId },
      })
      expect(demoCancelled!.status).toBe("cancelled")

      // Worker tries to claim: must NOT claim the cancelled job
      const nextClaim = await claimJob(prisma, "main")
      // Should not claim render2.jobId
      expect(nextClaim?.id).not.toBe(render2.jobId)
    })

    it("cancel vs publish ordering: publish wins protects finished demo; cancel wins halts publication", async () => {
      const { user, video } = await setupTestVideo()
      mocks.getStudioUser.mockResolvedValue(user)

      // Sub-case A: Publish wins
      // Demo is published before cancel arrives -> cancel returns ALREADY_FINISHED, file & status intact
      const renderA = await requestDemoRender(video.id)
      if (!renderA.ok) throw new Error("Expected ok")

      // Mark demo as completed and job succeeded
      await prisma.studioDemoRender.update({
        where: { id: renderA.demoRenderId },
        data: {
          status: "completed",
          filePath: "/dummy/demo/final.mp4",
          progress: 100,
        },
      })
      await prisma.studioJob.update({
        where: { id: renderA.jobId },
        data: { status: "succeeded" },
      })

      const cancelAfterPublish = await cancelDemoRender(video.id, renderA.jobId)
      expect(cancelAfterPublish.ok).toBe(false)
      if (!cancelAfterPublish.ok) {
        expect(cancelAfterPublish.code).toBe("ALREADY_FINISHED")
      }

      // Verify demo remains completed and not cancelled
      const demoA = await prisma.studioDemoRender.findUnique({
        where: { id: renderA.demoRenderId },
      })
      expect(demoA!.status).toBe("completed")

      // Sub-case B: Cancel wins
      // Cancel requested before publish -> worker publish transaction detects cancelRequested and halts
      const renderB = await requestDemoRender(video.id)
      if (!renderB.ok) throw new Error("Expected ok")

      // Simulate job transitioned to running
      await prisma.studioJob.update({
        where: { id: renderB.jobId },
        data: { status: "running" },
      })

      // User cancels while running
      const cancelB = await cancelDemoRender(video.id, renderB.jobId)
      expect(cancelB.ok).toBe(true)

      // Simulate worker attempting to publish after cancel arrived:
      // Using the exact atomic logic in render-job.ts
      const canPublish = await prisma.$transaction(async (tx) => {
        const rows = await tx.$queryRaw<
          Array<{ id: string; status: string; cancel_requested: boolean }>
        >`
          SELECT id, status, cancel_requested
          FROM studio_jobs
          WHERE id = ${renderB.jobId}
          FOR UPDATE
        `
        const jobRow = rows[0]
        if (!jobRow || jobRow.status !== "running" || jobRow.cancel_requested) {
          return false
        }
        return true
      })

      // Worker correctly aborts publish because cancel was recorded
      expect(canPublish).toBe(false)
    })

    it("preserves older completed demo when a new demo render fails or is cancelled, and prevents terminal status overwrite", async () => {
      const { user, video } = await setupTestVideo()
      mocks.getStudioUser.mockResolvedValue(user)
      const { finishJob } = await import("./jobs")

      // 1. Create a completed demo (v1)
      const render1 = await requestDemoRender(video.id)
      if (!render1.ok) throw new Error("Expected ok")

      await prisma.studioDemoRender.update({
        where: { id: render1.demoRenderId },
        data: {
          status: "completed",
          filePath: "/path/to/demo-v1.mp4",
          sizeBytes: 1024000,
          durationSeconds: 15.0,
          progress: 100,
        },
      })
      await finishJob(prisma, render1.jobId, { status: "succeeded" })

      // 2. Start a new render (v2) which fails
      const render2 = await requestDemoRender(video.id)
      if (!render2.ok) throw new Error("Expected ok")

      // Simulate failure on render 2
      await prisma.studioDemoRender.update({
        where: { id: render2.demoRenderId },
        data: {
          status: "failed",
          error: "COMPOSITOR_CRASH",
          finishedAt: new Date(),
        },
      })
      await finishJob(prisma, render2.jobId, { status: "failed", error: "COMPOSITOR_CRASH" })

      // 3. Verify terminal status protection: a subsequent finishJob with succeeded CANNOT overwrite failed
      await finishJob(prisma, render2.jobId, { status: "succeeded" })
      const job2 = await prisma.studioJob.findUnique({
        where: { id: render2.jobId },
      })
      expect(job2!.status).toBe("failed")
      expect(job2!.error).toBe("COMPOSITOR_CRASH")

      // 4. Verify getVideoPlayerData: older completed demo is preserved in history and latestDemo reflects failure
      const playerData = await getVideoPlayerData(video.id)
      expect(playerData).not.toBeNull()
      expect(playerData!.latestDemo!.status).toBe("failed")
      expect(playerData!.demoHistory.length).toBe(2)

      const completedInHistory = playerData!.demoHistory.find((d) => d.status === "completed")
      expect(completedInHistory).toBeDefined()
      expect(completedInHistory!.id).toBe(render1.demoRenderId)
      expect(completedInHistory!.sizeBytes).toBe(1024000)
    })

    it("philosophy video goes through the philosophy snapshot; an incomplete one is rejected", async () => {
      const os = await import("node:os")
      const tmp = await fs.mkdtemp(path.join(os.tmpdir(), "philo-demo-"))
      const oldStorage = process.env.STUDIO_STORAGE_DIR
      process.env.STUDIO_STORAGE_DIR = tmp
      createdDirs.push(tmp)
      try {
        const { computeAudioTextHash } = await import("./philosophy/audio-hash")
        const { assetPath } = await import("./storage")
        const user = await prisma.user.create({
          data: { id: randomUUID(), email: email("philo"), name: "Philo" },
        })
        mocks.getStudioUser.mockResolvedValue(user)
        const video = await prisma.studioVideo.create({
          data: {
            userId: user.id, index: 1, name: "philo", pipeline: "philosophy", idea: "i", style: "",
            aspect: "9:16", language: "vi", voiceId: "v1", voiceSpeed: 1, status: "awaiting_review",
          },
        })
        const narration = "Cau mot."
        const scene = await prisma.studioScene.create({
          data: { videoId: video.id, position: 0, action: "", characterIds: [], dialogue: [], narration },
        })

        // Missing image/audio: rejected, nothing enqueued.
        const bad = await requestDemoRender(video.id)
        expect(bad.ok).toBe(false)
        expect(await prisma.studioJob.count({ where: { videoId: video.id } })).toBe(0)

        const mkAsset = async (kind: string, mime: string) => {
          const a = await prisma.studioAsset.create({ data: { userId: user.id, kind, mime, size: 4 } })
          await fs.mkdir(path.dirname(assetPath(user.id, a.id)), { recursive: true })
          await fs.writeFile(assetPath(user.id, a.id), Buffer.from([1, 2, 3, 4]))
          return a.id
        }
        const imageAssetId = await mkAsset("image", "image/png")
        const audioAssetId = await mkAsset("audio", "audio/mpeg")
        await prisma.studioScene.update({
          where: { id: scene.id },
          data: {
            imageAssetId, audioAssetId, audioDurationMs: 1500,
            audioCues: [{ start: 0, end: 1.5, text: narration }],
            audioTextHash: computeAudioTextHash({ engine: "vieneu", voiceId: "v1", speed: 1, narration }),
          },
        })

        const ok = await requestDemoRender(video.id)
        expect(ok.ok).toBe(true)
        if (!ok.ok) return
        const job = await prisma.studioJob.findUnique({ where: { id: ok.jobId } })
        expect(job!.type).toBe("muse_demo_render")
        const demo = await prisma.studioDemoRender.findUnique({ where: { id: ok.demoRenderId } })
        expect((job!.payload as { snapshotId: string }).snapshotId).toBe(demo!.snapshotId)
        const snap = await prisma.studioVideoSnapshot.findUnique({ where: { id: demo!.snapshotId } })
        expect((snap!.manifest as { pipeline: string }).pipeline).toBe("philosophy")
      } finally {
        if (oldStorage === undefined) delete process.env.STUDIO_STORAGE_DIR
        else process.env.STUDIO_STORAGE_DIR = oldStorage
      }
    })
  }
)
