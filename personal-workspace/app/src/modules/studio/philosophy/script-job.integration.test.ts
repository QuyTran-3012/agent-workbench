import { randomUUID } from "node:crypto"
import fs from "node:fs/promises"
import os from "node:os"
import path from "node:path"
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest"
import { prisma } from "@/server/db"
import { assetPath } from "../storage"
import type { ScriptJobContext } from "../script-job"
import { runPhiloScriptJob } from "./script-job"

vi.mock("../ai-settings", () => ({
  getAiCredentials: vi.fn(async () => ({
    baseUrl: "https://ai.example.test/v1",
    model: "m",
    apiKey: "sk-test",
  })),
}))

const enabled = Boolean(process.env.DATABASE_URL_TEST)
const prefix = `philo-job-${randomUUID()}`

const scene = (i: number, narration = `Lời đọc số ${i}.`) => ({
  name: `Cảnh ${i}`,
  narration,
  visual: `Ảnh ${i}`,
  quotes: [],
  motion: { zoom: [1, 1.1], pan: "left", tick: false },
})
const tiktok = {
  opening: "Mở.",
  body: ["Một.", "Hai."],
  takeaway: "Ý.",
  question: "Sao?",
  hashtags: ["#Mot", "#Hai", "#Ba", "#Bon"],
}
const aiScript = (narrations: string[]) => ({
  title: "Tiêu đề?",
  scenes: narrations.map((n, i) => scene(i + 1, n)),
  tiktok,
})
const fakeFetch = (...bodies: unknown[]) => {
  const queue = [...bodies]
  return vi.fn(async () => ({
    ok: true,
    status: 200,
    json: async () => ({
      choices: [{ message: { content: JSON.stringify(queue.shift()) } }],
    }),
  })) as unknown as typeof fetch
}

