import { randomUUID } from "node:crypto"
import fs from "node:fs/promises"
import path from "node:path"
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest"
import { prisma } from "@/server/db"
import { videoDir } from "./storage"
import { createVideo, deleteVideo, listVideos, requirePipeline } from "./videos"

const enabled = Boolean(process.env.DATABASE_URL_TEST)
const prefix = `studio-video-${randomUUID()}`
const email = (suffix: string) => `${prefix}-${suffix}@example.test`

describe.skipIf(!enabled)(
  "Studio video creation primitives (isolated test database)",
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

    it("creates video-muse-ai-1 and video-muse-ai-2 concurrently for the same user", async () => {
      const user = await createUser("u1")
      const [v1, v2] = await Promise.all([
        createVideo(prisma, user.id, {
          idea: "Idea A",
          style: "Style A",
          aspect: "16:9",
          language: "vi",
        }),
        createVideo(prisma, user.id, {
          idea: "Idea B",
          style: "Style B",
          aspect: "9:16",
          language: "en",
        }),
      ])

      const names = [v1.name, v2.name].sort()
      expect(names).toEqual(["video-muse-ai-1", "video-muse-ai-2"])
    })

    it("creates a philosophy video keeps the chosen aspect and language and lists it by pipeline", async () => {
      const user = await createUser("u-philo")
      const muse = await createVideo(prisma, user.id, {
        idea: "Muse idea",
        style: "",
        aspect: "16:9",
        language: "en",
      })
      const philo = await createVideo(prisma, user.id, {
        pipeline: "philosophy",
        idea: "Stoicism",
        style: "",
        aspect: "16:9",
        language: "en",
        voiceId: "v1",
      })
      const row = await prisma.studioVideo.findUniqueOrThrow({
        where: { id: philo.id },
      })
      expect(row.pipeline).toBe("philosophy")
      expect(row.aspect).toBe("16:9")
      expect(row.language).toBe("en")
      expect(row.voiceId).toBe("v1")
      expect(philo.name).toMatch(/^video-philo-/)

      const onlyPhilo = await listVideos(user.id, prisma, {
        pipeline: "philosophy",
      })
      expect(onlyPhilo.map((v) => v.id)).toEqual([philo.id])
      expect((await listVideos(user.id, prisma)).map((v) => v.id).sort()).toEqual(
        [muse.id, philo.id].sort()
      )
    })

    it("requirePipeline throws WRONG_PIPELINE on mismatch", () => {
      expect(() => requirePipeline({ pipeline: "philosophy" }, "ai_muse")).toThrow(
        "WRONG_PIPELINE"
      )
      expect(() => requirePipeline({ pipeline: "ai_muse" }, "ai_muse")).not.toThrow()
    })

    it("starts from video-muse-ai-1 for another user", async () => {
      const user1 = await createUser("u2-1")
      const user2 = await createUser("u2-2")

      const v1 = await createVideo(prisma, user1.id, {
        idea: "User 1 Idea",
        style: "",
        aspect: "16:9",
        language: "vi",
      })
      expect(v1.name).toBe("video-muse-ai-1")

      const v2 = await createVideo(prisma, user2.id, {
        idea: "User 2 Idea",
        style: "",
        aspect: "16:9",
        language: "vi",
      })
      expect(v2.name).toBe("video-muse-ai-1")
    })

    it("rejects invalid aspect ratio like 4:3", async () => {
      const user = await createUser("u3")
      await expect(
        createVideo(prisma, user.id, {
          idea: "Test invalid aspect",
          style: "",
          aspect: "4:3" as unknown as "16:9",
          language: "vi",
        })
      ).rejects.toThrow("INVALID_VIDEO_INPUT")
    })

    it("rejects empty idea", async () => {
      const user = await createUser("u4")
      await expect(
        createVideo(prisma, user.id, {
          idea: "   ",
          style: "",
          aspect: "16:9",
          language: "vi",
        })
      ).rejects.toThrow("INVALID_VIDEO_INPUT")
    })

    it("automatically picks default muse account (isDefault: true) when museAccountId is not passed", async () => {
      const user = await createUser("u-default-acc")
      const defAcc = await prisma.studioMuseAccount.create({
        data: {
          userId: user.id,
          name: "default-muse",
          position: 0,
          isDefault: true,
          sessionState: "valid",
        },
      })
      await prisma.studioMuseAccount.create({
        data: {
          userId: user.id,
          name: "secondary-muse",
          position: 1,
          isDefault: false,
          sessionState: "valid",
        },
      })

      const video = await createVideo(prisma, user.id, {
        idea: "Default account test",
        style: "realistic",
        aspect: "16:9",
        language: "vi",
      })

      const stored = await prisma.studioVideo.findUnique({
        where: { id: video.id },
      })
      expect(stored?.museAccountId).toBe(defAcc.id)
    })

    it("assigns passed museAccountId if valid, rejects INVALID_MUSE_ACCOUNT if not found or belongs to another user", async () => {
      const user1 = await createUser("u-acc-1")
      const user2 = await createUser("u-acc-2")
      const acc1 = await prisma.studioMuseAccount.create({
        data: {
          userId: user1.id,
          name: "u1-muse",
          position: 0,
          isDefault: false,
          sessionState: "valid",
        },
      })
      const acc2 = await prisma.studioMuseAccount.create({
        data: {
          userId: user2.id,
          name: "u2-muse",
          position: 0,
          isDefault: true,
          sessionState: "valid",
        },
      })

      // Valid account of user1
      const video = await createVideo(prisma, user1.id, {
        idea: "Specific account test",
        style: "realistic",
        aspect: "16:9",
        language: "vi",
        museAccountId: acc1.id,
      })
      const stored = await prisma.studioVideo.findUnique({
        where: { id: video.id },
      })
      expect(stored?.museAccountId).toBe(acc1.id)

      // Trying to assign user2's account to user1 video -> rejects
      await expect(
        createVideo(prisma, user1.id, {
          idea: "Illegal account test",
          style: "realistic",
          aspect: "16:9",
          language: "vi",
          museAccountId: acc2.id,
        })
      ).rejects.toThrow("INVALID_MUSE_ACCOUNT")

      // Non-existent account
      await expect(
        createVideo(prisma, user1.id, {
          idea: "Nonexistent account test",
          style: "realistic",
          aspect: "16:9",
          language: "vi",
          museAccountId: "random-uuid-nonexistent",
        })
      ).rejects.toThrow("INVALID_MUSE_ACCOUNT")
    })

    it("deleteVideo removes video from DB and deletes video storage directory", async () => {
      const user = await createUser("u-delete")
      const video = await createVideo(prisma, user.id, {
        idea: "Video to delete",
        style: "realistic",
        aspect: "16:9",
        language: "vi",
      })

      const dir = videoDir(user.id, video.id)
      await fs.mkdir(dir, { recursive: true })
      await fs.writeFile(path.join(dir, "temp.txt"), "hello")

      const dirExistsBefore = await fs
        .stat(dir)
        .then(() => true)
        .catch(() => false)
      expect(dirExistsBefore).toBe(true)

      const deleted = await deleteVideo(prisma, user.id, video.id)
      expect(deleted).toEqual({ ok: true })

      const inDb = await prisma.studioVideo.findUnique({
        where: { id: video.id },
      })
      expect(inDb).toBeNull()

      const dirExistsAfter = await fs
        .stat(dir)
        .then(() => true)
        .catch(() => false)
      expect(dirExistsAfter).toBe(false)
    })

    it("deleteVideo returns BUSY when video has queued or running jobs, and does not delete DB record or file", async () => {
      const user = await createUser("u-delete-busy")
      const video = await createVideo(prisma, user.id, {
        idea: "Video busy to delete",
        style: "realistic",
        aspect: "16:9",
        language: "vi",
      })

      const dir = videoDir(user.id, video.id)
      await fs.mkdir(dir, { recursive: true })
      await fs.writeFile(path.join(dir, "temp.txt"), "hello")

      // Add a running job for this video
      await prisma.studioJob.create({
        data: {
          userId: user.id,
          videoId: video.id,
          type: "muse_clips",
          lane: "main",
          status: "running",
          payload: {},
        },
      })

      const res = await deleteVideo(prisma, user.id, video.id)
      expect(res).toEqual({ ok: false, code: "BUSY" })

      // Verify video is still in DB and file still exists
      const inDb = await prisma.studioVideo.findUnique({
        where: { id: video.id },
      })
      expect(inDb).not.toBeNull()

      const dirExists = await fs
        .stat(dir)
        .then(() => true)
        .catch(() => false)
      expect(dirExists).toBe(true)
    })
  }
)
