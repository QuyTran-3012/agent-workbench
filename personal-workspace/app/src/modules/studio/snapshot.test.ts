import { randomUUID } from "node:crypto"
import fs from "node:fs/promises"
import path from "node:path"
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest"
import { prisma } from "@/server/db"
import {
  buildSceneCaptions,
  computeSnapshotHash,
  getOrCreateSnapshot,
  normalizeSnapshotManifest,
  validateSnapshotEligibility,
} from "./snapshot"
import { clipPath } from "./storage"

const enabled = Boolean(process.env.DATABASE_URL_TEST)
const prefix = `snap-test-${randomUUID()}`
const email = (suffix: string) => `${prefix}-${suffix}@example.test`

describe("computeSnapshotHash", () => {
  it("produces deterministic hashes for identical inputs", () => {
    const scenes = [
      { sceneId: "s1", position: 1, duration: 10, clipId: "c1", clipVersion: 1 },
      { sceneId: "s2", position: 2, duration: 10, clipId: "c2", clipVersion: 1 },
    ]
    const hash1 = computeSnapshotHash("16:9", scenes)
    const hash2 = computeSnapshotHash("16:9", scenes)
    expect(hash1).toBe(hash2)
    expect(hash1).toHaveLength(64)
  })

  it("changes hash when scene order, clip id, or aspect changes", () => {
    const scenesA = [
      { sceneId: "s1", position: 1, duration: 10, clipId: "c1", clipVersion: 1 },
      { sceneId: "s2", position: 2, duration: 10, clipId: "c2", clipVersion: 1 },
    ]
    const scenesB = [
      { sceneId: "s2", position: 1, duration: 10, clipId: "c2", clipVersion: 1 },
      { sceneId: "s1", position: 2, duration: 10, clipId: "c1", clipVersion: 1 },
    ]
    const scenesC = [
      { sceneId: "s1", position: 1, duration: 10, clipId: "c1", clipVersion: 2 },
      { sceneId: "s2", position: 2, duration: 10, clipId: "c2", clipVersion: 1 },
    ]

    const hashA = computeSnapshotHash("16:9", scenesA)
    const hashB = computeSnapshotHash("16:9", scenesB)
    const hashC = computeSnapshotHash("16:9", scenesC)
    const hashPortrait = computeSnapshotHash("9:16", scenesA)

    expect(hashA).not.toBe(hashB)
    expect(hashA).not.toBe(hashC)
    expect(hashA).not.toBe(hashPortrait)
  })

  it("changes hash when subtitles toggle", () => {
    const scenes = [
      { sceneId: "s1", position: 1, duration: 10, clipId: "c1", clipVersion: 1 },
    ]
    const hashWithoutSubtitles = computeSnapshotHash("16:9", scenes, false)
    const hashWithSubtitles = computeSnapshotHash("16:9", scenes, true)
    expect(hashWithoutSubtitles).not.toBe(hashWithSubtitles)
  })

  it("changes hash when captions change", () => {
    const scenesWithoutCaps = [
      { sceneId: "s1", position: 1, duration: 10, clipId: "c1", clipVersion: 1 },
    ]
    const scenesWithCaps = [
      {
        sceneId: "s1",
        position: 1,
        duration: 10,
        clipId: "c1",
        clipVersion: 1,
        captions: [{ text: "Chào bạn", startMs: 1000, endMs: 2500 }],
      },
    ]
    const hash1 = computeSnapshotHash("16:9", scenesWithoutCaps, true)
    const hash2 = computeSnapshotHash("16:9", scenesWithCaps, true)
    expect(hash1).not.toBe(hash2)
  })

  it("changes hash when audioAssetId or audioOffsetMs changes", () => {
    const scenesWithoutAudio = [
      { sceneId: "s1", position: 1, duration: 10, clipId: "c1", clipVersion: 1 },
    ]
    const scenesWithAudio = [
      {
        sceneId: "s1",
        position: 1,
        duration: 10,
        clipId: "c1",
        clipVersion: 1,
        audioAssetId: "asset-1",
        audioOffsetMs: 500,
      },
    ]
    const scenesWithDifferentAudio = [
      {
        sceneId: "s1",
        position: 1,
        duration: 10,
        clipId: "c1",
        clipVersion: 1,
        audioAssetId: "asset-2",
        audioOffsetMs: 500,
      },
    ]
    const scenesWithDifferentOffset = [
      {
        sceneId: "s1",
        position: 1,
        duration: 10,
        clipId: "c1",
        clipVersion: 1,
        audioAssetId: "asset-1",
        audioOffsetMs: 1200,
      },
    ]
    const hashBase = computeSnapshotHash("16:9", scenesWithoutAudio)
    const hashAudio = computeSnapshotHash("16:9", scenesWithAudio)
    const hashAudio2 = computeSnapshotHash("16:9", scenesWithDifferentAudio)
    const hashOffset = computeSnapshotHash("16:9", scenesWithDifferentOffset)

    expect(hashBase).not.toBe(hashAudio)
    expect(hashAudio).not.toBe(hashAudio2)
    expect(hashAudio).not.toBe(hashOffset)
  })

  it("changes hash when musicAssetId or musicVolume changes", () => {
    const scenes = [
      { sceneId: "s1", position: 1, duration: 10, clipId: "c1", clipVersion: 1 },
    ]
    const hashNoMusic = computeSnapshotHash("16:9", scenes, false, null, 0.22)
    const hashWithMusic = computeSnapshotHash("16:9", scenes, false, "music-asset-1", 0.22)
    const hashDiffMusic = computeSnapshotHash("16:9", scenes, false, "music-asset-2", 0.22)
    const hashDiffVolume = computeSnapshotHash("16:9", scenes, false, "music-asset-1", 0.5)

    expect(hashNoMusic).not.toBe(hashWithMusic)
    expect(hashWithMusic).not.toBe(hashDiffMusic)
    expect(hashWithMusic).not.toBe(hashDiffVolume)
  })
})

