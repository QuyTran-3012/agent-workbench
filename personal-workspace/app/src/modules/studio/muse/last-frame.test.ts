import fs from "node:fs/promises"
import os from "node:os"
import path from "node:path"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { extractLastFrame, resolveRemotionFfmpeg } from "./last-frame"

describe("resolveRemotionFfmpeg", () => {
  it("resolves the bundled ffmpeg binary for current platform", () => {
    const bin = resolveRemotionFfmpeg()
    expect(typeof bin).toBe("string")
    expect(bin.length).toBeGreaterThan(0)
    if (process.platform === "win32") {
      expect(bin.toLowerCase()).toContain("ffmpeg.exe")
    } else {
      expect(bin.toLowerCase()).toContain("ffmpeg")
    }
  })
})

describe("extractLastFrame", () => {
  let testDir: string

  beforeEach(async () => {
    testDir = await fs.mkdtemp(path.join(os.tmpdir(), "last-frame-test-"))
  })

  afterEach(async () => {
    await fs.rm(testDir, { recursive: true, force: true }).catch(() => {})
  })

  it("returns cached .last.jpg immediately if it exists and is newer than clip", async () => {
    const clipFile = path.join(testDir, "test.mp4")
    const lastJpg = `${clipFile}.last.jpg`

    const pastTime = new Date(Date.now() - 10_000)
    const futureTime = new Date(Date.now())

    await fs.writeFile(clipFile, "dummy-clip-data")
    await fs.utimes(clipFile, pastTime, pastTime)

    await fs.writeFile(lastJpg, "dummy-cached-frame")
    await fs.utimes(lastJpg, futureTime, futureTime)

    const execFileMock = vi.fn()

    const res = await extractLastFrame(clipFile, {
      execFile: execFileMock,
      ffmpegBin: "mock-ffmpeg",
    })

    expect(res).toBe(lastJpg)
    expect(execFileMock).not.toHaveBeenCalled()
  })

  it("runs execFile and renames tmp to final if cache does not exist", async () => {
    const clipFile = path.join(testDir, "scene.mp4")
    const lastJpg = `${clipFile}.last.jpg`

    await fs.writeFile(clipFile, "clip-bytes")

    const execFileMock = vi.fn(
      async (_bin: string, args: readonly string[], opts: { timeout?: number }) => {
        expect(opts.timeout).toBe(30_000)
        expect(args[0]).toBe("-y")
        expect(args[1]).toBe("-sseof")
        expect(args[2]).toBe("-1")
        expect(args[3]).toBe("-i")
        expect(args[4]).toBe(clipFile)
        expect(args[5]).toBe("-update")
        expect(args[6]).toBe("1")
        expect(args[7]).toBe("-q:v")
        expect(args[8]).toBe("2")
        const tmpPath = args[9]
        expect(tmpPath).toContain(".tmp.")
        // Write the tmp file like ffmpeg would do
        await fs.writeFile(tmpPath, "extracted-frame-jpeg")
        return { stdout: "", stderr: "" }
      }
    )

    const res = await extractLastFrame(clipFile, {
      execFile: execFileMock,
      ffmpegBin: "mock-ffmpeg",
    })

    expect(res).toBe(lastJpg)
    expect(execFileMock).toHaveBeenCalledTimes(1)

    const content = await fs.readFile(lastJpg, "utf-8")
    expect(content).toBe("extracted-frame-jpeg")
  })

  it("extracts fresh frame if cached file exists but is older than clip", async () => {
    const clipFile = path.join(testDir, "modified.mp4")
    const lastJpg = `${clipFile}.last.jpg`

    const oldTime = new Date(Date.now() - 20_000)
    const newTime = new Date(Date.now() - 5_000)

    // Clip is newer than lastJpg
    await fs.writeFile(lastJpg, "old-frame")
    await fs.utimes(lastJpg, oldTime, oldTime)

    await fs.writeFile(clipFile, "new-clip-bytes")
    await fs.utimes(clipFile, newTime, newTime)

    const execFileMock = vi.fn(async (_bin: string, args: readonly string[]) => {
      const tmpPath = args[9]
      await fs.writeFile(tmpPath, "new-frame-jpeg")
      return { stdout: "", stderr: "" }
    })

    const res = await extractLastFrame(clipFile, {
      execFile: execFileMock,
      ffmpegBin: "mock-ffmpeg",
    })

    expect(res).toBe(lastJpg)
    expect(execFileMock).toHaveBeenCalledTimes(1)
    const content = await fs.readFile(lastJpg, "utf-8")
    expect(content).toBe("new-frame-jpeg")
  })

  it("cleans up tmp file and throws if execFile fails", async () => {
    const clipFile = path.join(testDir, "error.mp4")
    await fs.writeFile(clipFile, "clip-bytes")

    let createdTmpFile: string | null = null
    const execFileMock = vi.fn(async (_bin: string, args: readonly string[]) => {
      createdTmpFile = args[9]
      await fs.writeFile(createdTmpFile, "partial-corrupted")
      const err = new Error("FFMPEG_CRASH")
      Object.assign(err, { code: 1 })
      throw err
    })

    await expect(
      extractLastFrame(clipFile, {
        execFile: execFileMock,
        ffmpegBin: "mock-ffmpeg",
      })
    ).rejects.toThrow("FFMPEG_CRASH")

    expect(createdTmpFile).not.toBeNull()
    const tmpExists = await fs
      .access(createdTmpFile!)
      .then(() => true)
      .catch(() => false)
    expect(tmpExists).toBe(false)
  })
})
