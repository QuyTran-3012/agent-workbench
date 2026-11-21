import fs from "node:fs/promises"
import { getVideoMetadata } from "@remotion/renderer"

export type MediaMetadata = {
  durationInSeconds: number
  width: number
  height: number
  fps: number
}

// Clip pages re-check every clip on each render (and pollers refresh every 2s);
// probing spawns the Remotion compositor, so reuse results while the file is unchanged.
// shortcut: unbounded per-process map (a few KB per thousand clips), add eviction if clip counts grow a lot.
const cache = new Map<string, { stamp: string; meta: MediaMetadata }>()

/**
 * Đo thông số media thật (thời lượng, kích thước, fps) của file video bằng Remotion renderer.
 * Ném lỗi nếu file không đọc được hoặc không có thời lượng hợp lệ.
 */
export async function readMediaMetadata(filePath: string): Promise<MediaMetadata> {
  const stat = await fs.stat(filePath)
  const stamp = `${stat.size}:${stat.mtimeMs}`
  const hit = cache.get(filePath)
  if (hit?.stamp === stamp) return hit.meta
  const result = await probe(filePath)
  cache.set(filePath, { stamp, meta: result })
  return result
}

async function probe(filePath: string): Promise<MediaMetadata> {
  const meta = await getVideoMetadata(filePath)
  if (
    !meta ||
    typeof meta.durationInSeconds !== "number" ||
    isNaN(meta.durationInSeconds) ||
    meta.durationInSeconds <= 0
  ) {
    throw new Error("Invalid or unreadable video duration")
  }
  return {
    durationInSeconds: meta.durationInSeconds,
    width: meta.width,
    height: meta.height,
    fps: meta.fps,
  }
}
