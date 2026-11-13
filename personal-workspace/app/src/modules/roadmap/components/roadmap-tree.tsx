"use client"

import { cn } from "@/lib/utils"
import type { RoadmapTrack, RoadmapSection, RoadmapLesson } from "../types"
import {
  ChevronDown,
  ChevronRight,
  CheckCircle2,
  Circle,
  PlayCircle,
  FileText,
  Code2,
  HelpCircle,
  AlertTriangle,
  Award,
  BookOpen,
} from "lucide-react"

type RoadmapTreeProps = {
  track: RoadmapTrack
  activeLessonId: string
  onSelectLesson: (lessonId: string) => void
  isCompleted: (lessonId: string) => boolean
  expandedSections: Record<string, boolean>
  toggleSection: (sectionId: string) => void
}

function getLessonTypeIcon(type: RoadmapLesson["type"]) {
  switch (type) {
    case "theory":
      return FileText
    case "practice":
      return Code2
    case "real-world-problem":
      return AlertTriangle
    case "interview-question":
      return HelpCircle
    case "capstone":
      return Award
    case "deliverable":
      return CheckCircle2
    default:
      return BookOpen
  }
}

export function RoadmapTree({
  track,
  activeLessonId,
  onSelectLesson,
  isCompleted,
  expandedSections,
  toggleSection,
}: RoadmapTreeProps) {
  return (
    <nav className="w-full space-y-2 py-2" aria-label={`Mục lục ${track.title}`}>
      {track.sections.map((section: RoadmapSection) => {
        const isExpanded = expandedSections[section.id] ?? true
        const completedCount = section.lessons.filter((l) => isCompleted(l.id)).length
        const totalCount = section.lessons.length
        const isAllDone = totalCount > 0 && completedCount === totalCount
        const containsActive = section.lessons.some((l) => l.id === activeLessonId)

        return (
          <section
            key={section.id}
            className={cn(
              "rounded-xl border transition-all overflow-hidden",
              containsActive ? "border-primary/40 bg-card/60 shadow-2xs" : "border-border/70 bg-card/20"
            )}
            aria-label={section.title}
          >
            {/* Header phần (Accordion toggle) */}
            <button
              type="button"
              onClick={() => toggleSection(section.id)}
              aria-expanded={isExpanded}
              className="w-full flex items-center justify-between p-3.5 text-left transition-colors hover:bg-muted/50 cursor-pointer min-h-11 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              aria-label={`${section.title}, ${completedCount} trên ${totalCount} bài hoàn thành`}
            >
              <div className="flex items-center gap-2.5 min-w-0 pr-2">
                <span className="text-muted-foreground shrink-0">
                  {isExpanded ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
                </span>
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    {section.week && (
                      <span className="text-[10px] font-bold uppercase tracking-wider text-primary px-1.5 py-0.5 rounded bg-primary/10">
                        {section.week}
                      </span>
                    )}
                    <span className="text-xs text-muted-foreground font-mono">
                      {typeof section.number === "number" ? `Phần ${section.number}` : section.number.toUpperCase()}
                    </span>
                  </div>
                  <h3 className="text-sm font-semibold text-foreground truncate mt-0.5" title={section.title}>
                    {section.title}
                  </h3>
                </div>
              </div>

              {/* Huy hiệu số bài hoàn thành */}
              <div className="flex items-center gap-1.5 shrink-0 pl-1">
                <span
                  className={cn(
                    "text-xs px-2 py-0.5 rounded-full font-mono font-medium flex items-center gap-1",
                    isAllDone
                      ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 font-bold"
                      : "bg-muted text-muted-foreground"
                  )}
                >
                  {isAllDone && <CheckCircle2 className="h-3 w-3" />}
                  <span>
                    {completedCount}/{totalCount}
                  </span>
                </span>
              </div>
            </button>

            {/* Danh sách bài học con */}
            {isExpanded && (
              <div className="border-t border-border/50 divide-y divide-border/30 bg-background/50">
                {section.lessons.map((lesson, index) => {
                  const isActive = lesson.id === activeLessonId
                  const completed = isCompleted(lesson.id)
                  const TypeIcon = getLessonTypeIcon(lesson.type)

                  return (
                    <button
                      key={lesson.id}
                      type="button"
                      onClick={() => onSelectLesson(lesson.id)}
                      className={cn(
                        "w-full flex items-center justify-between px-3.5 py-2.5 text-left text-xs transition-colors cursor-pointer min-h-11 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring pl-8",
                        isActive
                          ? "bg-primary/15 font-semibold text-foreground border-l-3 border-l-primary"
                          : "text-muted-foreground hover:bg-muted/40 hover:text-foreground"
                      )}
                    >
                      <div className="flex items-center gap-2.5 min-w-0 pr-2">
                        {/* Icon trạng thái (hoàn thành / đang học / chưa học) - có hình dạng và nhãn rõ ràng */}
                        <div className="shrink-0">
                          {completed ? (
                            <CheckCircle2
                              className="h-4 w-4 text-emerald-600 dark:text-emerald-400"
                              aria-label="Đã hoàn thành"
                            />
                          ) : isActive ? (
                            <PlayCircle
                              className="h-4 w-4 text-primary animate-pulse"
                              aria-label="Đang học bài này"
                            />
                          ) : (
                            <Circle
                              className="h-3.5 w-3.5 text-muted-foreground/50"
                              aria-label="Chưa học"
                            />
                          )}
                        </div>

                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
                            <span className="font-mono text-[10px]">#{index + 1}</span>
                            <span>•</span>
                            <TypeIcon className="h-3 w-3" />
                            <span className="truncate">{lesson.estimatedDuration}</span>
                          </div>
                          <p
                            className={cn(
                              "text-xs truncate mt-0.5",
                              isActive ? "text-foreground font-semibold" : "text-foreground/90 font-normal"
                            )}
                            title={lesson.title}
                          >
                            {lesson.title}
                          </p>
                        </div>
                      </div>

                      {/* Trạng thái text ngắn cho screen reader và accessibility */}
                      <span className="sr-only">
                        {completed ? "Trạng thái: Đã hoàn thành" : isActive ? "Trạng thái: Đang chọn" : "Trạng thái: Chưa học"}
                      </span>
                    </button>
                  )
                })}
              </div>
            )}
          </section>
        )
      })}
    </nav>
  )
}
