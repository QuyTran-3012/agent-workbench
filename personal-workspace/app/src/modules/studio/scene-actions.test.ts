import { beforeEach, describe, expect, it, vi } from "vitest"
import type { PrismaClient } from "@/generated/prisma/client"

const mocks = vi.hoisted(() => ({
  getStudioUser: vi.fn(),
  revalidatePath: vi.fn(),
  enqueueJob: vi.fn(),
  requestCancel: vi.fn(),
  findFirstVideo: vi.fn(),
  updateVideo: vi.fn(),
  findManyLibraryItem: vi.fn(),
  findFirstJob: vi.fn(),
  getSelectedAi: vi.fn(),
  deleteManyScene: vi.fn(),
  updateScene: vi.fn(),
  createScene: vi.fn(),
  getScriptPrompts: vi.fn(),
}))

vi.mock("./script-prompt-store", () => ({
  getScriptPrompts: mocks.getScriptPrompts,
}))

vi.mock("@/modules/studio/access", () => ({
  getStudioUser: mocks.getStudioUser,
}))

vi.mock("@/modules/api-keys/api-keys-repo", () => ({
  getSelectedScriptwriterAi: mocks.getSelectedAi,
}))

vi.mock("next/cache", () => ({
  revalidatePath: mocks.revalidatePath,
}))

vi.mock("./jobs", () => ({
  enqueueJob: mocks.enqueueJob,
  requestCancel: mocks.requestCancel,
}))

const mockTx = {
  studioScene: {
    deleteMany: mocks.deleteManyScene,
    update: mocks.updateScene,
    create: mocks.createScene,
  },
  studioVideo: {
    update: mocks.updateVideo,
  },
}

vi.mock("@/server/db", () => ({
  prisma: {
    studioVideo: {
      findFirst: mocks.findFirstVideo,
      update: mocks.updateVideo,
    },
    studioLibraryItem: {
      findMany: mocks.findManyLibraryItem,
    },
    studioScene: {
      deleteMany: mocks.deleteManyScene,
      update: mocks.updateScene,
      create: mocks.createScene,
    },
    studioJob: {
      findFirst: mocks.findFirstJob,
    },
    $transaction: vi.fn(async (cb: (tx: typeof mockTx) => Promise<unknown>) => {
      if (typeof cb === "function") {
        return await cb(mockTx)
      }
      return cb
    }),
  },
}))

import { cancelJob, rewriteScript, saveScenes } from "./scene-actions"
import { getVideoForUser } from "./videos"

