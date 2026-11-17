import { randomUUID } from "node:crypto"
import fs from "node:fs/promises"
import os from "node:os"
import path from "node:path"
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest"
import { prisma } from "@/server/db"
import { isSceneAudioFresh } from "./audio-hash"
import { runPhiloTtsJob } from "./tts-job"

const enabled = Boolean(process.env.DATABASE_URL_TEST)
const prefix = `philo-tts-${randomUUID()}`
const MP3_B64 = Buffer.from([0x49, 0x44, 0x33, 0x04, 0x00, 0x00, 0x01]).toString("base64")

function citFetch(opts: { fail?: boolean; cueText?: (body: { text: string }) => string } = {}) {
  return (async (_url: unknown, init?: RequestInit) => {
    if (opts.fail) throw new TypeError("fetch failed")
    const body = JSON.parse(String(init?.body)) as { text: string }
    const text = opts.cueText ? opts.cueText(body) : body.text
    return new Response(
      JSON.stringify({
        audio_base64: MP3_B64,
        format: "mp3",
        duration_seconds: 1.5,
        cues: [{ start: 0, end: 1.5, text }],
      }),
      { status: 200 }
    )
  }) as unknown as typeof fetch
}

describe.skipIf(!enabled)("philosophy TTS job (isolated test database)", () => {
  let tmp: string
  const oldStorage = process.env.STUDIO_STORAGE_DIR

  beforeAll(async () => {
    if (new URL(process.env.DATABASE_URL!).pathname !== "/personal_workspace_test") {
      throw new Error("TEST_DATABASE_REQUIRED")
    }
    tmp = await fs.mkdtemp(path.join(os.tmpdir(), "philo-tts-"))
    process.env.STUDIO_STORAGE_DIR = tmp
  })
  afterEach(async () => {
    await prisma.user.deleteMany({ where: { email: { startsWith: prefix } } })
  })
  afterAll(async () => {
    if (oldStorage === undefined) delete process.env.STUDIO_STORAGE_DIR
        else process.env.STUDIO_STORAGE_DIR = oldStorage
    await fs.rm(tmp, { recursive: true, force: true })
    await prisma.$disconnect()
  })

  async function setup(voiceId: string | null = "voice-1") {
    const user = await prisma.user.create({
      data: { id: randomUUID(), email: `${prefix}-${randomUUID()}@example.test`, name: "U" },
    })
    const video = await prisma.studioVideo.create({
      data: {
        userId: user.id, index: 1, name: "v", pipeline: "philosophy", idea: "i", style: "",
        aspect: "9:16", language: "vi", status: "awaiting_review", voiceId, voiceSpeed: 1,
      },
    })
    const scenes = []
    for (let i = 0; i < 2; i++) {
      scenes.push(
        await prisma.studioScene.create({
          data: { videoId: video.id, position: i, action: "", characterIds: [], dialogue: [], narration: `Cau so ${i}.` },
        })
      )
    }
    const ctx = {
      db: prisma,
      job: { id: randomUUID(), userId: user.id, videoId: video.id, sceneIds: scenes.map((s) => s.id) },
      log: async () => {},
      cancelled: async () => false,
      heartbeat: async () => {},
    }
    return { user, video, scenes, ctx }
  }

  it("saves audio, cues and a fresh hash per scene", async () => {
    const { video, scenes, ctx } = await setup()
    const res = await runPhiloTtsJob(ctx, citFetch())
    expect(res).toEqual({ done: 2, failed: 0 })
    const rows = await prisma.studioScene.findMany({ where: { videoId: video.id }, orderBy: { position: "asc" } })
    for (const r of rows) {
      expect(r.audioAssetId).toBeTruthy()
      expect(r.audioDurationMs).toBe(1500)
      expect(isSceneAudioFresh(r, { voiceId: "voice-1", voiceSpeed: 1 })).toBe(true)
    }
    expect(rows).toHaveLength(scenes.length)
  })

  it("keeps old audio and rethrows CIT_UNAVAILABLE", async () => {
    const { video, ctx } = await setup()
    await runPhiloTtsJob(ctx, citFetch())
    const before = await prisma.studioScene.findMany({ where: { videoId: video.id }, orderBy: { position: "asc" } })
    await expect(runPhiloTtsJob(ctx, citFetch({ fail: true }))).rejects.toMatchObject({ code: "CIT_UNAVAILABLE" })
    const after = await prisma.studioScene.findMany({ where: { videoId: video.id }, orderBy: { position: "asc" } })
    expect(after.map((s) => s.audioAssetId)).toEqual(before.map((s) => s.audioAssetId))
  })

  it("counts a text-mismatch scene as failed and does not save audio", async () => {
    const { video, ctx } = await setup()
    const res = await runPhiloTtsJob(ctx, citFetch({ cueText: () => "khac hoan toan" }))
    expect(res).toEqual({ done: 0, failed: 2 })
    const rows = await prisma.studioScene.findMany({ where: { videoId: video.id } })
    expect(rows.every((r) => r.audioAssetId === null)).toBe(true)
  })

  it("fails with NO_VOICE when the video has no voice", async () => {
    const { ctx } = await setup(null)
    await expect(runPhiloTtsJob(ctx, citFetch())).rejects.toMatchObject({ code: "NO_VOICE" })
  })

  it("accepts ai_muse video when museVoiceMerge is true and reads dialogue text", async () => {
    const user = await prisma.user.create({
      data: { id: randomUUID(), email: `${prefix}-${randomUUID()}@example.test`, name: "U" },
    })
    const video = await prisma.studioVideo.create({
      data: {
        userId: user.id,
        index: 1,
        name: "muse-v",
        pipeline: "ai_muse",
        idea: "i",
        style: "",
        aspect: "16:9",
        language: "vi",
        status: "editing",
        museNoVoice: true,
        museVoiceMerge: true,
        voiceId: "voice-1",
        voiceSpeed: 1,
      },
    })
    const scene1 = await prisma.studioScene.create({
      data: {
        videoId: video.id,
        position: 0,
        action: "",
        characterIds: [],
        dialogue: [
          { speaker: "A", text: "Xin chào bạn.", start: 0, end: 1 },
          { speaker: "B", text: "Tôi là trợ lý AI.", start: 1, end: 2 },
        ],
        narration: "",
      },
    })
    const scene2 = await prisma.studioScene.create({
      data: {
        videoId: video.id,
        position: 1,
        action: "",
        characterIds: [],
        dialogue: [],
        narration: "",
      },
    })
    const ctx = {
      db: prisma,
      job: { id: randomUUID(), userId: user.id, videoId: video.id, sceneIds: [scene1.id, scene2.id] },
      log: async () => {},
      cancelled: async () => false,
      heartbeat: async () => {},
    }

    const res = await runPhiloTtsJob(ctx, citFetch())
    // scene1 thành công (done: 1), scene2 dialogue trống bị bỏ qua (failed: 1)
    expect(res).toEqual({ done: 1, failed: 1 })

    const s1 = await prisma.studioScene.findUnique({ where: { id: scene1.id } })
    expect(s1?.audioAssetId).toBeTruthy()
    expect(s1?.audioDurationMs).toBe(1500)
    expect(
      isSceneAudioFresh(
        { narration: "Xin chào bạn. Tôi là trợ lý AI.", audioAssetId: s1?.audioAssetId ?? null, audioTextHash: s1?.audioTextHash ?? null },
        { voiceId: "voice-1", voiceSpeed: 1 }
      )
    ).toBe(true)

    const s2 = await prisma.studioScene.findUnique({ where: { id: scene2.id } })
    expect(s2?.audioAssetId).toBeNull()
  })

  it("rejects ai_muse video when museVoiceMerge is false with VIDEO_NOT_FOUND", async () => {
    const user = await prisma.user.create({
      data: { id: randomUUID(), email: `${prefix}-${randomUUID()}@example.test`, name: "U" },
    })
    const video = await prisma.studioVideo.create({
      data: {
        userId: user.id,
        index: 1,
        name: "muse-no-merge",
        pipeline: "ai_muse",
        idea: "i",
        style: "",
        aspect: "16:9",
        language: "vi",
        status: "editing",
        museNoVoice: false,
        museVoiceMerge: false,
        voiceId: "voice-1",
        voiceSpeed: 1,
      },
    })
    const scene = await prisma.studioScene.create({
      data: {
        videoId: video.id,
        position: 0,
        action: "",
        characterIds: [],
        dialogue: [{ speaker: "A", text: "Thoại", start: 0, end: 1 }],
      },
    })
    const ctx = {
      db: prisma,
      job: { id: randomUUID(), userId: user.id, videoId: video.id, sceneIds: [scene.id] },
      log: async () => {},
      cancelled: async () => false,
      heartbeat: async () => {},
    }

    await expect(runPhiloTtsJob(ctx, citFetch())).rejects.toMatchObject({ code: "VIDEO_NOT_FOUND" })
  })
})
