"use client"

import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
} from "@/components/ui/sheet"
import { RoadmapTree } from "./roadmap-tree"
import type { RoadmapTrack } from "../types"
import { ListTree } from "lucide-react"

type RoadmapMobileDrawerProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  track: RoadmapTrack
  activeLessonId: string
  onSelectLesson: (lessonId: string) => void
  isCompleted: (lessonId: string) => boolean
  expandedSections: Record<string, boolean>
  toggleSection: (sectionId: string) => void
}

export function RoadmapMobileDrawer({
  open,
  onOpenChange,
  track,
  activeLessonId,
  onSelectLesson,
  isCompleted,
  expandedSections,
  toggleSection,
}: RoadmapMobileDrawerProps) {
  function handleSelect(lessonId: string) {
    onSelectLesson(lessonId)
    onOpenChange(false)
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="left" className="w-[85vw] sm:max-w-md p-0 flex flex-col h-full overflow-hidden">
        <SheetHeader className="p-4 border-b shrink-0 bg-muted/20">
          <div className="flex items-center gap-2 text-primary text-xs font-semibold uppercase tracking-wider">
            <ListTree className="h-4 w-4" />
            <span>Mục lục lộ trình</span>
          </div>
          <SheetTitle className="text-base font-bold truncate">
            {track.title}
          </SheetTitle>
          <SheetDescription className="text-xs text-muted-foreground">
            Chọn bài học để xem chi tiết lý thuyết và thực hành
          </SheetDescription>
        </SheetHeader>

        <div className="flex-1 overflow-y-auto p-3">
          <RoadmapTree
            track={track}
            activeLessonId={activeLessonId}
            onSelectLesson={handleSelect}
            isCompleted={isCompleted}
            expandedSections={expandedSections}
            toggleSection={toggleSection}
          />
        </div>
      </SheetContent>
    </Sheet>
  )
}