describe("Task 9: Scene actions & getVideoForUser", () => {
  const mockUser = {
    id: "user-1",
    name: "Tester",
    email: "tester@example.com",
    role: "user",
    banned: false,
    image: null,
  }

  const validLibraryItems = [
    { id: "char-1", kind: "character", slug: "linh", name: "Linh", description: "Cô gái trẻ tóc dài" },
    { id: "char-2", kind: "character", slug: "nam", name: "Nam", description: "Chàng trai đeo kính" },
    { id: "set-1", kind: "setting", slug: "quan-cafe", name: "Quán cafe", description: "Quán cafe phong cách vintage ấm cúng" },
  ]

  beforeEach(() => {
    vi.resetAllMocks()
    mocks.getStudioUser.mockResolvedValue(mockUser)
    mocks.findManyLibraryItem.mockResolvedValue(validLibraryItems)
    mocks.getScriptPrompts.mockResolvedValue({
      muse: "M {{content}} {{input_type}} {{style_and_mood}} {{target_duration}} {{aspect_ratio}} {{output_language}} {{selected_characters}} {{selected_setting}}",
      philoSystem: "P",
    })
  })

  describe("saveScenes", () => {
    it("returns FORBIDDEN when user is not logged in or lacks permission", async () => {
      mocks.getStudioUser.mockResolvedValue(null)
      const res = await saveScenes("vid-1", [
        { action: "Action 1", characterIds: [], settingId: null, dialogue: [] },
      ])
      expect(res).toEqual({ ok: false, code: "FORBIDDEN" })
      expect(mocks.findFirstVideo).not.toHaveBeenCalled()
    })

    it("returns NOT_FOUND when videoId belongs to another user or doesn't exist", async () => {
      mocks.findFirstVideo.mockResolvedValue(null)
      const res = await saveScenes("vid-not-found", [
        { action: "Action 1", characterIds: [], settingId: null, dialogue: [] },
      ])
      expect(res).toEqual({ ok: false, code: "NOT_FOUND" })
      expect(mocks.findFirstVideo).toHaveBeenCalledWith({
        where: { id: "vid-not-found", userId: "user-1" },
        include: { scenes: { select: { id: true } } },
      })
    })

    it("returns INVALID_STATUS when video status is not awaiting_review or draft", async () => {
      mocks.findFirstVideo.mockResolvedValue({
        pipeline: "ai_muse",
        id: "vid-1",
        userId: "user-1",
        status: "ready",
        scenes: [],
      })
      const res = await saveScenes("vid-1", [
        { action: "Action 1", characterIds: [], settingId: null, dialogue: [] },
      ])
      expect(res).toEqual({ ok: false, code: "INVALID_STATUS" })
    })

    it("returns INVALID for empty scenes or more than 120 scenes", async () => {
      mocks.findFirstVideo.mockResolvedValue({
        pipeline: "ai_muse",
        id: "vid-1",
        userId: "user-1",
        status: "draft",
        scenes: [],
      })

      const emptyRes = await saveScenes("vid-1", [])
      expect(emptyRes).toEqual({ ok: false, code: "INVALID", scene: 0, field: "scenes" })

      const tooMany = Array.from({ length: 121 }, () => ({
        action: "Action",
        characterIds: [],
        settingId: null,
        dialogue: [],
      }))
      const tooManyRes = await saveScenes("vid-1", tooMany)
      expect(tooManyRes).toEqual({ ok: false, code: "INVALID", scene: 0, field: "scenes" })
    })

    it("returns INVALID with scene index and OVERLAP reason when dialogue overlaps, and writes nothing to DB", async () => {
      mocks.findFirstVideo.mockResolvedValue({
        pipeline: "ai_muse",
        id: "vid-1",
        userId: "user-1",
        status: "awaiting_review",
        scenes: [],
      })

      const overlappingDialogue = [
        { speaker: "A", text: "Hi", start: 0, end: 4 },
        { speaker: "B", text: "Yo", start: 3, end: 6 },
      ]

      const res = await saveScenes("vid-1", [
        {
          action: "Hai người nói chuyện",
          characterIds: ["char-1"],
          settingId: "set-1",
          dialogue: overlappingDialogue,
        },
      ])

      expect(res).toEqual({
        ok: false,
        code: "INVALID",
        scene: 0,
        field: "dialogue",
        reason: "OVERLAP",
      })
      expect(mocks.deleteManyScene).not.toHaveBeenCalled()
      expect(mocks.updateScene).not.toHaveBeenCalled()
      expect(mocks.createScene).not.toHaveBeenCalled()
    })

    it("returns INVALID when characterIds contains an ID not in the user's character library", async () => {
      mocks.findFirstVideo.mockResolvedValue({
        pipeline: "ai_muse",
        id: "vid-1",
        userId: "user-1",
        status: "awaiting_review",
        scenes: [],
      })

      const res = await saveScenes("vid-1", [
        {
          action: "Cảnh 1",
          characterIds: ["other-user-char-id"],
          settingId: "set-1",
          dialogue: [],
          continuity: null,
          transitionMode: "continue" as const,
        },
      ])

      expect(res).toEqual({
        ok: false,
        code: "INVALID",
        scene: 0,
        field: "characterIds",
      })
      expect(mocks.deleteManyScene).not.toHaveBeenCalled()
    })

    it("returns INVALID when settingId is not in the user's setting library", async () => {
      mocks.findFirstVideo.mockResolvedValue({
        pipeline: "ai_muse",
        id: "vid-1",
        userId: "user-1",
        status: "awaiting_review",
        scenes: [],
      })

      const res = await saveScenes("vid-1", [
        {
          action: "Cảnh 1",
          characterIds: ["char-1"],
          settingId: "other-user-setting-id",
          dialogue: [],
        },
      ])

      expect(res).toEqual({
        ok: false,
        code: "INVALID",
        scene: 0,
        field: "settingId",
      })
      expect(mocks.deleteManyScene).not.toHaveBeenCalled()
    })

    it("updates scene positions, updates existing scenes, creates new ones, and deletes removed scenes", async () => {
      mocks.findFirstVideo.mockResolvedValue({
        pipeline: "ai_muse",
        id: "vid-1",
        userId: "user-1",
        status: "awaiting_review",
        scenes: [{ id: "scene-a" }, { id: "scene-b" }, { id: "scene-c" }],
      })

      // We reorder scene-b to position 0, create a brand new scene at position 1, keep scene-a at position 2, and scene-c is dropped
      const inputScenes = [
        {
          id: "scene-b",
          action: "Cảnh B diễn ra",
          characterIds: ["char-2"],
          settingId: "set-1",
          dialogue: [{ speaker: "Nam", text: "Xin chào", start: 0, end: 3 }],
        },
        {
          action: "Cảnh mới toanh",
          characterIds: ["char-1"],
          settingId: null,
          dialogue: [],
          continuity: null,
          transitionMode: "continue" as const,
        },
        {
          id: "scene-a",
          action: "Cảnh A diễn ra",
          characterIds: ["char-1", "char-2"],
          settingId: "set-1",
          dialogue: [],
        },
      ]

      const res = await saveScenes("vid-1", inputScenes)

      expect(res).toEqual({ ok: true })

      // Dropped scenes should be deleted
      expect(mocks.deleteManyScene).toHaveBeenCalledWith({
        where: {
          videoId: "vid-1",
          id: { notIn: ["scene-b", "scene-a"] },
        },
      })

      // scene-b updated with position 0
      expect(mocks.updateScene).toHaveBeenCalledWith({
        where: { id: "scene-b" },
        data: {
          position: 0,
          duration: 10,
          action: "Cảnh B diễn ra",
          characterIds: ["char-2"],
          settingId: "set-1",
          dialogue: [{ speaker: "Nam", text: "Xin chào", start: 0, end: 3 }],
          continuity: null,
          transitionMode: "continue" as const,
        },
      })

      // new scene created with position 1
      expect(mocks.createScene).toHaveBeenCalledWith({
        data: {
          videoId: "vid-1",
          position: 1,
          duration: 10,
          action: "Cảnh mới toanh",
          characterIds: ["char-1"],
          settingId: null,
          dialogue: [],
          continuity: null,
          transitionMode: "continue" as const,
        },
      })

      // scene-a updated with position 2
      expect(mocks.updateScene).toHaveBeenCalledWith({
        where: { id: "scene-a" },
        data: {
          position: 2,
          duration: 10,
          action: "Cảnh A diễn ra",
          characterIds: ["char-1", "char-2"],
          settingId: "set-1",
          dialogue: [],
          continuity: null,
          transitionMode: "continue" as const,
        },
      })

      expect(mocks.revalidatePath).toHaveBeenCalledWith("/youtube/videos/vid-1")
    })
  })

  describe("pipeline guard", () => {
    it("saveScenes and rewriteScript throw WRONG_PIPELINE on a philosophy video", async () => {
      mocks.getStudioUser.mockResolvedValue({ id: "user-1" })
      mocks.findFirstVideo.mockResolvedValue({
        id: "vid-1",
        userId: "user-1",
        pipeline: "philosophy",
        status: "draft",
        scenes: [],
      })
      await expect(saveScenes("vid-1", [])).rejects.toThrow("WRONG_PIPELINE")
      await expect(rewriteScript("vid-1")).rejects.toThrow("WRONG_PIPELINE")
    })
  })

  describe("rewriteScript", () => {
    it("returns FORBIDDEN when user is not authorized", async () => {
      mocks.getStudioUser.mockResolvedValue(null)
      const res = await rewriteScript("vid-1")
      expect(res).toEqual({ ok: false, code: "FORBIDDEN" })
    })

    it("returns NOT_FOUND when video doesn't exist", async () => {
      mocks.findFirstVideo.mockResolvedValue(null)
      const res = await rewriteScript("vid-not-found")
      expect(res).toEqual({ ok: false, code: "NOT_FOUND" })
    })

    it("returns BUSY when there is already a queued or running ai_script job", async () => {
      mocks.findFirstVideo.mockResolvedValue({ id: "vid-1", userId: "user-1", pipeline: "ai_muse" })
      mocks.findFirstJob.mockResolvedValue({ id: "job-active", status: "running" })

      const res = await rewriteScript("vid-1")
      expect(res).toEqual({ ok: false, code: "BUSY" })
      expect(mocks.enqueueJob).not.toHaveBeenCalled()
    })

    it("returns NO_AI_KEY when the selected provider has no key", async () => {
      mocks.findFirstVideo.mockResolvedValue({ id: "vid-1", userId: "user-1", pipeline: "ai_muse" })
      mocks.findFirstJob.mockResolvedValue(null)
      mocks.getSelectedAi.mockResolvedValue(null)

      const res = await rewriteScript("vid-1")
      expect(res).toEqual({ ok: false, code: "NO_AI_KEY" })
      expect(mocks.enqueueJob).not.toHaveBeenCalled()
    })

    it("enqueues ai_script job with videoUpdate to writing_script and returns jobId", async () => {
      mocks.findFirstVideo.mockResolvedValue({ id: "vid-1", userId: "user-1", pipeline: "ai_muse", idea: "x", sourceKind: "idea", style: "s", targetSeconds: null, aspect: "9:16", language: "vi", characterIds: [], settingIds: [] })
      mocks.findFirstJob.mockResolvedValue(null)
      mocks.getSelectedAi.mockResolvedValue({ provider: { hasKey: true } })
      mocks.enqueueJob.mockResolvedValue({ id: "new-job-123" })

      const res = await rewriteScript("vid-1")

      expect(res).toEqual({ ok: true, jobId: "new-job-123" })
      expect(mocks.enqueueJob).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({
          userId: "user-1",
          type: "ai_script",
          videoId: "vid-1",
          videoUpdate: expect.objectContaining({
            targetStatus: "writing_script",
          }),
        })
      )
      expect(mocks.revalidatePath).toHaveBeenCalledWith("/youtube/videos/vid-1")
    })

    it("rewriteScript đưa prompt DB theo castOptions vào payload", async () => {
      mocks.findFirstVideo.mockResolvedValue({
        id: "vid-1", userId: "user-1", pipeline: "ai_muse", idea: "x", sourceKind: "idea", style: "s",
        targetSeconds: null, aspect: "9:16", language: "vi", characterIds: [], settingIds: [],
      })
      mocks.findFirstJob.mockResolvedValue(null)
      mocks.getSelectedAi.mockResolvedValue({ provider: { hasKey: true } })
      mocks.enqueueJob.mockResolvedValue({ id: "j" })
      mocks.findManyLibraryItem.mockResolvedValue([
        { id: "c2", kind: "character", slug: "c2-slug", name: "C2", description: "d" },
      ])
      await rewriteScript("vid-1", { characterIds: ["c2"] })
      expect(mocks.enqueueJob).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({
        payload: { prompt: expect.stringContaining("c2-slug") },
      }))
    })

    it("returns INVALID when the built prompt exceeds the max length", async () => {
      mocks.findFirstVideo.mockResolvedValue({
        id: "vid-1", userId: "user-1", pipeline: "ai_muse", idea: "x".repeat(40_001), sourceKind: "idea", style: "s",
        targetSeconds: null, aspect: "9:16", language: "vi", characterIds: [], settingIds: [],
      })
      mocks.findFirstJob.mockResolvedValue(null)
      mocks.getSelectedAi.mockResolvedValue({ provider: { hasKey: true } })
      const res = await rewriteScript("vid-1")
      expect(res).toEqual({ ok: false, code: "INVALID" })
      expect(mocks.enqueueJob).not.toHaveBeenCalled()
    })

    it("returns BUSY if enqueueJob fails with VIDEO_BUSY_OR_INVALID or JOB_ALREADY_EXISTS", async () => {
      mocks.findFirstVideo.mockResolvedValue({ id: "vid-1", userId: "user-1", pipeline: "ai_muse", idea: "x", sourceKind: "idea", style: "s", targetSeconds: null, aspect: "9:16", language: "vi", characterIds: [], settingIds: [] })
      mocks.findFirstJob.mockResolvedValue(null)
      mocks.getSelectedAi.mockResolvedValue({ provider: { hasKey: true } })
      mocks.enqueueJob.mockRejectedValue(new Error("VIDEO_BUSY_OR_INVALID"))

      const res = await rewriteScript("vid-1")
      expect(res).toEqual({ ok: false, code: "BUSY" })
    })
  })

  describe("cancelJob", () => {
    it("returns FORBIDDEN when user is not logged in", async () => {
      mocks.getStudioUser.mockResolvedValue(null)
      const res = await cancelJob("job-1")
      expect(res).toEqual({ ok: false, code: "FORBIDDEN" })
    })

    it("returns NOT_FOUND when requestCancel returns false", async () => {
      mocks.requestCancel.mockResolvedValue(false)
      const res = await cancelJob("job-not-found")
      expect(res).toEqual({ ok: false, code: "NOT_FOUND" })
    })

    it("returns ok: true when requestCancel succeeds", async () => {
      mocks.requestCancel.mockResolvedValue(true)
      const res = await cancelJob("job-1")
      expect(res).toEqual({ ok: true })
      expect(mocks.requestCancel).toHaveBeenCalledWith(expect.anything(), "user-1", "job-1")
    })
  })

  describe("getVideoForUser", () => {
    it("returns null if video is not found", async () => {
      const mockDb = {
        studioVideo: { findFirst: vi.fn().mockResolvedValue(null) },
        studioLibraryItem: { findMany: vi.fn().mockResolvedValue([]) },
      } as unknown as PrismaClient

      const result = await getVideoForUser(mockDb, "user-1", "non-existent")
      expect(result).toBeNull()
    })

    it("returns video with prompt computed for each scene and latest job", async () => {
      const mockDb = {
        studioVideo: {
          findFirst: vi.fn().mockResolvedValue({
            id: "vid-1",
            userId: "user-1",
            index: 1,
            name: "video-muse-ai-1",
            pipeline: "ai_muse",
            idea: "Chuyến dã ngoại",
            style: "Anime hoạ nước",
            aspect: "16:9",
            language: "vi",
            status: "awaiting_review",
            scriptIssues: [{ scene: 1, unknown: ["ghost-char"] }],
            scenes: [
              {
                id: "sc-1",
                videoId: "vid-1",
                position: 0,
                action: "Cô gái ngắm cảnh hồ",
                characterIds: ["char-1"],
                settingId: "set-1",
                dialogue: [{ speaker: "Linh", text: "Hồ đẹp quá!", start: 0, end: 3 }],
                needsFix: false,
              },
            ],
            jobs: [
              {
                id: "job-latest",
                status: "succeeded",
                createdAt: new Date(),
              },
            ],
          }),
        },
        studioLibraryItem: {
          findMany: vi.fn().mockResolvedValue(validLibraryItems),
        },
      } as unknown as PrismaClient

      const result = await getVideoForUser(mockDb, "user-1", "vid-1")
      expect(result).not.toBeNull()
      expect(result?.id).toBe("vid-1")
      expect(result?.latestJob?.id).toBe("job-latest")
      expect(result?.scriptIssues).toEqual([{ scene: 1, unknown: ["ghost-char"] }])
      expect(result?.scenes).toHaveLength(1)

      const scene = result!.scenes[0]
      expect(scene.id).toBe("sc-1")
      expect(scene.prompt).toContain("Cô gái ngắm cảnh hồ.")
      expect(scene.prompt).toContain("Character: Cô gái trẻ tóc dài.")
      expect(scene.prompt).toContain("Setting: Quán cafe phong cách vintage ấm cúng.")
      expect(scene.prompt).toContain('Dialogue in Vietnamese, spoken clearly: Linh says "Hồ đẹp quá!" from 0s to 3s.')
      expect(scene.prompt).toContain("Style: Anime hoạ nước.")
      expect(scene.prompt).toContain("Horizontal 16:9 frame.")
      expect(scene.prompt).toContain("Requirement: create a 10-second VIDEO with motion and sound, not a still image.")
    })
  })
})
