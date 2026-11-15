import { describe, expect, it } from "vitest"
import {
  LEAD,
  activeCueIndex,
  highlightRanges,
  panOffset,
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
