import { randomUUID } from "node:crypto"
import fs from "node:fs/promises"
import os from "node:os"
import path from "node:path"
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest"
import { prisma } from "@/server/db"
import { assetPath } from "../storage"

const mocks = vi.hoisted(() => ({ getStudioUser: vi.fn(), revalidatePath: vi.fn() }))
vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidatePath }))
vi.mock("@/modules/studio/access", () => ({ getStudioUser: mocks.getStudioUser }))

import {
  addPhiloSceneAction,
  deletePhiloSceneAction,
  removeMusicAction,
  restoreSceneImageAction,
  setPhiloVoiceAction,
  setSceneTransitionAction,
  setVideoLayoutAction,
  setVideoTransitionAction,
  reorderPhiloScenesAction,
  updatePhiloSceneAction,
  uploadMusicAction,
  uploadSceneImageAction,
} from "./media-actions"

const enabled = Boolean(process.env.DATABASE_URL_TEST)
const prefix = `philo-media-${randomUUID()}`
const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]
const MP3 = [0x49, 0x44, 0x33, 0x04, 0x00, 0x00]

const form = (bytes: Uint8Array | number[], name = "f.bin") => {
  const fd = new FormData()
  fd.set("file", new File([new Uint8Array(bytes)], name))
  return fd
}