describe("buildSceneCaptions and manifest normalization", () => {
  it("builds captions from dialogue lines with startMs and endMs in milliseconds", () => {
    const dialogue = [
      { speaker: "Nam", text: "Xin chào thế giới", start: 0.5, end: 2.3 },
      { speaker: "Lan", text: "Chào Nam nhé", start: 3.0, end: 5.2 },
    ]
    const captions = buildSceneCaptions(dialogue)
    expect(captions).toEqual([
      { text: "Xin chào thế giới", startMs: 500, endMs: 2300 },
      { text: "Chào Nam nhé", startMs: 3000, endMs: 5200 },
    ])
  })

  it("handles empty or invalid dialogue safely", () => {
    expect(buildSceneCaptions([])).toEqual([])
    expect(buildSceneCaptions(null)).toEqual([])
    expect(buildSceneCaptions(undefined)).toEqual([])
  })

  it("accepts old manifests without subtitles or captions, defaulting to false and []", () => {
    const oldManifest = {
      version: 1,
      videoId: "v-old",
      aspect: "16:9" as const,
      width: 1280,
      height: 720,
      fps: 30,
      totalFrames: 300,
      totalDurationMs: 10000,
      scenes: [
        {
          sceneId: "s1",
          position: 1,
          duration: 10,
          durationInFrames: 300,
          clipId: "c1",
          clipVersion: 1,
          clipWidth: 1280,
          clipHeight: 720,
          dialogue: [],
        },
      ],
    }

    const normalized = normalizeSnapshotManifest(oldManifest)
    expect(normalized.subtitles).toBe(false)
    expect(normalized.scenes[0].captions).toEqual([])
    expect(normalized.scenes[0].audioAssetId).toBeNull()
    expect(normalized.scenes[0].audioOffsetMs).toBe(0)
    expect(normalized.musicAssetId).toBeNull()
    expect(normalized.musicVolume).toBe(0.22)
    expect(normalized.version).toBe(1)
    expect(normalized.videoId).toBe("v-old")
  })

  it("normalizes manifest with musicAssetId and musicVolume preserved", () => {
    const manifest = {
      version: 1,
      videoId: "v-music",
      aspect: "16:9" as const,
      width: 1280,
      height: 720,
      fps: 30,
      totalFrames: 300,
      totalDurationMs: 10000,
      musicAssetId: "track-123",
      musicVolume: 0.45,
      scenes: [],
    }
    const normalized = normalizeSnapshotManifest(manifest)
    expect(normalized.musicAssetId).toBe("track-123")
    expect(normalized.musicVolume).toBe(0.45)
  })

  it("normalizes manifest with audioAssetId and audioOffsetMs preserved", () => {
    const manifest = {
      version: 2,
      videoId: "v-audio",
      subtitles: true,
      aspect: "16:9" as const,
      width: 1280,
      height: 720,
      fps: 30,
      totalFrames: 300,
      totalDurationMs: 10000,
      scenes: [
        {
          sceneId: "s1",
          position: 1,
          duration: 10,
          durationInFrames: 300,
          clipId: "c1",
          clipVersion: 1,
          clipWidth: 1280,
          clipHeight: 720,
          dialogue: [],
          captions: [{ text: "Cues", startMs: 500, endMs: 2000 }],
          audioAssetId: "asset-123",
          audioOffsetMs: 500,
        },
      ],
    }

    const normalized = normalizeSnapshotManifest(manifest)
    expect(normalized.scenes[0].audioAssetId).toBe("asset-123")
    expect(normalized.scenes[0].audioOffsetMs).toBe(500)
    expect(normalized.scenes[0].captions).toEqual([{ text: "Cues", startMs: 500, endMs: 2000 }])
  })

  it("validateSnapshotEligibility rejects with NEEDS_AUDIO when museVoiceMerge is on and audio is missing or stale", async () => {
    const mockDb = {
      studioVideo: {
        findFirst: vi.fn().mockResolvedValue({
          id: "v-1",
          userId: "u-1",
          aspect: "16:9",
          language: "vi",
          style: "anime",
          museNoVoice: true,
          museSubtitles: true,
          museVoiceMerge: true,
          voiceId: "voice-1",
          voiceSpeed: 1,
          scenes: [
            {
              id: "sc-1",
              videoId: "v-1",
              position: 0,
              action: "Action",
              characterIds: [],
              settingId: null,
              dialogue: [{ speaker: "A", text: "Xin chào", start: 0.5, end: 2 }],
              selectedClipId: "clip-1",
              selectedClip: {
                id: "clip-1",
                version: 1,
                prompt: "Action, visual description: , dialogue: [A: Xin chào]",
                width: 1280,
                height: 720,
              },
              needsFix: false,
              audioAssetId: null,
              audioTextHash: null,
            },
          ],
        }),
      },
      studioLibraryItem: {
        findMany: vi.fn().mockResolvedValue([]),
      },
    } as unknown as Parameters<typeof validateSnapshotEligibility>[0]

    const res = await validateSnapshotEligibility(mockDb, "u-1", "v-1")
    expect(res.ok).toBe(false)
    if (!res.ok) {
      expect(res.error.code).toBe("NEEDS_AUDIO")
      expect(res.error.sceneId).toBe("sc-1")
      expect(res.error.position).toBe(0)
    }
  })
})

