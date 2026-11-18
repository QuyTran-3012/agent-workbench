import { randomUUID } from "node:crypto"
import fs from "node:fs/promises"
import path from "node:path"
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest"
import type { Prisma } from "@/generated/prisma/client"
import { prisma } from "@/server/db"
import { assetPath, clipPath, videoDir } from "@/modules/studio/storage"
import { buildScenePrompt } from "@/modules/studio/prompt"
import type { MuseBrowser, MuseSession } from "./types"
import { MuseError } from "./types"
import { imageNote, runMuseClipsJob, type ClipsJobContext } from "./clips-job"

const enabled = Boolean(process.env.DATABASE_URL_TEST)
const prefix = `studio-clips-job-test-${randomUUID()}`.toLowerCase()
const email = (suffix: string) => `${prefix}-${suffix.toLowerCase()}@example.test`

describe.skipIf(!enabled)("runMuseClipsJob integration tests", () => {
  beforeAll(() => {
    if (
      new URL(process.env.DATABASE_URL!).pathname !== "/personal_workspace_test"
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

  const createAccount = (
    userId: string,
    name: string,
    position: number,
    sessionState = "ok"
  ) =>
    prisma.studioMuseAccount.create({
      data: {
        id: randomUUID(),
        userId,
        name,
        position,
        sessionState,
      },
    })

  const createVideoWithScenes = async (
    userId: string,
    sceneCount = 3,
    aspect = "16:9"
  ) => {
    const video = await prisma.studioVideo.create({
      data: {
        id: randomUUID(),
        userId,
        index: 1,
        name: `Video-${randomUUID().slice(0, 6)}`,
        pipeline: "ai_script",
        idea: "Idea",
        style: "Anime 3D",
        aspect,
        language: "vi",
        status: "draft",
        scenes: {
          create: Array.from({ length: sceneCount }, (_, i) => ({
            id: randomUUID(),
            position: i,
            duration: 10,
            action: `Hành động cảnh ${i + 1}`,
            characterIds: [],
            settingId: null,
            dialogue: [],
          })),
        },
      },
      include: {
        scenes: { orderBy: { position: "asc" } },
      },
    })
    return video
  }

  const createJob = (
    userId: string,
    videoId: string,
    payload: Prisma.InputJsonValue = {}
  ) =>
    prisma.studioJob.create({
      data: {
        id: randomUUID(),
        userId,
        videoId,
        type: "muse_clips",
        lane: "main",
        status: "running",
        payload,
      },
    })

  describe("imageNote helper", () => {
    it("handles empty images", () => {
      const res = imageNote([], new Set())
      expect(res.attach).toEqual([])
      expect(res.note).toBe("")
    })

    it("attaches new images and builds note correctly", () => {
      const imgs = [
        { file: "path/to/lan.png", name: "Lan" },
        { file: "path/to/nam.png", name: "Nam" },
      ]
      const res = imageNote(imgs, new Set())
      expect(res.attach).toEqual(["path/to/lan.png", "path/to/nam.png"])
      expect(res.note).toBe(
        "Attached images in order: image 1 is Lan; image 2 is Nam. Draw the characters and setting exactly like the reference images."
      )
    })

    it("reuses already-sent images and only attaches unseen ones", () => {
      const imgs = [
        { file: "path/to/lan.png", name: "Lan" },
        { file: "path/to/nam.png", name: "Nam" },
      ]
      const sent = new Set(["path/to/lan.png"])
      const res = imageNote(imgs, sent)
      expect(res.attach).toEqual(["path/to/nam.png"])
      expect(res.note).toBe(
        "Attached images in order: image 1 is Nam. Reuse the reference images sent earlier for: Lan. Draw the characters and setting exactly like the reference images."
      )
    })

    it("reuses all images when all were previously sent", () => {
      const imgs = [{ file: "path/to/lan.png", name: "Lan" }]
      const sent = new Set(["path/to/lan.png"])
      const res = imageNote(imgs, sent)
      expect(res.attach).toEqual([])
      expect(res.note).toBe(
        "Reuse the reference images sent earlier for: Lan. Draw the characters and setting exactly like the reference images."
      )
    })
  })

  describe("runMuseClipsJob requirements", () => {
    it("1. 3 cảnh, cảnh 2 đã có clip được chọn khớp prompt → chỉ gửi cảnh 1, 3; tạo clip version 1; video thành editing", async () => {
      const user = await createUser("c1")
      const acc = await createAccount(user.id, "AccA", 0)
      const video = await createVideoWithScenes(user.id, 3)
      const s1 = video.scenes[0]
      const s2 = video.scenes[1]
      const s3 = video.scenes[2]

      const prompt2 = buildScenePrompt({
        action: s2.action,
        characters: [],
        setting: null,
        dialogue: [],
        language: "vi",
        style: video.style,
        aspect: video.aspect as "16:9" | "9:16",
        duration: 10,
        noVoice: video.museNoVoice,
      })

      const clip2 = await prisma.studioClip.create({
        data: {
          id: randomUUID(),
          userId: user.id,
          videoId: video.id,
          sceneId: s2.id,
          version: 1,
          prompt: prompt2,
          width: 1280,
          height: 720,
          sizeBytes: 1000,
          genMs: 15000,
          attempts: 1,
          orientationWarning: false,
          museAccountId: acc.id,
        },
      })
      await prisma.studioScene.update({
        where: { id: s2.id },
        data: { selectedClipId: clip2.id },
      })

      const job = await createJob(user.id, video.id)
      const logs: string[] = []
      const ctx: ClipsJobContext = {
        db: prisma,
        job,
        log: async (msg) => {
          logs.push(msg)
        },
        cancelled: async () => false,
      }

      const generatedPrompts: string[] = []
      const mockSession: MuseSession = {
        newChat: vi.fn().mockResolvedValue(undefined),
        reload: vi.fn().mockResolvedValue({ freshChat: false }),
        generate: vi.fn(async (input) => {
          generatedPrompts.push(input.prompt)
          return {
            kind: "video" as const,
            bytes: Buffer.from("fake-video-bytes"),
            width: 1280,
            height: 720,
            genMs: 20000,
          }
        }),
        close: vi.fn().mockResolvedValue(undefined),
      }

      const mockBrowser: MuseBrowser = {
        open: vi.fn().mockResolvedValue(mockSession),
        login: vi.fn().mockResolvedValue(undefined),
        check: vi.fn().mockResolvedValue("ok"),
      }

      const res = await runMuseClipsJob(ctx, mockBrowser)

      expect(res).toEqual({ done: 2, needsFix: 0, skipped: 1 })
      expect(mockSession.generate).toHaveBeenCalledTimes(2)

      // Cảnh 1 & Cảnh 3 have new clips version 1
      const clip1 = await prisma.studioClip.findFirst({
        where: { sceneId: s1.id },
      })
      expect(clip1).not.toBeNull()
      expect(clip1?.version).toBe(1)

      const clip3 = await prisma.studioClip.findFirst({
        where: { sceneId: s3.id },
      })
      expect(clip3).not.toBeNull()
      expect(clip3?.version).toBe(1)

      const updatedS1 = await prisma.studioScene.findUnique({
        where: { id: s1.id },
      })
      expect(updatedS1?.selectedClipId).toBe(clip1?.id)

      const updatedS3 = await prisma.studioScene.findUnique({
        where: { id: s3.id },
      })
      expect(updatedS3?.selectedClipId).toBe(clip3?.id)

      const updatedVideo = await prisma.studioVideo.findUnique({
        where: { id: video.id },
      })
      expect(updatedVideo?.status).toBe("editing")

      await fs.rm(videoDir(user.id, video.id), {
        recursive: true,
        force: true,
      }).catch(() => {})
    })

    it("2. Cảnh 1 đã có clip version 1 nhưng action đã sửa → tạo version 2, version 1 và file còn nguyên, selectedClipId = version 2", async () => {
      const user = await createUser("c2")
      const acc = await createAccount(user.id, "AccA", 0)
      const video = await createVideoWithScenes(user.id, 1)
      const s1 = video.scenes[0]

      const clip1Path = clipPath(user.id, video.id, s1.id, 1)
      await fs.mkdir(path.dirname(clip1Path), { recursive: true })
      await fs.writeFile(clip1Path, Buffer.from("v1-content"))

      const clip1 = await prisma.studioClip.create({
        data: {
          id: randomUUID(),
          userId: user.id,
          videoId: video.id,
          sceneId: s1.id,
          version: 1,
          prompt: "Hành động cũ đã lỗi thời.",
          width: 1280,
          height: 720,
          sizeBytes: 10,
          genMs: 15000,
          attempts: 1,
          orientationWarning: false,
          museAccountId: acc.id,
        },
      })
      await prisma.studioScene.update({
        where: { id: s1.id },
        data: { selectedClipId: clip1.id, action: "Hành động mới đã sửa đổi hoàn toàn" },
      })

      const job = await createJob(user.id, video.id)
      const ctx: ClipsJobContext = {
        db: prisma,
        job,
        log: async () => {},
        cancelled: async () => false,
      }

      const mockSession: MuseSession = {
        newChat: vi.fn().mockResolvedValue(undefined),
        reload: vi.fn().mockResolvedValue({ freshChat: false }),
        generate: vi.fn(async () => ({
          kind: "video" as const,
          bytes: Buffer.from("v2-content"),
          width: 1280,
          height: 720,
          genMs: 10000,
        })),
        close: vi.fn().mockResolvedValue(undefined),
      }

      const mockBrowser: MuseBrowser = {
        open: vi.fn().mockResolvedValue(mockSession),
        login: vi.fn().mockResolvedValue(undefined),
        check: vi.fn().mockResolvedValue("ok"),
      }

      const res = await runMuseClipsJob(ctx, mockBrowser)
      expect(res.done).toBe(1)

      const clips = await prisma.studioClip.findMany({
        where: { sceneId: s1.id },
        orderBy: { version: "asc" },
      })
      expect(clips).toHaveLength(2)
      expect(clips[0].version).toBe(1)
      expect(clips[1].version).toBe(2)

      const clip2Path = clipPath(user.id, video.id, s1.id, 2)
      expect((await fs.readFile(clip1Path)).toString()).toBe("v1-content")
      expect((await fs.readFile(clip2Path)).toString()).toBe("v2-content")

      const updatedS1 = await prisma.studioScene.findUnique({
        where: { id: s1.id },
      })
      expect(updatedS1?.selectedClipId).toBe(clips[1].id)

      await fs.rm(videoDir(user.id, video.id), {
        recursive: true,
        force: true,
      }).catch(() => {})
    })

    it("3. payload.sceneIds = [s2] với s2 đã có clip khớp → vẫn tạo version mới cho s2, không chạm s1, s3", async () => {
      const user = await createUser("c3")
      const acc = await createAccount(user.id, "AccA", 0)
      const video = await createVideoWithScenes(user.id, 3)
      const s1 = video.scenes[0]
      const s2 = video.scenes[1]
      const s3 = video.scenes[2]

      const prompt2 = buildScenePrompt({
        action: s2.action,
        characters: [],
        setting: null,
        dialogue: [],
        language: "vi",
        style: video.style,
        aspect: video.aspect as "16:9" | "9:16",
        duration: 10,
      })

      const clip2v1 = await prisma.studioClip.create({
        data: {
          id: randomUUID(),
          userId: user.id,
          videoId: video.id,
          sceneId: s2.id,
          version: 1,
          prompt: prompt2,
          width: 1280,
          height: 720,
          sizeBytes: 10,
          genMs: 15000,
          attempts: 1,
          orientationWarning: false,
          museAccountId: acc.id,
        },
      })
      await prisma.studioScene.update({
        where: { id: s2.id },
        data: { selectedClipId: clip2v1.id },
      })

      const job = await createJob(user.id, video.id, { sceneIds: [s2.id] })
      const ctx: ClipsJobContext = {
        db: prisma,
        job,
        log: async () => {},
        cancelled: async () => false,
      }

      const mockSession: MuseSession = {
        newChat: vi.fn().mockResolvedValue(undefined),
        reload: vi.fn().mockResolvedValue({ freshChat: false }),
        generate: vi.fn(async () => ({
          kind: "video" as const,
          bytes: Buffer.from("s2-v2"),
          width: 1280,
          height: 720,
          genMs: 12000,
        })),
        close: vi.fn().mockResolvedValue(undefined),
      }

      const mockBrowser: MuseBrowser = {
        open: vi.fn().mockResolvedValue(mockSession),
        login: vi.fn().mockResolvedValue(undefined),
        check: vi.fn().mockResolvedValue("ok"),
      }

      const res = await runMuseClipsJob(ctx, mockBrowser)
      expect(res.done).toBe(1)
      expect(mockSession.generate).toHaveBeenCalledTimes(1)

      const s2Clips = await prisma.studioClip.findMany({
        where: { sceneId: s2.id },
        orderBy: { version: "asc" },
      })
      expect(s2Clips).toHaveLength(2)
      expect(s2Clips[1].version).toBe(2)

      // s1 and s3 were not touched
      const s1Clips = await prisma.studioClip.count({ where: { sceneId: s1.id } })
      const s3Clips = await prisma.studioClip.count({ where: { sceneId: s3.id } })
      expect(s1Clips).toBe(0)
      expect(s3Clips).toBe(0)

      await fs.rm(videoDir(user.id, video.id), {
        recursive: true,
        force: true,
      }).catch(() => {})
    })

    it("4. Tài khoản A: newChat ném SESSION_EXPIRED → A thành expired, B tạo đủ cảnh; log ghi tên A, B và hết phiên; không có muse-profiles trong log", async () => {
      const user = await createUser("c4")
      const accA = await createAccount(user.id, "AccA", 0)
      const accB = await createAccount(user.id, "AccB", 1)
      void accB
      const video = await createVideoWithScenes(user.id, 2)

      const job = await createJob(user.id, video.id)
      const logs: string[] = []
      const ctx: ClipsJobContext = {
        db: prisma,
        job,
        log: async (msg) => {
          logs.push(msg)
        },
        cancelled: async () => false,
      }

      const sessionA: MuseSession = {
        newChat: vi.fn().mockRejectedValue(new MuseError("SESSION_EXPIRED")),
        reload: vi.fn().mockResolvedValue({ freshChat: false }),
        generate: vi.fn(),
        close: vi.fn().mockResolvedValue(undefined),
      }

      const sessionB: MuseSession = {
        newChat: vi.fn().mockResolvedValue(undefined),
        reload: vi.fn().mockResolvedValue({ freshChat: false }),
        generate: vi.fn(async () => ({
          kind: "video" as const,
          bytes: Buffer.from("video-bytes"),
          width: 1280,
          height: 720,
          genMs: 15000,
        })),
        close: vi.fn().mockResolvedValue(undefined),
      }

      const mockBrowser: MuseBrowser = {
        open: vi.fn(async (dir) => {
          if (dir.includes(accA.id)) {
            return sessionA
          }
          return sessionB
        }),
        login: vi.fn().mockResolvedValue(undefined),
        check: vi.fn().mockResolvedValue("ok"),
      }

      const res = await runMuseClipsJob(ctx, mockBrowser)
      expect(res.done).toBe(2)

      const updatedA = await prisma.studioMuseAccount.findUnique({
        where: { id: accA.id },
      })
      expect(updatedA?.sessionState).toBe("expired")

      const clip = await prisma.studioClip.findFirst({
        where: { sceneId: video.scenes[0].id },
      })
      expect(clip?.museAccountId).toBe(accB.id)
      expect(updatedA?.checkedAt).not.toBeNull()

      // Log must include A's name, B's name, and "hết phiên"
      const switchLog = logs.find(
        (l) => l.includes(accA.name) && l.includes(accB.name) && l.includes("hết phiên")
      )
      expect(switchLog).toBeDefined()

      // Must NOT contain muse-profiles in any log
      for (const l of logs) {
        expect(l).not.toContain("muse-profiles")
      }

      await fs.rm(videoDir(user.id, video.id), {
        recursive: true,
        force: true,
      }).catch(() => {})
    })

    it("5. A và B đều ném SESSION_EXPIRED → job ném ALL_ACCOUNTS_FAILED; video về awaiting_review", async () => {
      const user = await createUser("c5")
      const accA = await createAccount(user.id, "AccA", 0)
      const accB = await createAccount(user.id, "AccB", 1)
      void accB
      const video = await createVideoWithScenes(user.id, 2)

      const job = await createJob(user.id, video.id)
      const ctx: ClipsJobContext = {
        db: prisma,
        job,
        log: async () => {},
        cancelled: async () => false,
      }

      const session: MuseSession = {
        newChat: vi.fn().mockRejectedValue(new MuseError("SESSION_EXPIRED")),
        reload: vi.fn().mockResolvedValue({ freshChat: false }),
        generate: vi.fn(),
        close: vi.fn().mockResolvedValue(undefined),
      }

      const mockBrowser: MuseBrowser = {
        open: vi.fn().mockResolvedValue(session),
        login: vi.fn().mockResolvedValue(undefined),
        check: vi.fn().mockResolvedValue("ok"),
      }

      await expect(runMuseClipsJob(ctx, mockBrowser)).rejects.toMatchObject({
        code: "ALL_ACCOUNTS_FAILED",
      })

      const updatedA = await prisma.studioMuseAccount.findUnique({
        where: { id: accA.id },
      })
      const updatedB = await prisma.studioMuseAccount.findUnique({
        where: { id: accB.id },
      })
      expect(updatedA?.sessionState).toBe("expired")
      expect(updatedB?.sessionState).toBe("expired")

      const updatedVideo = await prisma.studioVideo.findUnique({
        where: { id: video.id },
      })
      expect(updatedVideo?.status).toBe("awaiting_review")

      await fs.rm(videoDir(user.id, video.id), {
        recursive: true,
        force: true,
      }).catch(() => {})
    })

    it("6. Cảnh 2 ném DELIVERY_NOT_CONFIRMED → A thành restricted, không thử B, clip cảnh 1 còn nguyên, job ném DELIVERY_NOT_CONFIRMED", async () => {
      const user = await createUser("c6")
      const accA = await createAccount(user.id, "AccA", 0)
      const accB = await createAccount(user.id, "AccB", 1)
      void accB
      const video = await createVideoWithScenes(user.id, 3)
      const s1 = video.scenes[0]

      const job = await createJob(user.id, video.id)
      const logs: string[] = []
      const ctx: ClipsJobContext = {
        db: prisma,
        job,
        log: async (msg) => {
          logs.push(msg)
        },
        cancelled: async () => false,
      }

      let genCount = 0
      const sessionA: MuseSession = {
        newChat: vi.fn().mockResolvedValue(undefined),
        reload: vi.fn().mockResolvedValue({ freshChat: false }),
        generate: vi.fn(async () => {
          genCount++
          if (genCount === 1) {
            return {
              kind: "video" as const,
              bytes: Buffer.from("clip1"),
              width: 1280,
              height: 720,
              genMs: 10000,
            }
          }
          throw new MuseError("DELIVERY_NOT_CONFIRMED")
        }),
        close: vi.fn().mockResolvedValue(undefined),
      }

      const mockBrowser: MuseBrowser = {
        open: vi.fn().mockResolvedValue(sessionA),
        login: vi.fn().mockResolvedValue(undefined),
        check: vi.fn().mockResolvedValue("ok"),
      }

      await expect(runMuseClipsJob(ctx, mockBrowser)).rejects.toMatchObject({
        code: "DELIVERY_NOT_CONFIRMED",
      })

      const updatedA = await prisma.studioMuseAccount.findUnique({
        where: { id: accA.id },
      })
      expect(updatedA?.sessionState).toBe("restricted")

      // Account B was never opened
      expect(mockBrowser.open).toHaveBeenCalledTimes(1)
      expect(mockBrowser.open).toHaveBeenCalledWith(
        expect.stringContaining(accA.id),
        expect.anything()
      )

      // Cảnh 1 clip is preserved
      const clip1 = await prisma.studioClip.findFirst({
        where: { sceneId: s1.id },
      })
      expect(clip1).not.toBeNull()
      expect(clip1?.attempts).toBe(1)

      const updatedVideo = await prisma.studioVideo.findUnique({
        where: { id: video.id },
      })
      expect(updatedVideo?.status).toBe("awaiting_review")

      await fs.rm(videoDir(user.id, video.id), {
        recursive: true,
        force: true,
      }).catch(() => {})
    })

    it("7. Cảnh 2 trả no_video 3 lần → needsFix true, cảnh 3 vẫn chạy, reload được gọi 2 lần cho cảnh 2; video về awaiting_review", async () => {
      const user = await createUser("c7")
      await createAccount(user.id, "AccA", 0)
      const video = await createVideoWithScenes(user.id, 3)
      const s2 = video.scenes[1]
      const s3 = video.scenes[2]

      const job = await createJob(user.id, video.id)
      const logs: string[] = []
      const ctx: ClipsJobContext = {
        db: prisma,
        job,
        log: async (msg) => {
          logs.push(msg)
        },
        cancelled: async () => false,
      }

      let callIdx = 0
      const session: MuseSession = {
        newChat: vi.fn().mockResolvedValue(undefined),
        reload: vi.fn().mockResolvedValue({ freshChat: false }),
        generate: vi.fn(async () => {
          callIdx++
          // callIdx 1: scene 1 -> success
          if (callIdx === 1) {
            return {
              kind: "video" as const,
              bytes: Buffer.from("s1"),
              width: 1280,
              height: 720,
              genMs: 10000,
            }
          }
          // callIdx 2, 3, 4: scene 2 (3 attempts) -> no_video
          if (callIdx <= 4) {
            return { kind: "no_video" as const }
          }
          // callIdx 5: scene 3 -> success
          return {
            kind: "video" as const,
            bytes: Buffer.from("s3"),
            width: 1280,
            height: 720,
            genMs: 10000,
          }
        }),
        close: vi.fn().mockResolvedValue(undefined),
      }

      const mockBrowser: MuseBrowser = {
        open: vi.fn().mockResolvedValue(session),
        login: vi.fn().mockResolvedValue(undefined),
        check: vi.fn().mockResolvedValue("ok"),
      }

      const res = await runMuseClipsJob(ctx, mockBrowser)
      expect(res).toEqual({ done: 2, needsFix: 1, skipped: 0 })

      // Reload was called 2 times (for attempt 2 and attempt 3 of scene 2)
      expect(session.reload).toHaveBeenCalledTimes(2)

      const updatedS2 = await prisma.studioScene.findUnique({
        where: { id: s2.id },
      })
      expect(updatedS2?.needsFix).toBe(true)

      const updatedS3 = await prisma.studioScene.findUnique({
        where: { id: s3.id },
      })
      expect(updatedS3?.selectedClipId).not.toBeNull()

      expect(
        logs.some((l) => l.includes("Cảnh 2: 3 lần không ra video, cần sửa hành động"))
      ).toBe(true)

      const updatedVideo = await prisma.studioVideo.findUnique({
        where: { id: video.id },
      })
      expect(updatedVideo?.status).toBe("awaiting_review")

      await fs.rm(videoDir(user.id, video.id), {
        recursive: true,
        force: true,
      }).catch(() => {})
    })

    it("8. Cảnh 1 và 2 cùng nhân vật có ảnh → chỉ cảnh 1 có ảnh trong images; sau khi đổi tài khoản, cảnh kế tiếp gửi lại ảnh trong images", async () => {
      const user = await createUser("c8")
      const accA = await createAccount(user.id, "AccA", 0)
      const accB = await createAccount(user.id, "AccB", 1)
      void accB

      // Create an asset and library item for character
      const asset = await prisma.studioAsset.create({
        data: {
          id: randomUUID(),
          userId: user.id,
          kind: "image",
          mime: "image/png",
          size: 1024,
        },
      })
      const charItem = await prisma.studioLibraryItem.create({
        data: {
          id: randomUUID(),
          userId: user.id,
          kind: "character",
          slug: "lan",
          name: "Lan",
          description: "Cô gái áo đỏ",
          imageAssetId: asset.id,
        },
      })

      const video = await prisma.studioVideo.create({
        data: {
          id: randomUUID(),
          userId: user.id,
          index: 1,
          name: "Video With Lan",
          pipeline: "ai_script",
          idea: "Idea",
          style: "Anime 3D",
          aspect: "16:9",
          language: "vi",
          status: "draft",
          characterIds: [charItem.id],
          scenes: {
            create: [
              {
                id: randomUUID(),
                position: 0,
                duration: 10,
                action: "Lan mỉm cười",
                characterIds: [charItem.id],
                settingId: null,
                dialogue: [],
              },
              {
                id: randomUUID(),
                position: 1,
                duration: 10,
                action: "Lan vẫy tay",
                characterIds: [charItem.id],
                settingId: null,
                dialogue: [],
              },
              {
                id: randomUUID(),
                position: 2,
                duration: 10,
                action: "Lan tạm biệt",
                characterIds: [charItem.id],
                settingId: null,
                dialogue: [],
              },
            ],
          },
        },
        include: { scenes: { orderBy: { position: "asc" } } },
      })

      const job = await createJob(user.id, video.id)
      const ctx: ClipsJobContext = {
        db: prisma,
        job,
        log: async () => {},
        cancelled: async () => false,
      }

      const generatedImagesList: string[][] = []

      let aCallCount = 0
      const sessionA: MuseSession = {
        newChat: vi.fn().mockResolvedValue(undefined),
        reload: vi.fn().mockResolvedValue({ freshChat: false }),
        generate: vi.fn(async (input) => {
          aCallCount++
          generatedImagesList.push([...input.images])
          if (aCallCount === 1) {
            return {
              kind: "video" as const,
              bytes: Buffer.from("v1"),
              width: 1280,
              height: 720,
              genMs: 10000,
            }
          }
          if (aCallCount === 2) {
            return {
              kind: "video" as const,
              bytes: Buffer.from("v2"),
              width: 1280,
              height: 720,
              genMs: 10000,
            }
          }
          // On scene 3: session expired on A!
          throw new MuseError("SESSION_EXPIRED")
        }),
        close: vi.fn().mockResolvedValue(undefined),
      }

      const sessionB: MuseSession = {
        newChat: vi.fn().mockResolvedValue(undefined),
        reload: vi.fn().mockResolvedValue({ freshChat: false }),
        generate: vi.fn(async (input) => {
          generatedImagesList.push([...input.images])
          return {
            kind: "video" as const,
            bytes: Buffer.from("v3"),
            width: 1280,
            height: 720,
            genMs: 10000,
          }
        }),
        close: vi.fn().mockResolvedValue(undefined),
      }

      const mockBrowser: MuseBrowser = {
        open: vi.fn(async (dir) => {
          if (dir.includes(accA.id)) {
            return sessionA
          }
          return sessionB
        }),
        login: vi.fn().mockResolvedValue(undefined),
        check: vi.fn().mockResolvedValue("ok"),
      }

      const res = await runMuseClipsJob(ctx, mockBrowser)
      expect(res.done).toBe(3)

      const expectedImgPath = assetPath(user.id, asset.id)
      // Call 1 (Scene 1 on A): contains the image
      expect(generatedImagesList[0]).toEqual([expectedImgPath])

      // Call 2 (Scene 2 on A): image was already sent, attach is empty
      expect(generatedImagesList[1]).toEqual([])

      // Call 3 (Scene 3 attempt on A): was rejected with SESSION_EXPIRED
      // Call 4 (Scene 3 on B): switched to account B (fresh chat & new session), so image is sent again!
      expect(generatedImagesList[3]).toEqual([expectedImgPath])

      await fs.rm(videoDir(user.id, video.id), {
        recursive: true,
        force: true,
      }).catch(() => {})
    })

    it("9. Video 9:16 nhận clip 1280×720 → orientationWarning = true, vẫn được chọn làm selectedClipId", async () => {
      const user = await createUser("c9")
      await createAccount(user.id, "AccA", 0)
      const video = await createVideoWithScenes(user.id, 1, "9:16")
      const s1 = video.scenes[0]

      const job = await createJob(user.id, video.id)
      const ctx: ClipsJobContext = {
        db: prisma,
        job,
        log: async () => {},
        cancelled: async () => false,
      }

      const mockSession: MuseSession = {
        newChat: vi.fn().mockResolvedValue(undefined),
        reload: vi.fn().mockResolvedValue({ freshChat: false }),
        generate: vi.fn(async () => ({
          kind: "video" as const,
          bytes: Buffer.from("landscape-video-for-portrait-request"),
          width: 1280,
          height: 720,
          genMs: 15000,
        })),
        close: vi.fn().mockResolvedValue(undefined),
      }

      const mockBrowser: MuseBrowser = {
        open: vi.fn().mockResolvedValue(mockSession),
        login: vi.fn().mockResolvedValue(undefined),
        check: vi.fn().mockResolvedValue("ok"),
      }

      const res = await runMuseClipsJob(ctx, mockBrowser)
      expect(res.done).toBe(1)

      const clip = await prisma.studioClip.findFirst({
        where: { sceneId: s1.id },
      })
      expect(clip).not.toBeNull()
      expect(clip?.orientationWarning).toBe(true)

      const updatedS1 = await prisma.studioScene.findUnique({
        where: { id: s1.id },
      })
      expect(updatedS1?.selectedClipId).toBe(clip?.id)

      await fs.rm(videoDir(user.id, video.id), {
        recursive: true,
        force: true,
      }).catch(() => {})
    })

    it("10. ctx.cancelled() trả true sau cảnh 1 → không gửi cảnh 2, close được gọi, khóa tài khoản được nhả", async () => {
      const user = await createUser("c10")
      const acc = await createAccount(user.id, "AccA", 0)
      const video = await createVideoWithScenes(user.id, 2)
      const s1 = video.scenes[0]
      const s2 = video.scenes[1]

      const job = await createJob(user.id, video.id)
      let cancelFlag = false
      const ctx: ClipsJobContext = {
        db: prisma,
        job,
        log: async () => {},
        cancelled: async () => cancelFlag,
      }

      const mockSession: MuseSession = {
        newChat: vi.fn().mockResolvedValue(undefined),
        reload: vi.fn().mockResolvedValue({ freshChat: false }),
        generate: vi.fn(async () => {
          // After scene 1 completes generate, cancellation is requested
          cancelFlag = true
          return {
            kind: "video" as const,
            bytes: Buffer.from("clip1"),
            width: 1280,
            height: 720,
            genMs: 10000,
          }
        }),
        close: vi.fn().mockResolvedValue(undefined),
      }

      const mockBrowser: MuseBrowser = {
        open: vi.fn().mockResolvedValue(mockSession),
        login: vi.fn().mockResolvedValue(undefined),
        check: vi.fn().mockResolvedValue("ok"),
      }

      await expect(runMuseClipsJob(ctx, mockBrowser)).rejects.toThrow("CANCELLED")

      // generate was only called once (for scene 1)
      expect(mockSession.generate).toHaveBeenCalledTimes(1)

      // scene 1 has clip, scene 2 has no clip
      const s1Clip = await prisma.studioClip.findFirst({ where: { sceneId: s1.id } })
      const s2Clip = await prisma.studioClip.findFirst({ where: { sceneId: s2.id } })
      expect(s1Clip).toBeNull()
      expect(s2Clip).toBeNull()

      // close was called
      expect(mockSession.close).toHaveBeenCalled()

      // Profile lock is released
      const updatedAcc = await prisma.studioMuseAccount.findUnique({
        where: { id: acc.id },
      })
      expect(updatedAcc?.lockedByJobId).toBeNull()

      await fs.rm(videoDir(user.id, video.id), {
        recursive: true,
        force: true,
      }).catch(() => {})
    })

    it("11. open() của tài khoản A ném SESSION_EXPIRED → job chuyển sang tài khoản B và thành công", async () => {
      const user = await createUser("c11")
      const accA = await createAccount(user.id, "AccA_Open", 0)
      const accB = await createAccount(user.id, "AccB_Open", 1)
      const video = await createVideoWithScenes(user.id, 1)

      const job = await createJob(user.id, video.id)
      const ctx: ClipsJobContext = {
        db: prisma,
        job,
        log: async () => {},
        cancelled: async () => false,
      }

      const sessionB: MuseSession = {
        newChat: vi.fn().mockResolvedValue(undefined),
        reload: vi.fn().mockResolvedValue({ freshChat: false }),
        generate: vi.fn(async () => ({
          kind: "video" as const,
          bytes: Buffer.from("video-bytes"),
          width: 1280,
          height: 720,
          genMs: 15000,
        })),
        close: vi.fn().mockResolvedValue(undefined),
      }

      const mockBrowser: MuseBrowser = {
        open: vi.fn(async (dir) => {
          if (dir.includes(accA.id)) {
            throw new MuseError("SESSION_EXPIRED", "Chat UI timeout")
          }
          return sessionB
        }),
        login: vi.fn().mockResolvedValue(undefined),
        check: vi.fn().mockResolvedValue("ok"),
      }

      const res = await runMuseClipsJob(ctx, mockBrowser)
      expect(res.done).toBe(1)

      const updatedA = await prisma.studioMuseAccount.findUnique({
        where: { id: accA.id },
      })
      expect(updatedA?.sessionState).toBe("expired")

      const clip = await prisma.studioClip.findFirst({
        where: { sceneId: video.scenes[0].id },
      })
      expect(clip?.museAccountId).toBe(accB.id)

      await fs.rm(videoDir(user.id, video.id), { recursive: true, force: true }).catch(() => {})
    })

    it("12. cảnh 1 có nhân vật X, cảnh 2 có thêm Y → lần gửi cảnh 2 đính kèm đúng ảnh Y và note chỉ nói về ảnh được đính kèm", async () => {
      const user = await createUser("c12")
      const acc = await createAccount(user.id, "Acc_Imgs", 0)
      void acc

      const assetX = await prisma.studioAsset.create({
        data: {
          id: randomUUID(),
          userId: user.id,
          kind: "image",
          mime: "image/png",
          size: 100,
        },
      })
      const assetY = await prisma.studioAsset.create({
        data: {
          id: randomUUID(),
          userId: user.id,
          kind: "image",
          mime: "image/png",
          size: 100,
        },
      })

      const itemX = await prisma.studioLibraryItem.create({
        data: {
          userId: user.id,
          name: "Nhân vật X",
          slug: "nhan-vat-x",
          kind: "character",
          description: "Desc X",
          imageAssetId: assetX.id,
        },
      })
      const itemY = await prisma.studioLibraryItem.create({
        data: {
          userId: user.id,
          name: "Nhân vật Y",
          slug: "nhan-vat-y",
          kind: "character",
          description: "Desc Y",
          imageAssetId: assetY.id,
        },
      })

      const video = await prisma.studioVideo.create({
        data: {
          id: randomUUID(),
          userId: user.id,
          index: 12,
          name: "Video-Imgs",
          pipeline: "ai_muse",
          status: "awaiting_review",
          aspect: "16:9",
          language: "vi",
          idea: "Idea",
          style: "anime",
          scenes: {
            create: [
              {
                position: 0,
                duration: 5,
                action: "Scene 1 with X",
                characterIds: [itemX.id],
                dialogue: [],
              },
              {
                position: 1,
                duration: 5,
                action: "Scene 2 with X and Y",
                characterIds: [itemX.id, itemY.id],
                dialogue: [],
              },
            ],
          },
        },
        include: { scenes: true },
      })

      const job = await createJob(user.id, video.id)
      const ctx: ClipsJobContext = {
        db: prisma,
        job,
        log: async () => {},
        cancelled: async () => false,
      }

      const generatedCalls: Array<{ prompt: string; images: string[] }> = []
      const mockSession: MuseSession = {
        newChat: vi.fn().mockResolvedValue(undefined),
        reload: vi.fn().mockResolvedValue({ freshChat: false }),
        generate: vi.fn(async (input) => {
          generatedCalls.push({ prompt: input.prompt, images: input.images })
          return {
            kind: "video" as const,
            bytes: Buffer.from("video-bytes"),
            width: 1280,
            height: 720,
            genMs: 15000,
          }
        }),
        close: vi.fn().mockResolvedValue(undefined),
      }

      const mockBrowser: MuseBrowser = {
        open: vi.fn().mockResolvedValue(mockSession),
        login: vi.fn().mockResolvedValue(undefined),
        check: vi.fn().mockResolvedValue("ok"),
      }

      const res = await runMuseClipsJob(ctx, mockBrowser)
      expect(res.done).toBe(2)

      expect(generatedCalls).toHaveLength(2)

      const pathX = assetPath(user.id, assetX.id)
      const pathY = assetPath(user.id, assetY.id)

      expect(generatedCalls[0].images).toEqual([pathX])
      expect(generatedCalls[0].prompt).toContain("Chat name: Video-Imgs.")
      expect(generatedCalls[0].prompt).toContain("Attached images in order: image 1 is Nhân vật X")

      expect(generatedCalls[1].images).toEqual([pathY])
      expect(generatedCalls[1].prompt).not.toContain("Chat name:")
      expect(generatedCalls[1].prompt).toContain("Attached images in order: image 1 is Nhân vật Y")
      expect(generatedCalls[1].prompt).toContain("Reuse the reference images sent earlier for: Nhân vật X")

      await fs.rm(videoDir(user.id, video.id), { recursive: true, force: true }).catch(() => {})
    })

    it("13. lần 1 NOT_SENT, lần 2 thành công → cảnh có clip", async () => {
      const user = await createUser("c13")
      const acc = await createAccount(user.id, "Acc_NotSent", 0)
      void acc
      const video = await createVideoWithScenes(user.id, 1)

      const job = await createJob(user.id, video.id)
      const logs: string[] = []
      const ctx: ClipsJobContext = {
        db: prisma,
        job,
        log: async (msg) => {
          logs.push(msg)
        },
        cancelled: async () => false,
      }

      let attemptCount = 0
      const mockSession: MuseSession = {
        newChat: vi.fn().mockResolvedValue(undefined),
        reload: vi.fn().mockResolvedValue({ freshChat: false }),
        generate: vi.fn(async () => {
          attemptCount++
          if (attemptCount === 1) {
            throw new MuseError("NOT_SENT", "Input box was not cleared")
          }
          return {
            kind: "video" as const,
            bytes: Buffer.from("video-bytes"),
            width: 1280,
            height: 720,
            genMs: 15000,
          }
        }),
        close: vi.fn().mockResolvedValue(undefined),
      }

      const mockBrowser: MuseBrowser = {
        open: vi.fn().mockResolvedValue(mockSession),
        login: vi.fn().mockResolvedValue(undefined),
        check: vi.fn().mockResolvedValue("ok"),
      }

      const res = await runMuseClipsJob(ctx, mockBrowser)
      expect(res.done).toBe(1)
      expect(attemptCount).toBe(2)

      const clip = await prisma.studioClip.findFirst({
        where: { sceneId: video.scenes[0].id },
      })
      expect(clip).not.toBeNull()

      await fs.rm(videoDir(user.id, video.id), { recursive: true, force: true }).catch(() => {})
    })

    it("14. giả lập lần chạy đầu tạo clip cảnh A rồi job chạy lại (attempts > 1) → không có phiên bản thứ hai cho A", async () => {
      const user = await createUser("c14")
      const acc = await createAccount(user.id, "Acc_Requeue", 0)
      const video = await createVideoWithScenes(user.id, 2)
      const [scA, scB] = video.scenes

      const jobCreatedAt = new Date()
      const job = await prisma.studioJob.create({
        data: {
          id: randomUUID(),
          userId: user.id,
          videoId: video.id,
          type: "muse_clips",
          lane: "main",
          status: "running",
          attempts: 2,
          payload: { sceneIds: [scA.id, scB.id] },
          createdAt: jobCreatedAt,
        },
      })

      const targetFilePathA = clipPath(user.id, video.id, scA.id, 1)
      await fs.mkdir(path.dirname(targetFilePathA), { recursive: true })
      await fs.writeFile(targetFilePathA, Buffer.from("existing-clip-a-bytes"))

      await prisma.studioClip.create({
        data: {
          id: randomUUID(),
          userId: user.id,
          videoId: video.id,
          sceneId: scA.id,
          jobId: job.id, // Đã ghi nhận đúng job hiện tại
          museAccountId: acc.id,
          version: 1,
          width: 1280,
          height: 720,
          sizeBytes: 1000,
          genMs: 10000,
          attempts: 1,
          prompt: "Expected prompt",
          orientationWarning: false,
          createdAt: new Date(jobCreatedAt.getTime() + 1000),
        },
      })

      const generatedPrompts: string[] = []
      const mockSession: MuseSession = {
        newChat: vi.fn().mockResolvedValue(undefined),
        reload: vi.fn().mockResolvedValue({ freshChat: false }),
        generate: vi.fn(async (input) => {
          generatedPrompts.push(input.prompt)
          return {
            kind: "video" as const,
            bytes: Buffer.from("video-bytes"),
            width: 1280,
            height: 720,
            genMs: 15000,
          }
        }),
        close: vi.fn().mockResolvedValue(undefined),
      }

      const mockBrowser: MuseBrowser = {
        open: vi.fn().mockResolvedValue(mockSession),
        login: vi.fn().mockResolvedValue(undefined),
        check: vi.fn().mockResolvedValue("ok"),
      }

      const ctx: ClipsJobContext = {
        db: prisma,
        job,
        log: async () => {},
        cancelled: async () => false,
      }

      const res = await runMuseClipsJob(ctx, mockBrowser)
      expect(res.done).toBe(1) // Only scene B was run!

      const clipsA = await prisma.studioClip.findMany({ where: { sceneId: scA.id } })
      expect(clipsA).toHaveLength(1) // No version 2 created for scene A!

      const clipsB = await prisma.studioClip.findMany({ where: { sceneId: scB.id } })
      expect(clipsB).toHaveLength(1)

      await fs.rm(videoDir(user.id, video.id), { recursive: true, force: true }).catch(() => {})
    })

    it("15. truy vấn chuẩn bị ném lỗi → video không còn generating_clips", async () => {
      const user = await createUser("c15")
      const acc = await createAccount(user.id, "Acc_PrepErr", 0)
      void acc
      const video = await createVideoWithScenes(user.id, 1)

      const job = await createJob(user.id, video.id)
      const ctx: ClipsJobContext = {
        db: prisma,
        job,
        log: async () => {},
        cancelled: async () => false,
      }

      const mockBrowser: MuseBrowser = {
        open: vi.fn(),
        login: vi.fn(),
        check: vi.fn(),
      }

      const originalFindMany = prisma.studioClip.findMany
      prisma.studioClip.findMany = vi.fn().mockRejectedValueOnce(new Error("DB Connection Error"))

      try {
        await expect(runMuseClipsJob(ctx, mockBrowser)).rejects.toThrow("DB Connection Error")
      } finally {
        prisma.studioClip.findMany = originalFindMany
      }

      const updatedVideo = await prisma.studioVideo.findUnique({
        where: { id: video.id },
      })
      expect(updatedVideo?.status).not.toBe("generating_clips")
      expect(updatedVideo?.status).toBe("awaiting_review")

      await fs.rm(videoDir(user.id, video.id), { recursive: true, force: true }).catch(() => {})
    })

    it("16. lần 1 no_video, lần 2 reload() ném timeout, lần 3 thành công → cảnh có clip", async () => {
      const user = await createUser("c16")
      await createAccount(user.id, "Acc_ReloadRetry", 0)
      const video = await createVideoWithScenes(user.id, 1)
      const job = await createJob(user.id, video.id)

      let reloadCalls = 0
      let genCalls = 0
      const mockSession: MuseSession = {
        newChat: vi.fn().mockResolvedValue(undefined),
        reload: vi.fn(async () => {
          reloadCalls++
          if (reloadCalls === 1) {
            throw Object.assign(
              new Error("page.reload: Timeout 30000ms exceeded."),
              { name: "TimeoutError" }
            )
          }
          return { freshChat: false }
        }),
        generate: vi.fn(async () => {
          genCalls++
          if (genCalls === 1) {
            return { kind: "no_video" as const }
          }
          return {
            kind: "video" as const,
            bytes: Buffer.from("video-bytes"),
            width: 1280,
            height: 720,
            genMs: 12000,
          }
        }),
        close: vi.fn().mockResolvedValue(undefined),
      }

      const mockBrowser: MuseBrowser = {
        open: vi.fn().mockResolvedValue(mockSession),
        login: vi.fn().mockResolvedValue(undefined),
        check: vi.fn().mockResolvedValue("ok"),
      }

      const ctx: ClipsJobContext = {
        db: prisma,
        job,
        log: async () => {},
        cancelled: async () => false,
      }

      const res = await runMuseClipsJob(ctx, mockBrowser)
      expect(res.done).toBe(1)
      expect(res.needsFix).toBe(0)
      expect(reloadCalls).toBe(2)
      expect(genCalls).toBe(2)

      const clip = await prisma.studioClip.findFirst({
        where: { sceneId: video.scenes[0].id },
      })
      expect(clip).not.toBeNull()

      await fs.rm(videoDir(user.id, video.id), { recursive: true, force: true }).catch(() => {})
    })

    it("17. lần 1 no_video, lần 2 và 3 reload() timeout → hết lượt đánh needsFix", async () => {
      const user = await createUser("c17")
      await createAccount(user.id, "Acc_ReloadFail3", 0)
      const video = await createVideoWithScenes(user.id, 1)
      const job = await createJob(user.id, video.id)

      const mockSession: MuseSession = {
        newChat: vi.fn().mockResolvedValue(undefined),
        reload: vi.fn().mockRejectedValue(
          Object.assign(new Error("page.reload: Timeout 30000ms exceeded."), {
            name: "TimeoutError",
          })
        ),
        generate: vi.fn().mockResolvedValue({ kind: "no_video" as const }),
        close: vi.fn().mockResolvedValue(undefined),
      }

      const mockBrowser: MuseBrowser = {
        open: vi.fn().mockResolvedValue(mockSession),
        login: vi.fn().mockResolvedValue(undefined),
        check: vi.fn().mockResolvedValue("ok"),
      }

      const ctx: ClipsJobContext = {
        db: prisma,
        job,
        log: async () => {},
        cancelled: async () => false,
      }

      const res = await runMuseClipsJob(ctx, mockBrowser)
      expect(res.done).toBe(0)
      expect(res.needsFix).toBe(1)

      const sceneAfter = await prisma.studioScene.findUnique({
        where: { id: video.scenes[0].id },
      })
      expect(sceneAfter?.needsFix).toBe(true)

      await fs.rm(videoDir(user.id, video.id), { recursive: true, force: true }).catch(() => {})
    })

    it("18. reload() ném lỗi chết browser/context/page → thoát báo lỗi, không đánh needsFix", async () => {
      const user = await createUser("c18")
      await createAccount(user.id, "Acc_ReloadClosed", 0)
      const video = await createVideoWithScenes(user.id, 1)
      const job = await createJob(user.id, video.id)

      const targetClosedErr = new Error("Target page, context or browser has been closed")
      const mockSession: MuseSession = {
        newChat: vi.fn().mockResolvedValue(undefined),
        reload: vi.fn().mockRejectedValue(targetClosedErr),
        generate: vi.fn().mockResolvedValue({ kind: "no_video" as const }),
        close: vi.fn().mockResolvedValue(undefined),
      }

      const mockBrowser: MuseBrowser = {
        open: vi.fn().mockResolvedValue(mockSession),
        login: vi.fn().mockResolvedValue(undefined),
        check: vi.fn().mockResolvedValue("ok"),
      }

      const ctx: ClipsJobContext = {
        db: prisma,
        job,
        log: async () => {},
        cancelled: async () => false,
      }

      await expect(runMuseClipsJob(ctx, mockBrowser)).rejects.toThrow(
        "Target page, context or browser has been closed"
      )

      const sceneAfter = await prisma.studioScene.findUnique({
        where: { id: video.scenes[0].id },
      })
      expect(sceneAfter?.needsFix).toBe(false)

      await fs.rm(videoDir(user.id, video.id), { recursive: true, force: true }).catch(() => {})
    })

    it("19. truyền { hidden } vào browser.open theo cấu hình museBrowserHidden của người dùng", async () => {
      const user = await createUser("c19")
      await createAccount(user.id, "Acc_HiddenSetting", 0)
      const video = await createVideoWithScenes(user.id, 1)

      await prisma.studioAiSettings.create({
        data: {
          userId: user.id,
          baseUrl: "https://api.shopaikey.com/v1",
          model: "gpt-5",
          museBrowserHidden: false,
        },
      })

      const job = await createJob(user.id, video.id)
      const mockSession: MuseSession = {
        newChat: vi.fn().mockResolvedValue(undefined),
        reload: vi.fn().mockResolvedValue({ freshChat: false }),
        generate: vi.fn().mockResolvedValue({
          kind: "video" as const,
          bytes: Buffer.from("video-bytes"),
          width: 1280,
          height: 720,
          genMs: 10000,
        }),
        close: vi.fn().mockResolvedValue(undefined),
      }
      const mockBrowser: MuseBrowser = {
        open: vi.fn().mockResolvedValue(mockSession),
        login: vi.fn().mockResolvedValue(undefined),
        check: vi.fn().mockResolvedValue("ok"),
      }

      const ctx: ClipsJobContext = {
        db: prisma,
        job,
        log: async () => {},
        cancelled: async () => false,
      }

      await runMuseClipsJob(ctx, mockBrowser)
      expect(mockBrowser.open).toHaveBeenCalledWith(
        expect.any(String),
        { hidden: false }
      )

      await fs.rm(videoDir(user.id, video.id), { recursive: true, force: true }).catch(() => {})
    })

    it("20. retry recovers selectedClipId when clip was created but scene.selectedClipId was not updated (error between operations)", async () => {
      const user = await createUser("c20-recover")
      await createAccount(user.id, "Acc_Recover", 0)
      const video = await createVideoWithScenes(user.id, 2)

      const jobCreationTime = new Date(Date.now() - 3000)
      const job = await prisma.studioJob.create({
        data: {
          id: randomUUID(),
          userId: user.id,
          type: "muse_clips",
          lane: "main",
          videoId: video.id,
          status: "running",
          attempts: 2, // Lần retry
          createdAt: jobCreationTime,
        },
      })

      // Giả lập attempt trước đã tạo clip và ghi file, nhưng selectedClipId chưa được update
      const targetFilePath = clipPath(user.id, video.id, video.scenes[0].id, 1)
      await fs.mkdir(path.dirname(targetFilePath), { recursive: true })
      await fs.writeFile(targetFilePath, Buffer.from("existing-clip-bytes"))

      const orphanedClip = await prisma.studioClip.create({
        data: {
          id: randomUUID(),
          userId: user.id,
          videoId: video.id,
          sceneId: video.scenes[0].id,
          jobId: job.id, // Đã liên kết đúng job
          version: 1,
          prompt: "Hành động cảnh 1",
          width: 1280,
          height: 720,
          sizeBytes: 1000,
          genMs: 5000,
          attempts: 1,
          orientationWarning: false,
          createdAt: new Date(),
        },
      })

      // Đảm bảo selectedClipId của scene 0 ban đầu là null
      const scene0Before = await prisma.studioScene.findUniqueOrThrow({
        where: { id: video.scenes[0].id },
      })
      expect(scene0Before.selectedClipId).toBeNull()

      const generatedPrompts: string[] = []
      const mockSession: MuseSession = {
        newChat: vi.fn().mockResolvedValue(undefined),
        reload: vi.fn().mockResolvedValue({ freshChat: false }),
        generate: vi.fn().mockImplementation(async (opts) => {
          generatedPrompts.push(opts.prompt)
          return {
            kind: "video" as const,
            bytes: Buffer.from("video-bytes-new"),
            width: 1280,
            height: 720,
            genMs: 5000,
          }
        }),
        close: vi.fn().mockResolvedValue(undefined),
      }
      const mockBrowser: MuseBrowser = {
        open: vi.fn().mockResolvedValue(mockSession),
        login: vi.fn().mockResolvedValue(undefined),
        check: vi.fn().mockResolvedValue("ok"),
      }

      const ctx: ClipsJobContext = {
        db: prisma,
        job,
        log: async () => {},
        cancelled: async () => false,
      }

      const res = await runMuseClipsJob(ctx, mockBrowser)

      // Scene 0 phải được phục hồi selectedClipId và skip sinh lại, chỉ sinh cho Scene 1
      expect(generatedPrompts).toHaveLength(1)
      expect(res.done).toBe(1)
      expect(res.skipped).toBe(1)

      const scene0After = await prisma.studioScene.findUniqueOrThrow({
        where: { id: video.scenes[0].id },
      })
      expect(scene0After.selectedClipId).toBe(orphanedClip.id)
      expect(scene0After.needsFix).toBe(false)

      await fs.rm(videoDir(user.id, video.id), { recursive: true, force: true }).catch(() => {})
    })

    it("21. retry does not mistake clips from older/different jobs", async () => {
      const user = await createUser("c21-nomistake")
      await createAccount(user.id, "Acc_NoMistake", 0)
      const video = await createVideoWithScenes(user.id, 1)

      const oldJobClipTime = new Date(Date.now() - 10000)
      const currentJobTime = new Date(Date.now() - 2000)

      const otherOldJob = await prisma.studioJob.create({
        data: {
          id: randomUUID(),
          userId: user.id,
          type: "muse_clips",
          lane: "main",
          videoId: video.id,
          status: "completed",
        },
      })

      // Clip cũ thuộc một job trước đó (jobId khác)
      await prisma.studioClip.create({
        data: {
          id: randomUUID(),
          userId: user.id,
          videoId: video.id,
          sceneId: video.scenes[0].id,
          jobId: otherOldJob.id,
          version: 1,
          prompt: "Cũ",
          width: 1280,
          height: 720,
          sizeBytes: 1000,
          genMs: 5000,
          attempts: 1,
          orientationWarning: false,
          createdAt: oldJobClipTime,
        },
      })

      const job = await prisma.studioJob.create({
        data: {
          id: randomUUID(),
          userId: user.id,
          type: "muse_clips",
          lane: "main",
          videoId: video.id,
          status: "running",
          attempts: 2, // Lần retry của job hiện tại
          createdAt: currentJobTime,
        },
      })

      const generatedPrompts: string[] = []
      const mockSession: MuseSession = {
        newChat: vi.fn().mockResolvedValue(undefined),
        reload: vi.fn().mockResolvedValue({ freshChat: false }),
        generate: vi.fn().mockImplementation(async (opts) => {
          generatedPrompts.push(opts.prompt)
          return {
            kind: "video" as const,
            bytes: Buffer.from("video-bytes-fresh"),
            width: 1280,
            height: 720,
            genMs: 5000,
          }
        }),
        close: vi.fn().mockResolvedValue(undefined),
      }
      const mockBrowser: MuseBrowser = {
        open: vi.fn().mockResolvedValue(mockSession),
        login: vi.fn().mockResolvedValue(undefined),
        check: vi.fn().mockResolvedValue("ok"),
      }

      const ctx: ClipsJobContext = {
        db: prisma,
        job,
        log: async () => {},
        cancelled: async () => false,
      }

      const res = await runMuseClipsJob(ctx, mockBrowser)

      // Không được nhận nhầm clip của job khác: phải sinh clip mới cho scene
      expect(generatedPrompts).toHaveLength(1)
      expect(res.done).toBe(1)
      expect(res.skipped).toBe(0)

      await fs.rm(videoDir(user.id, video.id), { recursive: true, force: true }).catch(() => {})
    })

    it("22. retry does not adopt clip created by another job even if created after current job started", async () => {
      const user = await createUser("c22-otherjob")
      await createAccount(user.id, "Acc_OtherJob", 0)
      const video = await createVideoWithScenes(user.id, 1)

      const jobA = await prisma.studioJob.create({
        data: {
          id: randomUUID(),
          userId: user.id,
          type: "muse_clips",
          lane: "main",
          videoId: video.id,
          status: "running",
          attempts: 2,
          createdAt: new Date(Date.now() - 5000),
        },
      })

      const otherJobB = await prisma.studioJob.create({
        data: {
          id: randomUUID(),
          userId: user.id,
          type: "muse_clips",
          lane: "main",
          videoId: video.id,
          status: "completed",
        },
      })

      // Job B tạo clip SAU khi job A đã bắt đầu
      const jobBClip = await prisma.studioClip.create({
        data: {
          id: randomUUID(),
          userId: user.id,
          videoId: video.id,
          sceneId: video.scenes[0].id,
          jobId: otherJobB.id,
          version: 1,
          prompt: "Clip của Job B",
          width: 1280,
          height: 720,
          sizeBytes: 2000,
          genMs: 4000,
          attempts: 1,
          orientationWarning: false,
          createdAt: new Date(), // Mới hơn job A createdAt!
        },
      })

      const targetPathB = clipPath(user.id, video.id, video.scenes[0].id, 1)
      await fs.mkdir(path.dirname(targetPathB), { recursive: true })
      await fs.writeFile(targetPathB, Buffer.from("job-b-bytes"))

      const generatedPrompts: string[] = []
      const mockSession: MuseSession = {
        newChat: vi.fn().mockResolvedValue(undefined),
        reload: vi.fn().mockResolvedValue({ freshChat: false }),
        generate: vi.fn().mockImplementation(async (opts) => {
          generatedPrompts.push(opts.prompt)
          return {
            kind: "video" as const,
            bytes: Buffer.from("job-a-video-bytes"),
            width: 1280,
            height: 720,
            genMs: 5000,
          }
        }),
        close: vi.fn().mockResolvedValue(undefined),
      }
      const mockBrowser: MuseBrowser = {
        open: vi.fn().mockResolvedValue(mockSession),
        login: vi.fn().mockResolvedValue(undefined),
        check: vi.fn().mockResolvedValue("ok"),
      }

      const ctx: ClipsJobContext = {
        db: prisma,
        job: jobA,
        log: async () => {},
        cancelled: async () => false,
      }

      const res = await runMuseClipsJob(ctx, mockBrowser)

      // Job A KHÔNG tự nhận clip của Job B: phải sinh clip mới thuộc về Job A
      expect(generatedPrompts).toHaveLength(1)
      expect(res.done).toBe(1)
      expect(res.skipped).toBe(0)

      const sceneAfter = await prisma.studioScene.findUniqueOrThrow({
        where: { id: video.scenes[0].id },
        include: { selectedClip: true },
      })
      expect(sceneAfter.selectedClipId).not.toBe(jobBClip.id)
      expect(sceneAfter.selectedClip?.jobId).toBe(jobA.id)

      await fs.rm(videoDir(user.id, video.id), { recursive: true, force: true }).catch(() => {})
    })

    it("23. fencing: old attempt expiring during generate() cannot overwrite files, create clips, or change scene/video", async () => {
      const user = await createUser("c23-fencing")
      await createAccount(user.id, "Acc_Fencing", 0)
      const video = await createVideoWithScenes(user.id, 1)

      const attempt1Token = "attempt-1-token"
      const attempt2Token = "attempt-2-token"

      const job = await prisma.studioJob.create({
        data: {
          id: randomUUID(),
          userId: user.id,
          type: "muse_clips",
          lane: "main",
          videoId: video.id,
          status: "running",
          attempts: 1,
          executionToken: attempt1Token,
        },
      })

      await prisma.studioVideo.update({
        where: { id: video.id },
        data: { executionToken: attempt1Token, status: "generating_clips" },
      })

      // Giả lập Attempt 2 hoàn tất trước trong khi Attempt 1 đang bị treo ở generate()
      const mockSession: MuseSession = {
        newChat: vi.fn().mockResolvedValue(undefined),
        reload: vi.fn().mockResolvedValue({ freshChat: false }),
        generate: vi.fn().mockImplementation(async () => {
          // Trong lúc Attempt 1 chờ generate(), pg-boss retry attempt 2:
          // Attempt 2 chiếm job và cập nhật executionToken = attempt2Token
          await prisma.studioJob.update({
            where: { id: job.id },
            data: { attempts: 2, executionToken: attempt2Token },
          })
          await prisma.studioVideo.update({
            where: { id: video.id },
            data: { executionToken: attempt2Token, status: "editing" },
          })
          return {
            kind: "video" as const,
            bytes: Buffer.from("attempt-1-stale-bytes"),
            width: 1280,
            height: 720,
            genMs: 5000,
          }
        }),
        close: vi.fn().mockResolvedValue(undefined),
      }
      const mockBrowser: MuseBrowser = {
        open: vi.fn().mockResolvedValue(mockSession),
        login: vi.fn().mockResolvedValue(undefined),
        check: vi.fn().mockResolvedValue("ok"),
      }

      const ctx: ClipsJobContext = {
        db: prisma,
        job: { ...job, executionToken: attempt1Token },
        log: async () => {},
        cancelled: async () => {
          const current = await prisma.studioJob.findUnique({
            where: { id: job.id },
            select: { executionToken: true },
          })
          if (current?.executionToken !== attempt1Token) throw new Error("ATTEMPT_EXPIRED")
          return false
        },
      }

      // Attempt 1 chạy và bị chặn bởi fencing ở điểm ghi DB / file
      await expect(runMuseClipsJob(ctx, mockBrowser)).rejects.toThrow("ATTEMPT_EXPIRED")

      // Kiểm tra: Scene KHÔNG bị attempt 1 gán clip
      const sceneAfter = await prisma.studioScene.findUniqueOrThrow({
        where: { id: video.scenes[0].id },
      })
      expect(sceneAfter.selectedClipId).toBeNull()

      // Kiểm tra: DB clips KHÔNG có clip nào do attempt 1 tạo
      const clips = await prisma.studioClip.findMany({
        where: { videoId: video.id },
      })
      expect(clips).toHaveLength(0)

      // Kiểm tra: Video status vẫn giữ nguyên của Attempt 2 ('editing'), không bị attempt 1 ghi đè thành 'awaiting_review' trong finally
      const videoAfter = await prisma.studioVideo.findUniqueOrThrow({
        where: { id: video.id },
      })
      expect(videoAfter.status).toBe("editing")
      expect(videoAfter.executionToken).toBe(attempt2Token)

      await fs.rm(videoDir(user.id, video.id), { recursive: true, force: true }).catch(() => {})
    })

    it("stores the successful retry prompt after a fresh chat, preserving reference attachments", async () => {
      const user = await createUser("prompt-retry")
      await createAccount(user.id, "PromptRetry", 0)
      const video = await createVideoWithScenes(user.id, 1)
      const asset = await prisma.studioAsset.create({ data: { userId: user.id, kind: "image", mime: "image/png", size: 1 } })
      const character = await prisma.studioLibraryItem.create({ data: { userId: user.id, kind: "character", slug: "reference", name: "Reference", description: "red scarf", imageAssetId: asset.id } })
      await prisma.studioScene.update({ where: { id: video.scenes[0].id }, data: { characterIds: [character.id], transitionMode: "cut" } })
      const job = await createJob(user.id, video.id)
      const calls: Array<{ prompt: string; images: string[] }> = []
      const session: MuseSession = {
        newChat: vi.fn(), close: vi.fn(), reload: vi.fn(async () => ({ freshChat: true })),
        generate: vi.fn(async (input) => {
          calls.push({ prompt: input.prompt, images: input.images })
          return calls.length === 1 ? { kind: "no_video" as const } : { kind: "video" as const, bytes: Buffer.from("fake-video"), width: 1280, height: 720, genMs: 1000 }
        }),
      }
      const browser: MuseBrowser = { open: vi.fn(async () => session), login: vi.fn(), check: vi.fn(async () => "ok" as const) }
      try {
        await runMuseClipsJob({ db: prisma, job, log: async () => {}, cancelled: async () => false }, browser)
        const clip = await prisma.studioClip.findFirstOrThrow({ where: { sceneId: video.scenes[0].id } })
        expect(clip.attempts).toBe(2)
        expect(clip.sentPrompt).toBe(calls[1].prompt)
        expect(clip.sentPrompt).toContain("Attached images in order: image 1 is Reference")
        expect(calls[0].images).toEqual([assetPath(user.id, asset.id)])
        expect(calls[1].images).toEqual(calls[0].images)
        expect(clip.prompt).not.toContain("Attached images")
        expect(clip.sentPrompt).not.toContain(assetPath(user.id, asset.id))
      } finally {
        await fs.rm(videoDir(user.id, video.id), { recursive: true, force: true })
      }
    })

    describe("last frame & progress logging requirements", () => {
      it.each(["continue", "cut"])("scene 1 has no frame; scene 2 respects %s and stores its exact request", async (transitionMode) => {
        const user = await createUser("lf1")
        const acc = await createAccount(user.id, "Acc_LF1", 0)
        void acc
        const video = await createVideoWithScenes(user.id, 2)
        await prisma.studioScene.update({ where: { id: video.scenes[1].id }, data: { transitionMode } })
        const job = await createJob(user.id, video.id)
        const logs: string[] = []
        const ctx: ClipsJobContext = {
          db: prisma,
          job,
          log: async (msg) => {
            logs.push(msg)
          },
          cancelled: async () => false,
        }

        const generatedCalls: Array<{ prompt: string; images: string[] }> = []
        const mockSession: MuseSession = {
          newChat: vi.fn().mockResolvedValue(undefined),
          reload: vi.fn().mockResolvedValue({ freshChat: false }),
          generate: vi.fn(async (input) => {
            generatedCalls.push({ prompt: input.prompt, images: input.images })
            return {
              kind: "video" as const,
              bytes: Buffer.from("fake-video-bytes"),
              width: 1280,
              height: 720,
              genMs: 15000,
            }
          }),
          close: vi.fn().mockResolvedValue(undefined),
        }

        const mockBrowser: MuseBrowser = {
          open: vi.fn().mockResolvedValue(mockSession),
          login: vi.fn().mockResolvedValue(undefined),
          check: vi.fn().mockResolvedValue("ok"),
        }

        const extractedFiles: string[] = []
        const extractLastFrameMock = vi.fn(async (clipFile: string) => {
          extractedFiles.push(clipFile)
          return `${clipFile}.last.jpg`
        })

        const res = await runMuseClipsJob(ctx, mockBrowser, {
          extractLastFrame: extractLastFrameMock,
        })

        expect(res).toEqual({ done: 2, needsFix: 0, skipped: 0 })
        expect(generatedCalls).toHaveLength(2)

        // Scene 1 has no frame
        const frameNoteText =
          "The last attached image is the final frame of the previous scene. Start this scene seamlessly from that exact frame, keeping composition, character positions and lighting."
        expect(generatedCalls[0].images).toEqual([])
        expect(generatedCalls[0].prompt).not.toContain(frameNoteText)

        // Scene 2 has frame attached from scene 1
        const expectedScene1Clip = clipPath(user.id, video.id, video.scenes[0].id, 1)
        if (transitionMode === "continue") {
          expect(extractedFiles).toEqual([expectedScene1Clip])
          expect(generatedCalls[1].images).toEqual([`${expectedScene1Clip}.last.jpg`])
          expect(generatedCalls[1].prompt).toContain(frameNoteText)
        } else {
          expect(extractedFiles).toEqual([])
          expect(generatedCalls[1].images).toEqual([])
          expect(generatedCalls[1].prompt).not.toContain(frameNoteText)
          expect(generatedCalls[1].prompt).toContain("Transition: cut")
        }
        const stored = await prisma.studioClip.findMany({ where: { videoId: video.id }, orderBy: { scene: { position: "asc" } } })
        expect(stored.map((c) => c.sentPrompt)).toEqual(generatedCalls.map((c) => c.prompt))

        // Verify progress logs
        expect(logs).toContain("Tiến độ: 0/2, lỗi 0")
        expect(logs).toContain("Tiến độ: 1/2, lỗi 0")
        expect(logs).toContain("Tiến độ: 2/2, lỗi 0")

        await fs.rm(videoDir(user.id, video.id), { recursive: true, force: true }).catch(() => {})
      })

      it("scene 2 attaches frame from existing selected clip in DB", async () => {
        const user = await createUser("lf2")
        const acc = await createAccount(user.id, "Acc_LF2", 0)
        const video = await createVideoWithScenes(user.id, 2)
        const s1 = video.scenes[0]
        const s2 = video.scenes[1]

        const prompt1 = buildScenePrompt({
          action: s1.action,
          characters: [],
          setting: null,
          dialogue: [],
          language: "vi",
          style: video.style,
          aspect: video.aspect as "16:9" | "9:16",
          duration: 10,
        })

        const clip1 = await prisma.studioClip.create({
          data: {
            id: randomUUID(),
            userId: user.id,
            videoId: video.id,
            sceneId: s1.id,
            version: 1,
            prompt: prompt1,
            width: 1280,
            height: 720,
            sizeBytes: 1000,
            genMs: 15000,
            attempts: 1,
            orientationWarning: false,
            museAccountId: acc.id,
          },
        })
        await prisma.studioScene.update({
          where: { id: s1.id },
          data: { selectedClipId: clip1.id },
        })

        // Target only scene 2
        const job = await createJob(user.id, video.id, { sceneIds: [s2.id] })
        const ctx: ClipsJobContext = {
          db: prisma,
          job,
          log: async () => {},
          cancelled: async () => false,
        }

        const generatedCalls: Array<{ prompt: string; images: string[] }> = []
        const mockSession: MuseSession = {
          newChat: vi.fn().mockResolvedValue(undefined),
          reload: vi.fn().mockResolvedValue({ freshChat: false }),
          generate: vi.fn(async (input) => {
            generatedCalls.push({ prompt: input.prompt, images: input.images })
            return {
              kind: "video" as const,
              bytes: Buffer.from("fake-video-bytes"),
              width: 1280,
              height: 720,
              genMs: 15000,
            }
          }),
          close: vi.fn().mockResolvedValue(undefined),
        }

        const mockBrowser: MuseBrowser = {
          open: vi.fn().mockResolvedValue(mockSession),
          login: vi.fn().mockResolvedValue(undefined),
          check: vi.fn().mockResolvedValue("ok"),
        }

        const extractedFiles: string[] = []
        const extractLastFrameMock = vi.fn(async (clipFile: string) => {
          extractedFiles.push(clipFile)
          return `${clipFile}.last.jpg`
        })

        const res = await runMuseClipsJob(ctx, mockBrowser, {
          extractLastFrame: extractLastFrameMock,
        })

        expect(res).toEqual({ done: 1, needsFix: 0, skipped: 1 })
        expect(generatedCalls).toHaveLength(1)

        const expectedScene1Clip = clipPath(user.id, video.id, s1.id, 1)
        expect(extractedFiles).toEqual([expectedScene1Clip])
        expect(generatedCalls[0].images).toEqual([`${expectedScene1Clip}.last.jpg`])
        expect(generatedCalls[0].prompt).toContain(
          "The last attached image is the final frame of the previous scene. Start this scene seamlessly from that exact frame, keeping composition, character positions and lighting."
        )

        await fs.rm(videoDir(user.id, video.id), { recursive: true, force: true }).catch(() => {})
      })

      it("frame extraction failure does not fail the scene and logs warning", async () => {
        const user = await createUser("lf3")
        const acc = await createAccount(user.id, "Acc_LF3", 0)
        void acc
        const video = await createVideoWithScenes(user.id, 2)
        const job = await createJob(user.id, video.id)
        const logs: string[] = []
        const ctx: ClipsJobContext = {
          db: prisma,
          job,
          log: async (msg) => {
            logs.push(msg)
          },
          cancelled: async () => false,
        }

        const generatedCalls: Array<{ prompt: string; images: string[] }> = []
        const mockSession: MuseSession = {
          newChat: vi.fn().mockResolvedValue(undefined),
          reload: vi.fn().mockResolvedValue({ freshChat: false }),
          generate: vi.fn(async (input) => {
            generatedCalls.push({ prompt: input.prompt, images: input.images })
            return {
              kind: "video" as const,
              bytes: Buffer.from("fake-video-bytes"),
              width: 1280,
              height: 720,
              genMs: 15000,
            }
          }),
          close: vi.fn().mockResolvedValue(undefined),
        }

        const mockBrowser: MuseBrowser = {
          open: vi.fn().mockResolvedValue(mockSession),
          login: vi.fn().mockResolvedValue(undefined),
          check: vi.fn().mockResolvedValue("ok"),
        }

        const extractLastFrameMock = vi.fn(async () => {
          const err = new Error("Mock extraction failed")
          Object.assign(err, { code: "FFMPEG_CRASH" })
          throw err
        })

        const res = await runMuseClipsJob(ctx, mockBrowser, {
          extractLastFrame: extractLastFrameMock,
        })

        expect(res).toEqual({ done: 2, needsFix: 0, skipped: 0 })
        expect(generatedCalls).toHaveLength(2)

        // Frame extraction error logged
        expect(logs).toContain(
          "Cảnh 2: không cắt được khung cuối cảnh trước (FFMPEG_CRASH), gửi không kèm ảnh nối"
        )

        // Scene 2 generated without frame
        expect(generatedCalls[1].images).toEqual([])
        expect(generatedCalls[1].prompt).not.toContain("The last attached image is the final frame")

        await fs.rm(videoDir(user.id, video.id), { recursive: true, force: true }).catch(() => {})
      })

      it("logs progress on needsFix failure after 3 attempts", async () => {
        const user = await createUser("lf4")
        const acc = await createAccount(user.id, "Acc_LF4", 0)
        void acc
        const video = await createVideoWithScenes(user.id, 1)
        const job = await createJob(user.id, video.id)
        const logs: string[] = []
        const ctx: ClipsJobContext = {
          db: prisma,
          job,
          log: async (msg) => {
            logs.push(msg)
          },
          cancelled: async () => false,
        }

        const mockSession: MuseSession = {
          newChat: vi.fn().mockResolvedValue(undefined),
          reload: vi.fn().mockResolvedValue({ freshChat: false }),
          generate: vi.fn().mockRejectedValue(new Error("Generation failed")),
          close: vi.fn().mockResolvedValue(undefined),
        }

        const mockBrowser: MuseBrowser = {
          open: vi.fn().mockResolvedValue(mockSession),
          login: vi.fn().mockResolvedValue(undefined),
          check: vi.fn().mockResolvedValue("ok"),
        }

        const res = await runMuseClipsJob(ctx, mockBrowser)

        expect(res).toEqual({ done: 0, needsFix: 1, skipped: 0 })
        expect(logs).toContain("Tiến độ: 0/1, lỗi 0")
        expect(logs).toContain("Tiến độ: 0/1, lỗi 1")

        await fs.rm(videoDir(user.id, video.id), { recursive: true, force: true }).catch(() => {})
      })
    })
  })
})
