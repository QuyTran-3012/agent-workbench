import React from "react"
import { Composition } from "remotion"
import { MuseStitchedComposition } from "./MuseStitchedComposition"
import type { MuseStitchedCompositionProps } from "./types"

export const COMPOSITION_ID = "MuseStitchedVideo"

export const RemotionRoot: React.FC = () => {
  return (
    <Composition
      id={COMPOSITION_ID}
      component={MuseStitchedComposition}
      durationInFrames={300}
      fps={30}
      width={1280}
      height={720}
      defaultProps={{
        scenes: [],
        aspect: "16:9",
        width: 1280,
        height: 720,
        fps: 30,
        totalFrames: 300,
      }}
      calculateMetadata={({ props }: { props: MuseStitchedCompositionProps }) => {
        const totalFrames =
          props.totalFrames && props.totalFrames > 0
            ? props.totalFrames
            : props.scenes && props.scenes.length > 0
              ? props.scenes.reduce((acc, s) => acc + s.durationInFrames, 0)
              : 300

        return {
          durationInFrames: totalFrames,
          fps: props.fps || 30,
          width: props.width || 1280,
          height: props.height || 720,
        }
      }}
    />
  )
}
