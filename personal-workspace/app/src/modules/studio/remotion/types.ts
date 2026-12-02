export type CompositionCaptionItem = {
  text: string
  startMs: number
  endMs: number
}

export type CompositionSceneItem = {
  sceneId: string
  position: number
  durationInFrames: number
  clipUrl: string
  clipWidth?: number
  clipHeight?: number
  captions?: CompositionCaptionItem[]
  audioUrl?: string
  audioOffsetFrames?: number
}

export type MuseStitchedCompositionProps = {
  scenes: CompositionSceneItem[]
  subtitles?: boolean
  aspect: "16:9" | "9:16"
  width: number
  height: number
  fps: number
  totalFrames?: number
  musicUrl?: string | null
  musicVolume?: number
}

import type { CitCue, PhiloLayout, PhiloMotion } from "./philosophy-timing"
import type { TransitionId } from "./transitions"

export type PhiloCompositionScene = {
  imageUrl: string
  /** Tên cảnh, hiện ở đầu khung với layout framed. */
  title?: string
  audioUrl: string
  durationInFrames: number
  cues: CitCue[]
  quotes: string[]
  motion: PhiloMotion
  /** Kiểu chuyển cảnh vào cảnh này; bỏ qua ở cảnh đầu; thiếu = "fade". */
  transition?: TransitionId
}

export type PhilosophyCompositionProps = {
  /** Mặc định 9:16 (video cũ chưa có trường này). */
  aspect?: "16:9" | "9:16"
  /** Mặc định fullbleed (video cũ chưa có trường này). */
  layout?: PhiloLayout
  scenes: PhiloCompositionScene[]
  /** Ảnh cảnh kết thương hiệu; không có thì dùng end card chữ trên cảnh cuối. */
  outroUrl?: string | null
  musicUrl: string | null
  /** 0–1, mặc định 0.22. */
  musicVolume?: number
  tickUrl: string | null
  logoUrl: string | null
}
