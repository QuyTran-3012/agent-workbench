import { describe, expect, it } from "vitest"
import { computeAudioTextHash, cuesMatchNarration, isSceneAudioFresh } from "./audio-hash"

const base = { engine: "cit", voiceId: "v1", speed: 1, narration: "Xin chào" }

describe("computeAudioTextHash", () => {
  it("is stable for the same input", () => {
    expect(computeAudioTextHash(base)).toBe(computeAudioTextHash({ ...base }))
    expect(computeAudioTextHash(base)).toMatch(/^[0-9a-f]{64}$/)
  })
  it.each([
    ["narration", { narration: "Tạm biệt" }],
    ["speed", { speed: 1.1 }],
    ["voiceId", { voiceId: "v2" }],
    ["engine", { engine: "other" }],
  ])("changes when %s changes", (_k, patch) => {
    expect(computeAudioTextHash({ ...base, ...patch })).not.toBe(
      computeAudioTextHash(base)
    )
  })
})

describe("cuesMatchNarration", () => {
  const cues = [
    { start: 0, end: 1, text: "Xin\nchào" },
    { start: 1, end: 2, text: "các bạn" },
  ]
  it("ignores newlines, spaces and [pause] tags", () => {
    expect(cuesMatchNarration(cues, "Xin chào [nghỉ 1s] các bạn")).toBe(true)
  })
  it("fails on one differing word", () => {
    expect(cuesMatchNarration(cues, "Xin chào các bạn ơi")).toBe(false)
  })
})

describe("isSceneAudioFresh", () => {
  const video = { voiceId: "v1", voiceSpeed: 1 }
  const hash = computeAudioTextHash({ engine: "vieneu", voiceId: "v1", speed: 1, narration: "Xin chào" })
  const scene = { narration: "Xin chào", audioAssetId: "a", audioTextHash: hash }
  it("is fresh when hash matches", () => {
    expect(isSceneAudioFresh(scene, video)).toBe(true)
  })
  it("is stale after narration, speed or voice change", () => {
    expect(isSceneAudioFresh({ ...scene, narration: "Khác" }, video)).toBe(false)
    expect(isSceneAudioFresh(scene, { ...video, voiceSpeed: 1.2 })).toBe(false)
    expect(isSceneAudioFresh(scene, { ...video, voiceId: "v2" })).toBe(false)
  })
  it("is not fresh without audio", () => {
    expect(isSceneAudioFresh({ ...scene, audioAssetId: null }, video)).toBe(false)
  })
})
