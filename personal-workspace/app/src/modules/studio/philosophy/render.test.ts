import fs from "node:fs/promises"
import os from "node:os"
import path from "node:path"
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest"

const meta = vi.hoisted(() => ({ getVideoMetadata: vi.fn() }))
vi.mock("@remotion/renderer", () => ({ getVideoMetadata: meta.getVideoMetadata }))

import { assetPath } from "../storage"
import { buildPhiloInputProps, startEphemeralAssetServer, verifyRenderedMp4 } from "./render"
import type { PhiloSnapshotManifest } from "./snapshot"

describe("philosophy render helpers", () => {
  let tmp: string
  const old = process.env.STUDIO_STORAGE_DIR
  let server: Awaited<ReturnType<typeof startEphemeralAssetServer>>

  beforeAll(async () => {
    tmp = await fs.mkdtemp(path.join(os.tmpdir(), "philo-render-"))
    process.env.STUDIO_STORAGE_DIR = tmp
    await fs.mkdir(path.dirname(assetPath("u1", "a1")), { recursive: true })
    await fs.writeFile(assetPath("u1", "a1"), Buffer.from("0123456789"))
    server = await startEphemeralAssetServer("u1", new Map([["a1", "image/png"]]))
  })
  afterAll(async () => {
    await server.close()
    if (old === undefined) delete process.env.STUDIO_STORAGE_DIR
    else process.env.STUDIO_STORAGE_DIR = old
    await fs.rm(tmp, { recursive: true, force: true })
  })

  it("serves listed assets, ranges, and rejects the rest", async () => {
    expect((await fetch(`${server.baseUrl}/assets/a1`)).status).toBe(200)
    const part = await fetch(`${server.baseUrl}/assets/a1`, { headers: { Range: "bytes=0-3" } })
    expect(part.status).toBe(206)
    expect(await part.text()).toBe("0123")
    expect((await fetch(`${server.baseUrl}/assets/other`)).status).toBe(404)
    const raw = await new Promise<number>((resolve) => {
      import("node:http").then(({ default: http }) =>
        http.get(`${server.baseUrl}/assets/../x`, (r) => resolve(r.statusCode ?? 0))
      )
    })
    expect(raw).toBe(404)
  })

  it("builds input props with asset URLs and null music", () => {
    const manifest = {
      musicAssetId: null,
      scenes: [
        {
          imageAssetId: "i1", audioAssetId: "s1", durationInFrames: 90, audioCues: [],
          quotes: [{ text: "q", status: "composed" }],
          motion: { zoom: [1, 1.1], pan: "left", tick: true },
        },
      ],
    } as unknown as PhiloSnapshotManifest
    const props = buildPhiloInputProps(manifest, "http://h", { tick: null, logo: null })
    expect(props.scenes[0].imageUrl).toBe("http://h/assets/i1")
    expect(props.scenes[0].audioUrl).toBe("http://h/assets/s1")
    expect(props.scenes[0].quotes).toEqual(["q"])
    expect(props.musicUrl).toBeNull()
  })

  it("resolves transitions from legacy and custom manifests", () => {
    const baseScene = (over: Record<string, unknown> = {}) => ({
      imageAssetId: "i1",
      audioAssetId: "s1",
      durationInFrames: 90,
      audioCues: [],
      quotes: [],
      motion: { zoom: [1, 1.1], pan: "none", tick: false },
      ...over,
    })

    const legacyManifest = {
      musicAssetId: null,
      scenes: [baseScene(), baseScene()],
    } as unknown as PhiloSnapshotManifest
    const legacyProps = buildPhiloInputProps(legacyManifest, "http://h", { tick: null, logo: null })
    expect(legacyProps.scenes.every((s) => s.transition === "fade")).toBe(true)

    const customManifest = {
      musicAssetId: null,
      transition: "slide",
      scenes: [baseScene(), baseScene({ transition: "iris" }), baseScene()],
    } as unknown as PhiloSnapshotManifest
    const customProps = buildPhiloInputProps(customManifest, "http://h", { tick: null, logo: null })
    expect(customProps.scenes.map((s) => s.transition)).toEqual(["slide", "iris", "slide"])
  })

  describe("verifyRenderedMp4", () => {
    const expected = { width: 1080, height: 1920, fps: 30, totalFrames: 300 }
    const ok = { width: 1080, height: 1920, audioCodec: "aac", durationInSeconds: 10 }
    it("accepts a match and a 1-frame drift", async () => {
      meta.getVideoMetadata.mockResolvedValue(ok)
      await expect(verifyRenderedMp4("f", expected)).resolves.toBeUndefined()
      meta.getVideoMetadata.mockResolvedValue({ ...ok, durationInSeconds: 301 / 30 })
      await expect(verifyRenderedMp4("f", expected)).resolves.toBeUndefined()
    })
    it.each([
      ["wrong size", { ...ok, width: 720, height: 1280 }],
      ["no audio", { ...ok, audioCodec: null }],
      ["2-frame drift", { ...ok, durationInSeconds: 302 / 30 }],
    ])("rejects %s", async (_n, m) => {
      meta.getVideoMetadata.mockResolvedValue(m)
      await expect(verifyRenderedMp4("f", expected)).rejects.toThrow("RENDER_OUTPUT_INVALID")
    })
  })
})
