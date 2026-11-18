import { beforeEach, describe, expect, it, vi } from "vitest"

const creds = vi.hoisted(() => vi.fn())
const saveImage = vi.hoisted(() => vi.fn())
vi.mock("../../api-keys/api-keys-repo", () => ({ getSelectedImageAiCredentials: creds }))
vi.mock("../assets", () => ({ saveImageAsset: saveImage, deleteAssetFileAndRecord: vi.fn() }))

import { runPhiloImageJob } from "./image-job"

const png = Buffer.from([0x89, 0x50, 0x4e, 0x47]).toString("base64")
const okFetch = (async () => new Response(JSON.stringify({ data: [{ b64_json: png }] }))) as unknown as typeof fetch
const badFetch = (async () => new Response("{}", { status: 401 })) as unknown as typeof fetch

function makeCtx(scenes: Array<{ id: string; position: number; visual: string; imageAssetId?: string | null }>, outroAssetId: string | null = null, outroEnabled = true, layout = "fullbleed") {
  const update = vi.fn(async () => ({ count: 1 }))
  const videoUpdate = vi.fn(async () => ({ count: 1 }))
  const db = {
    studioVideo: { findFirst: vi.fn(async () => ({ id: "v1", aspect: "9:16", styleId: null, layout, outroAssetId, outroEnabled })), updateMany: videoUpdate },
    studioStylePreset: { findMany: vi.fn(async () => []) },
    studioScene: {
      findMany: vi.fn(async () => scenes),
      findUnique: vi.fn(async () => ({ imageAssetId: null })),
      updateMany: update,
    },
  }
  ;(db as Record<string, unknown>).$transaction = async (fn: (tx: unknown) => unknown) => fn(db)
  const log = vi.fn(async () => {})
  const ctx = {
    db: db as never,
    job: { id: "j1", userId: "u1", videoId: "v1", sceneIds: scenes.map((s) => s.id) },
    log,
    cancelled: async () => false,
    heartbeat: async () => {},
  }
  return { ctx, update, videoUpdate }
}

describe("runPhiloImageJob", () => {
  beforeEach(() => {
    creds.mockResolvedValue({ baseUrl: "https://x.test/v1", model: "gpt-image-1", apiKey: "k" })
    saveImage.mockResolvedValue({ ok: true, assetId: "a1" })
  })

  it("generates and saves an image per scene with a visual", async () => {
    const { ctx, update } = makeCtx([
      { id: "s1", position: 0, visual: "a quiet teahouse" },
      { id: "s2", position: 1, visual: "  " },
    ])
    const res = await runPhiloImageJob(ctx, okFetch)
    expect(res).toEqual({ done: 1, failed: 1 })
    expect(update).toHaveBeenCalledTimes(1)
  })

  it("creates the default outro image once, and not when the video already has one", async () => {
    const first = makeCtx([{ id: "s1", position: 0, visual: "x" }])
    await runPhiloImageJob(first.ctx, okFetch)
    expect(first.videoUpdate).toHaveBeenCalledWith(expect.objectContaining({ data: { outroAssetId: "a1" } }))
    const second = makeCtx([{ id: "s1", position: 0, visual: "x" }], "old")
    await runPhiloImageJob(second.ctx, okFetch)
    expect(second.videoUpdate).not.toHaveBeenCalledWith(expect.objectContaining({ data: { outroAssetId: expect.anything() } }))
  })

  it("outro image uses the layout frame ratio", async () => {
    const bodies: string[] = []
    const spy = (async (_u: unknown, init?: RequestInit) => {
      bodies.push(String(init?.body))
      return new Response(JSON.stringify({ data: [{ b64_json: png }] }))
    }) as unknown as typeof fetch
    const m = makeCtx([{ id: "s1", position: 0, visual: "x" }], null, true, "framed")
    await runPhiloImageJob(m.ctx, spy)
    const outro = bodies.find((b) => b.includes("brand closing"))
    expect(outro).toContain("central 45:64 area")
  })

  it("skips the outro when disabled", async () => {
    const m = makeCtx([{ id: "s1", position: 0, visual: "x" }], null, false)
    await runPhiloImageJob(m.ctx, okFetch)
    expect(m.videoUpdate).not.toHaveBeenCalledWith(expect.objectContaining({ data: { outroAssetId: expect.anything() } }))
  })

  it("fails the job with the first code when every scene fails", async () => {
    const { ctx } = makeCtx([{ id: "s1", position: 0, visual: "x" }])
    await expect(runPhiloImageJob(ctx, badFetch)).rejects.toMatchObject({ code: "IMAGE_HTTP_401" })
  })
  it("saves exactly the prompt passed to the successful image request", async () => {
    const { ctx, update } = makeCtx([{ id: "s1", position: 0, visual: "a quiet teahouse" }], null, false, "framed")
    let sent = ""
    await runPhiloImageJob(ctx, (async (_url, init) => {
      sent = JSON.parse(String(init?.body)).prompt
      return new Response(JSON.stringify({ data: [{ b64_json: png }] }))
    }) as typeof fetch)
    expect(update).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ imagePrompt: sent }) }))
    expect(sent).toContain("central 45:64 area")
  })

  it("throws NO_IMAGE_MODEL when no image model is configured", async () => {
    creds.mockResolvedValue(null)
    const { ctx } = makeCtx([{ id: "s1", position: 0, visual: "x" }])
    await expect(runPhiloImageJob(ctx, okFetch)).rejects.toMatchObject({ code: "NO_IMAGE_MODEL" })
  })
})
