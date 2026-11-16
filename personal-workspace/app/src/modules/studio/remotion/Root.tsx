import React from "react"
import { Composition } from "remotion"
import { MuseStitchedComposition } from "./MuseStitchedComposition"
import { PhilosophyComposition } from "./PhilosophyComposition"
import { PHILO_FPS, PHILO_HEIGHT, PHILO_WIDTH, philoDimensions, sceneFrameList, totalFrames } from "./philosophy-timing"
import type { MuseStitchedCompositionProps, PhilosophyCompositionProps } from "./types"

export const COMPOSITION_ID = "MuseStitchedVideo"
export const PHILO_COMPOSITION_ID = "PhilosophyVertical"

export const RemotionRoot: React.FC = () => {
  return (
    <>
      <Composition
        id={PHILO_COMPOSITION_ID}
        component={PhilosophyComposition}
        durationInFrames={PHILO_FPS}
        fps={PHILO_FPS}
        width={PHILO_WIDTH}
        height={PHILO_HEIGHT}
        defaultProps={{ scenes: [], musicUrl: null, tickUrl: null, logoUrl: null } as PhilosophyCompositionProps}
        calculateMetadata={({ props }: { props: PhilosophyCompositionProps }) => ({
          durationInFrames: Math.max(1, totalFrames(sceneFrameList(props.scenes, Boolean(props.outroUrl)))),
          ...philoDimensions(props.aspect ?? "9:16"),
        })}
      />
    <Composition
      id={COMPOSITION_ID}
      component={MuseStitchedComposition}
      durationInFrames={300}
      fps={30}
      width={1280}
      height={720}
      defaultProps={{
        scenes: [],
        subtitles: false,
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
    </>
  )
}
