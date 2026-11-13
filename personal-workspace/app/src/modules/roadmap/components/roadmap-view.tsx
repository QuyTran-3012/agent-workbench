"use client"

import { useState, useTransition, useMemo, useEffect, useCallback } from "react"
import { useSearchParams, useRouter, usePathname } from "next/navigation"
import { ROADMAP_TRACKS, getTrack, getLesson, getAdjacentLessons, getAllLessons } from "../data/tracks"
import { ROADMAP_TERMS } from "../data/terms"
import { useRoadmapProgress } from "../hooks/use-roadmap-progress"
import { RoadmapHeader } from "./roadmap-header"
import { RoadmapTabs } from "./roadmap-tabs"
import { RoadmapTree } from "./roadmap-tree"
import { LessonDetail } from "./lesson-detail"
import { RoadmapMobileDrawer } from "./roadmap-mobile-drawer"
import { TermDialog } from "./term-dialog"
import type { TrackId, TermDefinition } from "../types"
import { ListTree, Compass } from "lucide-react"
import { Button } from "@/components/ui/button"

export function RoadmapView() {
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const [, startTransition] = useTransition()

  // Track ID từ URL query hoặc mặc định là 'system-design'
  const trackParam = searchParams.get("track")
  const currentTrackId: TrackId =
    trackParam === "design-system" ? "design-system" : "system-design"

  const currentTrack = useMemo(() => {
    return getTrack(currentTrackId) || ROADMAP_TRACKS[0]
  }, [currentTrackId])

  // Progress hook
  const {
    isCompleted,
    toggleCompleted,
    setLastVisited,
    getLastVisited,
    getTrackProgress,
  } = useRoadmapProgress()

  // Lesson ID từ URL query hoặc bài học gần nhất / bài đầu tiên
  const lessonParam = searchParams.get("lesson")
  const activeLessonId = useMemo(() => {
    if (lessonParam && getLesson(currentTrackId, lessonParam)) {
      return lessonParam
    }
    const lastVisited = getLastVisited(currentTrackId)
    if (lastVisited && getLesson(currentTrackId, lastVisited)) {
      return lastVisited
    }
    const all = getAllLessons(currentTrackId)
    return all[0]?.id || "sd-p1-theory"
  }, [lessonParam, currentTrackId, getLastVisited])

  const activeLesson = useMemo(() => {
    return getLesson(currentTrackId, activeLessonId) || getAllLessons(currentTrackId)[0]
  }, [currentTrackId, activeLessonId])

  // Lưu trạng thái xem gần nhất
  useEffect(() => {
    if (activeLessonId) {
      setLastVisited(currentTrackId, activeLessonId)
    }
  }, [currentTrackId, activeLessonId, setLastVisited])

  // State mở/đóng các section trong cây (sectionId -> boolean)
  const [collapsedSections, setCollapsedSections] = useState<Record<string, boolean>>({})

  const toggleSection = useCallback((sectionId: string) => {
    setCollapsedSections((prev) => ({
      ...prev,
      [sectionId]: !prev[sectionId],
    }))
  }, [])

  // Section được coi là mở nếu không bị explicitly collapsed
  const expandedSections = useMemo(() => {
    const map: Record<string, boolean> = {}
    for (const section of currentTrack.sections) {
      // Mặc định luôn mở section chứa bài học đang chọn, hoặc mở trừ khi bị collapse
      map[section.id] = collapsedSections[section.id] ? false : true
    }
    return map
  }, [currentTrack.sections, collapsedSections])

  // Điều hướng cập nhật URL searchParams
  const navigateTo = useCallback(
    (trackId: TrackId, lessonId: string) => {
      startTransition(() => {
        const params = new URLSearchParams()
        params.set("track", trackId)
        params.set("lesson", lessonId)
        router.push(`${pathname}?${params.toString()}`, { scroll: false })
      })
    },
    [pathname, router]
  )

  const handleSelectTrack = useCallback(
    (newTrackId: TrackId) => {
      const lastVisited = getLastVisited(newTrackId)
      const targetLesson =
        lastVisited && getLesson(newTrackId, lastVisited)
          ? lastVisited
          : getAllLessons(newTrackId)[0]?.id || "sd-p1-theory"
      navigateTo(newTrackId, targetLesson)
    },
    [getLastVisited, navigateTo]
  )

  const handleSelectLesson = useCallback(
    (newLessonId: string) => {
      navigateTo(currentTrackId, newLessonId)
    },
    [currentTrackId, navigateTo]
  )

  // Drawer mobile state
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false)

  // Term dialog state
  const [selectedTerm, setSelectedTerm] = useState<TermDefinition | null>(null)
  const [termDialogOpen, setTermDialogOpen] = useState(false)

  const handleOpenTerm = useCallback((termId: string) => {
    const term = ROADMAP_TERMS[termId]
    if (term) {
      setSelectedTerm(term)
      setTermDialogOpen(true)
    }
  }, [])

  // Tiến độ hiện tại của track
  const progress = getTrackProgress(currentTrackId)
  const lastVisitedLesson = getLesson(currentTrackId, getLastVisited(currentTrackId))
  const { prev: prevLesson, next: nextLesson } = getAdjacentLessons(
    currentTrackId,
    activeLessonId
  )

  return (
    <div className="flex flex-col min-h-full bg-background">
      {/* 1. Header tổng quan tiến độ */}
      <RoadmapHeader
        currentTrack={currentTrack}
        progress={progress}
        lastVisitedLesson={lastVisitedLesson}
        onContinue={handleSelectLesson}
      />

      {/* 2. Tabs chuyển đổi giữa System Design và Design System */}
      <RoadmapTabs
        tracks={ROADMAP_TRACKS}
        activeTrackId={currentTrackId}
        onSelectTrack={handleSelectTrack}
      />

      {/* Thanh công cụ di động hiển thị nút mở Drawer cây lộ trình trên Mobile (<1024px) */}
      <div className="lg:hidden border-b bg-muted/30 px-4 py-2.5 flex items-center justify-between">
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="min-h-11 flex items-center gap-2 cursor-pointer font-medium"
          onClick={() => setMobileDrawerOpen(true)}
        >
          <ListTree className="h-4 w-4 text-primary" />
          <span>Mục lục cây lộ trình</span>
        </Button>
        <span className="text-xs text-muted-foreground tabular-nums font-medium">
          {progress.completed}/{progress.total} bài hoàn thành
        </span>
      </div>

      {/* 3. Bố cục Desktop Split View (>=1024px) */}
      <div className="flex-1 w-full max-w-7xl mx-auto flex flex-col lg:flex-row min-w-0">
        {/* Cột trái: Cây roadmap (Chỉ hiện trực tiếp từ màn hình >=1024px) */}
        <aside
          aria-label="Cây lộ trình bài học"
          className="hidden lg:block w-80 xl:w-96 border-r shrink-0 p-4 sticky top-0 self-start max-h-[calc(100vh-3.5rem)] overflow-y-auto"
        >
          <div className="flex items-center justify-between pb-2 mb-2 border-b">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-muted-foreground">
              <Compass className="h-4 w-4 text-primary" />
              <span>Cấu trúc lộ trình</span>
            </div>
            <span className="text-xs text-muted-foreground tabular-nums font-mono font-medium">
              {progress.completed}/{progress.total}
            </span>
          </div>
          <RoadmapTree
            track={currentTrack}
            activeLessonId={activeLessonId}
            onSelectLesson={handleSelectLesson}
            isCompleted={isCompleted}
            expandedSections={expandedSections}
            toggleSection={toggleSection}
          />
        </aside>

        {/* Cột phải: Chi tiết bài học */}
        <main className="flex-1 min-w-0">
          {activeLesson ? (
            <LessonDetail
              lesson={activeLesson}
              track={currentTrack}
              isCompleted={isCompleted(activeLesson.id)}
              onToggleCompleted={() => toggleCompleted(activeLesson.id)}
              onSelectLesson={handleSelectLesson}
              prevLesson={prevLesson}
              nextLesson={nextLesson}
              onOpenTerm={handleOpenTerm}
            />
          ) : (
            <div className="p-8 text-center text-muted-foreground">
              Chọn một bài học từ danh mục để bắt đầu.
            </div>
          )}
        </main>
      </div>

      {/* Drawer cây lộ trình cho Mobile (<1024px) */}
      <RoadmapMobileDrawer
        open={mobileDrawerOpen}
        onOpenChange={setMobileDrawerOpen}
        track={currentTrack}
        activeLessonId={activeLessonId}
        onSelectLesson={handleSelectLesson}
        isCompleted={isCompleted}
        expandedSections={expandedSections}
        toggleSection={toggleSection}
      />

      {/* Dialog giải thích thuật ngữ chuyên ngành */}
      <TermDialog
        term={selectedTerm}
        open={termDialogOpen}
        onOpenChange={setTermDialogOpen}
      />
    </div>
  )
}
