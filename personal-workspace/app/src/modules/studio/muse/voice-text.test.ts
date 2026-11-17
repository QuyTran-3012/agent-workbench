import { describe, expect, it } from "vitest"
import { museVoiceText } from "./voice-text"

describe("museVoiceText", () => {
  it("returns empty string when dialogue is empty, null, undefined, or not an array", () => {
    expect(museVoiceText([])).toBe("")
    expect(museVoiceText(null)).toBe("")
    expect(museVoiceText(undefined)).toBe("")
    expect(museVoiceText("not an array")).toBe("")
    expect(museVoiceText({})).toBe("")
    expect(museVoiceText(123)).toBe("")
  })

  it("joins dialogue texts in order, trimmed, separated by space without speaker", () => {
    const dialogue = [
      { speaker: "Nam", text: "  Xin chào bạn!  ", start: 0, end: 2 },
      { speaker: "Nữ", text: "Rất vui được gặp lại.", start: 2.5, end: 4 },
    ]
    expect(museVoiceText(dialogue)).toBe("Xin chào bạn! Rất vui được gặp lại.")
  })

  it("omits empty or whitespace-only dialogue lines", () => {
    const dialogue = [
      { speaker: "Nam", text: "    ", start: 0, end: 1 },
      { speaker: "Nữ", text: "Lời thoại thứ hai", start: 1, end: 3 },
      { speaker: "Nam", text: "", start: 3, end: 4 },
    ]
    expect(museVoiceText(dialogue)).toBe("Lời thoại thứ hai")
  })

  it("returns empty string when all dialogue lines have empty text", () => {
    const dialogue = [
      { speaker: "Nam", text: "   " },
      { speaker: "Nữ", text: "" },
    ]
    expect(museVoiceText(dialogue)).toBe("")
  })

  it("handles malformed array elements gracefully", () => {
    const dialogue = [
      null,
      undefined,
      "plain string",
      { text: 123 },
      { text: "Hợp lệ" },
    ]
    expect(museVoiceText(dialogue)).toBe("Hợp lệ")
  })
})
