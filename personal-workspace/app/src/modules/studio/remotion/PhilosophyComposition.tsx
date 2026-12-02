import React from "react"
import { TransitionSeries, linearTiming } from "@remotion/transitions"
import { AbsoluteFill, Audio, Img, Sequence, interpolate, useCurrentFrame, useVideoConfig } from "remotion"
import { FADE, LEAD, OUTRO_FRAMES, PHILO_FPS, activeCueIndex, highlightRanges, panOffset } from "./philosophy-timing"
import { getPresentation } from "./transition-presentations"
import { DEFAULT_TRANSITION } from "./transitions"
import type { PhiloCompositionScene, PhilosophyCompositionProps } from "./types"

const GOLD = "#FFD592"
const IVORY = "#F1E6D2"
const DEFAULT_MUSIC_VOL = 0.22
const TICK_VOL = 0.35
const CLAMP = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const
const FONT = "'Be Vietnam Pro', 'Segoe UI', sans-serif"

const Subtitle: React.FC<{ scene: PhiloCompositionScene; framed: boolean }> = ({ scene, framed }) => {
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
        position: "absolute", left: wide ? 200 : 80, right: wide ? 200 : 80, bottom: framed ? (wide ? 40 : 360) : wide ? 110 : 470, textAlign: "center",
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

/** Ảnh nét ở giữa trên nền là chính ảnh đó phóng to, làm mờ và tối; tên cảnh ở trên. */
// Mờ dần mép trên/dưới của khung giữa vào nền mờ.
const FEATHER = "linear-gradient(to bottom, transparent 0%, #000 12%, #000 88%, transparent 100%)"

const FramedImage: React.FC<{ scene: PhiloCompositionScene; transform: string }> = ({ scene, transform }) => {
  const { width, height } = useVideoConfig()
  const wide = width > height
  const box = { left: 0, right: 0, top: "10%", height: "80%" } // 100% x 80% khung video, ảnh cover nên chỉ cắt trên dưới
  return (
    <>
      <AbsoluteFill style={{ overflow: "hidden" }}>
        <Img src={scene.imageUrl} style={{ width: "100%", height: "100%", objectFit: "cover", filter: "blur(40px) brightness(0.45)", transform: "scale(1.2)" }} />
      </AbsoluteFill>
      <div style={{ position: "absolute", ...box, overflow: "hidden", WebkitMaskImage: FEATHER, maskImage: FEATHER }}>
        <Img src={scene.imageUrl} style={{ width: "100%", height: "100%", objectFit: "cover", transform }} />
      </div>
      {scene.title && (
        <div
          style={{
            position: "absolute", left: wide ? 160 : 70, right: wide ? 160 : 70, top: wide ? 20 : 120, textAlign: "center",
            fontFamily: FONT, fontWeight: 700, fontSize: wide ? 56 : 64, lineHeight: 1.2, color: GOLD,
            textShadow: "0 3px 14px rgba(20,10,0,0.95)",
          }}
        >
          {scene.title}
        </div>
      )}
    </>
  )
}

/** Cảnh kết thương hiệu: ảnh tĩnh phủ khung, hiện dần, không giọng đọc. */
const BRAND_TEXT = ["Tách trà &", "chuyện đời"]
const BRAND_FONT = '"Segoe Script", "Lucida Handwriting", "Brush Script MT", cursive'

const Outro: React.FC<{ imageUrl: string }> = ({ imageUrl }) => {
  const frame = useCurrentFrame()
  return (
    <AbsoluteFill>
      <Img src={imageUrl} style={{ width: "100%", height: "100%", objectFit: "cover" }} />
      <AbsoluteFill style={{ background: "rgba(10,20,15,0.35)" }} />
      <AbsoluteFill
        style={{
          justifyContent: "center", alignItems: "center", textAlign: "center", padding: "0 80px",
          opacity: interpolate(frame, [FADE, FADE * 2], [0, 1], CLAMP),
        }}
      >
        {/* shortcut: font viết tay lấy từ máy (không đóng gói font), đổi sang @remotion/google-fonts nếu cần giống hệt mọi máy */}
        <div
          style={{
            fontFamily: BRAND_FONT, fontStyle: "italic", fontWeight: 700, fontSize: 110, lineHeight: 1.15, color: GOLD,
            textShadow: "0 4px 24px rgba(0,0,0,0.7)",
          }}
        >
          {BRAND_TEXT.map((l) => <div key={l}>{l}</div>)}
        </div>
      </AbsoluteFill>
    </AbsoluteFill>
  )
}

const Scene: React.FC<{ scene: PhiloCompositionScene; layout: "fullbleed" | "framed"; tickUrl: string | null }> = ({ scene, layout, tickUrl }) => {
  const frame = useCurrentFrame()
  const { durationInFrames } = useVideoConfig()
  const p = frame / durationInFrames
  const [z0, z1] = scene.motion.zoom
  const { x, y } = panOffset(scene.motion.pan, p)
  return (
    <AbsoluteFill>
      {layout === "framed" ? (
        <FramedImage scene={scene} transform={`translate(${x}px, ${y}px) scale(${z0 + (z1 - z0) * p})`} />
      ) : (
        <>
          <AbsoluteFill style={{ transform: `translate(${x}px, ${y}px) scale(${z0 + (z1 - z0) * p})` }}>
            <Img src={scene.imageUrl} style={{ width: "100%", height: "100%", objectFit: "cover" }} />
          </AbsoluteFill>
          <AbsoluteFill style={{ background: "linear-gradient(to bottom, rgba(20,10,0,0) 45%, rgba(20,10,0,0.78) 80%)" }} />
        </>
      )}
      {tickUrl && scene.motion.tick && (
        <Sequence from={LEAD} layout="none">
          {/* tick lặp mỗi giây (file tick dài 1 giây) */}
          <Audio src={tickUrl} volume={TICK_VOL} loop />
        </Sequence>
      )}
      <Subtitle scene={scene} framed={layout === "framed"} />
      {scene.audioUrl && (
        <Sequence from={LEAD} layout="none">
          <Audio src={scene.audioUrl} />
        </Sequence>
      )}
    </AbsoluteFill>
  )
}

export const PhilosophyComposition: React.FC<PhilosophyCompositionProps> = ({ scenes, layout = "fullbleed", outroUrl, musicUrl, musicVolume = DEFAULT_MUSIC_VOL, tickUrl }) => {
  const { durationInFrames, width, height } = useVideoConfig()
  const size = { width, height }
  return (
    <AbsoluteFill style={{ background: "#14100a" }}>
      {musicUrl && (
        <Audio
          src={musicUrl}
          volume={(f) => musicVolume * interpolate(f, [0, 45, durationInFrames - 90, durationInFrames], [0, 1, 1, 0], CLAMP)}
        />
      )}
      <TransitionSeries>
        {scenes.map((s, i) => (
          <React.Fragment key={i}>
            {i > 0 && (
              <TransitionSeries.Transition
                timing={linearTiming({ durationInFrames: FADE })}
                presentation={getPresentation(s.transition ?? DEFAULT_TRANSITION, size)}
              />
            )}
            <TransitionSeries.Sequence name={`${i + 1}`} durationInFrames={s.durationInFrames}>
              <Scene scene={s} layout={layout} tickUrl={tickUrl} />
            </TransitionSeries.Sequence>
          </React.Fragment>
        ))}
        {outroUrl && scenes.length > 0 && (
          <TransitionSeries.Transition
            timing={linearTiming({ durationInFrames: FADE })}
            presentation={getPresentation(scenes[scenes.length - 1].transition ?? DEFAULT_TRANSITION, size)}
          />
        )}
        {outroUrl && (
          <TransitionSeries.Sequence name="outro" durationInFrames={OUTRO_FRAMES}>
            <Outro imageUrl={outroUrl} />
          </TransitionSeries.Sequence>
        )}
      </TransitionSeries>
    </AbsoluteFill>
  )
}
