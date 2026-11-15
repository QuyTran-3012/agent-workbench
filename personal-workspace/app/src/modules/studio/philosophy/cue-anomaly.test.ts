import { describe, expect, it } from "vitest"
import { hasSuspiciousCue } from "./cue-anomaly"

const cue = (text: string, start: number, end: number) => ({ text, start, end })

describe("hasSuspiciousCue", () => {
  it("bắt cue bị chèn âm thừa (cảnh thật bị lỗi)", () => {
    expect(
      hasSuspiciousCue([
        cue("Một người vừa mua nhà.", 0, 1.476),
        cue("Một người được thăng chức.", 1.91, 5.769),
        cue("Còn bạn… vẫn đang cố gắng qua từng ngày.", 6.2, 9.134),
      ])
    ).toBe(true)
  })
  it("cue đều nhịp thì không báo", () => {
    expect(
      hasSuspiciousCue([cue("Một người vừa mua nhà.", 0, 1.5), cue("Một người được thăng chức.", 1.9, 3.5), cue("Còn bạn vẫn đang cố gắng.", 4, 5.6)])
    ).toBe(false)
  })
  it("ít hơn 3 cue thì bỏ qua", () => {
    expect(hasSuspiciousCue([cue("a b c d e", 0, 9), cue("x", 9, 9.1)])).toBe(false)
  })
})
