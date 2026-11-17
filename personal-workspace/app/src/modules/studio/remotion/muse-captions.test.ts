import { describe, expect, it } from "vitest"
import { activeCaptionAtFrame, audioOffsetMsToFrames, type MuseCaptionItem } from "./muse-captions"

describe("activeCaptionAtFrame", () => {
  const sampleCaptions: MuseCaptionItem[] = [
    { text: "Xin chào bạn", startMs: 1000, endMs: 3000 },
    { text: "Đây là cảnh tiếp theo", startMs: 4000, endMs: 6500 },
  ]

  it("returns null for empty, null, or undefined captions", () => {
    expect(activeCaptionAtFrame([], 30, 30)).toBeNull()
    expect(activeCaptionAtFrame(undefined, 30, 30)).toBeNull()
    expect(activeCaptionAtFrame(null, 30, 30)).toBeNull()
  })

  it("returns null for negative frame or non-positive fps", () => {
    expect(activeCaptionAtFrame(sampleCaptions, -1, 30)).toBeNull()
    expect(activeCaptionAtFrame(sampleCaptions, 30, 0)).toBeNull()
    expect(activeCaptionAtFrame(sampleCaptions, 30, -30)).toBeNull()
  })

  it("returns null before the first caption starts", () => {
    // 0s -> 0ms (trước 1000ms)
    expect(activeCaptionAtFrame(sampleCaptions, 0, 30)).toBeNull()
    // Frame 29 at 30fps -> 967ms (vẫn trước 1000ms)
    expect(activeCaptionAtFrame(sampleCaptions, 29, 30)).toBeNull()
  })

  it("returns active caption when frame is within [startMs, endMs)", () => {
    // Frame 30 at 30fps -> 1000ms (bắt đầu caption 1)
    const capAtStart = activeCaptionAtFrame(sampleCaptions, 30, 30)
    expect(capAtStart).not.toBeNull()
    expect(capAtStart?.text).toBe("Xin chào bạn")

    // Frame 60 at 30fps -> 2000ms (giữa caption 1)
    const capAtMid = activeCaptionAtFrame(sampleCaptions, 60, 30)
    expect(capAtMid?.text).toBe("Xin chào bạn")

    // Frame 89 at 30fps -> 2967ms (ngay trước 3000ms)
    const capNearEnd = activeCaptionAtFrame(sampleCaptions, 89, 30)
    expect(capNearEnd?.text).toBe("Xin chào bạn")
  })

  it("returns null at exact endMs boundary and during gap between captions", () => {
    // Frame 90 at 30fps -> 3000ms (kết thúc caption 1)
    expect(activeCaptionAtFrame(sampleCaptions, 90, 30)).toBeNull()

    // Frame 105 at 30fps -> 3500ms (khoảng lặng giữa 3000ms và 4000ms)
    expect(activeCaptionAtFrame(sampleCaptions, 105, 30)).toBeNull()
  })

  it("returns subsequent caption when reached", () => {
    // Frame 120 at 30fps -> 4000ms (bắt đầu caption 2)
    const cap2Start = activeCaptionAtFrame(sampleCaptions, 120, 30)
    expect(cap2Start?.text).toBe("Đây là cảnh tiếp theo")

    // Frame 150 at 30fps -> 5000ms
    const cap2Mid = activeCaptionAtFrame(sampleCaptions, 150, 30)
    expect(cap2Mid?.text).toBe("Đây là cảnh tiếp theo")
  })

  it("returns null after the last caption ends", () => {
    // Frame 195 at 30fps -> 6500ms
    expect(activeCaptionAtFrame(sampleCaptions, 195, 30)).toBeNull()
    // Frame 200 at 30fps -> 6667ms
    expect(activeCaptionAtFrame(sampleCaptions, 200, 30)).toBeNull()
  })

  it("calculates frame accurately with different fps values (24fps and 60fps)", () => {
    // 24fps: 1000ms là frame 24
    expect(activeCaptionAtFrame(sampleCaptions, 24, 24)?.text).toBe("Xin chào bạn")
    expect(activeCaptionAtFrame(sampleCaptions, 23, 24)).toBeNull()

    // 60fps: 1000ms là frame 60
    expect(activeCaptionAtFrame(sampleCaptions, 60, 60)?.text).toBe("Xin chào bạn")
    expect(activeCaptionAtFrame(sampleCaptions, 59, 60)).toBeNull()
  })
})

describe("audioOffsetMsToFrames", () => {
  it("returns 0 for non-positive or missing offset or fps", () => {
    expect(audioOffsetMsToFrames(0, 30)).toBe(0)
    expect(audioOffsetMsToFrames(-100, 30)).toBe(0)
    expect(audioOffsetMsToFrames(null, 30)).toBe(0)
    expect(audioOffsetMsToFrames(undefined, 30)).toBe(0)
    expect(audioOffsetMsToFrames(1000, 0)).toBe(0)
    expect(audioOffsetMsToFrames(1000, -30)).toBe(0)
  })

  it("converts milliseconds to frames rounded accurately at given fps", () => {
    // 1000ms at 30fps -> 30 frames
    expect(audioOffsetMsToFrames(1000, 30)).toBe(30)
    // 500ms at 30fps -> 15 frames
    expect(audioOffsetMsToFrames(500, 30)).toBe(15)
    // 1200ms at 30fps -> 36 frames
    expect(audioOffsetMsToFrames(1200, 30)).toBe(36)
    // 1000ms at 24fps -> 24 frames
    expect(audioOffsetMsToFrames(1000, 24)).toBe(24)
    // 333ms at 30fps -> Math.round((333/1000)*30) = Math.round(9.99) = 10 frames
    expect(audioOffsetMsToFrames(333, 30)).toBe(10)
  })
})