describe.skipIf(!enabled)("philosophy media actions (isolated test database)", () => {
  let tmp: string
  const oldStorage = process.env.STUDIO_STORAGE_DIR

  beforeAll(async () => {
    if (new URL(process.env.DATABASE_URL!).pathname !== "/personal_workspace_test") {
      throw new Error("TEST_DATABASE_REQUIRED")
    }
    tmp = await fs.mkdtemp(path.join(os.tmpdir(), "philo-media-"))
    process.env.STUDIO_STORAGE_DIR = tmp
  })
  beforeEach(() => mocks.getStudioUser.mockReset())
  afterEach(async () => {
    await prisma.user.deleteMany({ where: { email: { startsWith: prefix } } })
    await prisma.studioVoice.deleteMany({ where: { id: { startsWith: prefix } } })
  })
  afterAll(async () => {
    process.env.STUDIO_STORAGE_DIR = oldStorage
    await fs.rm(tmp, { recursive: true, force: true })
    await prisma.$disconnect()
  })

  async function setup(pipeline = "philosophy", sceneCount = 3) {
    const user = await prisma.user.create({
      data: { id: randomUUID(), email: `${prefix}-${randomUUID()}@example.test`, name: "U" },
    })
    mocks.getStudioUser.mockResolvedValue(user)
    const video = await prisma.studioVideo.create({
      data: {
        userId: user.id, index: 1, name: "v", pipeline, idea: "i", style: "",
        aspect: "9:16", language: "vi", status: "awaiting_review",
      },
    })
    const scenes = []
    for (let i = 0; i < sceneCount; i++) {
      scenes.push(
        await prisma.studioScene.create({
          data: { videoId: video.id, position: i, action: "", characterIds: [], dialogue: [], narration: `n${i}` },
        })
      )
    }
    return { user, video, scenes }
  }

  async function makeAsset(userId: string, kind: "image" | "audio") {
    const id = randomUUID()
    const file = assetPath(userId, id)
    await fs.mkdir(path.dirname(file), { recursive: true })
    await fs.writeFile(file, "x")
    await prisma.studioAsset.create({ data: { id, userId, kind, mime: "x/y", size: 1 } })
    return id
  }
  const exists = (userId: string, id: string) =>
    fs.access(assetPath(userId, id)).then(() => true, () => false)

  it("rejects a music file over 20 MB with FILE_TOO_LARGE and stores nothing", async () => {
    const { video, user } = await setup()
    const big = new Uint8Array(20 * 1024 * 1024 + 1)
    big.set(MP3)
    expect(await uploadMusicAction(video.id, form(big))).toEqual({ ok: false, code: "FILE_TOO_LARGE" })
    expect(await prisma.studioAsset.count({ where: { userId: user.id } })).toBe(0)
  })

  it("rejects a PNG renamed .mp3", async () => {
    const { video, user } = await setup()
    expect(await uploadMusicAction(video.id, form(PNG, "a.mp3"))).toEqual({ ok: false, code: "INVALID_AUDIO" })
    expect(await prisma.studioAsset.count({ where: { userId: user.id } })).toBe(0)
  })

  it("replaces and removes music, deleting the old asset", async () => {
    const { video, user } = await setup()
    expect((await uploadMusicAction(video.id, form(MP3))).ok).toBe(true)
    const first = (await prisma.studioVideo.findUniqueOrThrow({ where: { id: video.id } })).musicAssetId!
    expect((await uploadMusicAction(video.id, form(MP3))).ok).toBe(true)
    const second = (await prisma.studioVideo.findUniqueOrThrow({ where: { id: video.id } })).musicAssetId!
    expect(second).not.toBe(first)
    expect(await exists(user.id, first)).toBe(false)
    expect(await prisma.studioAsset.count({ where: { id: first } })).toBe(0)
    expect(await removeMusicAction(video.id)).toEqual({ ok: true })
    expect(await exists(user.id, second)).toBe(false)
    expect((await prisma.studioVideo.findUniqueOrThrow({ where: { id: video.id } })).musicAssetId).toBeNull()
  })

  it("keeps the replaced scene image in history and can restore it", async () => {
    const { video, scenes, user } = await setup()
    expect((await uploadSceneImageAction(video.id, scenes[0].id, form(PNG))).ok).toBe(true)
    const a = (await prisma.studioScene.findUniqueOrThrow({ where: { id: scenes[0].id } })).imageAssetId!
    await prisma.studioScene.update({ where: { id: scenes[0].id }, data: { imagePrompt: "original AI request", imageStyleKey: "", visual: "current visual" } })
    expect((await uploadSceneImageAction(video.id, scenes[0].id, form(PNG))).ok).toBe(true)
    const b = (await prisma.studioScene.findUniqueOrThrow({ where: { id: scenes[0].id } })).imageAssetId!
    expect(await exists(user.id, a)).toBe(true)
    const hist = await prisma.studioSceneImage.findMany({ where: { sceneId: scenes[0].id } })
    expect(hist.map((h) => h.assetId)).toEqual([a])
    expect(hist[0].prompt).toBe("original AI request")
    expect((await prisma.studioScene.findUniqueOrThrow({ where: { id: scenes[0].id } })).imagePrompt).toBeNull()

    expect((await restoreSceneImageAction(video.id, scenes[0].id, hist[0].id)).ok).toBe(true)
    const now = await prisma.studioScene.findUniqueOrThrow({ where: { id: scenes[0].id } })
    expect(now.imageAssetId).toBe(a)
    expect(now.imagePrompt).toBe("original AI request")
    expect(now.visual).toBe("current visual")
    const after = await prisma.studioSceneImage.findMany({ where: { sceneId: scenes[0].id } })
    expect(after.map((h) => h.assetId)).toEqual([b])
    expect(after[0].prompt).toBeNull()
    expect(await exists(user.id, b)).toBe(true)
  })

  it("returns WRONG_PIPELINE on a Muse video", async () => {
    const { video, scenes } = await setup("ai_muse")
    expect(await uploadSceneImageAction(video.id, scenes[0].id, form(PNG))).toEqual({
      ok: false,
      code: "WRONG_PIPELINE",
    })
  })

  it("hides another user's video as NOT_FOUND", async () => {
    const { video, scenes } = await setup()
    mocks.getStudioUser.mockResolvedValue(
      await prisma.user.create({
        data: { id: randomUUID(), email: `${prefix}-${randomUUID()}@example.test`, name: "O" },
      })
    )
    expect(await uploadSceneImageAction(video.id, scenes[0].id, form(PNG))).toEqual({
      ok: false,
      code: "NOT_FOUND",
    })
  })

  it("deleting a scene removes its image and audio and renumbers the rest", async () => {
    const { video, scenes, user } = await setup()
    const img = await makeAsset(user.id, "image")
    const aud = await makeAsset(user.id, "audio")
    await prisma.studioScene.update({
      where: { id: scenes[1].id },
      data: { imageAssetId: img, audioAssetId: aud },
    })
    expect(await deletePhiloSceneAction(video.id, scenes[1].id)).toEqual({ ok: true })
    expect(await exists(user.id, img)).toBe(false)
    expect(await exists(user.id, aud)).toBe(false)
    expect(await prisma.studioAsset.count({ where: { id: { in: [img, aud] } } })).toBe(0)
    const rest = await prisma.studioScene.findMany({ where: { videoId: video.id }, orderBy: { position: "asc" } })
    expect(rest.map((s) => s.position)).toEqual([0, 1])
    expect(rest.map((s) => s.id)).toEqual([scenes[0].id, scenes[2].id])
  })

  it("adds, reorders and updates scenes; rejects an unverified 'verified' quote", async () => {
    const { video, scenes } = await setup()
    const added = await addPhiloSceneAction(video.id, 0)
    if (!added.ok || !("sceneId" in added)) throw new Error("expected sceneId")
    let list = await prisma.studioScene.findMany({ where: { videoId: video.id }, orderBy: { position: "asc" } })
    expect(list.map((s) => s.id)).toEqual([scenes[0].id, added.sceneId, scenes[1].id, scenes[2].id])

    const reversed = [...list].reverse().map((s) => s.id)
    expect(await reorderPhiloScenesAction(video.id, reversed)).toEqual({ ok: true })
    expect(await reorderPhiloScenesAction(video.id, [scenes[0].id])).toEqual({ ok: false, code: "INVALID" })
    list = await prisma.studioScene.findMany({ where: { videoId: video.id }, orderBy: { position: "asc" } })
    expect(list.map((s) => s.id)).toEqual(reversed)

    expect(await updatePhiloSceneAction(video.id, scenes[0].id, { narration: "mới", tailFrames: 20 })).toEqual({ ok: true })
    expect((await prisma.studioScene.findUniqueOrThrow({ where: { id: scenes[0].id } })).narration).toBe("mới")
    expect(
      await updatePhiloSceneAction(video.id, scenes[0].id, {
        quotes: [{ text: "q", status: "verified" }],
      })
    ).toEqual({ ok: false, code: "INVALID" })
  })

  it("requires both voice and engine toggles for new selections while retaining the video's existing voice", async () => {
    const { video, user } = await setup()
    const oldVoice = `${prefix}-old`
    const nextVoice = `${prefix}-next`
    await prisma.studioVoice.createMany({ data: [oldVoice, nextVoice].map((id) => ({ id, name: id, gender: "male", language: "vi", engine: "vieneu" })) })
    await prisma.studioVideo.update({ where: { id: video.id }, data: { voiceId: oldVoice } })
    expect(await setPhiloVoiceAction(video.id, nextVoice)).toEqual({ ok: false, code: "INVALID" })
    await prisma.studioVoicePreference.create({ data: { userId: user.id, enabledVoiceIds: [nextVoice], enabledVoiceEngines: [] } })
    expect(await setPhiloVoiceAction(video.id, nextVoice)).toEqual({ ok: false, code: "INVALID" })
    expect(await setPhiloVoiceAction(video.id, oldVoice, 0.95)).toEqual({ ok: true })
    await prisma.studioVoicePreference.update({ where: { userId: user.id }, data: { enabledVoiceEngines: ["vieneu"] } })
    expect(await setPhiloVoiceAction(video.id, nextVoice)).toEqual({ ok: true })
  })

  it("refuses edits while a job is queued", async () => {
    const { video, scenes, user } = await setup()
    await prisma.studioJob.create({
      data: { userId: user.id, videoId: video.id, type: "philo_script", lane: "ai", status: "queued" },
    })
    expect(await updatePhiloSceneAction(video.id, scenes[0].id, { name: "x" })).toEqual({ ok: false, code: "BUSY" })
  })

  it("updates video and scene transitions and validates ids, ownership and lock", async () => {
    const { video, scenes, user } = await setup()

    expect(await setVideoTransitionAction(video.id, "slide")).toEqual({ ok: true })
    expect((await prisma.studioVideo.findUniqueOrThrow({ where: { id: video.id } })).transition).toBe("slide")

    for (const bad of ["bogus", "", "../x"]) {
      expect(await setVideoTransitionAction(video.id, bad)).toEqual({ ok: false, code: "INVALID" })
    }
    expect((await prisma.studioVideo.findUniqueOrThrow({ where: { id: video.id } })).transition).toBe("slide")

    expect(await setSceneTransitionAction(video.id, scenes[1].id, "iris")).toEqual({ ok: true })
    expect((await prisma.studioScene.findUniqueOrThrow({ where: { id: scenes[1].id } })).transition).toBe("iris")

    for (const bad of ["bogus", "", "../x"]) {
      expect(await setSceneTransitionAction(video.id, scenes[1].id, bad)).toEqual({ ok: false, code: "INVALID" })
    }
    expect((await prisma.studioScene.findUniqueOrThrow({ where: { id: scenes[1].id } })).transition).toBe("iris")

    expect(await setSceneTransitionAction(video.id, scenes[1].id, null)).toEqual({ ok: true })
    expect((await prisma.studioScene.findUniqueOrThrow({ where: { id: scenes[1].id } })).transition).toBeNull()

    const otherVideo = await prisma.studioVideo.create({
      data: {
        userId: user.id, index: 2, name: "other", pipeline: "philosophy", idea: "i", style: "",
        aspect: "9:16", language: "vi", status: "awaiting_review",
      },
    })
    const otherScene = await prisma.studioScene.create({
      data: {
        videoId: otherVideo.id, position: 0, action: "", characterIds: [], dialogue: [],
        narration: "other", transition: "wipe",
      },
    })
    expect(await setSceneTransitionAction(video.id, otherScene.id, "iris")).toEqual({ ok: false, code: "NOT_FOUND" })
    expect((await prisma.studioScene.findUniqueOrThrow({ where: { id: otherScene.id } })).transition).toBe("wipe")

    await prisma.studioJob.create({
      data: { userId: user.id, videoId: video.id, type: "philo_script", lane: "ai", status: "queued" },
    })
    const layoutRes = await setVideoLayoutAction(video.id, "framed")
    expect(layoutRes).toEqual({ ok: false, code: "BUSY" })
    expect(await setVideoTransitionAction(video.id, "fade")).toEqual(layoutRes)
    expect(await setSceneTransitionAction(video.id, scenes[1].id, "iris")).toEqual(layoutRes)
    expect((await prisma.studioVideo.findUniqueOrThrow({ where: { id: video.id } })).transition).toBe("slide")
    expect((await prisma.studioScene.findUniqueOrThrow({ where: { id: scenes[1].id } })).transition).toBeNull()
  })
})
