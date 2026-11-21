import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { createMissionStore } from "./client-store"
import { initialMissionState } from "./event-projection"
import type { EventRecord } from "./types"

const ev = (id: string): EventRecord => ({
  id,
  projectId: "p",
  type: "run.started",
  payload: { stage: "git" },
  createdAt: new Date(0),
})

describe("createMissionStore", () => {
  let frames: Array<() => void>
  beforeEach(() => {
    frames = []
    vi.stubGlobal("requestAnimationFrame", (cb: () => void) => frames.push(cb))
  })
  afterEach(() => vi.unstubAllGlobals())

  it("store flushes many enqueued events in one notification per frame", () => {
    const store = createMissionStore(initialMissionState())
    const sub = vi.fn()
    store.subscribe(sub)
    for (let i = 1; i <= 50; i++) store.enqueue(ev(String(i)))
    expect(frames).toHaveLength(1)
    expect(sub).not.toHaveBeenCalled()
    frames[0]()
    expect(sub).toHaveBeenCalledTimes(1)
    expect(store.getSnapshot().log).toHaveLength(50)
  })
})
