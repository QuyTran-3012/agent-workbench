import { randomUUID } from "node:crypto"
import fs from "node:fs/promises"
import os from "node:os"
import path from "node:path"
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest"
import { prisma } from "@/server/db"
import { sceneFrames, totalFrames } from "../remotion/philosophy-timing"
import { assetPath } from "../storage"
import { computeAudioTextHash } from "./audio-hash"
import { getOrCreatePhiloSnapshot } from "./snapshot"

const enabled = Boolean(process.env.DATABASE_URL_TEST)
const prefix = `philo-snap-${randomUUID()}`

describe.skipIf(!enabled)("philosophy snapshot (isolated test database)", () => {
  let tmp: string
  const oldStorage = process.env.STUDIO_STORAGE_DIR

  beforeAll(async () => {
    if (new URL(process.env.DATABASE_URL!).pathname !== "/personal_workspace_test") {
      throw new Error("TEST_DATABASE_REQUIRED")
    }
    tmp = await fs.mkdtemp(path.join(os.tmpdir(), "philo-snap-"))
    process.env.STUDIO_STORAGE_DIR = tmp
  })

  afterEach(async () => {
    await prisma.user.deleteMany({ where: { email: { startsWith: prefix } } })
  })

  afterAll(async () => {
    process.env.STUDIO_STORAGE_DIR = oldStorage
    await fs.rm(tmp, { recursive: true, force: true })
    await prisma.$disconnect()
  })

  async function makeAsset(userId: string, kind: string) {
    const id = randomUUID()
    const file = assetPath(userId, id)
    await fs.mkdir(path.dirname(file), { recursive: true })
    await fs.writeFile(file, "x")
    await prisma.studioAsset.create({
      data: { id, userId, kind, mime: kind === "image" ? "image/png" : "audio/mpeg", size: 1 },
    })
    return id
  }

  async function setup(narrations = ["Một hai.", "Ba bốn."]) {
    const user = await prisma.user.create({
      data: { id: randomUUID(), email: `${prefix}-${randomUUID()}@example.test`, name: "U" },
    })
    const video = await prisma.studioVideo.create({
      data: {
        userId: user.id,
        index: 1,
        name: "v",
        pipeline: "philosophy",
        idea: "i",
        style: "",
        aspect: "9:16",
        language: "vi",
        voiceId: "v1",
        voiceSpeed: 1,
      },
    })
    const scenes = []
    for (const [i, narration] of narrations.entries()) {
      scenes.push(
        await prisma.studioScene.create({
          data: {
            videoId: video.id,
            position: i + 1,
            action: "",
            characterIds: [],
            dialogue: [],
            narration,
            quotes: [],
            motion: { zoom: [1, 1.1], pan: "left", tick: false },
            imageAssetId: await makeAsset(user.id, "image"),
            audioAssetId: await makeAsset(user.id, "audio"),
            audioDurationMs: 4000,
            audioCues: [{ start: 0, end: 4, text: narration }],
            audioTextHash: computeAudioTextHash({
              engine: "vieneu",
              voiceId: "v1",
              speed: 1,
              narration,
            }),
          },
        })
      )
    }
    return { user, video, scenes }
  }

  const run = (userId: string, videoId: string) => getOrCreatePhiloSnapshot(prisma, userId, videoId)
  const code = (r: Awaited<ReturnType<typeof run>>) => (r.ok ? null : r.error.code)

  it("NO_SCENES", async () => {
    const { user, video } = await setup([])
    expect(code(await run(user.id, video.id))).toBe("NO_SCENES")
  })

  it("SCENE_MISSING_IMAGE", async () => {
    const { user, video, scenes } = await setup()
    await prisma.studioScene.update({ where: { id: scenes[0].id }, data: { imageAssetId: null } })
    expect(code(await run(user.id, video.id))).toBe("SCENE_MISSING_IMAGE")
  })

  it("SCENE_MISSING_AUDIO", async () => {
    const { user, video, scenes } = await setup()
    await prisma.studioScene.update({ where: { id: scenes[1].id }, data: { audioAssetId: null } })
    expect(code(await run(user.id, video.id))).toBe("SCENE_MISSING_AUDIO")
  })

  it("STALE_IMAGE after visual changes while image prompt keeps its historical value", async () => {
    const { user, video, scenes } = await setup()
    await prisma.studioScene.update({ where: { id: scenes[0].id }, data: { imageStyleKey: "", imagePrompt: "original visual", visual: "new visual" } })
    expect(code(await run(user.id, video.id))).toBe("STALE_IMAGE")
    expect((await prisma.studioScene.findUniqueOrThrow({ where: { id: scenes[0].id } })).imagePrompt).toBe("original visual")
  })

  it("STALE_AUDIO after narration edit", async () => {
    const { user, video, scenes } = await setup()
    await prisma.studioScene.update({ where: { id: scenes[0].id }, data: { narration: "Khác." } })
    const r = await run(user.id, video.id)
    expect(code(r)).toBe("STALE_AUDIO")
  })

  it("CUES_TEXT_MISMATCH", async () => {
    const { user, video, scenes } = await setup()
    await prisma.studioScene.update({
      where: { id: scenes[0].id },
      data: { audioCues: [{ start: 0, end: 4, text: "Sai chữ." }] },
    })
    expect(code(await run(user.id, video.id))).toBe("CUES_TEXT_MISMATCH")
  })

  it("QUOTE_NOT_IN_NARRATION", async () => {
    const { user, video, scenes } = await setup()
    await prisma.studioScene.update({
      where: { id: scenes[0].id },
      data: { quotes: [{ text: "Không có trong lời", status: "composed" }] },
    })
    expect(code(await run(user.id, video.id))).toBe("QUOTE_NOT_IN_NARRATION")
  })

  it("ASSET_FILE_NOT_FOUND when image file is deleted", async () => {
    const { user, video, scenes } = await setup()
    await fs.rm(assetPath(user.id, scenes[0].imageAssetId!))
    expect(code(await run(user.id, video.id))).toBe("ASSET_FILE_NOT_FOUND")
  })

  it("creates, reuses, and versions up on motion change; manifest has no absolute paths", async () => {
    const { user, video, scenes } = await setup()
    const a = await run(user.id, video.id)
    if (!a.ok) throw new Error(a.error.code)
    expect(a.createdNew).toBe(true)
    expect(a.snapshot.totalFrames).toBe(
      totalFrames([sceneFrames(4000, 15), sceneFrames(4000, 15)])
    )
    const text = JSON.stringify(a.snapshot.manifest)
    expect(text).not.toContain("D:\\")
    expect(text).not.toMatch(/"\//)
    expect(JSON.parse(text).pipeline).toBe("philosophy")

    const b = await run(user.id, video.id)
    if (!b.ok) throw new Error(b.error.code)
    expect(b.createdNew).toBe(false)
    expect(b.snapshot.id).toBe(a.snapshot.id)

    await prisma.studioScene.update({
      where: { id: scenes[0].id },
      data: { motion: { zoom: [1, 1.05], pan: "right", tick: true } },
    })
    const c = await run(user.id, video.id)
    if (!c.ok) throw new Error(c.error.code)
    expect(c.createdNew).toBe(true)
    expect(c.snapshot.version).toBe(a.snapshot.version + 1)
  })

  it("omits default transitions from the manifest (legacy shape), ignores bogus scene transition, and versions on custom transition", async () => {
    const { user, video, scenes } = await setup()
    const a = await run(user.id, video.id)
    if (!a.ok) throw new Error(a.error.code)
    const m0 = a.snapshot.manifest as Record<string, unknown>
    const s0 = m0.scenes as Array<Record<string, unknown>>
    expect("transition" in m0).toBe(false)
    expect(s0.every((s) => !("transition" in s))).toBe(true)

    await prisma.studioScene.update({ where: { id: scenes[1].id }, data: { transition: "bogus" } })
    const bogusRes = await run(user.id, video.id)
    if (!bogusRes.ok) throw new Error(bogusRes.error.code)
    expect(bogusRes.createdNew).toBe(false)
    expect(bogusRes.snapshot.snapshotHash).toBe(a.snapshot.snapshotHash)
    const bm = bogusRes.snapshot.manifest as Record<string, unknown>
    expect("transition" in bm).toBe(false)
    expect((bm.scenes as Array<Record<string, unknown>>).every((s) => !("transition" in s))).toBe(true)

    await prisma.studioVideo.update({ where: { id: video.id }, data: { transition: "slide" } })
    const b = await run(user.id, video.id)
    if (!b.ok) throw new Error(b.error.code)
    expect(b.createdNew).toBe(true)
    expect(b.snapshot.snapshotHash).not.toBe(a.snapshot.snapshotHash)
    expect((b.snapshot.manifest as { transition?: string }).transition).toBe("slide")

    await prisma.studioScene.update({ where: { id: scenes[1].id }, data: { transition: "iris" } })
    const c = await run(user.id, video.id)
    if (!c.ok) throw new Error(c.error.code)
    expect(c.createdNew).toBe(true)
    expect(c.snapshot.snapshotHash).not.toBe(b.snapshot.snapshotHash)
    const cManifest = c.snapshot.manifest as { transition?: string; scenes: Array<{ transition?: string }> }
    expect(cManifest.transition).toBe("slide")
    expect("transition" in cManifest.scenes[0]).toBe(false)
    expect(cManifest.scenes[1].transition).toBe("iris")
  })
})
