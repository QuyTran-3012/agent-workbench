"use client"

import { Pause, Play } from "lucide-react"
import { useEffect, useRef, useState } from "react"

let current: HTMLAudioElement | null = null // chỉ một bài phát cùng lúc

const fmt = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`

/** Trình nghe thử gọn: nút tròn play/pause, thanh tua, thời gian. */
export function MusicPreview({ src }: { src: string }) {
  const ref = useRef<HTMLAudioElement>(null)
  const [playing, setPlaying] = useState(false)
  const [time, setTime] = useState(0)
  const [dur, setDur] = useState(0)

  useEffect(() => () => { if (current === ref.current) current = null }, [])

  const toggle = () => {
    const a = ref.current
    if (!a) return
    if (a.paused) {
      if (current && current !== a) current.pause()
      current = a
      void a.play().catch(() => setPlaying(false))
    } else a.pause()
  }

  return (
    <div className="flex items-center gap-3">
      <audio
        ref={ref}
        src={src}
        preload="none"
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onEnded={() => { setPlaying(false); setTime(0) }}
        onLoadedMetadata={(e) => setDur(e.currentTarget.duration || 0)}
        onTimeUpdate={(e) => setTime(e.currentTarget.currentTime)}
      />
      <button
        type="button"
        onClick={toggle}
        aria-label={playing ? "Tạm dừng" : "Nghe thử"}
        className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground transition-transform hover:scale-105 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
      >
        {playing ? <Pause className="size-4" /> : <Play className="size-4 translate-x-px" />}
      </button>
      <input
        type="range"
        min={0}
        max={dur || 1}
        step={0.1}
        value={Math.min(time, dur || 1)}
        aria-label="Tua"
        onChange={(e) => { if (ref.current) ref.current.currentTime = Number(e.target.value) }}
        className="h-1.5 min-w-0 flex-1 cursor-pointer accent-primary"
      />
      <span className="w-20 shrink-0 text-right text-xs tabular-nums text-muted-foreground">
        {fmt(time)} / {dur ? fmt(dur) : "--:--"}
      </span>
    </div>
  )
}
