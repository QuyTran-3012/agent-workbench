import { randomUUID } from "node:crypto"
import fs from "node:fs/promises"
import path from "node:path"
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest"

const mocks = vi.hoisted(() => ({
  getStudioUser: vi.fn(),
  revalidatePath: vi.fn(),
}))

vi.mock("@/modules/studio/access", () => ({
  getStudioUser: mocks.getStudioUser,
}))

vi.mock("next/cache", () => ({
  revalidatePath: mocks.revalidatePath,
}))

import { prisma } from "@/server/db"
import {
  regenerateScene,
  selectClip,
  sendToMuse,
  setVideoMuseAccount,
} from "./clip-actions"
import { sceneClipState } from "./clips"
import { rewriteScript, saveScenes } from "./scene-actions"
import { clipPath, videoDir } from "./storage"
import { createVideo, deleteVideo, getVideoForUser } from "./videos"

const enabled = Boolean(process.env.DATABASE_URL_TEST)
const prefix = `studio-clips-test-${randomUUID()}`.toLowerCase()
const email = (suffix: string) => `${prefix}-${suffix.toLowerCase()}@example.test`

describe.skipIf(!enabled)(
  "Studio clips management & protection integration tests",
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

    const createAccount = (userId: string, name: string, isDefault = false, position = 0) =>
      prisma.studioMuseAccount.create({
        data: {
          userId,
          name,
          position,
          isDefault,
          sessionState: "valid",
        },
      })

    describe("sceneClipState", () => {
      it("returns needs_fix when scene.needsFix is true", () => {
        expect(
          sceneClipState({ needsFix: true }, { prompt: "abc" }, "abc")
        ).toBe("needs_fix")
        expect(
          sceneClipState({ needsFix: true }, null, "abc")
        ).toBe("needs_fix")
      })

      it("returns none when selectedClip is null", () => {
        expect(
          sceneClipState({ needsFix: false }, null, "abc")
        ).toBe("none")
      })

      it("returns stale when prompt does not match", () => {
        expect(
          sceneClipState(
            { needsFix: false },
            { prompt: "old prompt" },
            "new prompt"
          )
        ).toBe("stale")
      })

      it("returns ok when prompt matches and needsFix is false", () => {
        expect(
          sceneClipState(
            { needsFix: false },
            { prompt: "exact prompt" },
            "exact prompt"
          )
        ).toBe("ok")
      })
    })

    describe("sendToMuse & queue concurrency", () => {
      it("returns NOT_FOUND when User B calls with video of User A", async () => {
        const userA = await createUser("userA")
        const userB = await createUser("userB")
        const accountA = await createAccount(userA.id, "accA", true)
        const video = await createVideo(prisma, userA.id, {
          idea: "User A Idea",
          style: "anime",
          aspect: "16:9",
          language: "vi",
          museAccountId: accountA.id,
        })

        mocks.getStudioUser.mockResolvedValue(userB)
        const res = await sendToMuse(video.id)
        expect(res).toEqual({ ok: false, code: "NOT_FOUND" })
      })

      it("returns NO_MUSE_ACCOUNT when video has no museAccountId or invalid account", async () => {
        const user = await createUser("no-acc")
        const video = await createVideo(prisma, user.id, {
          idea: "No account video",
          style: "anime",
          aspect: "16:9",
          language: "vi",
          museAccountId: null,
        })
        await prisma.studioScene.create({
          data: {
            videoId: video.id,
            position: 0,
            action: "Scene 1",
            characterIds: [],
            settingId: null,
            dialogue: [],
          },
        })
        await prisma.studioVideo.update({
          where: { id: video.id },
          data: { status: "awaiting_review" },
        })

        mocks.getStudioUser.mockResolvedValue(user)
        const res = await sendToMuse(video.id)
        expect(res).toEqual({ ok: false, code: "NO_MUSE_ACCOUNT" })
      })

      it("returns BUSY on second sendToMuse when first job is still queued or running", async () => {
        const user = await createUser("busy-user")
        const account = await createAccount(user.id, "busy-acc", true)
        const video = await createVideo(prisma, user.id, {
          idea: "Busy video",
          style: "anime",
          aspect: "16:9",
          language: "vi",
          museAccountId: account.id,
        })
        await prisma.studioScene.create({
          data: {
            videoId: video.id,
            position: 0,
            action: "Scene 1",
            characterIds: [],
            settingId: null,
            dialogue: [],
          },
        })
        await prisma.studioVideo.update({
          where: { id: video.id },
          data: { status: "awaiting_review" },
        })

        mocks.getStudioUser.mockResolvedValue(user)
        const first = await sendToMuse(video.id)
        expect(first.ok).toBe(true)

        const second = await sendToMuse(video.id)
        expect(second).toEqual({ ok: false, code: "BUSY" })
      })

      it("handles two parallel sendToMuse calls concurrently via advisory lock -> exactly 1 succeeds, other returns BUSY", async () => {
        const user = await createUser("parallel-user")
        const account = await createAccount(user.id, "parallel-acc", true)
        const video = await createVideo(prisma, user.id, {
          idea: "Parallel video",
          style: "anime",
          aspect: "16:9",
          language: "vi",
          museAccountId: account.id,
        })
        await prisma.studioScene.create({
          data: {
            videoId: video.id,
            position: 0,
            action: "Scene parallel",
            characterIds: [],
            dialogue: [],
          },
        })

        await prisma.studioVideo.update({
          where: { id: video.id },
          data: { status: "awaiting_review" },
        })

        mocks.getStudioUser.mockResolvedValue(user)
        const [res1, res2] = await Promise.all([
          sendToMuse(video.id),
          sendToMuse(video.id),
        ])

        const results = [res1, res2]
        const successes = results.filter((r) => r.ok)
        const busies = results.filter((r) => !r.ok && r.code === "BUSY")

        expect(successes).toHaveLength(1)
        expect(busies).toHaveLength(1)

        const jobs = await prisma.studioJob.findMany({
          where: { videoId: video.id },
        })
        expect(jobs).toHaveLength(1)
      })

      it("returns NOTHING_TO_DO when all scenes already have an up-to-date clip (ok)", async () => {
        const user = await createUser("all-ok")
        const account = await createAccount(user.id, "ok-acc", true)
        const video = await createVideo(prisma, user.id, {
          idea: "All ok video",
          style: "anime",
          aspect: "16:9",
          language: "vi",
          museAccountId: account.id,
        })
        const scene = await prisma.studioScene.create({
          data: {
            videoId: video.id,
            position: 0,
            action: "Scene 1",
            characterIds: [],
            settingId: null,
            dialogue: [],
          },
        })
        await prisma.studioVideo.update({
          where: { id: video.id },
          data: { status: "editing" },
        })

        // Compute current prompt
        const detail = await getVideoForUser(prisma, user.id, video.id)
        const currentPrompt = detail!.scenes[0].prompt

        const clip = await prisma.studioClip.create({
          data: {
            userId: user.id,
            videoId: video.id,
            sceneId: scene.id,
            version: 1,
            museAccountId: account.id,
            prompt: currentPrompt,
            width: 1920,
            height: 1080,
            sizeBytes: 1024,
            genMs: 5000,
            attempts: 1,
            orientationWarning: false,
          },
        })

        await prisma.studioScene.update({
          where: { id: scene.id },
          data: { selectedClipId: clip.id },
        })

        mocks.getStudioUser.mockResolvedValue(user)
        const res = await sendToMuse(video.id)
        expect(res).toEqual({ ok: false, code: "NOTHING_TO_DO" })
      })
    })

    describe("saveScenes clip protection & state changes", () => {
      it("changes clipState to stale and reverts status from editing to awaiting_review when action changes", async () => {
        const user = await createUser("save-scenes-user")
        const account = await createAccount(user.id, "acc-save", true)
        const video = await createVideo(prisma, user.id, {
          idea: "Save scenes idea",
          style: "realistic",
          aspect: "16:9",
          language: "vi",
          museAccountId: account.id,
        })
        const scene = await prisma.studioScene.create({
          data: {
            videoId: video.id,
            position: 0,
            action: "Original action",
            characterIds: [],
            settingId: null,
            dialogue: [],
          },
        })
        await prisma.studioVideo.update({
          where: { id: video.id },
          data: { status: "editing" },
        })

        const detailBefore = await getVideoForUser(prisma, user.id, video.id)
        const promptBefore = detailBefore!.scenes[0].prompt

        const clip = await prisma.studioClip.create({
          data: {
            userId: user.id,
            videoId: video.id,
            sceneId: scene.id,
            version: 1,
            museAccountId: account.id,
            prompt: promptBefore,
            width: 1920,
            height: 1080,
            sizeBytes: 1024,
            genMs: 5000,
            attempts: 1,
            orientationWarning: false,
          },
        })
        await prisma.studioScene.update({
          where: { id: scene.id },
          data: { selectedClipId: clip.id },
        })

        // Verify it was ok
        const checkBefore = await getVideoForUser(prisma, user.id, video.id)
        expect(checkBefore!.scenes[0].clipState).toBe("ok")
        expect(checkBefore!.status).toBe("editing")

        // User edits action
        mocks.getStudioUser.mockResolvedValue(user)
        const saveRes = await saveScenes(video.id, [
          {
            id: scene.id,
            action: "Modified action completely new",
            characterIds: [],
            settingId: null,
            dialogue: [],
          },
        ])
        expect(saveRes).toEqual({ ok: true })

        const checkAfter = await getVideoForUser(prisma, user.id, video.id)
        expect(checkAfter!.scenes[0].clipState).toBe("stale")
        expect(checkAfter!.status).toBe("awaiting_review")
      })

      it("resets needsFix = false when action of a needsFix scene is edited", async () => {
        const user = await createUser("needsfix-user")
        const video = await createVideo(prisma, user.id, {
          idea: "Needs fix test",
          style: "realistic",
          aspect: "16:9",
          language: "vi",
        })
        const scene = await prisma.studioScene.create({
          data: {
            videoId: video.id,
            position: 0,
            action: "Bad action needing fix",
            characterIds: [],
            settingId: null,
            dialogue: [],
            needsFix: true,
          },
        })
        await prisma.studioVideo.update({
          where: { id: video.id },
          data: { status: "awaiting_review" },
        })

        mocks.getStudioUser.mockResolvedValue(user)
        const res = await saveScenes(video.id, [
          {
            id: scene.id,
            action: "Fixed action here",
            characterIds: [],
            settingId: null,
            dialogue: [],
          },
        ])
        expect(res).toEqual({ ok: true })

        const updatedScene = await prisma.studioScene.findUnique({
          where: { id: scene.id },
        })
        expect(updatedScene!.needsFix).toBe(false)
      })

      it("retains StudioClip in database with sceneId null and keeps clip file when scene is deleted", async () => {
        const user = await createUser("delete-scene-user")
        const account = await createAccount(user.id, "del-acc", true)
        const video = await createVideo(prisma, user.id, {
          idea: "Delete scene idea",
          style: "realistic",
          aspect: "16:9",
          language: "vi",
          museAccountId: account.id,
        })
        const scene1 = await prisma.studioScene.create({
          data: {
            videoId: video.id,
            position: 0,
            action: "Scene 1 to keep",
            characterIds: [],
            settingId: null,
            dialogue: [],
          },
        })
        const scene2 = await prisma.studioScene.create({
          data: {
            videoId: video.id,
            position: 1,
            action: "Scene 2 to delete",
            characterIds: [],
            settingId: null,
            dialogue: [],
          },
        })
        await prisma.studioVideo.update({
          where: { id: video.id },
          data: { status: "awaiting_review" },
        })

        const clip = await prisma.studioClip.create({
          data: {
            userId: user.id,
            videoId: video.id,
            sceneId: scene2.id,
            version: 1,
            museAccountId: account.id,
            prompt: "Scene 2 prompt",
            width: 1920,
            height: 1080,
            sizeBytes: 1024,
            genMs: 5000,
            attempts: 1,
            orientationWarning: false,
          },
        })

        // Create a dummy clip file on disk
        const filePath = clipPath(user.id, video.id, scene2.id, 1)
        await fs.mkdir(path.dirname(filePath), { recursive: true })
        await fs.writeFile(filePath, "dummy video content")

        try {
          mocks.getStudioUser.mockResolvedValue(user)
          // saveScenes dropping scene2
          const saveRes = await saveScenes(video.id, [
            {
              id: scene1.id,
              action: "Scene 1 updated",
              characterIds: [],
              settingId: null,
              dialogue: [],
            },
          ])
          expect(saveRes).toEqual({ ok: true })

          // Scene 2 is deleted
          const s2InDb = await prisma.studioScene.findUnique({
            where: { id: scene2.id },
          })
          expect(s2InDb).toBeNull()

          // Clip still exists in DB with sceneId null
          const clipInDb = await prisma.studioClip.findUnique({
            where: { id: clip.id },
          })
          expect(clipInDb).not.toBeNull()
          expect(clipInDb!.sceneId).toBeNull()

          // Clip file on disk is preserved
          const fileExists = await fs
            .stat(filePath)
            .then(() => true)
            .catch(() => false)
          expect(fileExists).toBe(true)
        } finally {
          await fs.rm(videoDir(user.id, video.id), {
            recursive: true,
            force: true,
          })
        }
      })
    })

    describe("rewriteScript clip guard", () => {
      it("returns HAS_CLIPS when video already has at least one clip", async () => {
        const user = await createUser("rewrite-user")
        const account = await createAccount(user.id, "rewrite-acc", true)
        const video = await createVideo(prisma, user.id, {
          idea: "Rewrite test video",
          style: "realistic",
          aspect: "16:9",
          language: "vi",
          museAccountId: account.id,
        })
        const scene = await prisma.studioScene.create({
          data: {
            videoId: video.id,
            position: 0,
            action: "Scene 1",
            characterIds: [],
            settingId: null,
            dialogue: [],
          },
        })
        await prisma.studioVideo.update({
          where: { id: video.id },
          data: { status: "awaiting_review" },
        })

        await prisma.studioClip.create({
          data: {
            userId: user.id,
            videoId: video.id,
            sceneId: scene.id,
            version: 1,
            museAccountId: account.id,
            prompt: "Scene 1 prompt",
            width: 1920,
            height: 1080,
            sizeBytes: 1024,
            genMs: 5000,
            attempts: 1,
            orientationWarning: false,
          },
        })

        mocks.getStudioUser.mockResolvedValue(user)
        const res = await rewriteScript(video.id)
        expect(res).toEqual({ ok: false, code: "HAS_CLIPS" })
      })
    })

    describe("selectClip, regenerateScene & setVideoMuseAccount", () => {
      it("returns NOT_FOUND when selecting clip from another scene or another user", async () => {
        const userA = await createUser("sel-userA")
        const userB = await createUser("sel-userB")
        const accA = await createAccount(userA.id, "sel-accA", true)
        const videoA = await createVideo(prisma, userA.id, {
          idea: "Select clip test",
          style: "anime",
          aspect: "16:9",
          language: "vi",
          museAccountId: accA.id,
        })
        const sc1 = await prisma.studioScene.create({
          data: {
            videoId: videoA.id,
            position: 0,
            action: "Scene 1",
            characterIds: [],
            settingId: null,
            dialogue: [],
          },
        })
        const sc2 = await prisma.studioScene.create({
          data: {
            videoId: videoA.id,
            position: 1,
            action: "Scene 2",
            characterIds: [],
            settingId: null,
            dialogue: [],
          },
        })

        const clipSc1 = await prisma.studioClip.create({
          data: {
            userId: userA.id,
            videoId: videoA.id,
            sceneId: sc1.id,
            version: 1,
            museAccountId: accA.id,
            prompt: "Prompt 1",
            width: 1920,
            height: 1080,
            sizeBytes: 100,
            genMs: 1000,
            attempts: 1,
            orientationWarning: false,
          },
        })

        mocks.getStudioUser.mockResolvedValue(userA)
        // Trying to select clip of sc1 for sc2 should fail
        const wrongSceneRes = await selectClip(sc2.id, clipSc1.id)
        expect(wrongSceneRes).toEqual({ ok: false, code: "NOT_FOUND" })

        // User B trying to select clip of User A should fail
        mocks.getStudioUser.mockResolvedValue(userB)
        const otherUserRes = await selectClip(sc1.id, clipSc1.id)
        expect(otherUserRes).toEqual({ ok: false, code: "NOT_FOUND" })

        // User A selecting sc1's clip for sc1 succeeds
        mocks.getStudioUser.mockResolvedValue(userA)
        const videoBefore = await prisma.studioVideo.findUniqueOrThrow({
          where: { id: videoA.id },
        })

        // Wait a tiny bit so timestamps differ
        await new Promise((resolve) => setTimeout(resolve, 15))

        const validRes = await selectClip(sc1.id, clipSc1.id)
        expect(validRes).toEqual({ ok: true })

        const updatedSc1 = await prisma.studioScene.findUnique({
          where: { id: sc1.id },
        })
        expect(updatedSc1!.selectedClipId).toBe(clipSc1.id)

        const videoAfter = await prisma.studioVideo.findUniqueOrThrow({
          where: { id: videoA.id },
        })
        expect(videoAfter.updatedAt.getTime()).toBeGreaterThan(videoBefore.updatedAt.getTime())

        // Rejects with BUSY when video has queued or running job
        await prisma.studioJob.create({
          data: {
            userId: userA.id,
            videoId: videoA.id,
            type: "muse_clips",
            lane: "main",
            status: "running",
            payload: {},
          },
        })
        const busyRes = await selectClip(sc1.id, clipSc1.id)
        expect(busyRes).toEqual({ ok: false, code: "BUSY" })
      })

      it("regenerateScene validates scene ownership and enqueues job with sceneIds", async () => {
        const user = await createUser("regen-user")
        const acc = await createAccount(user.id, "regen-acc", true)
        const video = await createVideo(prisma, user.id, {
          idea: "Regenerate idea",
          style: "anime",
          aspect: "16:9",
          language: "vi",
          museAccountId: acc.id,
        })
        const scene = await prisma.studioScene.create({
          data: {
            videoId: video.id,
            position: 0,
            action: "Scene to regen",
            characterIds: [],
            settingId: null,
            dialogue: [],
          },
        })
        await prisma.studioVideo.update({
          where: { id: video.id },
          data: { status: "awaiting_review" },
        })

        mocks.getStudioUser.mockResolvedValue(user)
        const res = await regenerateScene(video.id, scene.id)
        expect(res.ok).toBe(true)
        if (res.ok) {
          const job = await prisma.studioJob.findUnique({
            where: { id: res.jobId },
          })
          expect(job!.type).toBe("muse_clips")
          expect(job!.payload).toEqual({ sceneIds: [scene.id] })
        }
      })

      it("returns BUSY on second regenerateScene when called twice in parallel", async () => {
        const user = await createUser("regen-parallel-user")
        const acc = await createAccount(user.id, "regen-parallel-acc", true)
        const video = await createVideo(prisma, user.id, {
          idea: "Parallel regen idea",
          style: "anime",
          aspect: "16:9",
          language: "vi",
          museAccountId: acc.id,
        })
        const scene = await prisma.studioScene.create({
          data: {
            videoId: video.id,
            position: 0,
            action: "Scene to regen parallel",
            characterIds: [],
            settingId: null,
            dialogue: [],
          },
        })
        await prisma.studioVideo.update({
          where: { id: video.id },
          data: { status: "awaiting_review" },
        })

        mocks.getStudioUser.mockResolvedValue(user)
        const results = await Promise.all([
          regenerateScene(video.id, scene.id),
          regenerateScene(video.id, scene.id),
        ])

        const succeeded = results.filter((r) => r.ok)
        const busy = results.filter((r) => !r.ok && r.code === "BUSY")
        expect(succeeded).toHaveLength(1)
        expect(busy).toHaveLength(1)

        const jobs = await prisma.studioJob.findMany({
          where: { videoId: video.id, type: "muse_clips" },
        })
        expect(jobs).toHaveLength(1)
        expect(jobs[0].payload).toEqual({ sceneIds: [scene.id] })
      })

      it("setVideoMuseAccount updates account and prevents setting other user's account", async () => {
        const userA = await createUser("set-acc-userA")
        const userB = await createUser("set-acc-userB")
        const accA1 = await createAccount(userA.id, "acc-A1", true)
        const accA2 = await createAccount(userA.id, "acc-A2", false)
        const accB = await createAccount(userB.id, "acc-B", true)

        const video = await createVideo(prisma, userA.id, {
          idea: "Set account video",
          style: "anime",
          aspect: "16:9",
          language: "vi",
          museAccountId: accA1.id,
        })

        mocks.getStudioUser.mockResolvedValue(userA)

        // Setting to accB (other user) should fail
        const invalidRes = await setVideoMuseAccount(video.id, accB.id)
        expect(invalidRes).toEqual({ ok: false, code: "INVALID_ACCOUNT" })

        // Setting to accA2 should succeed
        const okRes = await setVideoMuseAccount(video.id, accA2.id)
        expect(okRes).toEqual({ ok: true })

        const vidAfter = await prisma.studioVideo.findUnique({
          where: { id: video.id },
        })
        expect(vidAfter!.museAccountId).toBe(accA2.id)

        // Setting to null should succeed
        const nullRes = await setVideoMuseAccount(video.id, null)
        expect(nullRes).toEqual({ ok: true })

        const vidAfterNull = await prisma.studioVideo.findUnique({
          where: { id: video.id },
        })
        expect(vidAfterNull!.museAccountId).toBeNull()
      })
    })

    describe("getVideoForUser security & data serialization", () => {
      it("does not leak claude-storage-local, muse-profiles, or .mp4 in JSON serialization", async () => {
        const user = await createUser("leak-check-user")
        const acc = await createAccount(user.id, "leak-acc", true)
        const video = await createVideo(prisma, user.id, {
          idea: "Leak check video",
          style: "anime",
          aspect: "16:9",
          language: "vi",
          museAccountId: acc.id,
        })
        const scene = await prisma.studioScene.create({
          data: {
            videoId: video.id,
            position: 0,
            action: "Scene leak check",
            characterIds: [],
            settingId: null,
            dialogue: [],
          },
        })
        const clip = await prisma.studioClip.create({
          data: {
            userId: user.id,
            videoId: video.id,
            sceneId: scene.id,
            version: 1,
            museAccountId: acc.id,
            prompt: "Scene leak check prompt",
            width: 1920,
            height: 1080,
            sizeBytes: 1024,
            genMs: 5000,
            attempts: 1,
            orientationWarning: false,
          },
        })
        await prisma.studioScene.update({
          where: { id: scene.id },
          data: { selectedClipId: clip.id },
        })

        const detail = await getVideoForUser(prisma, user.id, video.id)
        expect(detail).not.toBeNull()

        // Check structure
        expect(detail!.museAccountId).toBe(acc.id)
        expect(detail!.scenes[0].clips).toHaveLength(1)
        expect(detail!.scenes[0].clips[0].accountName).toBe("leak-acc")
        expect(detail!.scenes[0].selectedClipId).toBe(clip.id)

        const serialized = JSON.stringify(detail)
        expect(serialized).not.toContain("claude-storage-local")
        expect(serialized).not.toContain("muse-profiles")
        expect(serialized).not.toContain(".mp4")
      })
    })

    describe("video lock timeout, P2028 handling & deleteVideo serialization", () => {
      it("sendToMuse and regenerateScene pass extended tx timeout options and map P2028 to BUSY", async () => {
        const user = await createUser("p2028-user")
        const acc = await createAccount(user.id, "p2028-acc", true)
        const video = await createVideo(prisma, user.id, {
          idea: "Lock timeout idea",
          style: "anime",
          aspect: "16:9",
          language: "vi",
          museAccountId: acc.id,
        })
        const scene = await prisma.studioScene.create({
          data: {
            videoId: video.id,
            position: 0,
            action: "Scene 1",
            characterIds: [],
            settingId: null,
            dialogue: [],
          },
        })

        mocks.getStudioUser.mockResolvedValue(user)

        const txSpy = vi.spyOn(prisma, "$transaction")
        try {
          txSpy.mockRejectedValueOnce(
            Object.assign(new Error("Transaction already closed"), { code: "P2028" })
          )
          const sendRes = await sendToMuse(video.id)
          expect(sendRes).toEqual({ ok: false, code: "BUSY" })
          expect(txSpy).toHaveBeenCalledWith(
            expect.any(Function),
            expect.objectContaining({
              timeout: 15_000,
              maxWait: 10_000,
            })
          )

          txSpy.mockRejectedValueOnce(
            Object.assign(new Error("Transaction already closed"), { code: "P2028" })
          )
          const regenRes = await regenerateScene(video.id, scene.id)
          expect(regenRes).toEqual({ ok: false, code: "BUSY" })
          expect(txSpy).toHaveBeenLastCalledWith(
            expect.any(Function),
            expect.objectContaining({
              timeout: 15_000,
              maxWait: 10_000,
            })
          )
        } finally {
          txSpy.mockRestore()
        }
      })

      it("deleteVideo uses advisory lock transaction, maps P2028 to BUSY, and serializes with sendToMuse", async () => {
        const user = await createUser("delete-lock-user")
        const acc = await createAccount(user.id, "delete-lock-acc", true)
        const video = await createVideo(prisma, user.id, {
          idea: "Delete lock video",
          style: "anime",
          aspect: "16:9",
          language: "vi",
          museAccountId: acc.id,
        })
        await prisma.studioScene.create({
          data: {
            videoId: video.id,
            position: 0,
            action: "Scene 1",
            characterIds: [],
            settingId: null,
            dialogue: [],
          },
        })
        await prisma.studioVideo.update({
          where: { id: video.id },
          data: { status: "awaiting_review" },
        })

        mocks.getStudioUser.mockResolvedValue(user)

        const txSpy = vi.spyOn(prisma, "$transaction")
        try {
          txSpy.mockRejectedValueOnce(
            Object.assign(new Error("Transaction already closed"), { code: "P2028" })
          )
          const p2028Res = await deleteVideo(prisma, user.id, video.id)
          expect(p2028Res).toEqual({ ok: false, code: "BUSY" })
          expect(txSpy).toHaveBeenCalledWith(
            expect.any(Function),
            expect.objectContaining({
              timeout: 15_000,
              maxWait: 10_000,
            })
          )
        } finally {
          txSpy.mockRestore()
        }

        const [delRes, sendRes] = await Promise.all([
          deleteVideo(prisma, user.id, video.id),
          sendToMuse(video.id),
        ])

        expect(delRes.ok && sendRes.ok).toBe(false)
        if (delRes.ok) {
          expect(sendRes).toEqual({ ok: false, code: "NOT_FOUND" })
          const jobs = await prisma.studioJob.findMany({ where: { videoId: video.id } })
          expect(jobs).toHaveLength(0)
        } else {
          expect(delRes).toEqual({ ok: false, code: "BUSY" })
          expect(sendRes.ok).toBe(true)
          const jobs = await prisma.studioJob.findMany({ where: { videoId: video.id } })
          expect(jobs).toHaveLength(1)
        }
      })
    })
  }
)
