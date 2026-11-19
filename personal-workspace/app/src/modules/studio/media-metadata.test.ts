import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { describe, expect, it, vi } from "vitest"

const getVideoMetadata = vi.fn(async () => ({ durationInSeconds: 5, width: 1920, height: 1080, fps: 30 }))
vi.mock("@remotion/renderer", () => ({ getVideoMetadata }))

const { readMediaMetadata } = await import("./media-metadata")

describe("readMediaMetadata cache", () => {
  it("probes once per unchanged file and again after the file changes", async () => {
    const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "meta-")), "clip.mp4")
    fs.writeFileSync(file, "a")
    await readMediaMetadata(file)
    await readMediaMetadata(file)
    expect(getVideoMetadata).toHaveBeenCalledTimes(1)

    fs.writeFileSync(file, "bb")
    await readMediaMetadata(file)
    expect(getVideoMetadata).toHaveBeenCalledTimes(2)
  })
})
