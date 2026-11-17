import { useSyncExternalStore } from "react"
import { projectEvents, type MissionState } from "./event-projection"
import type { EventRecord } from "./types"

export function createMissionStore(initial: MissionState) {
  let state = initial
  let queue: EventRecord[] = []
  let scheduled = false
  const listeners = new Set<() => void>()

  const flush = () => {
    scheduled = false
    const batch = queue
    queue = []
    const next = projectEvents(state, batch)
    if (next === state) return
    state = next
    listeners.forEach((l) => l())
  }

  return {
    subscribe(l: () => void) {
      listeners.add(l)
      return () => void listeners.delete(l)
    },
    getSnapshot: () => state,
    enqueue(e: EventRecord) {
      queue.push(e)
      if (!scheduled) {
        scheduled = true
        requestAnimationFrame(flush)
      }
    },
  }
}

export type MissionStore = ReturnType<typeof createMissionStore>

export function useMissionStore<T>(store: MissionStore, selector: (s: MissionState) => T): T {
  return useSyncExternalStore(store.subscribe, () => selector(store.getSnapshot()), () => selector(store.getSnapshot()))
}
