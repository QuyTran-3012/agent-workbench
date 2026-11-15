"use client"

import type React from "react"

import dynamic from "next/dynamic"
import { LoaderCircle } from "lucide-react"

import { PhilosophyComposition } from "@/modules/studio/remotion/PhilosophyComposition"
import { PHILO_FPS, philoDimensions, sceneFrameList, totalFrames } from "@/modules/studio/remotion/philosophy-timing"
import type { PhilosophyCompositionProps } from "@/modules/studio/remotion/types"

const RemotionPlayer = dynamic(() => import("@remotion/player").then((m) => m.Player), {
  ssr: false,
  loading: () => (
    <div className="flex aspect-[9/16] w-full items-center justify-center rounded-lg bg-black/90 text-sm text-muted-foreground">
      <LoaderCircle className="mr-2 size-5 animate-spin" /> Đang nạp trình phát...
    </div>
  ),
})

export function PhiloPlayer({ props }: { props: PhilosophyCompositionProps }) {
  const aspect = props.aspect ?? "9:16"
  const { width, height } = philoDimensions(aspect)
  return (
    <div className={`mx-auto w-full ${aspect === "16:9" ? "max-w-[480px]" : "max-w-[280px]"} overflow-hidden rounded-lg border border-border bg-black`}>
      <RemotionPlayer
        component={PhilosophyComposition as unknown as React.ComponentType<Record<string, unknown>>}
        inputProps={props as unknown as Record<string, unknown>}
        durationInFrames={Math.max(1, totalFrames(sceneFrameList(props.scenes, Boolean(props.outroUrl))))}
        compositionWidth={width}
        compositionHeight={height}
        fps={PHILO_FPS}
        controls
        style={{ width: "100%", aspectRatio: `${width} / ${height}` }}
      />
    </div>
  )
}
