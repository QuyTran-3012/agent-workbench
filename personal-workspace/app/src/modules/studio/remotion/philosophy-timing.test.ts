import { describe, expect, it } from "vitest"
import {
  FADE,
  LEAD,
  OUTRO_FRAMES,
  activeCueIndex,
  highlightRanges,
  panOffset,
  sceneFrameList,
  sceneFrames,
  sceneStarts,
  totalFrames,
} from "./philosophy-timing"

describe("philosophy-timing", () => {
  it("sceneFrames", () => expect(sceneFrames(4000, 15)).toBe(6 + 120 + 15))
  it("sceneStarts / totalFrames", () => {
    expect(sceneStarts([100, 80, 90])).toEqual([0, 88, 156])
    expect(totalFrames([100, 80, 90])).toBe(246)
    expect(totalFrames([])).toBe(0)
  })
  it("locks TransitionSeries duration and sceneStarts contract with outro", () => {
    const frames = sceneFrameList(
      [{ durationInFrames: 100 }, { durationInFrames: 80 }, { durationInFrames: 90 }],
      true,
    )
    expect(frames).toEqual([100, 80, 90, OUTRO_FRAMES])
    expect(sceneStarts(frames)).toEqual([0, 100 - FADE, 100 + 80 - 2 * FADE, 100 + 80 + 90 - 3 * FADE])
    expect(totalFrames(frames)).toBe(100 + 80 + 90 + OUTRO_FRAMES - 3 * FADE)
    expect(totalFrames(frames)).toBe(324)

    const single = sceneFrameList([{ durationInFrames: 100 }], false)
    expect(sceneStarts(single)).toEqual([0])
    expect(totalFrames(single)).toBe(100)

    const singleWithOutro = sceneFrameList([{ durationInFrames: 100 }], true)
    expect(sceneStarts(singleWithOutro)).toEqual([0, 100 - FADE])
    expect(totalFrames(singleWithOutro)).toBe(100 + OUTRO_FRAMES - FADE)
  })
  it("activeCueIndex", () => {
    const cues = [{ start: 0, end: 1.5 }, { start: 1.6, end: 3 }]
    expect(activeCueIndex(cues, LEAD + 50)).toBe(1)
    expect(activeCueIndex(cues, LEAD - 1)).toBeNull()
    expect(activeCueIndex(cues, LEAD + 46)).toBe(0) // khoảng lặng giữ cue trước
  })
  it("highlightRanges", () => {
    const r = highlightRanges("Người xưa nói: Uống trà là để dừng lại.", ["Uống trà là để dừng lại."])
    expect(r).toEqual([
      { text: "Người xưa nói: ", gold: false },
      { text: "Uống trà là để dừng lại.", gold: true },
    ])
    expect(highlightRanges("abc", [])).toEqual([{ text: "abc", gold: false }])
  })
  it("panOffset", () => {
    expect(panOffset("left", 0.5)).toEqual({ x: -15, y: 0 })
    expect(panOffset("down", 0.5)).toEqual({ x: 0, y: 15 })
    expect(panOffset("none", 1)).toEqual({ x: 0, y: 0 })
  })
})
