"use client"

import { Map, ArrowRight, Award, Compass } from "lucide-react"
import { Button } from "@/components/ui/button"
import type { RoadmapTrack, RoadmapLesson } from "../types"

type RoadmapHeaderProps = {
  currentTrack: RoadmapTrack
  progress: { completed: number; total: number; percentage: number }
  lastVisitedLesson?: RoadmapLesson
  onContinue: (lessonId: string) => void
}

export function RoadmapHeader({
  currentTrack,
  progress,
  lastVisitedLesson,
  onContinue,
}: RoadmapHeaderProps) {
  return (
    <div className="border-b bg-card/40 backdrop-blur-xs p-4 md:p-6 lg:p-8 space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        {/* Tiêu đề và mô tả */}
        <div className="space-y-1.5 max-w-2xl">
          <div className="flex items-center gap-2 text-primary">
            <Map className="h-5 w-5" />
            <span className="text-xs font-bold uppercase tracking-wider">
              Lộ trình học tập & Thực hành
            </span>
          </div>
          <h1 className="text-2xl md:text-3xl font-extrabold tracking-tight text-foreground font-heading">
            Roadmap
          </h1>
          <p className="text-sm md:text-base text-muted-foreground leading-relaxed">
            Học theo lộ trình chuẩn Senior, theo dõi tiến độ từng chặng và thực hành gắn liền với kiến trúc của Personal Workspace.
          </p>
        </div>

        {/* Khối Card Học Tiếp */}
        {lastVisitedLesson && (
          <div className="flex flex-col sm:flex-row items-start sm:items-center gap-3.5 p-3.5 md:p-4 rounded-xl border bg-background shadow-xs shrink-0 max-w-md w-full md:w-auto">
            <div className="p-2.5 rounded-lg bg-primary/10 text-primary shrink-0">
              <Compass className="h-5 w-5" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-xs text-muted-foreground font-medium flex items-center gap-1.5">
                <span>Đang học</span>
                <span>•</span>
                <span className="truncate">{currentTrack.title}</span>
              </div>
              <p className="text-sm font-semibold text-foreground truncate mt-0.5" title={lastVisitedLesson.title}>
                {lastVisitedLesson.title}
              </p>
            </div>
            <Button
              size="sm"
              className="min-h-11 shrink-0 w-full sm:w-auto font-medium"
              onClick={() => onContinue(lastVisitedLesson.id)}
            >
              <span>Học tiếp</span>
              <ArrowRight className="h-4 w-4 ml-1" />
            </Button>
          </div>
        )}
      </div>

      {/* Khối tổng quan tiến độ */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 md:gap-4 pt-2">
        {/* Số bài hoàn thành */}
        <div className="flex items-center gap-3.5 p-3.5 rounded-lg border bg-background/80">
          <div className="p-2 rounded-md bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
            <Award className="h-5 w-5" />
          </div>
          <div>
            <div className="text-xs text-muted-foreground">Tiến độ bài học</div>
            <div className="text-lg font-bold text-foreground tabular-nums">
              {progress.completed} <span className="text-xs font-normal text-muted-foreground">/ {progress.total} bài</span>
            </div>
          </div>
        </div>

        {/* Phần trăm hoàn thành */}
        <div className="flex flex-col justify-center gap-1.5 p-3.5 rounded-lg border bg-background/80 col-span-1 sm:col-span-2">
          <div className="flex justify-between items-center text-xs">
            <span className="text-muted-foreground font-medium">Tỷ lệ hoàn thành</span>
            <span className="font-bold text-primary tabular-nums">{progress.percentage}%</span>
          </div>
          <div className="w-full h-2 rounded-full bg-muted overflow-hidden">
            <div
              className="h-full bg-primary rounded-full transition-all duration-300 ease-out"
              style={{ width: `${progress.percentage}%` }}
            />
          </div>
          <div className="text-[11px] text-muted-foreground/80 flex items-center justify-between">
            <span>Tiến độ lưu cục bộ (Local State)</span>
            <span>{currentTrack.duration}</span>
          </div>
        </div>
      </div>
    </div>
  )
}
