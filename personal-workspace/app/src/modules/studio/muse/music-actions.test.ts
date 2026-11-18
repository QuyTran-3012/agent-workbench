import { describe, expect, it } from "vitest"
import { validateMusicVolume } from "./music-actions"

describe("validateMusicVolume", () => {
  it("accepts valid volumes between 0 and 1", () => {
    expect(validateMusicVolume(0)).toEqual({ ok: true, volume: 0 })
    expect(validateMusicVolume(0.22)).toEqual({ ok: true, volume: 0.22 })
    expect(validateMusicVolume(1)).toEqual({ ok: true, volume: 1 })
  })

  it("rejects volumes outside 0 to 1 or non-finite / non-number inputs", () => {
    expect(validateMusicVolume(-0.1)).toEqual({ ok: false, code: "INVALID" })
    expect(validateMusicVolume(1.05)).toEqual({ ok: false, code: "INVALID" })
    expect(validateMusicVolume(NaN)).toEqual({ ok: false, code: "INVALID" })
    expect(validateMusicVolume(Infinity)).toEqual({ ok: false, code: "INVALID" })
    expect(validateMusicVolume("0.5")).toEqual({ ok: false, code: "INVALID" })
    expect(validateMusicVolume(null)).toEqual({ ok: false, code: "INVALID" })
    expect(validateMusicVolume(undefined)).toEqual({ ok: false, code: "INVALID" })
  })
})