describe.skipIf(!enabled)("runPhiloScriptJob (isolated test database)", () => {
  let tmp: string
  const oldStorage = process.env.STUDIO_STORAGE_DIR

  beforeAll(async () => {
    if (new URL(process.env.DATABASE_URL!).pathname !== "/personal_workspace_test") {
      throw new Error("TEST_DATABASE_REQUIRED")
    }
    tmp = await fs.mkdtemp(path.join(os.tmpdir(), "philo-job-"))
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

  async function setup(opts: { idea?: string; sourceKind?: string; prompt?: string } = {}) {
    const user = await prisma.user.create({
      data: { id: randomUUID(), email: `${prefix}-${randomUUID()}@example.test`, name: "U" },
    })
    const token = randomUUID()
    const video = await prisma.studioVideo.create({
      data: {
        userId: user.id,
        index: 1,
        name: "v",
        pipeline: "philosophy",
        idea: opts.idea ?? "ý tưởng",
        style: "",
        aspect: "9:16",
        language: "vi",
        sourceKind: opts.sourceKind ?? "idea",
        status: "writing_script",
        executionToken: token,
      },
    })
    const job = await prisma.studioJob.create({
      data: {
        userId: user.id,
        videoId: video.id,
        type: "philo_script",
        lane: "ai",
        status: "running",
        executionToken: token,
      },
    })
    const ctx: ScriptJobContext = {
      db: prisma,
      job: { id: job.id, userId: user.id, videoId: video.id, payload: opts.prompt ? { prompt: opts.prompt } : undefined },
      executionToken: token,
      log: async () => {},
      cancelled: async () => false,
    }
    return { user, video, ctx }
  }

  async function makeAsset(userId: string, kind: "image" | "audio") {
    const id = randomUUID()
    const file = assetPath(userId, id)
    await fs.mkdir(path.dirname(file), { recursive: true })
    await fs.writeFile(file, "x")
    await prisma.studioAsset.create({
      data: { id, userId, kind, mime: kind === "image" ? "image/png" : "audio/mpeg", size: 1 },
    })
    return { id, file }
  }

  const exists = (f: string) =>
    fs.access(f).then(
      () => true,
      () => false
    )

  it("tạo cảnh cho video chưa có cảnh", async () => {
    const { video, ctx } = await setup()
    const out = await runPhiloScriptJob(ctx, fakeFetch(aiScript(["A.", "B.", "C.", "D."])))
    expect(out.sceneCount).toBe(4)
    const scenes = await prisma.studioScene.findMany({
      where: { videoId: video.id },
      orderBy: { position: "asc" },
    })
    expect(scenes.map((s) => s.position)).toEqual([0, 1, 2, 3])
    expect(scenes[0]).toMatchObject({
      narration: "A.",
      visual: "Ảnh 1",
      name: "Cảnh 1",
      tailFrames: null,
      motion: { zoom: [1, 1.1], pan: "left", tick: false },
      quotes: [],
    })
    const v = await prisma.studioVideo.findUniqueOrThrow({ where: { id: video.id } })
    expect(v.status).toBe("editing")
    expect((v.philoMeta as { title: string }).title).toBe("Tiêu đề?")
  })

  it("tạo lại ít cảnh hơn thì xóa asset của cảnh bỏ và audio, giữ ảnh cảnh còn lại", async () => {
    const { user, video, ctx } = await setup()
    const images: { id: string; file: string }[] = []
    const audios: { id: string; file: string }[] = []
    for (let p = 0; p < 6; p++) {
      const img = await makeAsset(user.id, "image")
      const aud = await makeAsset(user.id, "audio")
      images.push(img)
      audios.push(aud)
      await prisma.studioScene.create({
        data: {
          videoId: video.id,
          position: p,
          action: "a",
          dialogue: [],
          imageAssetId: img.id,
          audioAssetId: aud.id,
          audioDurationMs: 1000,
          audioCues: [],
          audioTextHash: "h",
        },
      })
    }
    await runPhiloScriptJob(ctx, fakeFetch(aiScript(["A.", "B.", "C.", "D."])))

    const scenes = await prisma.studioScene.findMany({
      where: { videoId: video.id },
      orderBy: { position: "asc" },
    })
    expect(scenes).toHaveLength(4)
    scenes.forEach((s, i) => {
      expect(s.imageAssetId).toBe(images[i].id)
      expect(s.audioAssetId).toBeNull()
      expect(s.audioCues).toBeNull()
      expect(s.audioTextHash).toBeNull()
    })
    const gone = [images[4], images[5], ...audios]
    const rows = await prisma.studioAsset.findMany({ where: { id: { in: gone.map((a) => a.id) } } })
    expect(rows).toHaveLength(0)
    for (const a of gone) expect(await exists(a.file)).toBe(false)
    for (const a of images.slice(0, 4)) expect(await exists(a.file)).toBe(true)
  })

  it("sourceKind script mà AI đổi chữ thì ném SCRIPT_TEXT_CHANGED, cảnh cũ giữ nguyên, video về draft", async () => {
    const { video, ctx } = await setup({ idea: "A. B. C. D.", sourceKind: "script" })
    await prisma.studioScene.create({
      data: { videoId: video.id, position: 0, action: "a", dialogue: [], narration: "cũ" },
    })
    await expect(
      runPhiloScriptJob(ctx, fakeFetch(aiScript(["A.", "B.", "C.", "X."])))
    ).rejects.toMatchObject({ code: "SCRIPT_TEXT_CHANGED" })
    const scenes = await prisma.studioScene.findMany({ where: { videoId: video.id } })
    expect(scenes).toHaveLength(1)
    expect(scenes[0].narration).toBe("cũ")
    const v = await prisma.studioVideo.findUniqueOrThrow({ where: { id: video.id } })
    expect(v.status).toBe("draft")
  })

  it("sourceKind script giữ đúng chữ thì thành công", async () => {
    const { ctx } = await setup({ idea: "A. B. C. D.", sourceKind: "script" })
    const out = await runPhiloScriptJob(ctx, fakeFetch(aiScript(["A.", "B.", "C.", "D."])))
    expect(out.sceneCount).toBe(4)
  })

  it("lần 1 trả verified không hợp lệ, lần 2 hợp lệ thì attempts = 2 và gửi kèm lỗi zod", async () => {
    const { ctx } = await setup()
    const bad = aiScript(["A.", "B.", "C.", "D."])
    ;(bad.scenes[0].quotes as unknown[]) = [{ text: "q", status: "verified" }]
    const f = fakeFetch(bad, aiScript(["A.", "B.", "C.", "D."]))
    const out = await runPhiloScriptJob(ctx, f)
    expect(out.attempts).toBe(2)
    const second = JSON.parse((f as unknown as ReturnType<typeof vi.fn>).mock.calls[1][1].body)
    const last = second.messages.at(-1).content as string
    expect(last).toContain("Lỗi")
    expect(last).toContain("verified")
  })

  it("payload.prompt được tách lại thành system + user", async () => {
    const { ctx } = await setup({ prompt: "SYS\n\n---\n\nUSER" })
    const f = fakeFetch(aiScript(["A.", "B.", "C.", "D."]))
    await runPhiloScriptJob(ctx, f)
    const body = JSON.parse((f as unknown as ReturnType<typeof vi.fn>).mock.calls[0][1].body)
    expect(body.messages[0]).toEqual({ role: "system", content: "SYS" })
    expect(body.messages[1]).toEqual({ role: "user", content: "USER" })
  })
})
