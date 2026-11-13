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
