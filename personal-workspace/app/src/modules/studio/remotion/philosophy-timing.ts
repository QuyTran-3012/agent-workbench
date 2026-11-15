import type { z } from "zod"
import type { PhiloMotionSchema } from "../philosophy/script-schema"

export type CitCue = { start: number; end: number; text?: string } // giây, tính từ đầu lời đọc
export type PhiloMotion = z.infer<typeof PhiloMotionSchema>

export const PHILO_FPS = 30
export const FADE = 12
export const LEAD = 6
export const DEFAULT_TAIL = 15
export type PhiloAspect = "16:9" | "9:16"
export type PhiloLayout = "fullbleed" | "framed"
export const parseLayout = (v: unknown): PhiloLayout => (v === "framed" ? "framed" : "fullbleed")
export const PHILO_WIDTH = 1080
export const PHILO_HEIGHT = 1920
export const philoDimensions = (aspect: PhiloAspect): { width: number; height: number } =>
  aspect === "16:9" ? { width: 1920, height: 1080 } : { width: PHILO_WIDTH, height: PHILO_HEIGHT }
/** Cảnh kết thương hiệu: ảnh tĩnh, không giọng đọc, ghép sau cảnh cuối. */
export const OUTRO_FRAMES = 90
export const sceneFrameList = (scenes: { durationInFrames: number }[], hasOutro: boolean): number[] => [
  ...scenes.map((s) => s.durationInFrames),
  ...(hasOutro ? [OUTRO_FRAMES] : []),
]
export const PAN_PX = 30 // lab dùng -24..30 px

export const sceneFrames = (audioMs: number, tail: number): number =>
  LEAD + Math.ceil((audioMs / 1000) * PHILO_FPS) + tail

export const sceneStarts = (frames: number[]): number[] =>
  frames.map((_, i) => frames.slice(0, i).reduce((a, f) => a + f - FADE, 0))

export const totalFrames = (frames: number[]): number =>
  frames.length === 0 ? 0 : sceneStarts(frames)[frames.length - 1] + frames[frames.length - 1]

export function activeCueIndex(cues: CitCue[], frameInScene: number): number | null {
  const t = (frameInScene - LEAD) / PHILO_FPS
  if (t < 0 || cues.length === 0) return null
  // giữ cue gần nhất đã bắt đầu, kể cả trong khoảng lặng giữa hai cue
  let last = -1
  cues.forEach((c, k) => {
    if (c.start <= t) last = k
  })
  return last >= 0 ? last : null
}

export function highlightRanges(text: string, quotes: string[]): Array<{ text: string; gold: boolean }> {
  const hits: Array<[number, number]> = []
  for (const q of quotes) {
    const at = q ? text.indexOf(q) : -1
    if (at >= 0) hits.push([at, at + q.length])
  }
  hits.sort((a, b) => a[0] - b[0])
  const out: Array<{ text: string; gold: boolean }> = []
  let pos = 0
  for (const [s, e] of hits) {
    if (s < pos) continue // chồng nhau: bỏ
    if (s > pos) out.push({ text: text.slice(pos, s), gold: false })
    out.push({ text: text.slice(s, e), gold: true })
    pos = e
  }
  if (pos < text.length) out.push({ text: text.slice(pos), gold: false })
  return out
}

export const panOffset = (pan: PhiloMotion["pan"], progress: number): { x: number; y: number } => {
  const d = PAN_PX * progress
  return { x: pan === "left" ? -d : pan === "right" ? d : 0, y: pan === "up" ? -d : pan === "down" ? d : 0 }
}
