import { randomBytes, randomUUID } from "node:crypto"
import fs from "node:fs/promises"
import path from "node:path"
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest"

const mocks = vi.hoisted(() => ({
  getStudioUser: vi.fn(),
  revalidatePath: vi.fn(),
  redirect: vi.fn((url: string) => {
    throw new Error(`NEXT_REDIRECT:${url}`)
  }),
}))

vi.mock("@/modules/studio/access", () => ({
  getStudioUser: mocks.getStudioUser,
}))

vi.mock("next/cache", () => ({
  revalidatePath: mocks.revalidatePath,
}))

vi.mock("next/navigation", () => ({
  redirect: mocks.redirect,
}))

import { GET as getAssetRoute } from "@/app/api/studio/assets/[id]/route"
import {
  checkAiConnection,
  pollAiCheckJob,
  saveAiSettings,
} from "@/modules/studio/ai-settings-actions"
import { saveImageAsset } from "@/modules/studio/assets"
import { enqueueJob, getJobStatus, requestCancel } from "@/modules/studio/jobs"
import {
  deleteLibraryItem,
  saveLibraryItem,
} from "@/modules/studio/library-actions"
import {
  cancelJob,
  rewriteScript,
  saveScenes,
} from "@/modules/studio/scene-actions"
import { assetPath } from "@/modules/studio/storage"
import { createVideoAction } from "@/modules/studio/video-actions"
import { createVideo, getVideoForUser, listVideos } from "@/modules/studio/videos"
import { prisma } from "@/server/db"

const enabled = Boolean(process.env.DATABASE_URL_TEST)
const prefix = `studio-iso-${randomUUID()}`
const email = (suffix: string) => `${prefix}-${suffix}@example.test`

