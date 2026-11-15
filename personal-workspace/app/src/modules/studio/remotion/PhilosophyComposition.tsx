import React from "react"
import { AbsoluteFill, Audio, Img, Sequence, interpolate, useCurrentFrame, useVideoConfig } from "remotion"
import { FADE, LEAD, PHILO_FPS, activeCueIndex, highlightRanges, panOffset, sceneStarts } from "./philosophy-timing"
import type { PhiloCompositionScene, PhilosophyCompositionProps } from "./types"

const GOLD = "#FFD592"
const IVORY = "#F1E6D2"
const MUSIC_VOL = 0.22
const TICK_VOL = 0.35
const CLAMP = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const
const FONT = "'Be Vietnam Pro', 'Segoe UI', sans-serif"

const Subtitle: React.FC<{ scene: PhiloCompositionScene }> = ({ scene }) => {
  const frame = useCurrentFrame()
  const { width, height } = useVideoConfig()
  const wide = width > height
  const idx = activeCueIndex(scene.cues, frame)
  const cue = idx === null ? null : scene.cues[idx]
  if (!cue?.text) return null
  const t = (frame - LEAD) / PHILO_FPS
  const op = interpolate(t, [cue.start, cue.start + 0.2], [0, 1], CLAMP)
  return (
    <div
      style={{
        position: "absolute", left: wide ? 200 : 80, right: wide ? 200 : 80, bottom: wide ? 110 : 470, textAlign: "center",
        fontFamily: FONT, fontWeight: 600, fontSize: wide ? 52 : 56, lineHeight: 1.3,
        color: IVORY, opacity: op, transform: `translateY(${(1 - op) * 12}px)`,
        textShadow: "0 3px 14px rgba(20,10,0,0.95), 0 0 4px rgba(20,10,0,0.9)",
      }}
    >
      {highlightRanges(cue.text, scene.quotes).map((r, k) => (
        <span key={k} style={r.gold ? { color: GOLD } : undefined}>{r.text}</span>
      ))}
    </div>
  )
}

const EndCard: React.FC<{ logoUrl: string | null }> = ({ logoUrl }) => {
  const frame = useCurrentFrame()
  const { durationInFrames, width, height } = useVideoConfig()
  const logo = Math.round(Math.min(width, height) * 0.7)
  const op = interpolate(frame, [durationInFrames - 50, durationInFrames - 20], [0, 1], CLAMP)
  return (
    <AbsoluteFill style={{ opacity: op, background: "rgba(20,26,48,0.92)", alignItems: "center", justifyContent: "center" }}>
      {logoUrl ? (
        <Img src={logoUrl} style={{ width: logo, height: logo, borderRadius: "50%", boxShadow: "0 0 80px rgba(181,139,80,0.35)" }} />
      ) : (
        <div style={{ color: GOLD, fontSize: 72, fontWeight: 700, fontFamily: FONT }}>Tách Trà Và Chuyển Đổi</div>
      )}
    </AbsoluteFill>
  )
}

const Scene: React.FC<{ scene: PhiloCompositionScene; first: boolean; last: boolean; tickUrl: string | null; logoUrl: string | null }> = ({ scene, first, last, tickUrl, logoUrl }) => {
  const frame = useCurrentFrame()
  const { durationInFrames } = useVideoConfig()
  const p = frame / durationInFrames
  const fadeIn = first ? 1 : interpolate(frame, [0, FADE], [0, 1], { extrapolateRight: "clamp" })
  const fadeOut = last ? 1 : interpolate(frame, [durationInFrames - FADE, durationInFrames], [1, 0], { extrapolateLeft: "clamp" })
  const [z0, z1] = scene.motion.zoom
  const { x, y } = panOffset(scene.motion.pan, p)
  return (
    <AbsoluteFill style={{ opacity: Math.min(fadeIn, fadeOut) }}>
      <AbsoluteFill style={{ transform: `translate(${x}px, ${y}px) scale(${z0 + (z1 - z0) * p})` }}>
        <Img src={scene.imageUrl} style={{ width: "100%", height: "100%", objectFit: "cover" }} />
      </AbsoluteFill>
      <AbsoluteFill style={{ background: "linear-gradient(to bottom, rgba(20,10,0,0) 45%, rgba(20,10,0,0.78) 80%)" }} />
      {tickUrl && scene.motion.tick && (
        <Sequence from={LEAD} layout="none">
          {/* tick lặp mỗi giây (file tick dài 1 giây) */}
          <Audio src={tickUrl} volume={TICK_VOL} loop />
        </Sequence>
      )}
      <Subtitle scene={scene} />
      <Sequence from={LEAD} layout="none">
        <Audio src={scene.audioUrl} />
      </Sequence>
      {last && <EndCard logoUrl={logoUrl} />}
    </AbsoluteFill>
  )
}

export const PhilosophyComposition: React.FC<PhilosophyCompositionProps> = ({ scenes, musicUrl, tickUrl, logoUrl }) => {
  const { durationInFrames } = useVideoConfig()
  const st = sceneStarts(scenes.map((s) => s.durationInFrames))
  return (
    <AbsoluteFill style={{ background: "#14100a" }}>
      {musicUrl && (
        <Audio
          src={musicUrl}
          volume={(f) => MUSIC_VOL * interpolate(f, [0, 45, durationInFrames - 90, durationInFrames], [0, 1, 1, 0], CLAMP)}
        />
      )}
      {scenes.map((s, i) => (
        <Sequence key={i} name={`${i + 1}`} from={st[i]} durationInFrames={s.durationInFrames}>
          <Scene scene={s} first={i === 0} last={i === scenes.length - 1} tickUrl={tickUrl} logoUrl={logoUrl} />
        </Sequence>
      ))}
    </AbsoluteFill>
  )
}
