import { getVideoMetadata } from "@remotion/renderer"

export type MediaMetadata = {
  durationInSeconds: number
  width: number
  height: number
  fps: number
}

/**
 * Đo thông số media thật (thời lượng, kích thước, fps) của file video bằng Remotion renderer.
 * Ném lỗi nếu file không đọc được hoặc không có thời lượng hợp lệ.
 */
export async function readMediaMetadata(filePath: string): Promise<MediaMetadata> {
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
