import { existsSync } from "node:fs"
import fs from "node:fs/promises"
import { createRequire } from "node:module"
import path from "node:path"
import { execFile as execFileCb } from "node:child_process"
import { promisify } from "node:util"

const defaultExecFile = promisify(execFileCb)

export type ExecFileFn = (
  file: string,
  args: readonly string[],
  options: { timeout?: number }
) => Promise<unknown>

export type ExtractLastFrameOptions = {
  execFile?: ExecFileFn
  ffmpegBin?: string
}

/**
 * Resolves the bundled ffmpeg binary from Remotion compositor packages.
 * shortcut: assumes bundled @remotion/compositor ffmpeg exists; does not fall back to system PATH ffmpeg.
 */
export function resolveRemotionFfmpeg(): string {
  const require = createRequire(import.meta.url)
  const platform = process.platform
  const arch = process.arch
  const isWindows = platform === "win32"
  const binaryName = isWindows ? "ffmpeg.exe" : "ffmpeg"

  const candidates: string[] = []
  if (platform === "win32") {
    candidates.push(
      `@remotion/compositor-win32-${arch}-msvc`,
      `@remotion/compositor-win32-${arch}-gnu`,
      `@remotion/compositor-win32-${arch}`
    )
  } else if (platform === "darwin") {
    candidates.push(
      `@remotion/compositor-darwin-${arch}`,
      `@remotion/compositor-darwin`
    )
  } else if (platform === "linux") {
    candidates.push(
      `@remotion/compositor-linux-${arch}-musl`,
      `@remotion/compositor-linux-${arch}-gnu`,
      `@remotion/compositor-linux-${arch}`
    )
  }
  candidates.push(`@remotion/compositor-${platform}-${arch}`)

  for (const pkg of candidates) {
    try {
      const pkgJson = require.resolve(`${pkg}/package.json`)
      const dir = path.dirname(pkgJson)
      const binPath = path.join(dir, binaryName)
      if (existsSync(binPath)) {
        return binPath
      }
    } catch {
      // Package not found or cannot be resolved, try next candidate
    }
  }

  const err = new Error(`Remotion bundled ffmpeg not found for ${platform}-${arch}`)
  Object.assign(err, { code: "FFMPEG_NOT_FOUND" })
  throw err
}

/**
 * Extracts the last frame of a video clip to `${clipFile}.last.jpg`.
 * Returns existing file immediately if it is newer than the clip file.
 * Otherwise runs ffmpeg with execFile without shell:
 * -y -sseof -1 -i <clip> -update 1 -q:v 2 <tmp>
 * then renames tmp to final.
 * shortcut: seeks to -sseof -1 with -update 1, assuming clip duration >= 1 second.
 */
export async function extractLastFrame(
  clipFile: string,
  opts?: ExtractLastFrameOptions
): Promise<string> {
  const outFile = `${clipFile}.last.jpg`
  const clipStat = await fs.stat(clipFile)

  try {
    const outStat = await fs.stat(outFile)
    if (outStat.mtimeMs > clipStat.mtimeMs) {
      return outFile
    }
  } catch {
    // outFile does not exist or cannot be stated
  }

  const ffmpeg = opts?.ffmpegBin ?? resolveRemotionFfmpeg()
  const exec = opts?.execFile ?? defaultExecFile
  const tmpFile = `${outFile}.tmp.${process.pid}.${Date.now()}.jpg`

  await fs.mkdir(path.dirname(outFile), { recursive: true })

  try {
    await exec(
      ffmpeg,
      ["-y", "-sseof", "-1", "-i", clipFile, "-update", "1", "-q:v", "2", tmpFile],
      { timeout: 30_000 }
    )
    await fs.rename(tmpFile, outFile)
    return outFile
  } catch (err) {
    try {
      await fs.unlink(tmpFile)
    } catch {}
    throw err
  }
}