describe.skipIf(!enabled)(
  "Snapshot validation and creation (isolated test database)",
  () => {
    beforeAll(() => {
      if (
        new URL(process.env.DATABASE_URL!).pathname !==
        "/personal_workspace_test"
      ) {
        throw new Error("TEST_DATABASE_REQUIRED")
      }
    })

    const createdDirs: string[] = []

    afterEach(async () => {
      await prisma.user.deleteMany({
        where: { email: { startsWith: prefix } },
      })
      for (const dir of createdDirs) {
        await fs.rm(dir, { recursive: true, force: true }).catch(() => {})
      }
      createdDirs.length = 0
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

    it("rejects when video does not exist", async () => {
      const user = await createUser("u1")
      const res = await validateSnapshotEligibility(prisma, user.id, randomUUID())
      expect(res.ok).toBe(false)
      if (!res.ok) {
        expect(res.error.code).toBe("NOT_FOUND")
      }
    })

    it("rejects when video has no scenes", async () => {
      const user = await createUser("u2")
      const video = await prisma.studioVideo.create({
        data: {
          userId: user.id,
          index: 1,
          name: "video-muse-ai-1",
          pipeline: "ai_muse",
          idea: "Test idea",
          style: "Cartoon",
          aspect: "16:9",
          language: "vi",
        },
      })

      const res = await validateSnapshotEligibility(prisma, user.id, video.id)
      expect(res.ok).toBe(false)
      if (!res.ok) {
        expect(res.error.code).toBe("NO_SCENES")
      }
    })

    it("rejects when a scene is missing a selected clip", async () => {
      const user = await createUser("u3")
      const video = await prisma.studioVideo.create({
        data: {
          userId: user.id,
          index: 1,
          name: "video-muse-ai-1",
          pipeline: "ai_muse",
          idea: "Test idea",
          style: "Cartoon",
          aspect: "16:9",
          language: "vi",
        },
      })

      await prisma.studioScene.create({
        data: {
          videoId: video.id,
          position: 1,
          duration: 10,
          action: "Action 1",
          characterIds: [],
          dialogue: [],
          selectedClipId: null,
        },
      })

      const res = await validateSnapshotEligibility(prisma, user.id, video.id)
      expect(res.ok).toBe(false)
      if (!res.ok) {
        expect(res.error.code).toBe("SCENE_MISSING_CLIP")
        expect(res.error.position).toBe(1)
      }
    })

    it("rejects when clip prompt is stale or scene needs fix", async () => {
      const user = await createUser("u4")
      const video = await prisma.studioVideo.create({
        data: {
          userId: user.id,
          index: 1,
          name: "video-muse-ai-1",
          pipeline: "ai_muse",
          idea: "Test idea",
          style: "Cartoon",
          aspect: "16:9",
          language: "vi",
        },
      })

      const scene = await prisma.studioScene.create({
        data: {
          videoId: video.id,
          position: 1,
          duration: 10,
          action: "Original Action",
          characterIds: [],
          dialogue: [],
          needsFix: false,
        },
      })

      const clip = await prisma.studioClip.create({
        data: {
          userId: user.id,
          videoId: video.id,
          sceneId: scene.id,
          version: 1,
          prompt: "Different Old Prompt",
          width: 1280,
          height: 720,
          sizeBytes: 1024,
          genMs: 2000,
          attempts: 1,
          orientationWarning: false,
        },
      })

      await prisma.studioScene.update({
        where: { id: scene.id },
        data: { selectedClipId: clip.id },
      })

      const res = await validateSnapshotEligibility(prisma, user.id, video.id)
      expect(res.ok).toBe(false)
      if (!res.ok) {
        expect(res.error.code).toBe("STALE_CLIP")
        expect(res.error.position).toBe(1)
      }
    })

    it("validates and creates immutable snapshots with versioning", async () => {
      const user = await createUser("u5")
      const video = await prisma.studioVideo.create({
        data: {
          userId: user.id,
          index: 1,
          name: "video-muse-ai-1",
          pipeline: "ai_muse",
          idea: "Test idea",
          style: "Anime style",
          aspect: "16:9",
          language: "vi",
        },
      })

      const scene1 = await prisma.studioScene.create({
        data: {
          videoId: video.id,
          position: 1,
          duration: 10,
          action: "Action 1",
          characterIds: [],
          dialogue: [],
        },
      })

      const scene2 = await prisma.studioScene.create({
        data: {
          videoId: video.id,
          position: 2,
          duration: 5,
          action: "Action 2",
          characterIds: [],
          dialogue: [],
        },
      })

      // Lấy prompt thực tế sinh ra bởi buildScenePrompt
      const { getVideoForUser } = await import("./videos")
      const videoDetail = await getVideoForUser(prisma, user.id, video.id)
      expect(videoDetail).not.toBeNull()

      const p1 = videoDetail!.scenes[0].prompt
      const p2 = videoDetail!.scenes[1].prompt

      // Tạo clip 1
      const clip1 = await prisma.studioClip.create({
        data: {
          userId: user.id,
          videoId: video.id,
          sceneId: scene1.id,
          version: 1,
          prompt: p1,
          width: 1280,
          height: 720,
          sizeBytes: 5000,
          genMs: 3000,
          attempts: 1,
          orientationWarning: false,
        },
      })

      // Tạo clip 2
      const clip2 = await prisma.studioClip.create({
        data: {
          userId: user.id,
          videoId: video.id,
          sceneId: scene2.id,
          version: 1,
          prompt: p2,
          width: 1280,
          height: 720,
          sizeBytes: 3000,
          genMs: 2500,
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

      // Khi file chưa có trên đĩa -> CLIP_FILE_NOT_FOUND
      const resMissingFile = await validateSnapshotEligibility(prisma, user.id, video.id)
      expect(resMissingFile.ok).toBe(false)
      if (!resMissingFile.ok) {
        expect(resMissingFile.error.code).toBe("CLIP_FILE_NOT_FOUND")
      }

      // Tạo file giả lập trên đĩa
      const file1Path = clipPath(user.id, video.id, scene1.id, 1)
      const file2Path = clipPath(user.id, video.id, scene2.id, 1)

      await fs.mkdir(path.dirname(file1Path), { recursive: true })
      await fs.mkdir(path.dirname(file2Path), { recursive: true })
      createdDirs.push(path.dirname(file1Path))

      await fs.writeFile(file1Path, Buffer.from("fake-mp4-data-1"))
      await fs.writeFile(file2Path, Buffer.from("fake-mp4-data-2"))

      // File không phải video hoặc hỏng metadata -> CLIP_METADATA_UNREADABLE
      const resCorrupt = await validateSnapshotEligibility(prisma, user.id, video.id)
      expect(resCorrupt.ok).toBe(false)
      if (!resCorrupt.ok) {
        expect(resCorrupt.error.code).toBe("CLIP_METADATA_UNREADABLE")
      }

      // Giả lập metadata reader trả thời lượng đo được thực tế từ clip
      const testMetadataReader = async (p: string) => {
        if (p.includes(scene2.id)) {
          return { durationInSeconds: 5, width: 1280, height: 720, fps: 24 }
        }
        return { durationInSeconds: 10, width: 1280, height: 720, fps: 24 }
      }

      // Lúc này eligibility với metadataReader hợp lệ phải OK
      const resOk = await validateSnapshotEligibility(prisma, user.id, video.id, testMetadataReader)
      expect(resOk.ok).toBe(true)
      if (resOk.ok) {
        expect(resOk.manifestData.scenes).toHaveLength(2)
        expect(resOk.manifestData.scenes[0].position).toBe(1)
        expect(resOk.manifestData.scenes[0].duration).toBe(10)
        expect(resOk.manifestData.scenes[0].durationInFrames).toBe(300) // 10s * 30fps
        expect(resOk.manifestData.scenes[1].position).toBe(2)
        expect(resOk.manifestData.scenes[1].duration).toBe(5)
        expect(resOk.manifestData.scenes[1].durationInFrames).toBe(150) // 5s * 30fps
        expect(resOk.manifestData.totalFrames).toBe(450)
        expect(resOk.manifestData.totalDurationMs).toBe(15000)
      }

      // Tạo snapshot lần 1 -> version 1, createdNew: true
      const snap1 = await getOrCreateSnapshot(prisma, user.id, video.id, {
        metadataReader: testMetadataReader,
      })
      expect(snap1.ok).toBe(true)
      if (snap1.ok) {
        expect(snap1.createdNew).toBe(true)
        expect(snap1.snapshot.version).toBe(1)
      }

      // Gọi lại với cảnh không đổi -> trả snapshot cũ, createdNew: false
      const snap1Reused = await getOrCreateSnapshot(prisma, user.id, video.id, {
        metadataReader: testMetadataReader,
      })
      expect(snap1Reused.ok).toBe(true)
      if (snap1Reused.ok) {
        expect(snap1Reused.createdNew).toBe(false)
        expect(snap1Reused.snapshot.version).toBe(1)
      }

      // Tạo phiên bản clip mới cho scene 2 và chọn clip mới
      const clip2v2 = await prisma.studioClip.create({
        data: {
          userId: user.id,
          videoId: video.id,
          sceneId: scene2.id,
          version: 2,
          prompt: p2,
          width: 1280,
          height: 720,
          sizeBytes: 3100,
          genMs: 2400,
          attempts: 1,
          orientationWarning: false,
        },
      })

      const file2v2Path = clipPath(user.id, video.id, scene2.id, 2)
      await fs.writeFile(file2v2Path, Buffer.from("fake-mp4-data-2-v2"))

      await prisma.studioScene.update({
        where: { id: scene2.id },
        data: { selectedClipId: clip2v2.id },
      })

      // Tạo snapshot tiếp theo -> version 2, createdNew: true
      const snap2 = await getOrCreateSnapshot(prisma, user.id, video.id, {
        metadataReader: testMetadataReader,
      })
      expect(snap2.ok).toBe(true)
      if (snap2.ok) {
        expect(snap2.createdNew).toBe(true)
        expect(snap2.snapshot.version).toBe(2)
      }
    })

    it("measures real clip duration and respects differences from scene duration", async () => {
      const user = await createUser("u6")
      const video = await prisma.studioVideo.create({
        data: {
          userId: user.id,
          index: 2,
          name: "video-diff-durations",
          pipeline: "ai_muse",
          idea: "Test diff durations",
          style: "Realism",
          aspect: "16:9",
          language: "vi",
        },
      })

      // Scene 1 requests 10s, but clip is actually 7.2s
      const scene1 = await prisma.studioScene.create({
        data: {
          videoId: video.id,
          position: 1,
          duration: 10,
          action: "Action 1",
          characterIds: [],
          dialogue: [],
        },
      })

      // Scene 2 requests 5s, but clip is actually 4.8s
      const scene2 = await prisma.studioScene.create({
        data: {
          videoId: video.id,
          position: 2,
          duration: 5,
          action: "Action 2",
          characterIds: [],
          dialogue: [],
        },
      })

      const { getVideoForUser } = await import("./videos")
      const vDetail = await getVideoForUser(prisma, user.id, video.id)
      const p1 = vDetail!.scenes[0].prompt
      const p2 = vDetail!.scenes[1].prompt

      const clip1 = await prisma.studioClip.create({
        data: {
          userId: user.id,
          videoId: video.id,
          sceneId: scene1.id,
          version: 1,
          prompt: p1,
          width: 1280,
          height: 720,
          sizeBytes: 4000,
          genMs: 2000,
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
          sizeBytes: 2500,
          genMs: 1800,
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

      const file1Path = clipPath(user.id, video.id, scene1.id, 1)
      const file2Path = clipPath(user.id, video.id, scene2.id, 1)
      await fs.mkdir(path.dirname(file1Path), { recursive: true })
      await fs.mkdir(path.dirname(file2Path), { recursive: true })
      createdDirs.push(path.dirname(file1Path))

      await fs.writeFile(file1Path, Buffer.from("dummy-clip-1"))
      await fs.writeFile(file2Path, Buffer.from("dummy-clip-2"))

      const diffDurationReader = async (p: string) => {
        if (p.includes(scene1.id)) {
          return { durationInSeconds: 7.2, width: 1280, height: 720, fps: 24 }
        }
        return { durationInSeconds: 4.8, width: 1280, height: 720, fps: 24 }
      }

      const res = await validateSnapshotEligibility(
        prisma,
        user.id,
        video.id,
        diffDurationReader
      )
      expect(res.ok).toBe(true)
      if (res.ok) {
        // Scene 1: 7.2s -> Math.round(7.2 * 30) = 216 frames
        expect(res.manifestData.scenes[0].duration).toBe(7.2)
        expect(res.manifestData.scenes[0].durationInFrames).toBe(216)
        // Scene 2: 4.8s -> Math.round(4.8 * 30) = 144 frames
        expect(res.manifestData.scenes[1].duration).toBe(4.8)
        expect(res.manifestData.scenes[1].durationInFrames).toBe(144)
        // Total: 216 + 144 = 360 frames = 12.0s
        expect(res.manifestData.totalFrames).toBe(360)
        expect(res.manifestData.totalDurationMs).toBe(12000)
      }
    })

    it("rejects with NEEDS_AUDIO when museVoiceMerge is true and scene has dialogue without fresh audio", async () => {
      const user = await createUser("u-voice-merge")
      const video = await prisma.studioVideo.create({
        data: {
          userId: user.id,
          index: 3,
          name: "video-voice-merge-needs-audio",
          pipeline: "ai_muse",
          idea: "Test voice merge",
          style: "Cartoon",
          aspect: "16:9",
          language: "vi",
          museNoVoice: true,
          museSubtitles: true,
          museVoiceMerge: true,
          voiceId: "voice-1",
          voiceSpeed: 1,
        },
      })

      const scene = await prisma.studioScene.create({
        data: {
          videoId: video.id,
          position: 1,
          duration: 10,
          action: "Action with dialogue",
          characterIds: [],
          dialogue: [{ speaker: "A", text: "Xin chào bạn", start: 0, end: 2 }],
          selectedClipId: null,
        },
      })

      const clip = await prisma.studioClip.create({
        data: {
          userId: user.id,
          videoId: video.id,
          sceneId: scene.id,
          version: 1,
          prompt: "Action with dialogue, visual description: , dialogue: [A: Xin chào bạn]",
          width: 1280,
          height: 720,
          sizeBytes: 5000,
          genMs: 3000,
          attempts: 1,
          orientationWarning: false,
        },
      })

      await prisma.studioScene.update({
        where: { id: scene.id },
        data: { selectedClipId: clip.id },
      })

      const res = await validateSnapshotEligibility(prisma, user.id, video.id)
      expect(res.ok).toBe(false)
      if (!res.ok) {
        expect(res.error.code).toBe("NEEDS_AUDIO")
        expect(res.error.sceneId).toBe(scene.id)
        expect(res.error.position).toBe(1)
      }
    })
  }
)
