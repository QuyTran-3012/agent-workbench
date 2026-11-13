"use client"

import { useCallback, useSyncExternalStore } from "react"
import type { TrackId } from "../types"
import { getAllLessons } from "../data/tracks"

type ProgressState = {
  completedLessonIds: string[]
  lastVisitedLessonIdByTrack: Record<string, string>
}

const STORAGE_KEY = "personal_workspace_roadmap_progress_v1"

const DEFAULT_STATE: ProgressState = {
  completedLessonIds: ["sd-p1-theory"], // Demo seed lesson completed so UI shows realistic progress
  lastVisitedLessonIdByTrack: {
    "system-design": "sd-p1-theory",
    "design-system": "ds-p1-theory",
  },
}

let memoryState: ProgressState = DEFAULT_STATE
const listeners = new Set<() => void>()

function getSnapshot(): ProgressState {
  return memoryState
}

function getServerSnapshot(): ProgressState {
  return DEFAULT_STATE
}

function emitChange() {
  for (const listener of listeners) {
    listener()
  }
}

function initFromLocalStorage() {
  if (typeof window === "undefined") return
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<ProgressState>
      memoryState = {
        completedLessonIds: Array.isArray(parsed.completedLessonIds)
          ? parsed.completedLessonIds
          : DEFAULT_STATE.completedLessonIds,
        lastVisitedLessonIdByTrack:
          parsed.lastVisitedLessonIdByTrack && typeof parsed.lastVisitedLessonIdByTrack === "object"
            ? { ...DEFAULT_STATE.lastVisitedLessonIdByTrack, ...parsed.lastVisitedLessonIdByTrack }
            : DEFAULT_STATE.lastVisitedLessonIdByTrack,
      }
      emitChange()
    }
  } catch {
    // Ignore localStorage parse errors
  }
}

if (typeof window !== "undefined") {
  initFromLocalStorage()
}

function saveToLocalStorage(state: ProgressState) {
  if (typeof window === "undefined") return
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state))
  } catch {
    // Ignore localStorage quota errors
  }
}

export function useRoadmapProgress() {
  const state = useSyncExternalStore(
    (onStoreChange) => {
      listeners.add(onStoreChange)
      return () => {
        listeners.delete(onStoreChange)
      }
    },
    getSnapshot,
    getServerSnapshot
  )

  const isCompleted = useCallback(
    (lessonId: string) => {
      return state.completedLessonIds.includes(lessonId)
    },
    [state.completedLessonIds]
  )

  const toggleCompleted = useCallback(
    (lessonId: string) => {
      const exists = memoryState.completedLessonIds.includes(lessonId)
      const nextCompleted = exists
        ? memoryState.completedLessonIds.filter((id) => id !== lessonId)
        : [...memoryState.completedLessonIds, lessonId]

      memoryState = {
        ...memoryState,
        completedLessonIds: nextCompleted,
      }
      saveToLocalStorage(memoryState)
      emitChange()
    },
    []
  )

  const setLastVisited = useCallback((trackId: TrackId, lessonId: string) => {
    if (memoryState.lastVisitedLessonIdByTrack[trackId] === lessonId) return
    memoryState = {
      ...memoryState,
      lastVisitedLessonIdByTrack: {
        ...memoryState.lastVisitedLessonIdByTrack,
        [trackId]: lessonId,
      },
    }
    saveToLocalStorage(memoryState)
    emitChange()
  }, [])

  const getLastVisited = useCallback(
    (trackId: TrackId): string => {
      return state.lastVisitedLessonIdByTrack[trackId] || (trackId === "system-design" ? "sd-p1-theory" : "ds-p1-theory")
    },
    [state.lastVisitedLessonIdByTrack]
  )

  const getTrackProgress = useCallback(
    (trackId: TrackId) => {
      const lessons = getAllLessons(trackId)
      const total = lessons.length
      const completed = lessons.filter((l) => state.completedLessonIds.includes(l.id)).length
      const percentage = total > 0 ? Math.round((completed / total) * 100) : 0
      return { completed, total, percentage }
    },
    [state.completedLessonIds]
  )

  return {
    isCompleted,
    toggleCompleted,
    setLastVisited,
    getLastVisited,
    getTrackProgress,
  }
}