describe.skipIf(!enabled)(
  "Studio data isolation and module authorization (isolated test database)",
  () => {
    const originalSecretKey = process.env.STUDIO_SECRET_KEY
    const testSecretKey = randomBytes(32).toString("base64")
    const createdAssetPaths: string[] = []

    beforeAll(() => {
      if (
        new URL(process.env.DATABASE_URL!).pathname !==
        "/personal_workspace_test"
      ) {
        throw new Error("TEST_DATABASE_REQUIRED")
      }
      process.env.STUDIO_SECRET_KEY = testSecretKey
    })

    beforeEach(() => {
      vi.clearAllMocks()
      process.env.STUDIO_SECRET_KEY = testSecretKey
    })

    afterEach(async () => {
      for (const filePath of createdAssetPaths.splice(0)) {
        await fs.rm(filePath, { force: true }).catch(() => {})
      }
      await prisma.user.deleteMany({
        where: { email: { startsWith: prefix } },
      })
    })

    afterAll(async () => {
      if (originalSecretKey !== undefined) {
        process.env.STUDIO_SECRET_KEY = originalSecretKey
      } else {
        delete process.env.STUDIO_SECRET_KEY
      }
      await prisma.$disconnect()
    })

    async function createStudioUser(suffix: string) {
      const user = await prisma.user.create({
        data: {
          id: randomUUID(),
          email: email(suffix),
          name: `User ${suffix}`,
          role: "user",
          banned: false,
        },
      })
      await prisma.userModule.create({
        data: {
          userId: user.id,
          module: "youtube",
        },
      })
      return {
        id: user.id,
        email: user.email,
        name: user.name,
        role: "user" as const,
        banned: false,
        image: null,
      }
    }

    it("prevents user B from reading, updating, deleting, or cancelling user A's studio data", async () => {
      const userA = await createStudioUser("a")
      const userB = await createStudioUser("b")

      // 1. Seed User A's data: asset, library items, video, scene, job
      const pngBytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
      const assetRes = await saveImageAsset(userA.id, pngBytes)
      expect(assetRes.ok).toBe(true)
      if (!assetRes.ok) throw new Error("Failed to create asset")
      const assetIdA = assetRes.assetId
      const filePathA = assetPath(userA.id, assetIdA)
      createdAssetPaths.push(filePathA)
      await fs.mkdir(path.dirname(filePathA), { recursive: true })

      const charA = await prisma.studioLibraryItem.create({
        data: {
          userId: userA.id,
          kind: "character",
          slug: "cat-a",
          name: "Mèo của A",
          description: "Mèo đen của A",
          imageAssetId: assetIdA,
        },
      })

      const settingA = await prisma.studioLibraryItem.create({
        data: {
          userId: userA.id,
          kind: "setting",
          slug: "room-a",
          name: "Phòng của A",
          description: "Phòng khách của A",
        },
      })

      const videoA = await createVideo(prisma, userA.id, {
        idea: "Ý tưởng của A",
        style: "3D",
        aspect: "16:9",
        language: "vi",
      })
      await prisma.studioVideo.update({
        where: { id: videoA.id },
        data: { status: "awaiting_review" },
      })

      const sceneA = await prisma.studioScene.create({
        data: {
          videoId: videoA.id,
          position: 0,
          action: "Cảnh gốc của A",
          characterIds: [charA.id],
          settingId: settingA.id,
          dialogue: [{ speaker: "Mèo", text: "Xin chào", start: 0, end: 2 }],
        },
      })

      const jobA = await enqueueJob(prisma, {
        userId: userA.id,
        type: "ai_script",
        videoId: videoA.id,
      })

      // Also create a video for User B to test cross-library injection
      const videoB = await createVideo(prisma, userB.id, {
        idea: "Ý tưởng của B",
        style: "2D",
        aspect: "16:9",
        language: "vi",
      })
      await prisma.studioVideo.update({
        where: { id: videoB.id },
        data: { status: "awaiting_review" },
      })

      // 2. Act as User B
      mocks.getStudioUser.mockResolvedValue(userB)

      // getVideoForUser with A's videoId returns null
      expect(await getVideoForUser(prisma, userB.id, videoA.id)).toBeNull()

      // listVideos for B does not include A's video
      const videosOfB = await listVideos(userB.id, prisma)
      expect(videosOfB.map((v) => v.id)).not.toContain(videoA.id)

      // saveScenes on A's video returns NOT_FOUND
      const saveOnA = await saveScenes(videoA.id, [
        {
          id: sceneA.id,
          action: "B cố tình sửa cảnh của A",
          characterIds: [],
          settingId: null,
          dialogue: [],
        },
      ])
      expect(saveOnA).toEqual({ ok: false, code: "NOT_FOUND" })

      // saveScenes on B's own video but referencing A's characterId or settingId returns INVALID
      const injectCharA = await saveScenes(videoB.id, [
        {
          action: "Cảnh của B nhưng gắn nhân vật của A",
          characterIds: [charA.id],
          settingId: null,
          dialogue: [],
        },
      ])
      expect(injectCharA).toEqual({
        ok: false,
        code: "INVALID",
        scene: 0,
        field: "characterIds",
      })

      const injectSettingA = await saveScenes(videoB.id, [
        {
          action: "Cảnh của B nhưng gắn bối cảnh của A",
          characterIds: [],
          settingId: settingA.id,
          dialogue: [],
        },
      ])
      expect(injectSettingA).toEqual({
        ok: false,
        code: "INVALID",
        scene: 0,
        field: "settingId",
      })

      // rewriteScript on A's video returns NOT_FOUND
      expect(await rewriteScript(videoA.id)).toEqual({
        ok: false,
        code: "NOT_FOUND",
      })

      // deleteLibraryItem on A's library item returns NOT_FOUND
      expect(await deleteLibraryItem(charA.id)).toEqual({
        ok: false,
        code: "NOT_FOUND",
      })

      // saveLibraryItem attempting to edit A's library item id returns NOT_FOUND
      const editForm = new FormData()
      editForm.set("id", charA.id)
      editForm.set("kind", "character")
      editForm.set("name", "B đổi tên mèo của A")
      editForm.set("description", "Mô tả bị B sửa")
      expect(await saveLibraryItem(editForm)).toEqual({
        ok: false,
        code: "NOT_FOUND",
      })

      // requestCancel / cancelJob / getJobStatus / pollAiCheckJob on A's job
      expect(await requestCancel(prisma, userB.id, jobA.id)).toBe(false)
      expect(await cancelJob(jobA.id)).toEqual({
        ok: false,
        code: "NOT_FOUND",
      })
      expect(await getJobStatus(prisma, userB.id, jobA.id)).toBeNull()
      expect(await pollAiCheckJob(jobA.id)).toEqual({
        ok: false,
        code: "NOT_FOUND",
      })

      // GET /api/studio/assets/<id của A> as user B returns 404
      const assetResponseB = await getAssetRoute(
        new Request(`http://localhost:3010/api/studio/assets/${assetIdA}`),
        { params: Promise.resolve({ id: assetIdA }) }
      )
      expect(assetResponseB.status).toBe(404)

      // 3. Verify all of User A's data remains completely untouched
      const verifyCharA = await prisma.studioLibraryItem.findUniqueOrThrow({
        where: { id: charA.id },
      })
      expect(verifyCharA.name).toBe("Mèo của A")
      expect(verifyCharA.description).toBe("Mèo đen của A")

      const verifySceneA = await prisma.studioScene.findUniqueOrThrow({
        where: { id: sceneA.id },
      })
      expect(verifySceneA.action).toBe("Cảnh gốc của A")

      const verifyJobA = await prisma.studioJob.findUniqueOrThrow({
        where: { id: jobA.id },
      })
      expect(verifyJobA.status).toBe("queued")
      expect(verifyJobA.cancelRequested).toBe(false)

      // User A can still fetch their own asset (200 OK)
      mocks.getStudioUser.mockResolvedValue(userA)
      const assetResponseA = await getAssetRoute(
        new Request(`http://localhost:3010/api/studio/assets/${assetIdA}`),
        { params: Promise.resolve({ id: assetIdA }) }
      )
      expect(assetResponseA.status).toBe(200)
      expect(assetResponseA.headers.get("Content-Type")).toBe("image/png")
    })

    it("rejects all studio actions with FORBIDDEN and asset route with 404 when user lacks youtube module", async () => {
      // Simulate user without youtube module (getStudioUser returns null)
      mocks.getStudioUser.mockResolvedValue(null)

      expect(
        await saveAiSettings({
          baseUrl: "https://api.shopaikey.com/v1",
          model: "gpt-5",
          defaultLanguage: "vi",
          clipTimeoutSec: 180,
        })
      ).toEqual({ ok: false, code: "FORBIDDEN" })

      expect(await checkAiConnection()).toEqual({
        ok: false,
        code: "FORBIDDEN",
      })

      expect(await pollAiCheckJob("any-job-id")).toEqual({
        ok: false,
        code: "FORBIDDEN",
      })

      const form = new FormData()
      form.set("kind", "character")
      form.set("name", "Test")
      form.set("description", "Desc")
      expect(await saveLibraryItem(form)).toEqual({
        ok: false,
        code: "FORBIDDEN",
      })

      expect(await deleteLibraryItem("any-id")).toEqual({
        ok: false,
        code: "FORBIDDEN",
      })

      expect(
        await createVideoAction({
          idea: "Ý tưởng",
          style: "Style",
          aspect: "16:9",
          language: "vi",
        })
      ).toEqual({ ok: false, code: "FORBIDDEN" })

      expect(
        await saveScenes("any-video", [
          {
            action: "Act",
            characterIds: [],
            settingId: null,
            dialogue: [],
          },
        ])
      ).toEqual({ ok: false, code: "FORBIDDEN" })

      expect(await rewriteScript("any-video")).toEqual({
        ok: false,
        code: "FORBIDDEN",
      })

      expect(await cancelJob("any-job")).toEqual({
        ok: false,
        code: "FORBIDDEN",
      })

      const res = await getAssetRoute(
        new Request("http://localhost:3010/api/studio/assets/any-asset"),
        { params: Promise.resolve({ id: "any-asset" }) }
      )
      expect(res.status).toBe(404)
    })
  }
)
