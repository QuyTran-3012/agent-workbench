"use client"

import { useRef, useState } from "react"
import { Pause, Play } from "lucide-react"

import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"

export type AudioCue = { start: number; end: number; text: string }

const fmt = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`

/** Trình phát giọng một cảnh: phát/dừng, tua, và bấm từng câu để nghe riêng câu đó. */
export function SceneAudioPlayer({ src, cues }: { src: string; cues: AudioCue[] }) {
  const ref = useRef<HTMLAudioElement>(null)
  const [playing, setPlaying] = useState(false)
  const [time, setTime] = useState(0)
  const [duration, setDuration] = useState(0)
  const [stopAt, setStopAt] = useState<number | null>(null)

  const toggle = () => {
    const a = ref.current
    if (!a) return
    setStopAt(null)
    if (a.paused) void a.play()
    else a.pause()
  }
  const playCue = (c: AudioCue) => {
    const a = ref.current
    if (!a) return
    a.currentTime = c.start
    setStopAt(c.end)
    void a.play()
  }
  const active = cues.findIndex((c) => time >= c.start && time < c.end)

  return (
    <div className="w-full space-y-2 rounded-lg border border-border bg-muted/30 p-2">
      <audio
        ref={ref}
        src={src}
        preload="metadata"
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onEnded={() => setPlaying(false)}
        onLoadedMetadata={(e) => setDuration(e.currentTarget.duration)}
        onTimeUpdate={(e) => {
          const t = e.currentTarget.currentTime
          setTime(t)
          if (stopAt !== null && t >= stopAt) {
            e.currentTarget.pause()
            setStopAt(null)
          }
        }}
      />
      <div className="flex items-center gap-2">
        <Button type="button" size="icon-xs" variant="outline" aria-label={playing ? "Dừng" : "Nghe giọng cảnh này"} onClick={toggle}>
          {playing ? <Pause className="size-4" /> : <Play className="size-4" />}
        </Button>
        <input
          type="range"
          aria-label="Tua"
          min={0}
          max={duration || 0}
          step={0.05}
          value={Math.min(time, duration || 0)}
          onChange={(e) => {
            setStopAt(null)
            if (ref.current) ref.current.currentTime = Number(e.target.value)
          }}
          className="h-1 min-w-0 flex-1 accent-primary"
        />
        <span className="text-xs tabular-nums text-muted-foreground">{fmt(time)} / {fmt(duration)}</span>
      </div>
      {cues.length > 0 && (
        <ol className="space-y-1">
          {cues.map((c, i) => (
            <li key={i}>
              <button
                type="button"
                onClick={() => playCue(c)}
                className={cn(
                  "flex w-full items-start gap-2 rounded-md px-2 py-1 text-left text-xs hover:bg-muted",
                  i === active && "bg-primary/10 text-primary"
                )}
              >
                <Play className="mt-0.5 size-3 shrink-0" />
                <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">{c.text}</span>
                <span className="shrink-0 tabular-nums text-muted-foreground">{(c.end - c.start).toFixed(1)}s</span>
              </button>
            </li>
          ))}
        </ol>
      )}
    </div>
  )
}
