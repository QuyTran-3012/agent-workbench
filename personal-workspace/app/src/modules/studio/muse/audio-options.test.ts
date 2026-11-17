import { describe, expect, it } from "vitest"
import { applyAudioOptions, type AudioOptionsState } from "./audio-options"

describe("audio-options: applyAudioOptions", () => {
  const allFalseState: AudioOptionsState = {
    noVoice: false,
    subtitles: false,
    voiceMerge: false,
  }

  const allTrueState: AudioOptionsState = {
    noVoice: true,
    subtitles: true,
    voiceMerge: true,
  }

  const expectedAlwaysOn = {
    ok: true,
    next: { noVoice: true, subtitles: true, voiceMerge: true },
  }

  it("always returns all options as true for empty patch", () => {
    expect(applyAudioOptions(allFalseState, {})).toEqual(expectedAlwaysOn)
    expect(applyAudioOptions(allTrueState, {})).toEqual(expectedAlwaysOn)
  })

  it("returns all options as true even when patch attempts to turn off noVoice", () => {
    expect(applyAudioOptions(allTrueState, { noVoice: false })).toEqual(expectedAlwaysOn)
  })

  it("returns all options as true even when patch attempts to turn off subtitles", () => {
    expect(applyAudioOptions(allTrueState, { subtitles: false })).toEqual(expectedAlwaysOn)
  })

  it("returns all options as true even when patch attempts to turn off voiceMerge", () => {
    expect(applyAudioOptions(allTrueState, { voiceMerge: false })).toEqual(expectedAlwaysOn)
  })

  it("returns all options as true when patch attempts to turn off all options", () => {
    expect(
      applyAudioOptions(allTrueState, {
        noVoice: false,
        subtitles: false,
        voiceMerge: false,
      })
    ).toEqual(expectedAlwaysOn)
  })

  it("returns all options as true when enabling options from all-false state", () => {
    expect(
      applyAudioOptions(allFalseState, {
        noVoice: true,
        subtitles: true,
        voiceMerge: true,
      })
    ).toEqual(expectedAlwaysOn)
  })
})
