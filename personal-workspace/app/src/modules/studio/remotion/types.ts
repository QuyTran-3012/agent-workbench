export type CompositionSceneItem = {
  sceneId: string
  position: number
  durationInFrames: number
  clipUrl: string
  clipWidth?: number
  clipHeight?: number
}

export type MuseStitchedCompositionProps = {
  scenes: CompositionSceneItem[]
  aspect: "16:9" | "9:16"
  width: number
  height: number
  fps: number
  totalFrames?: number
}

import type { CitCue, PhiloMotion } from "./philosophy-timing"

export type PhiloCompositionScene = {
  imageUrl: string
  audioUrl: string
  durationInFrames: number
  cues: CitCue[]
  quotes: string[]
  motion: PhiloMotion
}

export type PhilosophyCompositionProps = {
  /** Mặc định 9:16 (video cũ chưa có trường này). */
  aspect?: "16:9" | "9:16"
  scenes: PhiloCompositionScene[]
  musicUrl: string | null
  tickUrl: string | null
  logoUrl: string | null
}
