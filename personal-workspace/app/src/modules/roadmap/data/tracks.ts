import { SYSTEM_DESIGN_TRACK } from "./system-design"
import { DESIGN_SYSTEM_TRACK } from "./design-system"
import type { RoadmapTrack, RoadmapLesson, TrackId } from "../types"

export const ROADMAP_TRACKS: RoadmapTrack[] = [
  SYSTEM_DESIGN_TRACK,
  DESIGN_SYSTEM_TRACK,
]

export function getTrack(id: string): RoadmapTrack | undefined {
  return ROADMAP_TRACKS.find((track) => track.id === id)
}

export function getAllLessons(trackId: TrackId): RoadmapLesson[] {
  const track = getTrack(trackId)
  if (!track) return []
  return track.sections.flatMap((section) => section.lessons)
}

export function getLesson(trackId: TrackId, lessonId: string): RoadmapLesson | undefined {
  const lessons = getAllLessons(trackId)
  return lessons.find((l) => l.id === lessonId)
}

export function getAdjacentLessons(
  trackId: TrackId,
  lessonId: string
): { prev?: RoadmapLesson; next?: RoadmapLesson } {
  const lessons = getAllLessons(trackId)
  const currentIndex = lessons.findIndex((l) => l.id === lessonId)
  if (currentIndex === -1) return {}
  return {
    prev: currentIndex > 0 ? lessons[currentIndex - 1] : undefined,
    next: currentIndex < lessons.length - 1 ? lessons[currentIndex + 1] : undefined,
  }
}
