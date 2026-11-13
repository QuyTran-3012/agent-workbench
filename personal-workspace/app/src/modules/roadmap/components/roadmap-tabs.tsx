"use client"

import { cn } from "@/lib/utils"
import type { RoadmapTrack, TrackId } from "../types"
import { Layers, Network } from "lucide-react"

type RoadmapTabsProps = {
  tracks: RoadmapTrack[]
  activeTrackId: TrackId
  onSelectTrack: (trackId: TrackId) => void
}

export function RoadmapTabs({
  tracks,
  activeTrackId,
  onSelectTrack,
}: RoadmapTabsProps) {
  return (
    <div className="border-b bg-background px-4 md:px-6">
      <nav
        className="flex space-x-2 md:space-x-4 overflow-x-auto scrollbar-none py-2"
        aria-label="Lộ trình học tập"
      >
        {tracks.map((track) => {
          const isActive = track.id === activeTrackId
          const Icon = track.id === "system-design" ? Network : Layers

          return (
            <button
              key={track.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              tabIndex={0}
              onClick={() => onSelectTrack(track.id)}
              className={cn(
                "group flex items-center gap-2.5 px-4 py-2.5 rounded-lg text-sm font-medium transition-all whitespace-nowrap min-h-11 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                isActive
                  ? "bg-primary text-primary-foreground shadow-xs font-semibold"
                  : "text-muted-foreground hover:bg-muted hover:text-foreground"
              )}
            >
              <Icon className={cn("h-4 w-4 shrink-0", isActive ? "text-primary-foreground" : "text-muted-foreground group-hover:text-foreground")} />
              <span>{track.title}</span>
              <span
                className={cn(
                  "text-[11px] px-2 py-0.5 rounded-full font-mono font-medium",
                  isActive
                    ? "bg-primary-foreground/20 text-primary-foreground"
                    : "bg-muted text-muted-foreground"
                )}
              >
                {track.sections.length} phần
              </span>
            </button>
          )
        })}
      </nav>
    </div>
  )
}
