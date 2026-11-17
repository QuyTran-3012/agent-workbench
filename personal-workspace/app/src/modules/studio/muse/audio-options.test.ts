import { describe, expect, it } from "vitest"
import { applyAudioOptions, type AudioOptionsState } from "./audio-options"

describe("audio-options: applyAudioOptions", () => {
  const defaultState: AudioOptionsState = {
    noVoice: false,
    subtitles: false,
    voiceMerge: false,
  }

  it("updates noVoice and subtitles independently", () => {
    const res1 = applyAudioOptions(defaultState, { noVoice: true })
    expect(res1).toEqual({
      ok: true,
      next: { noVoice: true, subtitles: false, voiceMerge: false },
    })

    const res2 = applyAudioOptions(defaultState, { subtitles: true })
    expect(res2).toEqual({
      ok: true,
      next: { noVoice: false, subtitles: true, voiceMerge: false },
    })
  })

  it("allows voiceMerge: true when noVoice is already true", () => {
    const state: AudioOptionsState = {
      noVoice: true,
      subtitles: false,
      voiceMerge: false,
    }
    const res = applyAudioOptions(state, { voiceMerge: true })
    expect(res).toEqual({
      ok: true,
      next: { noVoice: true, subtitles: false, voiceMerge: true },
    })
  })

  it("allows voiceMerge: true when enabling noVoice in the same patch", () => {
    const res = applyAudioOptions(defaultState, {
      noVoice: true,
      voiceMerge: true,
    })
    expect(res).toEqual({
      ok: true,
      next: { noVoice: true, subtitles: false, voiceMerge: true },
    })
  })

  it("rejects voiceMerge: true when noVoice is false", () => {
    const res = applyAudioOptions(defaultState, { voiceMerge: true })
    expect(res).toEqual({
      ok: false,
      code: "VOICE_MERGE_NEEDS_NO_VOICE",
    })
  })

  it("rejects voiceMerge: true when patch turns noVoice to false", () => {
    const state: AudioOptionsState = {
      noVoice: true,
      subtitles: false,
      voiceMerge: false,
    }
    const res = applyAudioOptions(state, {
      noVoice: false,
      voiceMerge: true,
    })
    expect(res).toEqual({
      ok: false,
      code: "VOICE_MERGE_NEEDS_NO_VOICE",
    })
  })

  it("automatically turns off voiceMerge when setting noVoice: false", () => {
    const state: AudioOptionsState = {
      noVoice: true,
      subtitles: true,
      voiceMerge: true,
    }
    const res = applyAudioOptions(state, { noVoice: false })
    expect(res).toEqual({
      ok: true,
      next: { noVoice: false, subtitles: true, voiceMerge: false },
    })
  })

  it("allows explicit voiceMerge: false", () => {
    const state: AudioOptionsState = {
      noVoice: true,
      subtitles: false,
      voiceMerge: true,
    }
    const res = applyAudioOptions(state, { voiceMerge: false })
    expect(res).toEqual({
      ok: true,
      next: { noVoice: true, subtitles: false, voiceMerge: false },
    })
  })

  it("preserves unchanged fields with an empty patch", () => {
    const state: AudioOptionsState = {
      noVoice: true,
      subtitles: true,
      voiceMerge: true,
    }
    const res = applyAudioOptions(state, {})
    expect(res).toEqual({
      ok: true,
      next: state,
    })
  })
})
