import React from "react"
import {
  AbsoluteFill,
  Audio,
  OffthreadVideo,
  Sequence,
  interpolate,
  useCurrentFrame,
  useVideoConfig,
} from "remotion"
import {
  MUSE_CAPTION_COLOR,
  MUSE_CAPTION_FONT,
  activeCaptionAtFrame,
  type MuseCaptionItem,
} from "./muse-captions"
import type { MuseStitchedCompositionProps } from "./types"

const CLAMP = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const

const MuseSceneSubtitle: React.FC<{
  captions?: MuseCaptionItem[]
}> = ({ captions }) => {
  const frame = useCurrentFrame()
  const { width, height, fps } = useVideoConfig()

  const active = activeCaptionAtFrame(captions, frame, fps)
  if (!active || !active.text.trim()) {
    return null
  }

  const wide = width > height
  // Scale kích thước font, lề ngang và khoảng cách an toàn đáy dựa trên tỷ lệ chuẩn của Philosophy
  const fontSize = wide
    ? Math.round(52 * (width / 1920))
    : Math.round(56 * (width / 1080))
  const horizontalMargin = wide
    ? Math.round(200 * (width / 1920))
    : Math.round(80 * (width / 1080))
  const bottom = wide
    ? Math.round(110 * (height / 1080))
    : Math.round(470 * (height / 1920))

  const ms = (frame / fps) * 1000
  const t = ms / 1000
  const startSec = active.startMs / 1000
  // Hiệu ứng fade in mượt 0.2s khi bắt đầu lời thoại (tương đồng PhilosophyComposition)
  const op = interpolate(t, [startSec, startSec + 0.2], [0, 1], CLAMP)

  return (
    <div
      style={{
        position: "absolute",
        left: horizontalMargin,
        right: horizontalMargin,
        bottom,
        textAlign: "center",
        fontFamily: MUSE_CAPTION_FONT,
        fontWeight: 600,
        fontSize,
        lineHeight: 1.3,
        color: MUSE_CAPTION_COLOR,
        opacity: op,
        transform: `translateY(${(1 - op) * 12}px)`,
        textShadow: "0 3px 14px rgba(20,10,0,0.95), 0 0 4px rgba(20,10,0,0.9)",
        pointerEvents: "none",
        zIndex: 10,
      }}
    >
      {active.text}
    </div>
  )
}

export const MuseStitchedComposition: React.FC<MuseStitchedCompositionProps> = ({
  scenes,
  subtitles = false,
  musicUrl,
  musicVolume = 0.22,
}) => {
  const { durationInFrames } = useVideoConfig()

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
      {musicUrl && (
        <Audio
          src={musicUrl}
          volume={(f) =>
            musicVolume *
            interpolate(
              f,
              [0, 45, durationInFrames - 90, durationInFrames],
              [0, 1, 1, 0],
              CLAMP
            )
          }
        />
      )}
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
          {scene.audioUrl && (
            <Sequence from={scene.audioOffsetFrames ?? 0} layout="none">
              <Audio src={scene.audioUrl} />
            </Sequence>
          )}
          {subtitles && scene.captions && scene.captions.length > 0 && (
            <MuseSceneSubtitle captions={scene.captions} />
          )}
        </Sequence>
      ))}
    </AbsoluteFill>
  )
}
