import { describe, expect, it } from "vitest"
import { parseMuseProgress } from "./progress"

describe("parseMuseProgress", () => {
  it("returns null for non-log or empty inputs", () => {
    expect(parseMuseProgress(null)).toBeNull()
    expect(parseMuseProgress(undefined)).toBeNull()
    expect(parseMuseProgress([])).toBeNull()
    expect(parseMuseProgress({})).toBeNull()
    expect(parseMuseProgress(123)).toBeNull()
    expect(parseMuseProgress("")).toBeNull()
  })

  it("parses valid progress entry from an array of log objects", () => {
    const log = [
      { at: "2026-11-16T07:00:00Z", msg: "Bắt đầu tạo clip" },
      { at: "2026-11-16T07:01:00Z", msg: "Tiến độ: 3/10, lỗi 1" },
    ]
    expect(parseMuseProgress(log)).toEqual({
      done: 3,
      total: 10,
      failed: 1,
    })
  })

  it("returns the newest progress entry when multiple exist", () => {
    const log = [
      { at: "2026-11-16T07:00:00Z", msg: "Tiến độ: 1/10, lỗi 0" },
      { at: "2026-11-16T07:01:00Z", msg: "Đang render cảnh 2" },
      { at: "2026-11-16T07:02:00Z", msg: "Tiến độ: 2/10, lỗi 0" },
      { at: "2026-11-16T07:03:00Z", msg: "Tiến độ: 5/10, lỗi 2" },
      { at: "2026-11-16T07:04:00Z", msg: "Hoàn tất xử lý batch" },
    ]
    expect(parseMuseProgress(log)).toEqual({
      done: 5,
      total: 10,
      failed: 2,
    })
  })

  it("handles string array log entries", () => {
    const log = [
      "Khởi tạo session",
      "Tiến độ: 0/4, lỗi 0",
      "Tiến độ: 4/4, lỗi 0",
    ]
    expect(parseMuseProgress(log)).toEqual({
      done: 4,
      total: 4,
      failed: 0,
    })
  })

  it("handles stringified JSON log entries", () => {
    const log = JSON.stringify([
      { at: "2026-11-16T07:00:00Z", msg: "Tiến độ: 7/8, lỗi 3" },
    ])
    expect(parseMuseProgress(log)).toEqual({
      done: 7,
      total: 8,
      failed: 3,
    })
  })

  it("returns null if no entry matches the progress format", () => {
    const log = [
      { at: "2026-11-16T07:00:00Z", msg: "Starting job" },
      { at: "2026-11-16T07:01:00Z", msg: "Finished with code 0" },
    ]
    expect(parseMuseProgress(log)).toBeNull()
  })

  it("trims whitespace around progress line", () => {
    const log = [{ at: "2026-11-16T07:00:00Z", msg: "  Tiến độ: 12/20, lỗi 2  " }]
    expect(parseMuseProgress(log)).toEqual({
      done: 12,
      total: 20,
      failed: 2,
    })
  })
})
