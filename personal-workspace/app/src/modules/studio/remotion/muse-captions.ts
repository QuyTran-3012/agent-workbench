import type { CompositionCaptionItem } from "./types"

export type MuseCaptionItem = CompositionCaptionItem

export const MUSE_CAPTION_FONT = "'Be Vietnam Pro', 'Segoe UI', sans-serif"
export const MUSE_CAPTION_COLOR = "#F1E6D2"

/**
 * Pure helper xác định caption đang hiển thị tại một frame nhất định của cảnh.
 * Frame tính từ 0 tương ứng với thời điểm bắt đầu của Sequence cảnh đó.
 */
export function activeCaptionAtFrame(
  captions: MuseCaptionItem[] | undefined | null,
  frame: number,
  fps: number
): MuseCaptionItem | null {
  if (!captions || captions.length === 0 || frame < 0 || fps <= 0) {
    return null
  }
  const ms = Math.round((frame / fps) * 1000)
  for (const c of captions) {
    if (ms >= c.startMs && ms < c.endMs) {
      return c
    }
  }
  return null
}

export const getActiveCaption = activeCaptionAtFrame
