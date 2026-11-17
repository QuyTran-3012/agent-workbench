import { describe, expect, it } from "vitest"
import { alignmentToCues } from "./elevenlabs-client"

describe("alignmentToCues", () => {
  it("splits sentences and keeps the text intact", () => {
    const text = "Hi there. How are you?"
    const chars = [...text]
    const a = {
      characters: chars,
      character_start_times_seconds: chars.map((_, i) => i * 0.1),
      character_end_times_seconds: chars.map((_, i) => i * 0.1 + 0.1),
    }
    const cues = alignmentToCues(a)
    expect(cues.map((c) => c.text)).toEqual(["Hi there.", " How are you?"])
    expect(cues.map((c) => c.text).join("")).toBe(text)
    expect(cues[0].start).toBe(0)
  })
})
