import React from "react"
import { AbsoluteFill, OffthreadVideo, Sequence } from "remotion"
import type { MuseStitchedCompositionProps } from "./types"

export const MuseStitchedComposition: React.FC<MuseStitchedCompositionProps> = ({
  scenes,
}) => {
  if (!scenes || scenes.length === 0) {
    return (
      <AbsoluteFill
        style={{
          backgroundColor: "#090d16",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          color: "#94a3b8",
          fontSize: 24,
          fontFamily: "sans-serif",
        }}
      >
        No scenes provided
      </AbsoluteFill>
    )
  }

  // Calculate sequential starting frame for each scene without mutation
  const sceneStarts = scenes.map((_, i) =>
    scenes.slice(0, i).reduce((sum, s) => sum + s.durationInFrames, 0)
  )

  return (
    <AbsoluteFill style={{ backgroundColor: "#000000" }}>
      {scenes.map((scene, index) => (
        <Sequence
          key={`${scene.sceneId}-${scene.position}`}
          from={sceneStarts[index]}
          durationInFrames={scene.durationInFrames}
          name={`Scene ${scene.position}`}
        >
          <AbsoluteFill style={{ backgroundColor: "#000000", overflow: "hidden" }}>
            <OffthreadVideo
              src={scene.clipUrl}
              style={{
                width: "100%",
                height: "100%",
                objectFit: "cover",
              }}
            />
          </AbsoluteFill>
        </Sequence>
      ))}
    </AbsoluteFill>
  )
}
